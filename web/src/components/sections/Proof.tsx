import { ArrowUpRight } from "lucide-react"
import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { photos, srcSets } from "@/lib/photos"

// Coverage by others: outside confirmation for visitors, and for search engines (the same
// articles are listed as the Organization's subjectOf in index.html)
const press = [
  {
    outlet: "Halton District School Board",
    date: "April 15, 2026",
    title: "HDSB schools win top honours at inaugural AgRobotics Student Challenge",
    href: "https://www.hdsb.ca/news-spotlight-on-schools/posts/hdsb-schools-win-top-honours-at-inaugural-agrobotics-student-challenge/",
  },
  {
    outlet: "Rural Voice",
    date: "April 13, 2026",
    title: "The next generation of farmers?",
    href: "https://www.ruralvoice.ca/the-next-generation-of-farmers",
  },
]

/** The award photo, with the news coverage and the patent filing receipt beside it.
 *  (The team photo is the band above the pitch and the showcase photo is in "Go deeper",
 *  so no photo shows twice on the home page.) */
export function Proof() {
  return (
    <section id="proof" className="border-t bg-surface py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="03" label="Proof" title="First place in Ontario, provisional patent filed" layout="stack">
          The award, the filing receipt and the news coverage.
        </SectionHeader>

        <Reveal className="mt-10 grid gap-10 sm:mt-14 lg:grid-cols-12 lg:gap-12">
          <figure className="lg:col-span-7">
            <img
              src={photos.win1200}
              srcSet={srcSets.win}
              sizes="(min-width: 1280px) 682px, (min-width: 1024px) 55vw, 100vw"
              width={1200}
              height={900}
              alt="The team at the provincial finals with the first-place award"
              loading="lazy"
              decoding="async"
              className="aspect-[16/10] w-full rounded-xl border object-cover lg:aspect-[4/3]"
            />
            <figcaption className="eyebrow mt-3 text-muted-foreground">Fig. 03 · First place, Ontario</figcaption>
          </figure>

          <div className="grid content-between gap-10 lg:col-span-5">
            <div>
              <h3 className="eyebrow text-muted-foreground">In the news</h3>
              <ul className="mt-4 border-t">
                {press.map((p) => (
                  <li key={p.href} className="border-b">
                    <a href={p.href} target="_blank" rel="noopener" className="group block py-5">
                      <span className="eyebrow block text-primary">
                        {p.outlet} <span className="whitespace-nowrap">· {p.date}</span>
                      </span>
                      <span className="mt-2 flex items-start gap-2 text-lg leading-snug font-semibold tracking-tight text-foreground group-hover:underline group-hover:underline-offset-4">
                        {p.title}
                        <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </span>
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <figure className="lg:mb-8">
              <img
                src={photos.patent1600}
                width={1600}
                height={420}
                loading="lazy"
                decoding="async"
                alt="USPTO filing receipt for the LifeLoop provisional patent"
                className="w-full rounded-md border"
              />
              <figcaption className="eyebrow mt-3 text-muted-foreground">Fig. 04 · Provisional patent filed</figcaption>
            </figure>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
