#!/usr/bin/env python3
"""Cut the site's photo crops (WebP) from the originals.

    python3 scripts/photos.py          (from web/; needs Pillow)

Only the crops added in December 2026 are listed here; the older files in
src/assets/photos were cut by hand from the same originals. Every picture is the team's
own: the photos in static/proof and static/img, and one frame of the pitch video
(scripts/photo-sources/pitch-frame-stairs.jpg, youtu.be/jG-UGwCI8TQ).

A crop is never wider than the pixels the original has for it, so each one says how
wide it may be shown: about half its pixel width, for sharp 2x screens.
"""
from pathlib import Path
from PIL import Image

WEB = Path(__file__).resolve().parent.parent
OUT = WEB / "src/assets/photos"

# name: (original, (left, top, right, bottom), widths to write)
CROPS = {
    # the story's timeline, 4:3
    "printing-card": ("static/proof/printing.jpg", (0, 430, 1050, 1218), (960, 480)),
    "cad-card": ("static/img/cad.jpg", (330, 0, 997, 500), (640,)),
    "team-card": ("static/proof/team.jpg", (600, 450, 1800, 1350), (960, 480)),
    # the three founders on the stairs, from the pitch video, 4:3
    "founders-stairs": ("scripts/photo-sources/pitch-frame-stairs.jpg", (320, 0, 1280, 720), (960, 640)),
    # candling by hand: the original is a phone screenshot, so the black bars come off
    "candling": ("static/proof/candling.jpg", (0, 128, 647, 1272), (640,)),
    # close-ups of the prototype photo, 4:3
    "detail-panel": ("static/proof/product.jpg", (300, 30, 900, 480), (600, 320)),
    "detail-tray": ("static/proof/product.jpg", (200, 300, 960, 870), (760, 320)),
    "detail-port": ("static/proof/product.jpg", (480, 600, 1000, 990), (520, 320)),
}

for name, (src, box, widths) in CROPS.items():
    im = Image.open(WEB / src).convert("RGB").crop(box)
    for w in widths:
        if w > im.width:
            raise SystemExit(f"{name}: {w}px asked for, the crop is {im.width}px wide")
        h = round(im.height * w / im.width)
        out = OUT / f"{name}-{w}.webp"
        im.resize((w, h), Image.LANCZOS).save(out, "WEBP", quality=80, method=6)
        print(f"{out.relative_to(WEB)}  {w}x{h}  {out.stat().st_size // 1024} kB")
