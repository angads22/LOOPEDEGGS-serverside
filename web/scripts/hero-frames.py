#!/usr/bin/env python3
"""Turn the screenshots from scripts/hero-frames.mjs into the hero's still frames.

    python3 scripts/hero-frames.py <dir-of-screenshots>      (from web/; needs Pillow)

Each screenshot is cropped to the canvas and written as WebP in two sizes: 1092x1100
(the poster's size) and 720x725 for phones. They go to static/seq/hero-<hash>/ (the hash
is of the frames, so a new render gets a new address and old pages keep working), and
src/hero-sequence.json is rewritten to point there. Older renders in static/seq are removed.
"""
import hashlib, json, shutil, sys
from pathlib import Path
from PIL import Image

WEB = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1])
box = json.loads((src / "box.json").read_text())
SIZES = {"large": (1092, 1100, 74), "small": (720, 725, 70)}  # width, height, WebP quality

crop = (round(box["x"]), round(box["y"]), round(box["x"] + box["w"]), round(box["y"] + box["h"]))
tmp = WEB / "static/seq/.new"
shutil.rmtree(tmp, ignore_errors=True)
digest = hashlib.sha256()
total = {}
for name, (w, h, q) in SIZES.items():
    (tmp / name).mkdir(parents=True)
    total[name] = 0
    for i in range(1, box["frames"] + 1):
        im = Image.open(src / f"{i:03d}.png").convert("RGB").crop(crop).resize((w, h), Image.LANCZOS)
        out = tmp / name / f"{i:03d}.webp"
        im.save(out, "WEBP", quality=q, method=6)
        data = out.read_bytes()
        digest.update(data)
        total[name] += len(data)

base = f"hero-{digest.hexdigest()[:10]}"
seq = WEB / "static/seq"
for old in seq.glob("hero-*"):
    shutil.rmtree(old)
tmp.rename(seq / base)
manifest = {"base": f"/seq/{base}", "frames": box["frames"], **{n: {"w": w, "h": h} for n, (w, h, _) in SIZES.items()}}
(WEB / "src/hero-sequence.json").write_text(json.dumps(manifest, indent=2) + "\n")
for name, n in total.items():
    print(f"{name}: {box['frames']} frames, {n / 1e6:.2f} MB, {n // box['frames'] // 1024} kB each")
print("static/seq/" + base, "-> src/hero-sequence.json. Next: npm run build")
