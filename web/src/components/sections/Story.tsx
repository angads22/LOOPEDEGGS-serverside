import type { ReactNode } from "react"
import { Timeline, type TimelineEntry } from "@/components/ui/timeline"
import { SectionHeader } from "@/components/SectionHeader"
import { photos } from "@/lib/photos"

function Entry({ children, photo }: { children: ReactNode; photo?: { src: string; w: number; h: number; alt: string; caption: string; position?: string } }) {
  return (
    <div className="grid gap-6 sm:grid-cols-[1fr_12rem] sm:items-start">
      <p className="max-w-xl text-[1.0625rem] text-muted-foreground sm:text-lg [&_strong]:font-semibold [&_strong]:text-foreground">{children}</p>
      {photo && (
        <figure>
          <img src={photo.src} width={photo.w} height={photo.h} alt={photo.alt} loading="lazy" decoding="async" style={{ objectPosition: photo.position }} className="aspect-[4/3] w-full rounded-lg border object-cover" />
          <figcaption className="eyebrow mt-2 text-[0.7rem] text-muted-foreground">{photo.caption}</figcaption>
        </figure>
      )}
    </div>
  )
}

const data: TimelineEntry[] = [
  {
    eyebrow: "The beginning",
    title: "A real problem at a real farm",
    content: (
      <Entry photo={{ src: photos.farm640, w: 480, h: 640, alt: "Our community partner at Open Spaces Farms with one of their turkeys", caption: "Open Spaces Farms", position: "50% 18%" }}>
        We visited <strong>Open Spaces Farms</strong> in Ontario to find real agricultural problems for the AgRobotics
        competition. The candling problem stood out at once: the farm knew of no solution at a non-factory scale.
      </Entry>
    ),
  },
  {
    eyebrow: "The prototype",
    title: "LifeLoop is born",
    content: (
      <Entry photo={{ src: photos.printing640, w: 480, h: 640, alt: "3D printing a LifeLoop part", caption: "Printed in-house" }}>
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
      <Entry>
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
      <Entry>
        LifeLoop won <strong>first place across Ontario</strong>, confirming what we'd started to sense: this had real
        startup potential.
      </Entry>
    ),
  },
  {
    eyebrow: "Now",
    title: "Building V3, taking it to market",
    content: (
      <Entry photo={{ src: photos.cad1200, w: 1100, h: 500, alt: "CAD model of the LifeLoop chamber", caption: "Designing in CAD" }}>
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
