#!/usr/bin/env python3
"""Measure the head's trajectory across an extracted frame sequence.

Picking loop points by eye from a contact sheet is guesswork. This reads the
alpha channel of every frame and reports, per frame:

  cx, cy   centroid of the opaque pixels (where the head is)
  area     opaque pixel count (how close the head is to the camera)
  bbox     alpha bounding box

and then finds, for a given start frame, the later frame whose pose is closest
to it -- the end of the cleanest loop.

Usage:
  analyse.py <frames-dir> [--csv out.csv] [--match-from N] [--search A B]
"""

import argparse
import csv
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ALPHA_THRESHOLD = 16  # 0-255; ignores the faint halo around the silhouette


def measure(paths):
    """Return per-frame trajectory stats and the stack of alpha masks."""
    rows, masks = [], []
    for i, path in enumerate(paths):
        alpha = np.asarray(Image.open(path).convert("RGBA").split()[-1])
        if alpha.dtype != np.uint8:
            alpha = (alpha / 257).astype(np.uint8)
        mask = alpha > ALPHA_THRESHOLD
        ys, xs = np.nonzero(mask)
        if len(xs) == 0:
            rows.append(dict(index=i, name=path.name, cx=0.0, cy=0.0, area=0,
                             x0=0, y0=0, x1=0, y1=0))
            masks.append(mask)
            continue
        rows.append(dict(
            index=i, name=path.name,
            cx=float(xs.mean()), cy=float(ys.mean()), area=int(mask.sum()),
            x0=int(xs.min()), y0=int(ys.min()), x1=int(xs.max()), y1=int(ys.max()),
        ))
        masks.append(mask)
    return rows, np.stack(masks)


def similarity(masks, a, b):
    """Intersection-over-union of two frames' silhouettes. 1.0 == identical."""
    inter = np.logical_and(masks[a], masks[b]).sum()
    union = np.logical_or(masks[a], masks[b]).sum()
    return float(inter / union) if union else 0.0


def load_rgba(paths):
    """Stack every frame as float RGBA, composited on grey.

    Silhouette IoU is a bad pose metric -- two frames can have near-identical
    outlines while the eyes and nose point somewhere completely different, and
    IoU is dominated by head size. Comparing composited pixels catches the pose.
    """
    stack = []
    for path in paths:
        img = np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32) / 255.0
        alpha = img[..., 3:4]
        stack.append(img[..., :3] * alpha + 0.5 * (1.0 - alpha))
    return np.stack(stack)


def pixel_distance(rgba, a, b):
    """Mean absolute pixel difference. 0.0 == identical."""
    return float(np.abs(rgba[a] - rgba[b]).mean())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("frames_dir")
    ap.add_argument("--csv")
    ap.add_argument("--match-from", type=int, default=None,
                    help="find the frame most similar to this one")
    ap.add_argument("--search", type=int, nargs=2, default=None,
                    metavar=("A", "B"), help="restrict the match search to [A,B]")
    ap.add_argument("--step", type=int, default=1, help="print every Nth row")
    args = ap.parse_args()

    paths = sorted(Path(args.frames_dir).glob("*.png"))
    if not paths:
        sys.exit(f"no PNGs in {args.frames_dir}")

    rows, masks = measure(paths)

    # Frame-to-frame centroid delta exposes discontinuities -- Apple's reset
    # animation snaps the head back and shows up as a spike.
    for i, row in enumerate(rows):
        prev = rows[i - 1] if i else row
        row["dx"] = row["cx"] - prev["cx"]
        row["dy"] = row["cy"] - prev["cy"]
        row["speed"] = (row["dx"] ** 2 + row["dy"] ** 2) ** 0.5

    if args.csv:
        with open(args.csv, "w", newline="") as fh:
            writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        print(f"wrote {args.csv}")

    print(f"{'idx':>5} {'cx':>7} {'cy':>7} {'area':>7} {'speed':>6}")
    for row in rows[:: args.step]:
        print(f"{row['index']:>5} {row['cx']:>7.1f} {row['cy']:>7.1f} "
              f"{row['area']:>7} {row['speed']:>6.2f}")

    areas = [r["area"] for r in rows]
    print(f"\narea      min={min(areas)} max={max(areas)} "
          f"ratio={max(areas)/max(min(areas),1):.2f}")
    fastest = max(rows, key=lambda r: r["speed"])
    print(f"biggest jump at frame {fastest['index']} (speed {fastest['speed']:.2f})")

    if args.match_from is not None:
        a = args.match_from
        lo, hi = args.search if args.search else (a + 30, len(rows) - 1)
        rgba = load_rgba(paths)
        scored = sorted(
            ((pixel_distance(rgba, a, b), similarity(masks, a, b), b)
             for b in range(lo, hi + 1))
        )
        print(f"\nclosest matches to frame {a} within [{lo},{hi}] "
              f"(lower distance = better loop):")
        for dist, iou, b in scored[:10]:
            print(f"  frame {b:>4}  distance {dist:.5f}  IoU {iou:.4f}")


if __name__ == "__main__":
    main()
