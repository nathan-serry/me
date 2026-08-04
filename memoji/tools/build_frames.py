#!/usr/bin/env python3
"""Turn extracted PNG frames into the WebP sequence the page ships.

The recording's head traces one full circle, but not at a constant rate. In the
lap this was built from, the first half by frame number carried 64% of the
motion and the second half 36%. Keeping "every Nth frame" (what the reference
article did) would make the head rush and then crawl against the cursor.

So it resamples: instead of N frames evenly spaced in *time*, it keeps N frames
evenly spaced along the head's actual movement, and the runtime lookup stays a
single multiply.

The measure of "movement" is how much the frame changes -- mean absolute pixel
difference from the frame before, composited on grey so alpha counts too --
accumulated along the lap. This replaced an earlier attempt that used the angle
of the silhouette's centroid, which failed: as the head turns to profile the
silhouette reshapes rather than translating, so the centroid angle runs
*backwards* for sixty frames while the head is plainly still rotating forwards.
Frames on either side of that then tie for the same target angle, neighbouring
slots alternate between them, and the sequence visibly judders. No amount of
smoothing fixes it -- even a cubic fit through the measured angle fails to come
out monotonic.

Accumulated change cannot fail that way: it only ever increases, so the chosen
frames always advance through the recording. It also assumes less. It does
assume the head's appearance changes at a roughly steady rate per degree
turned, which is close enough but not exact -- a profile view changes faster --
so the calibration offset is still set by eye in the dev lab.

The centroid angle is still measured, but only to confirm the range really is
one full turn and to find the neutral frame.

Steps: measure -> check the range -> resample by movement -> union crop -> cwebp.

Usage:
  build_frames.py <raw-dir> <out-dir> --range 870 1062 --count 160 [--quality 78]
"""

import argparse
import json
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from PIL import Image

ALPHA_THRESHOLD = 16
CROP_PADDING = 8  # px of breathing room around the union silhouette
SMOOTH_WINDOW = 5  # frames of centroid smoothing; see resample_by_angle


def smooth(values, window):
    """Moving average with the ends mirrored, so the loop keeps its length."""
    if window < 2:
        return values
    half = window // 2
    padded = np.r_[values[:half][::-1], values, values[-half:][::-1]]
    return np.convolve(padded, np.ones(window) / window, "valid")[:len(values)]


def measure(paths, cache=None):
    """Per-frame centroid, opaque area and alpha bounding box.

    Reading 600 PNGs takes minutes, and tuning quality means re-running this
    script several times, so the measurements are cached against the frame list.
    """
    if cache and Path(cache).exists():
        stored = json.loads(Path(cache).read_text())
        if stored.get("names") == [p.name for p in paths]:
            print(f"measurements: reusing {cache}")
            for row, path in zip(stored["rows"], paths):
                if row is not None:
                    row["path"] = path
            return stored["rows"]

    out = []
    for path in paths:
        alpha = np.asarray(Image.open(path).convert("RGBA").split()[-1])
        mask = alpha > ALPHA_THRESHOLD
        ys, xs = np.nonzero(mask)
        if len(xs) == 0:
            out.append(None)
            continue
        out.append(dict(
            path=path,
            cx=float(xs.mean()), cy=float(ys.mean()), area=int(mask.sum()),
            x0=int(xs.min()), y0=int(ys.min()), x1=int(xs.max()), y1=int(ys.max()),
        ))

    if cache:
        Path(cache).write_text(json.dumps({
            "names": [p.name for p in paths],
            "rows": [None if r is None else {k: v for k, v in r.items() if k != "path"}
                     for r in out],
        }))
    return out


def head_path(stats, lo, hi):
    """The head's centroid path across [lo, hi], as a circle.

    Nobody tilts their head up and down as far as they turn it side to side, so
    the raw centroid traces a wide, flat ellipse -- this take was 2.6x wider
    than tall. Scaling each axis by its own half-range turns it back into a
    circle, which is what makes the total sweep meaningful.

    Returns (nx, ny, geometry, sweep_degrees).
    """
    segment = stats[lo:hi + 1]
    if any(s is None for s in segment):
        sys.exit("blank frame inside the loop range")

    # A pixel of centroid noise -- a blink, the mouth moving, a hair edge -- is
    # a large fraction of the vertical travel, so smooth before taking angles.
    cx = smooth(np.array([s["cx"] for s in segment]), SMOOTH_WINDOW)
    cy = smooth(np.array([s["cy"] for s in segment]), SMOOTH_WINDOW)

    # Centre of the path's bounding box, not the mean -- the mean is dragged
    # around by the uneven dwell time.
    ox = (cx.min() + cx.max()) / 2
    oy = (cy.min() + cy.max()) / 2
    hw = max((cx.max() - cx.min()) / 2, 1e-6)
    hh = max((cy.max() - cy.min()) / 2, 1e-6)
    nx, ny = (cx - ox) / hw, (cy - oy) / hh

    unwrapped = np.unwrap(np.arctan2(ny, nx))
    sweep = float(np.degrees(unwrapped[-1] - unwrapped[0]))
    if abs(sweep) < 300:
        sys.exit(f"the head only sweeps {sweep:.0f} degrees over [{lo},{hi}] -- "
                 "that is not a full circle, so there is no loop to build")

    geometry = dict(origin=(float(ox), float(oy)),
                    halfWidth=float(hw), halfHeight=float(hh))
    return nx, ny, geometry, sweep


def grey_composite(path):
    """The frame over mid grey, so a change in alpha counts as a change."""
    image = np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32)
    alpha = image[..., 3:4] / 255.0
    return image[..., :3] * alpha + 128.0 * (1 - alpha)


def arc_length(paths, lo, hi, cache=None):
    """Cumulative visual change along the lap, one entry per frame.

    Strictly increasing: two frames of a real recording are never identical.
    That is the whole point -- it is a parameter the resampler cannot trip
    over, unlike the centroid angle. See the module docstring.
    """
    key = f"arc:{lo}:{hi}:{paths[lo].name}"
    stored = {}
    if cache and Path(cache).exists():
        stored = json.loads(Path(cache).read_text())
        if key in stored:
            print(f"arc length: reusing {cache}")
            return np.array(stored[key])

    print(f"measuring visual change across frames {lo}-{hi}...")
    steps = []
    previous = grey_composite(paths[lo])
    for index in range(lo + 1, hi + 1):
        current = grey_composite(paths[index])
        steps.append(float(np.abs(current - previous).mean()))
        previous = current
    arc = np.r_[0.0, np.cumsum(steps)]

    if cache:
        stored[key] = arc.tolist()
        Path(cache).write_text(json.dumps(stored))
    return arc


def resample(paths, stats, lo, hi, count, cache=None):
    """Pick `count` frames evenly spaced along the head's movement.

    Returns (picked, centre_index, geometry, sweep_degrees, evenness).
    """
    nx, ny, geometry, sweep = head_path(stats, lo, hi)
    arc = arc_length(paths, lo, hi, cache)

    # How far the recording's pace strays from constant. 0 would mean the head
    # moved at a perfectly even rate and plain decimation would have done.
    uniform = np.linspace(0, arc[-1], len(arc))
    evenness = float(np.abs(arc - uniform).max() / arc[-1])

    # endpoint=False: the last slot stops one step short of the full loop,
    # because the step from it back to slot 0 is that final step.
    picked = []
    for target in np.linspace(0, arc[-1], count, endpoint=False):
        nearest = int(np.argmin(np.abs(arc - target)))
        picked.append(dict(
            source=lo + nearest,
            angle=float(np.degrees(np.arctan2(ny[nearest], nx[nearest]))),
            stat=stats[lo + nearest],
        ))

    sources = [p["source"] for p in picked]
    assert sources == sorted(sources), "frame selection ran backwards"

    # The neutral frame: whichever frame in the whole take sits closest to the
    # centre of the path, i.e. the head pointing straight at the camera. This
    # is what phones and slow connections get, so it must look like a portrait.
    ox, oy = geometry["origin"]
    hw, hh = geometry["halfWidth"], geometry["halfHeight"]
    radii = [np.hypot((s["cx"] - ox) / hw, (s["cy"] - oy) / hh) if s else 1e9
             for s in stats]
    centre_index = int(np.argmin(radii))

    return picked, centre_index, geometry, sweep, evenness


def union_box(stats_list, width, height):
    """One crop rectangle covering every frame.

    It has to be shared: cropping each frame to its own silhouette would make
    the head jitter around the box as it moves.
    """
    x0 = max(0, min(s["x0"] for s in stats_list) - CROP_PADDING)
    y0 = max(0, min(s["y0"] for s in stats_list) - CROP_PADDING)
    x1 = min(width - 1, max(s["x1"] for s in stats_list) + CROP_PADDING)
    y1 = min(height - 1, max(s["y1"] for s in stats_list) + CROP_PADDING)
    w, h = x1 - x0 + 1, y1 - y0 + 1
    return int(x0), int(y0), int(w - w % 2), int(h - h % 2)


def encode(src, dst, crop, quality):
    x, y, w, h = crop
    subprocess.run(
        ["cwebp", "-quiet", "-q", str(quality), "-m", "6", "-sharp_yuv",
         "-mt", "-alpha_q", "100", "-crop", str(x), str(y), str(w), str(h),
         str(src), "-o", str(dst)],
        check=True,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("raw_dir")
    ap.add_argument("out_dir")
    ap.add_argument("--range", type=int, nargs=2, required=True, metavar=("LO", "HI"),
                    help="source frames spanning exactly one full head rotation")
    ap.add_argument("--count", type=int, default=144, help="frames to ship")
    ap.add_argument("--quality", type=int, default=78, help="cwebp -q")
    ap.add_argument("--cache", default=None,
                    help="JSON file to cache the measurement pass in")
    args = ap.parse_args()

    if not shutil.which("cwebp"):
        sys.exit("cwebp not found (brew install webp)")

    paths = sorted(Path(args.raw_dir).glob("*.png"))
    if not paths:
        sys.exit(f"no PNGs in {args.raw_dir}")
    width, height = Image.open(paths[0]).size

    print(f"measuring {len(paths)} frames...")
    stats = measure(paths, args.cache)

    lo, hi = args.range
    picked, centre_index, geometry, sweep, evenness = resample(
        paths, stats, lo, hi, args.count, args.cache)
    unique = len({p["source"] for p in picked})
    print(f"loop      : frames {lo}-{hi}, sweep {sweep:.1f} deg")
    print(f"path      : half-width {geometry['halfWidth']:.1f} px, "
          f"half-height {geometry['halfHeight']:.1f} px "
          f"(circularised {geometry['halfWidth'] / geometry['halfHeight']:.2f}x)")
    print(f"pace      : strays {evenness * 100:.0f}% from constant "
          f"-- that is what the resampling corrects")
    print(f"resampled : {args.count} slots from {unique} distinct source frames")
    print(f"neutral   : frame {centre_index}")

    crop = union_box([p["stat"] for p in picked] + [stats[centre_index]], width, height)
    print(f"crop      : x={crop[0]} y={crop[1]} {crop[2]}x{crop[3]}")

    out_dir = Path(args.out_dir)
    if out_dir.exists():
        for stale in out_dir.glob("*.webp"):
            stale.unlink()
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"encoding at q{args.quality}...")
    # Where the head lingers, neighbouring angles resolve to the same source
    # frame. Encode it once and point both entries at the one file.
    encoded = {}
    names = []
    for i, pick in enumerate(picked):
        source = pick["source"]
        if source not in encoded:
            name = f"frame-{len(encoded):03d}.webp"
            encode(pick["stat"]["path"], out_dir / name, crop, args.quality)
            encoded[source] = name
        names.append(encoded[source])
    encode(stats[centre_index]["path"], out_dir / "centre.webp", crop, args.quality)

    total = sum(f.stat().st_size for f in out_dir.glob("*.webp"))
    manifest = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sourceRange": [lo, hi],
        "sweepDegrees": round(sweep, 1),
        "pathOrigin": [round(geometry["origin"][0], 1), round(geometry["origin"][1], 1)],
        "pathHalfSize": [round(geometry["halfWidth"], 1), round(geometry["halfHeight"], 1)],
        "paceEvenness": round(evenness, 3),
        "sourceSize": [width, height],
        "crop": {"x": crop[0], "y": crop[1], "w": crop[2], "h": crop[3]},
        "frameCount": len(names),
        "degreesPerFrame": round(360 / len(names), 3),
        "centreFrame": "centre.webp",
        "centreSource": centre_index,
        "frames": names,
        # Angle each frame was sampled at, for the dev lab to plot against.
        "angles": [round(p["angle"], 2) for p in picked],
        "sourceFrames": [p["source"] for p in picked],
        "totalBytes": total,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")

    print(f"wrote     : {len(names)} frames + centre.webp -> {out_dir}")
    print(f"size      : {total/1024:.0f} KB total, {total/len(names)/1024:.1f} KB/frame")
    print(f"dimensions: {crop[2]}x{crop[3]}")


if __name__ == "__main__":
    main()
