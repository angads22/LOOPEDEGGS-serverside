import type { CSSProperties } from "react"

import figure1040 from "@/assets/figure/incubator-open-1040.webp"
import figure640 from "@/assets/figure/incubator-open-640.webp"
import { cn } from "@/lib/utils"

// The parts, by the names the hero's scroll story gives them (hero/IncubatorModel.tsx and
// the chapters in sections/Hero.tsx). x and y are where the part sits in the still, in
// percent of its width and height; `side` is where its label goes on wide screens.
// The still is the site's own 3D model in the hero's static opened-up pose, cropped 4:5.
// If the model's look changes, capture it again (as for the poster, scripts/hero-poster.mjs,
// with reduced motion on and the page's text hidden) and check these points against it.
const parts = [
  { n: "01", label: "Control panel", x: 58, y: 15.5, side: "right" },
  { n: "02", label: "Camera · computer vision", x: 50, y: 22.4, side: "left" },
  { n: "03", label: "Clear dome · sealed", x: 81, y: 40, side: "right" },
  { n: "04", label: "Egg tray · auto-turning", x: 76, y: 61.5, side: "right" },
  { n: "05", label: "Automated dud removal", x: 33, y: 79, side: "left" },
] as const

// Wide screens: a 16:9 plate with the 4:5 still in the middle of it, so the still takes up
// the middle 45% of the width and the labels stand in the margins either side.
const STILL_SHARE = (4 / 5) / (16 / 9)
const wideX = (x: number) => 50 + (x - 50) * STILL_SHARE
// where a leader line ends: next to the label (wide), or next to the number at the plate's edge (phones)
const WIDE_END = { left: 27.5, right: 72.5 }
const NARROW_END = { left: 9.5, right: 90.5 }

function Leaders({ wide }: { wide: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={cn("pointer-events-none absolute inset-0 h-full w-full text-on-ink/55", wide ? "hidden lg:block" : "lg:hidden")}
    >
      {parts.map((p) => (
        <line
          key={p.n}
          x1={wide ? wideX(p.x) : p.x}
          x2={(wide ? WIDE_END : NARROW_END)[p.side]}
          y1={p.y}
          y2={p.y}
          stroke="currentColor"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  )
}

/** One labelled figure of the incubator: the opened-up 3D model with thin leader lines
 *  and mono labels. Phones get numbers on the figure and the names in a list under it. */
export function IncubatorFigure({ fig }: { fig: string }) {
  return (
    <figure className="overflow-hidden rounded-xl border bg-ink text-on-ink print:break-inside-avoid">
      <div className="relative aspect-[4/5] lg:aspect-[16/9]">
        <img
          src={figure1040}
          srcSet={`${figure640} 640w, ${figure1040} 1040w`}
          sizes="(min-width: 1280px) 547px, (min-width: 1024px) 42vw, 100vw"
          width={1040}
          height={1300}
          loading="lazy"
          decoding="async"
          alt="The LifeLoop incubator opened up: the lid with its control panel lifted off, the clear dome under it, and eight eggs on the tray in the green base, with a small bin on the front"
          // the mask lets the last few percent of each edge fade into the plate: the picture's
          // own ink comes out of the WebP one shade off the page's, which would show as a line
          className="absolute inset-y-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2 [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,black_9%,black_91%,transparent),linear-gradient(to_bottom,transparent,black_5%,black_95%,transparent)]"
        />
        <Leaders wide />
        <Leaders wide={false} />
        {parts.map((p) => (
          <div key={p.n} style={{ "--x": `${p.x}%`, "--wx": `${wideX(p.x)}%`, top: `${p.y}%` } as CSSProperties} className="absolute inset-x-0 h-0">
            {/* the point on the part */}
            <span aria-hidden="true" className="absolute left-(--x) size-[5px] -translate-1/2 rounded-full bg-leaf-bright lg:left-(--wx)" />
            {/* phones: the part's number, at the edge of the plate */}
            <span aria-hidden="true" className={cn("eyebrow absolute -translate-y-1/2 text-leaf-bright lg:hidden", p.side === "left" ? "left-2.5" : "right-2.5")}>
              {p.n}
            </span>
            {/* wide screens: the name itself */}
            <p className={cn("eyebrow absolute hidden -translate-y-1/2 whitespace-nowrap lg:block", p.side === "left" ? "right-[73.75%] text-right" : "left-[73.75%]")}>
              <span className="text-leaf-bright">{p.n}</span> {p.label}
            </p>
          </div>
        ))}
      </div>
      <ol className="eyebrow grid border-t border-white/10 px-5 py-1 sm:grid-cols-2 sm:gap-x-8 lg:hidden">
        {parts.map((p) => (
          <li key={p.n} className="flex gap-3 border-b border-white/10 py-2.5 last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0">
            <span className="text-leaf-bright">{p.n}</span>
            {p.label}
          </li>
        ))}
      </ol>
      <figcaption className="eyebrow flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-white/10 px-5 py-3 text-ink-muted">
        <span>{fig} · LifeLoop, opened up</span>
        <span>A render of our 3D model, not a photo</span>
      </figcaption>
    </figure>
  )
}
