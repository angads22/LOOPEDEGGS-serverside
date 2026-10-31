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
- Section header (`SectionHeader`): mono index and label ("03 ── How it works"), title
  left, optional lede right on desktop.
- Grids are divided by 1px hairlines (`gap-px bg-border` on a rounded container), not
  spaced-out shadowed cards. Corners: 0.875rem cards, 10px buttons. No pills.
- Photos are real, with a mono caption ("Fig. 03 · First place, Ontario"), `rounded-xl`
  with a hairline border. Always set width/height and alt text.
- Phones first: check 360, 390 and 430px wide, plus a phone held sideways.

## Components

- **Buttons** (`ButtonLink`): 44px minimum height, `rounded-[10px]`, weight 600.
  Variants: `yolk` (the one main action: join the waitlist), `primary` (green, forms),
  `outline` (light) and `outline-ink` (dark). Never more than two side by side.
- **Eyebrow labels**: mono uppercase, used for indexes, captions, statuses and data.
- **eggOS mockup** (the dashboard, called "the LifeLoop Hub" until October 17, 2026): always
  labelled "Sample data", never shows performance claims.
- **Icons**: Lucide, 1.75 stroke, `text-primary`, decorative ones `aria-hidden`.

## Motion

The hero's scroll story (the 3D incubator opening, candling, removing the dud,
resealing) is the centrepiece. Everything else stays quiet:

- Lenis smooth wheel scrolling on desktop; phones scroll natively.
- One scroll-linked statement (word by word) in the Solution section.
- One explanatory scrub: the day marker on the 21-day cycle card.
- Chapter labels in the hero decode like a scanner readout.
- Story's photo tiles develop in behind a scan line on load, then parallax a little on
  scroll; Contact's dot field leans away from the cursor (phones get a still dot pattern).
- A light sweep across yolk buttons on hover; a faint dot grid behind the eggOS mock.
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

- `/` Home: the hero scroll story, the recognition strip, the pitch video, the proof
  photos, "Go deeper" links to the other pages, and the waitlist panel.
- `/product`: the incubator's scroll story again (own headline: "Built to stay shut for
  21 days"), then the problem, the solution, how it works, the eggOS preview, FAQ, waitlist.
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

Short, specific and human. No em dashes. No vague hero lines, fake metrics, fake
reviews, emojis or "made with AI" tags. Say what LifeLoop does: it candles, turns and
sorts every egg inside a sealed chamber. The dashboard and app are called eggOS: lowercase
e, capital OS, even at the start of a sentence (the mono eyebrow uppercases it, which is
fine). The address stays loopedeggs.ca/hub.

## Don't bring back

Blurred colour blobs, paper grain, tilted polaroids with tape, handwriting fonts and
arrows, wavy dividers, marquees, rotating hero words, magnetic buttons, pill buttons,
a floating pill navbar, and every element fading in on scroll. These were tried and
rejected as looking "vibe coded".
