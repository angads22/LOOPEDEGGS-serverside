# The hero's still frames

The hero's scroll story is a live 3D model. Some devices can't run it: they have no usable
GPU, or they draw it too slowly. Those get the same story as 97 still frames of the model,
drawn on a plain canvas as the page scrolls. Nothing in them is generated or filmed: they
are renders of the site's own model, made by the two scripts below.

## Who gets what

| Visitor | The hero shows |
|---|---|
| A capable device | The live 3D model |
| No GPU, or WebGL switched off | The still frames |
| A device that drew the model below about 25 frames a second | The still frames, from then on (remembered for 30 days) |
| A device where the model drew nothing in its first 12 seconds, or failed | The still frames |
| Chrome reports 2 GB of memory or less | The still frames |
| A slow or metered connection | The poster only: the frames are 1 to 2 MB |
| Reduced motion | One still of the opened-up view (the model, or its frame) |

The decisions are in `src/components/sections/Hero.tsx` and `src/components/hero/env.ts`;
the frame rate is measured in `RenderWhileMoving` (`hero/IncubatorCanvas.tsx`) and the
frames are drawn by `hero/SequenceCanvas.tsx`. The part labels of the live model are not
in the frames; the chapter text beside the model tells the story either way.

To see the frames on a capable device, run this in the browser console and reload:

```js
localStorage.setItem("lifeloop-weak-device", JSON.stringify({ weak: true, at: Date.now() }))
```

`localStorage.removeItem("lifeloop-weak-device")` brings the live model back.

## How much smoother

`scripts/hero-smoothness.mjs` scrolls the whole story at a steady pace on a phone-sized
screen and times the frames the browser draws, with Chrome's CPU slowed down:

```bash
node scripts/hero-smoothness.mjs <dir-with-playwright-core> http://127.0.0.1:8094/ 1 4 6
```

On the Pi that serves the site (December 2026), the still frames held 60 frames a second
at every setting and were on screen 1 to 2 seconds after the first tap. The live model
averaged about 30 a second at full speed with stutters, 20 with the CPU slowed 4x and 15
at 6x, appeared after 4 to 5 seconds, and handed over to the frames during each run. The
Pi's GPU is weak, so its live numbers say little about a good phone; the frames' numbers
are what a weak device gets.

## Rendering the frames again

Do this whenever the 3D model, its materials, its lighting or the camera's path changes,
and re-capture the poster too (`scripts/hero-poster.mjs`): the first frame and the poster
are the same picture.

```bash
npm run build                       # then serve the build, as for the poster
node scripts/hero-frames.mjs <dir-with-playwright-core> http://127.0.0.1:8094/ /tmp/hero-frames
python3 scripts/hero-frames.py /tmp/hero-frames
npm run build
```

The first script needs a GPU (headless Chromium on the Pi has one). It pins the model at
97 evenly spaced points of the story and photographs the canvas at the poster's size. The
second crops and encodes the photographs into `static/seq/hero-<hash>/large` (1092x1100,
about 1.9 MB in all) and `small` (720x725, about 1.1 MB, for phones), removes the previous
render and rewrites `src/hero-sequence.json`. Commit the new folder and the JSON.

Each frame is drawn with the poster's own CSS (`.hero-poster` in `src/index.css`), which
mirrors the live camera's framing, so the frames sit where the model would on every
screen. On phones the live camera also backs off as the incubator opens up; the frame
player sets `--hero-back` to match (`phoneBack` in `hero/timeline.ts`).

## Turning the frames off

Set `"frames": 0` in `src/hero-sequence.json` and build. Weak devices then keep the poster.
