import { ArrowUpRight } from "lucide-react"
import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { photos, srcSets } from "@/lib/photos"

function Figure({ src, srcSet, sizes, w, h, alt, caption, className = "", imgClassName = "" }: { src: string; srcSet?: string; sizes?: string; w: number; h: number; alt: string; caption: string; className?: string; imgClassName?: string }) {
  return (
    <figure className={`flex flex-col ${className}`}>
      <img src={src} srcSet={srcSet} sizes={sizes} width={w} height={h} alt={alt} loading="lazy" decoding="async" className={`w-full rounded-xl border object-cover ${imgClassName}`} />
      <figcaption className="eyebrow mt-3 text-muted-foreground">{caption}</figcaption>
    </figure>
  )
}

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

export function Proof() {
  return (
    <section id="proof" className="border-t bg-surface py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="02" label="Proof" title="Not just talk. We've got receipts.">
          First place across Ontario, a provisional patent filed, and a whole lot of very good eggs. Here's the proof.
        </SectionHeader>

        <Reveal className="mt-10 grid gap-6 sm:mt-14 md:grid-cols-12">
          <div className="grid gap-6 md:col-span-8">
            <Figure src={photos.win1200} srcSet={srcSets.win} sizes="(min-width: 768px) 66vw, 100vw" w={1200} h={900} alt="The team at the provincial finals with the first-place award" caption="Fig. 01 · First place, Ontario" imgClassName="aspect-[16/10]" />
            <Figure src={photos.team1200} srcSet={srcSets.team} sizes="(min-width: 768px) 66vw, 100vw" w={1200} h={900} alt="The three LifeLoop founders outside Milton District High School" caption="Fig. 02 · The LifeLoop team" imgClassName="aspect-[16/10]" />
          </div>
          <Figure
            src={photos.showcase1200}
            srcSet={srcSets.showcase}
            sizes="(min-width: 1216px) 744px, (min-width: 768px) 60vw, 100vw"
            w={900}
            h={1200}
            alt="Presenting LifeLoop at the Western Fair District Agricultural Showcase"
            caption="Fig. 03 · Western Fair District Showcase"
            className="md:col-span-4"
            imgClassName="aspect-[4/3] object-[50%_44%] md:aspect-auto md:min-h-0 md:flex-1 md:object-center"
          />
        </Reveal>

        <Reveal className="mt-6">
          <figure className="rounded-xl border bg-background p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <span className="eyebrow text-muted-foreground">Fig. 04 · Provisional patent filed</span>
              <span className="eyebrow shrink-0 rounded-md bg-yolk px-2.5 py-1 text-[0.72rem] whitespace-nowrap text-ink">Patent pending</span>
            </div>
            <img
              src={photos.patent1600}
              width={1600}
              height={420}
              loading="lazy"
              decoding="async"
              alt="USPTO filing receipt for the LifeLoop provisional patent"
              className="w-full rounded-md border"
            />
          </figure>
        </Reveal>

        <Reveal className="mt-6">
          <div className="rounded-xl border bg-background p-4 sm:p-6">
            <h3 className="eyebrow text-muted-foreground">In the news</h3>
            <ul className="mt-4 grid gap-5 sm:grid-cols-2 sm:gap-6">
              {press.map((p) => (
                <li key={p.href}>
                  <a href={p.href} target="_blank" rel="noopener" className="group block">
                    <span className="eyebrow block text-[0.72rem] text-primary">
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
        </Reveal>
      </div>
    </section>
  )
}
