# LifeLoop design system

The rules behind loopedeggs.ca. Give this file to any person or AI tool working on the
site so new work matches what's there. Source of truth for values: `src/index.css`.

## Direction

Swiss and technical, not warm or crafty. White and pale-green surfaces, a near-black
forest "ink" for the hero, eggOS section and footer, hairline grids instead of floating cards,
editorial section numbers, and the real product as the hero. Restraint over decoration:
if an effect doesn't explain the product, leave it out.

## Colour

| Token | Hex | Use |
|---|---|---|
| `background` | #FFFFFF | default page |
| `surface` | #F4F6F3 | alternating sections, quiet panels |
| `foreground` | #0F1A11 | body text on light |
| `muted-foreground` | #566255 | secondary text on light |
| `border` | #E3E7E1 | hairlines on light |
| `primary` | #2F7A28 | brand green: links, numbers, waitlist panel |
| `leaf` | #4E9B3F | logo green |
| `leaf-bright` | #7CC25A | accents on ink only |
| `yolk` | #F4B93E | the call to action, on ink or green |
| `gold` | #8A5806 | yolk-family text on light |
| `ink` | #0A130C | dark sections |
| `ink-2` | #111D13 | panels on ink |
| `on-ink` | #F2F5F1 | text on ink |
| `ink-muted` | #A3B0A0 | secondary text on ink |

Every text pairing is at least 4.5:1. Use the tokens (`bg-surface`, `text-ink-muted`),
never raw hex in components. No purple, no gradients as decoration, no glows except the
faint green studio light under the 3D model.

## Type

- **IBM Plex Sans** (variable) for everything readable. Headings weight 600, tracking
  -0.025em to -0.04em, line-height about 1.0 to 1.05, `text-wrap: balance`.
- **JetBrains Mono** for small technical labels only, through the `eyebrow` utility:
  0.75rem, weight 500, tracking 0.12em, uppercase. Minimum 0.7rem.
- Body 16px, line-height 1.6; lead paragraphs 1.0625rem on phones, 1.125rem from `sm`.
- Section titles: `text-[clamp(2.1rem,4.2vw,3.4rem)]`.

## Layout

- `container-page`: max width 76rem, side padding `clamp(1.25rem, 4.5vw, 2.5rem)`.
- Sections: `py-16 sm:py-24 lg:py-32`, separated by a top hairline (`border-t`).
- Section header (`SectionHeader`): mono index and label ("03 ── How it works"), a title
  and at most one short line. Three arrangements, so a page doesn't repeat one template
  all the way down: `split` (title left, line right on desktop), `stack` (the line under
  the title) and `aside` (a side column beside the content, as in the FAQ). Don't add a
  fourth.
- Grids are divided by 1px hairlines (`gap-px bg-border` on a rounded container), not
  spaced-out shadowed cards. Corners: 0.875rem cards, 10px buttons. No pills.
- Photos are real, with a mono caption ("Fig. 03 · First place, Ontario"), `rounded-xl`
  with a hairline border. Always set width/height and alt text. No stock photos, no
  generated images, and nothing drawn to look like a photo. `static/proof/eggs.jpg` and
  `ducklings.jpg` stay off the site until someone confirms where they came from. The
  candling photo shows another maker's incubator: keep it small.
- One wide photo band per page (`PhotoBand`), between two sections. Edge to edge only
  when the photo stays sharp at 1440px wide (the founders on Home: an 1800px original);
  otherwise it keeps to the content column (the prototype on Product: 1350px).
- A photo appears once on a page.
- Phones first: check 360, 390 and 430px wide, plus a phone held sideways.

## Components

- **Buttons** (`ButtonLink`): 44px minimum height, `rounded-[10px]`, weight 600.
  Variants: `yolk` (the one main action: join the waitlist), `primary` (green, forms),
  `outline` (light) and `outline-ink` (dark). Never more than two side by side.
- **Eyebrow labels**: mono uppercase, used for indexes, captions, statuses and data.
- **eggOS screens** (`sections/Hub.tsx`): real screenshots of eggOS, the incubator's own
  software, at phone size in plain hairline frames on ink. No drawn dashboards, no phone
  bezels, no made-up numbers. They come from a copy running with a simulated incubator, and
  the caption says so. Before using one, check it shows no address, host name or Wi-Fi name.
  (Until December 2026 this was a drawn mock with sample data; the dashboard was called
  "the LifeLoop Hub" until October 17, 2026.)
- **Hatch ruler** (`sections/HowItWorks.tsx`): 21 day blocks drawn the way eggOS draws its
  own ruler: a square pip on candling days (7, 14, 18), hatching from lockdown (day 18),
  hatch day (21) standing tall. Static. The days are the chicken settings in eggOS
  (`eggos/profiles.py`); the FAQ and `llms.txt` repeat them, so change all three together.
- **Labelled figure** (`IncubatorFigure`): one still of the site's own 3D model, opened up,
  with thin leader lines and mono labels that reuse the hero's part names. The caption says
  it is a render. Real photos never carry part labels. `scripts/incubator-figure.mjs` and
  `.py` remake the still when the model changes.
- **Lists** of short points (what an opening costs, what we are looking for) are ruled
  rows, not icon boxes.
- **Icons**: Lucide, 1.75 stroke, `text-primary`, decorative ones `aria-hidden`.

## Motion

The hero's scroll story (the 3D incubator opening, candling, removing the dud,
resealing) is the centrepiece. Everything else stays quiet:

- Lenis smooth wheel scrolling on desktop; phones scroll natively.
- One scroll-linked statement (word by word) in the Solution section.
- Chapter labels in the hero decode like a scanner readout.
- Story's photo tiles develop in behind a scan line on load, then parallax a little on
  scroll; Contact's dot field leans away from the cursor (phones get a still dot pattern).
- A light sweep across yolk buttons on hover; a faint dot grid behind the eggOS screens.
- Nothing else fades, slides or counts up on scroll.

Every effect switches off for `prefers-reduced-motion`. Heavy pieces (three.js, GSAP,
the dot grid) load lazily so the first paint stays fast.

The 3D incubator is a procedural model (`src/components/hero/`): matte green printed
parts with fine layer lines and rounded edges, a clear acrylic dome, and speckled eggs
in a mix of cream and brown shells, each sitting a little differently. One key light
casts soft shadows (the lid onto the tray, the eggs onto the floor). The canvas only
draws while something moves: the idle float under the headline, or for a moment after
a scroll change. `src/assets/hero-poster.webp` is a still of the closed model and must
be re-captured whenever the model's look changes.

The canvas is opaque (a see-through one frosts the dome), so it paints the hero's own
background glow under itself, mapped to the hero box so the glow runs on into the page
with no seam. On phones the camera keeps the whole base and its floor shadow inside the
short canvas, the HUD tags are smaller and sit beside the parts they name, and nothing
uses backdrop blur over the WebGL canvas (that is what made phones stutter).

## Pages

Four short pages instead of one long one (since October 17, 2026). `src/pages/index.ts`
lists them; `scripts/prerender.mjs` renders each into its own HTML file in `public/`,
and `server.js` serves it at the clean URL:

- `/` Home: the hero scroll story, the recognition strip, the founders in one wide photo,
  the pitch video, the proof (the award photo, the news coverage, the patent receipt),
  "Go deeper" links to the other pages, each with a photo, and the waitlist panel.
- `/product`: the incubator's scroll story again (own headline: "Built to stay shut for
  21 days"), then the problem, the solution (one labelled figure), a photo of the
  prototype, how a hatch runs (the hatch ruler), real eggOS screens, FAQ, waitlist.
- `/story`: the timeline and the team, then the waitlist.
- `/contact`: get involved (funding, advice, introductions) and the contact form.

Home and Product open with the full `Hero` scroll story (`Hero` takes a `title`, `lede`
and `pitchHref`). The other pages each get their own eye-catcher, not the incubator:
Story opens with a mosaic of four real photos that develop in behind a scan line and
drift apart as you scroll (`openers/StoryOpener`); Contact opens with the cursor-reactive
dot field and the founders' portraits beside the headline (`openers/ContactOpener`). Section indexes restart at 01 on each page and
figure numbers follow. Old one-page links (`/#story`) are forwarded by `src/main.tsx`
to the section's new page. The navbar lists Product, Story, Team and Contact plus the
waitlist button; the footer carries the section-level links (including eggOS).

## Copy

Short, specific and human. Each section gets a title and at most one short line. No em
dashes. No vague hero lines, fake metrics, fake reviews, emojis or "made with AI" tags.
Don't state a fact, number, price or date the team hasn't published; hatch facts come from
the incubator's own settings (`eggos/profiles.py` in eggOS). Say what LifeLoop does: it candles, turns and
sorts every egg inside a sealed chamber. The dashboard and app are called eggOS: lowercase
e, capital OS, even at the start of a sentence (the mono eyebrow uppercases it, which is
fine). The address stays loopedeggs.ca/hub.

## Don't bring back

Blurred colour blobs, paper grain, tilted polaroids with tape, handwriting fonts and
arrows, wavy dividers, marquees, rotating hero words, magnetic buttons, pill buttons,
a floating pill navbar, and every element fading in on scroll. These were tried and
rejected as looking "vibe coded". The same goes for gradient text, glass panels, floating
drop-shadow cards, hover-scale effects, icon-in-a-box feature grids, rows of big numbers,
drawn dashboards with sample data, and several headings in a row with the same clipped
"X. Y. Z." rhythm ("Set it. Forget it." is the slogan and stays where it is).
