import { ArrowRight } from "lucide-react"

import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { cn } from "@/lib/utils"

// One entry per page; the titles match each page's own heading
const destinations = [
  { href: "/product", eyebrow: "The product", title: "Built to stay shut for 21 days", text: "The problem, the solution, how it works, and eggOS." },
  { href: "/story", eyebrow: "Our story", title: "From a farm visit to first in Ontario", text: "The timeline, and the three of us building it." },
  { href: "/contact", eyebrow: "Get involved", title: "Help bring V3 to market", text: "Funding, advice, introductions, and a direct line to the team." },
]

/** Where the rest of the site lives: one short page per topic. */
export function Explore() {
  return (
    <section id="explore" className="border-t py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="03" label="Explore" title="Go deeper" />
        <Reveal className="mt-10 grid border-t sm:mt-14 md:grid-cols-3">
          {destinations.map((d, i) => (
            <a
              key={d.href}
              href={d.href}
              className={cn("group grid content-start border-b py-7 md:border-b-0 md:pr-8", i > 0 && "md:border-l md:pl-8")}
            >
              <p className="eyebrow text-primary">{d.eyebrow}</p>
              <h3 className="mt-4 flex items-start justify-between gap-4 text-xl transition-colors duration-200 group-hover:text-primary">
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
