import type { ReactNode } from "react"
import { Timeline, type TimelineEntry } from "@/components/ui/timeline"
import { SectionHeader } from "@/components/SectionHeader"
import { photos, srcSets } from "@/lib/photos"
import { cn } from "@/lib/utils"

type Shot = { src: string; srcSet?: string; w: number; h: number; alt: string; caption: string; position?: string }

/** One step of the story: a short paragraph, then its photo (or two side by side) at the
 *  paragraph's width. 36rem is as wide as the smallest crop (960px) stays sharp on a 2x screen. */
function Entry({ children, shots = [] }: { children: ReactNode; shots?: Shot[] }) {
  const pair = shots.length > 1
  return (
    <div>
      <p className="max-w-xl text-[1.0625rem] text-muted-foreground sm:text-lg [&_strong]:font-semibold [&_strong]:text-foreground">{children}</p>
      {shots.length > 0 && (
        <div className={cn("mt-6 grid max-w-xl gap-3 sm:gap-4", pair && "grid-cols-2")}>
          {shots.map((p) => (
            <figure key={p.caption}>
              <img
                src={p.src}
                srcSet={p.srcSet}
                sizes={pair ? "(min-width: 640px) 280px, 40vw" : "(min-width: 640px) 576px, 80vw"}
                width={p.w}
                height={p.h}
                alt={p.alt}
                loading="lazy"
                decoding="async"
                style={{ objectPosition: p.position }}
                className="aspect-[4/3] w-full rounded-lg border object-cover"
              />
              <figcaption className="eyebrow mt-2 text-[0.7rem] text-muted-foreground">{p.caption}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  )
}

// Every photo on this page shows once: the opener has the finals, the team section has the
// founders on the stairs, and these six run in the order things happened.
const data: TimelineEntry[] = [
  {
    eyebrow: "The beginning",
    title: "A real problem at a real farm",
    content: (
      <Entry shots={[{ src: photos.farmCard960, srcSet: srcSets.farmCard, w: 960, h: 720, alt: "Our community partner at Open Spaces Farms with two of the farm's turkeys", caption: "Fig. 02 · Open Spaces Farms" }]}>
        We visited <strong>Open Spaces Farms</strong> in Ontario to find real agricultural problems for the AgRobotics
        competition. The candling problem stood out at once: the farm knew of no solution at a non-factory scale.
      </Entry>
    ),
  },
  {
    eyebrow: "The prototype",
    title: "LifeLoop is born",
    content: (
      <Entry
        shots={[
          { src: photos.cadCard640, w: 640, h: 480, alt: "The LifeLoop chamber as a CAD model on a screen", caption: "Fig. 03 · Designed in CAD" },
          { src: photos.printingCard960, srcSet: srcSets.printingCard, w: 960, h: 720, alt: "A round LifeLoop part on the bed of a 3D printer", caption: "Fig. 04 · Printed in-house" },
        ]}
      >
        We built the first LifeLoop prototype: a fully automated incubator that runs every process internally,
        computer-vision candling, automated dud removal, and zero chamber exposure.
      </Entry>
    ),
  },
  {
    eyebrow: "Provincial finalist",
    title: "One of six teams selected",
    content: (
      <Entry>
        LifeLoop was named a provincial finalist, one of just <strong>six teams</strong> across Ontario chosen to present
        at the <strong>Western Fair District Agricultural Showcase</strong>.
      </Entry>
    ),
  },
  {
    eyebrow: "The showcase",
    title: "Real farmers. Real demand.",
    content: (
      <Entry shots={[{ src: photos.showcaseCard960, srcSet: srcSets.showcaseCard, w: 960, h: 720, alt: "Presenting LifeLoop at our table at the Western Fair District Agricultural Showcase", caption: "Fig. 05 · Western Fair showcase" }]}>
        Presenting to real farmers and AgTech CEOs made the demand clear. Several industry leaders, judges included,
        urged us to take LifeLoop past the competition.
      </Entry>
    ),
  },
  {
    eyebrow: "March · Provincial finals",
    title: "First place, Ontario",
    highlight: true,
    content: (
      <Entry shots={[{ src: photos.teamCard960, srcSet: srcSets.teamCard, w: 960, h: 720, alt: "The three founders outside Milton District High School with the first-place plaque and the prize cheque", caption: "Fig. 06 · Home with the plaque" }]}>
        LifeLoop won <strong>first place across Ontario</strong>, confirming what we'd started to sense: this had real
        startup potential.
      </Entry>
    ),
  },
  {
    eyebrow: "Now",
    title: "Building V3, taking it to market",
    content: (
      <Entry shots={[{ src: photos.product1200, srcSet: srcSets.product, w: 1200, h: 960, alt: "The LifeLoop prototype: green incubator chamber with clear dome and onboard control panel", caption: "Fig. 07 · The current prototype" }]}>
        After validating the market with farmers, investors, and competitor research, we're building{" "}
        <strong>LifeLoop V3</strong>, a market-ready product, and seeking funding, guidance, and industry connections.
      </Entry>
    ),
  },
]

export function Story() {
  return (
    <section id="story" className="border-t bg-surface pt-16 pb-12 sm:pt-24 sm:pb-16 lg:pt-32">
      <div className="container-page">
        <SectionHeader index="01" label="The timeline" title="From farm problem to provincial champion" />
        <Timeline data={data} />
      </div>
    </section>
  )
}
