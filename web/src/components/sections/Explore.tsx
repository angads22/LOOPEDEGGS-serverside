import { ArrowRight } from "lucide-react"

import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { photos, srcSets } from "@/lib/photos"

// One entry per page; the titles match each page's own heading. Each has one real photo
// (the product's is a close-up, since the whole prototype is the page's first photo).
const destinations = [
  {
    href: "/product",
    eyebrow: "The product",
    title: "Built to stay shut for 21 days",
    text: "The problem, the solution, how it works, and eggOS.",
    photo: { src: photos.detailTray760, srcSet: srcSets.detailTray, w: 760, h: 570, alt: "The prototype's egg tray, seen through its clear dome" },
  },
  {
    href: "/story",
    eyebrow: "Our story",
    title: "From a farm visit to first in Ontario",
    text: "The timeline, and the three of us building it.",
    photo: { src: photos.farmCard960, srcSet: srcSets.farmCard, w: 960, h: 720, alt: "Our community partner at Open Spaces Farms with two of the farm's turkeys" },
  },
  {
    href: "/contact",
    eyebrow: "Get involved",
    title: "Help bring V3 to market",
    text: "Funding, advice, introductions, and a direct line to the team.",
    photo: { src: photos.showcaseCard960, srcSet: srcSets.showcaseCard, w: 960, h: 720, alt: "Presenting LifeLoop at the Western Fair District Agricultural Showcase" },
  },
]

/** Where the rest of the site lives: one short page per topic, each behind a photo. */
export function Explore() {
  return (
    <section id="explore" className="border-t py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="04" label="Explore" title="Go deeper" />
        <Reveal className="mt-10 grid gap-x-8 gap-y-12 sm:mt-14 md:grid-cols-3">
          {destinations.map((d) => (
            <a key={d.href} href={d.href} className="group grid content-start">
              <img
                src={d.photo.src}
                srcSet={d.photo.srcSet}
                sizes="(min-width: 1280px) 384px, (min-width: 768px) 30vw, 100vw"
                width={d.photo.w}
                height={d.photo.h}
                loading="lazy"
                decoding="async"
                alt={d.photo.alt}
                className="aspect-[4/3] w-full rounded-xl border object-cover"
              />
              <p className="eyebrow mt-5 text-primary">{d.eyebrow}</p>
              <h3 className="mt-3 flex items-start justify-between gap-4 text-xl transition-colors duration-200 group-hover:text-primary">
                {d.title}
                <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-primary transition-transform duration-200 group-hover:translate-x-1" strokeWidth={1.75} aria-hidden="true" />
              </h3>
              <p className="mt-2 text-muted-foreground">{d.text}</p>
            </a>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
