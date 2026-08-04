#!/usr/bin/env bash
#
# End-to-end pipeline: Memoji .mov -> memoji/frames/*.webp + manifest.json
#
# Run it in two passes. The first extracts and measures, and prints the frame
# range that holds one full head rotation. The second builds the frames from
# that range. The range is a judgement call, so the script never guesses it.
#
#   tools/build.sh ../bronnen/EmojiMovie.mov                     # pass 1: inspect
#   tools/build.sh ../bronnen/EmojiMovie.mov --range 95 376      # pass 2: build
#
# See README.md for what to do when the numbers look wrong.

set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
memoji_dir="$(dirname "$here")"
repo_dir="$(dirname "$memoji_dir")"

work="$repo_dir/bronnen/.work"
raw="$work/raw"
out="$memoji_dir/frames"
cache="$work/measurements.json"

count=120
quality=78
lo=""
hi=""

if [[ $# -lt 1 ]]; then
  sed -n '2,14p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  exit 1
fi

video="$1"; shift
while [[ $# -gt 0 ]]; do
  case "$1" in
    --range)   lo="$2"; hi="$3"; shift 3 ;;
    --count)   count="$2"; shift 2 ;;
    --quality) quality="$2"; shift 2 ;;
    *) echo "unknown option: $1" >&2; exit 1 ;;
  esac
done

[[ -f "$video" ]] || { echo "no such video: $video" >&2; exit 1; }
command -v cwebp >/dev/null || { echo "cwebp missing: brew install webp" >&2; exit 1; }

# --- 1. extractor -----------------------------------------------------------
# FFmpeg cannot read Apple's HEVC-with-alpha, so this is a small AVFoundation
# tool instead. Rebuilt only when the source changes.
if [[ ! -x "$here/extract" || "$here/extract.swift" -nt "$here/extract" ]]; then
  echo "==> compiling extract.swift"
  swiftc -O "$here/extract.swift" -o "$here/extract"
fi

# --- 2. frames --------------------------------------------------------------
# Extraction is slow and deterministic, so a populated raw/ is reused. Delete
# bronnen/.work/ to force a clean run with a new recording.
if [[ -d "$raw" && -n "$(ls -A "$raw" 2>/dev/null)" ]]; then
  echo "==> reusing $(ls "$raw" | wc -l | tr -d ' ') extracted frames (rm -rf $work to redo)"
else
  echo "==> extracting frames"
  mkdir -p "$raw"
  "$here/extract" "$video" "$raw" 1
fi

# --- 3. inspect or build ----------------------------------------------------
if [[ -z "$lo" ]]; then
  echo
  echo "==> measuring the head's path"
  python3 "$here/analyse.py" "$raw" --csv "$work/trajectory.csv" --step 20

  echo
  echo "==> ranking the complete revolutions in the take"
  python3 "$here/find_laps.py" "$raw" --cache "$cache"

  cat <<'EOF'

------------------------------------------------------------------
Pass 1 done. Re-run with the --range printed above.

The top-ranked range is normally the right answer: it is the lap
whose first and last frame look most alike, which is exactly what a
clean loop means. Only override it if that lap has some other flaw
the numbers cannot see -- eyes off camera, a stray blink, a hand in
shot -- in which case take the next "clean" row instead.

Apple's reset animation at the end of the take never wins, because
it does not close a circle. It shows up in the trajectory table as a
smooth swell then shrink in "area" over the last ~40 frames.

Contact sheet, if you want to look rather than read numbers:
  magick montage bronnen/.work/raw/frame-00[0-9]*0.png -tile 6x \
    -geometry 200x150+3+3 -background '#303030' -alpha remove sheet.png
------------------------------------------------------------------
EOF
  exit 0
fi

echo
echo "==> building frames from $lo-$hi (count=$count quality=$quality)"
python3 "$here/build_frames.py" "$raw" "$out" \
  --range "$lo" "$hi" --count "$count" --quality "$quality" --cache "$cache"

echo
echo "==> done. Preview it:"
echo "     python3 -m http.server 8000 --directory $repo_dir"
echo "     open http://localhost:8000/memoji/"
