#!/usr/bin/env bash
# Turn AI-generated hero clips into a scroll-scrubbed frame sequence (the "$8k scroll
# animation" technique; replaces the ezgif.com step). See HERO-SEQUENCE.md.
#
# Usage:  scripts/make-hero-sequence.sh clip1.mp4 [clip2.mp4 ...]   (clips in story order)
#   Each clip becomes $FRAMES_PER_CLIP frames (default 30) in two sizes: desktop 1280px
#   and mobile 720px wide, WebP. Writes ../public/seq/hero-<stamp>/ plus src/hero-sequence.json.
#   Then run `npm run build`. To go back to the 3D hero, reset src/hero-sequence.json frames to 0.
set -euo pipefail
FPC="${FRAMES_PER_CLIP:-30}"
Q="${QUALITY:-70}"
[ $# -ge 1 ] || { echo "usage: $0 clip1.mp4 [clip2.mp4 ...]" >&2; exit 1; }
clips=()
for c in "$@"; do
  [ -f "$c" ] || { echo "not found: $c" >&2; exit 1; }
  clips+=("$(realpath "$c")")
done
cd "$(dirname "$0")/.."

STAMP=$(date +%Y%m%d%H%M%S)
BASE="/seq/hero-$STAMP"
OUT="../public$BASE"
mkdir -p "$OUT/d" "$OUT/m"

n=0
starts=()
for clip in "${clips[@]}"; do
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$clip")
  fps=$(python3 -c "print(${FPC} / float('${dur}'))")
  starts+=("$n")
  for size in "d:1280" "m:720"; do
    ffmpeg -v error -i "$clip" -vf "fps=${fps},scale=${size#*:}:-2:flags=lanczos" -frames:v "$FPC" \
      -c:v libwebp -quality "$Q" -start_number $((n + 1)) "$OUT/${size%%:*}/%04d.webp"
  done
  n=$(find "$OUT/d" -name '*.webp' | wc -l)
done

python3 - "$OUT" "$BASE" "$n" "${starts[@]}" <<'PY'
import json, sys
from PIL import Image
out, base, n, *starts = sys.argv[1:]
d = Image.open(f"{out}/d/0001.webp").size
m = Image.open(f"{out}/m/0001.webp").size
json.dump({"base": base, "frames": int(n), "clipStarts": [int(s) for s in starts],
           "desktop": {"w": d[0], "h": d[1]}, "mobile": {"w": m[0], "h": m[1]}},
          open("src/hero-sequence.json", "w"), indent=2)
print(f"{n} frames from {len(starts)} clip(s) -> {out}  (desktop {d[0]}x{d[1]}, mobile {m[0]}x{m[1]})")
PY
du -sh "$OUT/d" "$OUT/m"
echo "Next: npm run build"
