# Hero frame sequence (the "scroll video" technique)

The hero can play a scroll-scrubbed image sequence instead of the live 3D model, the
way Apple's product pages do. You make a few still keyframes of the incubator, have an
AI video model animate between them, turn the clips into numbered frames, and the site
draws the right frame for the scroll position.

The code is already in place. Until clips are added, `src/hero-sequence.json` has
`"frames": 0` and the site keeps showing the 3D model.

## How it maps to the page

The hero story has four chapters, and each clip plays during one of them, holding its
last frame in between:

| Clip | From → to | Plays during |
|---|---|---|
| 1 | K1 closed → K2 exploded | 01 Sealed chamber |
| 2 | K2 exploded → K3 candling | 02 Computer vision candling |
| 3 | K3 candling → K4 dud lifted out | 03 Automated dud removal |
| 4 | K4 dud lifted out → K5 resealed | 04 Set it. Forget it. |

## 1. Keyframes (Nano Banana Pro)

Use Gemini's image model (Nano Banana Pro) in the Gemini app, AI Studio or Google
Flow. Attach `public/proof/product.jpg` as the reference for K1. For K2 to K5, attach
the previous keyframe and ask for an edit, so camera, light and background stay
identical. Generate at 16:9.

Paste this base block at the start of every prompt:

> Studio product photograph of the egg incubator in the reference image: a round
> countertop incubator with a matte green cylindrical base, a small two-slot green
> drawer on the front, a clear polycarbonate dome, a white grid egg tray with dark
> spokes inside, and a green lid carrying a navy blue control panel with a small LCD
> and a round yellow cap. Keep its exact shape, proportions, colours and parts.
> Camera: three-quarter view from slightly above, 50mm lens, product centred and
> filling the middle half of a 16:9 frame. Background: seamless near-black green
> studio sweep (#0A130C), soft overhead light, faint green rim light from behind,
> soft contact shadow. Premium, minimal product photography in the style of Apple
> and Linear. No text, no logos, no labels, no people, no hands, no cables, no props.

Then add one of these:

- **K1 closed:** The incubator closed and assembled, with eight white and brown eggs
  resting on the tray inside the dome.
- **K2 exploded:** Edit this image. Keep the exact camera angle, framing, lighting and
  background. Only change: exploded view. The green lid floats straight up about one
  lid-height above the dome, and the clear dome floats halfway between, all parts on
  the same vertical axis. The eight eggs stay on the tray.
- **K3 candling:** Edit this image. Keep everything identical. Only change: a narrow
  cone of soft green light shines down from a small camera on the underside of the
  floating lid onto the front-left egg, which glows warm amber from inside with faint
  visible veins.
- **K4 dud removed:** Edit this image. Keep everything identical. Only change: the
  green light is gone, and the front-right egg, pale and without any glow, has risen
  straight up out of the tray to just below the dome.
- **K5 resealed:** Edit K1. Keep everything identical. Only change: the front-right
  egg is gone, leaving one empty spot on the tray.

Reject any keyframe where the product changed shape, the camera moved, or text crept in.

## 2. Clips (Google Flow, Veo 3.1)

In Flow, choose **Frames to video**, put the "from" keyframe first and the "to"
keyframe last, 16:9, 8 seconds, and use this prompt (edit the middle sentence per clip):

> Locked-off camera, no camera movement, no cuts, no new objects. Slow, precise,
> mechanical motion: [the lid and dome lift straight up into an exploded view].
> Lighting and background stay constant. Product commercial, smooth and calm.

Middle sentences: clip 2 "a soft green light switches on and one egg begins to glow
amber"; clip 3 "the green light fades, then the pale front-right egg rises straight up
out of the tray"; clip 4 "the egg disappears upward out of frame, then the dome and lid
lower back down and seal".

Download each clip as MP4 (1080p if offered).

## 3. Frames and build

From `/opt/lifeloop/web`:

```bash
scripts/make-hero-sequence.sh ~/clips/clip1.mp4 ~/clips/clip2.mp4 ~/clips/clip3.mp4 ~/clips/clip4.mp4
npm run build
```

This takes 30 frames per clip (`FRAMES_PER_CLIP=40` for smoother, `QUALITY=60` for
lighter files), writes 1280px desktop and 720px phone WebP frames to
`../public/seq/hero-<timestamp>/`, and updates `src/hero-sequence.json`. Expect roughly
4 to 6 MB of frames on desktop and 2 MB on phones. They load in the background after the
first frame, so the page doesn't wait for them.

Check it on a phone as well as a laptop. The canvas fades the clip's edges into the
page, and on phones it zooms in on the centre of the frame, so keep the product centred.

## Going back to the 3D model

Set `"frames": 0` in `src/hero-sequence.json`, run `npm run build`, and delete the old
`../public/seq/hero-*` folder.
