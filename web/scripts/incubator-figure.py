"""Turn the capture from scripts/incubator-figure.mjs into the labelled figure's picture:
a 4:5 crop around the opened-up incubator, with the hero's floor glow eased out towards
the edges so the picture sits on the figure's ink plate with no visible edge.
Needs Pillow and numpy.
usage: python3 -I scripts/incubator-figure.py <capture.png> <out-dir>
"""
import sys

import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
shot = Image.open(src).convert("RGB")
if shot.size != (3522, 2200):
    sys.exit("expected the 1761x1100 viewport at 2x (3522x2200), got %dx%d" % shot.size)
canvas = shot.crop((1338, 0, 3522, 2200))        # the hero canvas: the right 62% of the viewport
W, H = canvas.size
x0, w, y0, h = int(0.165 * W), 1463, 262, 1829   # 4:5 around the model
a = np.asarray(canvas.crop((x0, y0, x0 + w, y0 + h))).astype(np.float32)
ink = np.array([10, 19, 12], dtype=np.float32)   # the page's ink, #0A130C


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


xs = np.linspace(-1, 1, w)[None, :]
ys = np.linspace(-1, 1, h)[:, None]
# 1 in the middle of the picture, falling away as an oval to 0 where it touches the edges
# (a fade along each edge instead left the glow looking like a soft box around the model)
keep = smooth((1 - np.sqrt(xs * xs + (ys - 0.04) ** 2)) / 0.6)
d = a - ink
# the background glow: a little lighter than ink, never darker, never as bright as the model
glow = np.clip((18 - d.max(axis=2)) / 6, 0, 1) * (d.min(axis=2) >= -1.5)
res = a - d * ((1 - keep) * glow)[:, :, None]
img = Image.fromarray(np.clip(res + 0.5, 0, 255).astype(np.uint8))
for width in (1040, 640):
    r = img.resize((width, width * 5 // 4), Image.LANCZOS)
    r.save("%s/incubator-open-%d.webp" % (out, width), "WEBP", quality=88, method=6)
    print("incubator-open-%d.webp" % width, r.size)
