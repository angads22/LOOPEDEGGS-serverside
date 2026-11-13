"""Downscale the captured poster PNG to the hero's 1092x1100 and save as WebP.
usage: python3 -I scripts/hero-poster-webp.py <in.png> <out.webp>
"""
import sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB")
im = im.resize((1092, 1100), Image.LANCZOS)
im.save(dst, "WEBP", quality=84, method=6)
print(dst, im.size)
