#!/usr/bin/env python3
"""Find every complete head revolution in a take and rank them by seam quality.

A good recording holds several rotations in one go, and they are not equally
good -- one of them closes back onto its own starting pose better than the
rest. Reading that off a trajectory table by eye is guesswork, so this does it
numerically.

For every possible starting frame it finds where the head has swept a full
360 degrees, then scores that pair by how different the first and last frame
actually look (mean absolute pixel difference, composited on grey). The winner
is the range to hand to build_frames.py.

The number to compare a seam against is the distance between two *consecutive*
frames, which this also reports. A seam at or below that is invisible: crossing
it costs no more than any other step in the loop.

Usage:
  find_laps.py <raw-dir> [--cache measurements.json] [--top 10]
"""

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_frames import measure  # noqa: E402

COARSE_STRIDE = 5  # candidates to score before refining around the best


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("raw_dir")
    ap.add_argument("--cache", default=None)
    ap.add_argument("--top", type=int, default=10)
    args = ap.parse_args()

    paths = sorted(Path(args.raw_dir).glob("*.png"))
    if not paths:
        sys.exit(f"no PNGs in {args.raw_dir}")
    stats = measure(paths, args.cache)

    cx = np.array([s["cx"] if s else np.nan for s in stats])
    cy = np.array([s["cy"] if s else np.nan for s in stats])

    # Same origin convention as build_frames: centre of the path's bounding
    # box, which is not dragged around by uneven dwell time the way a mean is.
    ox = (np.nanmin(cx) + np.nanmax(cx)) / 2
    oy = (np.nanmin(cy) + np.nanmax(cy)) / 2
    deg = np.degrees(np.unwrap(np.arctan2(cy - oy, cx - ox)))
    deg -= deg[0]

    total = deg[-1]
    print(f"origin    : ({ox:.1f}, {oy:.1f})")
    print(f"sweep     : {total:.0f} deg over {len(stats)} frames "
          f"(~{abs(total) / 360:.1f} revolutions)")
    print(f"amplitude : cx +-{(np.nanmax(cx) - np.nanmin(cx)) / 2:.1f} px, "
          f"cy +-{(np.nanmax(cy) - np.nanmin(cy)) / 2:.1f} px")
    if abs(total) < 360:
        sys.exit("\nthe take does not contain one full rotation -- re-record")

    sign = np.sign(total)
    target = 360 * sign

    # For each start, the first frame at which a full turn has been completed.
    candidates = []
    for lo in range(len(deg)):
        if stats[lo] is None:
            continue
        want = deg[lo] + target
        hi = int(np.argmax(deg >= want) if sign > 0 else np.argmax(deg <= want))
        if hi > lo and (deg[hi] - want) * sign >= 0:
            candidates.append((lo, hi))
    if not candidates:
        sys.exit("no complete revolution found")

    cache = {}

    def frame(i):
        """The frame composited on mid grey, so alpha differences count too."""
        if i not in cache:
            image = np.asarray(Image.open(paths[i]).convert("RGBA"), dtype=np.float32)
            alpha = image[..., 3:4] / 255.0
            cache[i] = image[..., :3] * alpha + 128.0 * (1 - alpha)
        return cache[i]

    def seam(lo, hi):
        return float(np.abs(frame(lo) - frame(hi)).mean())

    coarse = sorted((seam(lo, hi), lo, hi)
                    for lo, hi in candidates if lo % COARSE_STRIDE == 0)
    best_lo = coarse[0][1]
    fine = sorted((seam(lo, hi), lo, hi)
                  for lo, hi in candidates if abs(lo - best_lo) <= COARSE_STRIDE)
    ranked = sorted(set(coarse[:args.top] + fine[:args.top]))[:args.top]

    lo, hi = ranked[0][1], ranked[0][2]
    step = float(np.mean([seam(i, i + 1) for i in range(lo, hi, 8)]))

    print(f"\nconsecutive frames differ by {step:.3f} on average -- a seam at or "
          f"below that is invisible\n")
    print("   range          frames   seam")
    for score, a, b in ranked:
        verdict = "clean" if score <= step else "visible" if score > step * 2 else "ok"
        print(f"  {a:5d}-{b:<5d}    {b - a:5d}   {score:6.3f}  {verdict}")

    print(f"\n==> build with:  --range {lo} {hi}")


if __name__ == "__main__":
    main()
