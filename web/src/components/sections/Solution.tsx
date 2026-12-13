import { IncubatorFigure } from "@/components/IncubatorFigure"
import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { ScrollReveal } from "@/components/ui/scroll-reveal"
import { photos, srcSets } from "@/lib/photos"
import { cn } from "@/lib/utils"

// Three close-ups cut from the prototype photo beside them, by the names the labelled
// figure below uses. They are small on purpose: each is a few hundred pixels of the original.
const details = [
  { title: "Control panel", text: "In the lid, above the dome.", src: photos.detailPanel600, srcSet: srcSets.detailPanel, w: 600, h: 450, alt: "The control panel on the prototype's lid" },
  { title: "Egg tray", text: "Perforated and auto-turning, under the clear dome.", src: photos.detailTray760, srcSet: srcSets.detailTray, w: 760, h: 570, alt: "The white perforated egg tray seen through the clear dome" },
  { title: "Dud port", text: "On the front of the base, for automated dud removal.", src: photos.detailPort520, srcSet: srcSets.detailPort, w: 520, h: 390, alt: "The two-cell port on the front of the prototype's green base" },
]

const promises = [
  { n: "01", title: "Improve hatch rates", text: "A sealed chamber stays stable, so more eggs reach hatch day." },
  { n: "02", title: "Reduce labour", text: "Candling, turning, dud removal and monitoring run themselves." },
]

export function Solution() {
  return (
    <section id="solution" className="border-t bg-surface pt-16 pb-12 sm:pt-24 sm:pb-16 lg:pt-32 lg:pb-20">
      <div className="container-page">
        <SectionHeader index="02" label="The solution" title="LifeLoop automates everything" layout="stack">
          Every job that meant opening the incubator now happens inside the sealed chamber.
        </SectionHeader>

        {/* the real thing first: the prototype as it stands, and three parts of it up close */}
        <Reveal className="mt-10 grid gap-10 sm:mt-14 lg:grid-cols-12 lg:gap-12">
          <figure className="lg:col-span-7">
            <img
              src={photos.product1200}
              srcSet={srcSets.product}
              sizes="(min-width: 1280px) 682px, (min-width: 1024px) 55vw, 100vw"
              width={1200}
              height={960}
              loading="lazy"
              decoding="async"
              alt="The LifeLoop prototype: green incubator chamber with clear dome and onboard control panel"
              className="aspect-[5/4] w-full rounded-xl border object-cover"
            />
            <figcaption className="eyebrow mt-3 flex justify-between gap-4 text-muted-foreground">
              <span>Fig. 02 · The current prototype</span>
              <span className="hidden text-right sm:inline">V3 in development</span>
            </figcaption>
          </figure>
          <div className="lg:col-span-5">
            <h3 className="eyebrow text-muted-foreground">Up close</h3>
            <ul className="mt-4 border-t">
              {details.map((d) => (
                <li key={d.title} className="grid grid-cols-[7rem_1fr] items-center gap-5 border-b py-4 sm:grid-cols-[10rem_1fr] sm:gap-6 lg:grid-cols-[9rem_1fr] xl:grid-cols-[11rem_1fr]">
                  <img src={d.src} srcSet={d.srcSet} sizes="(min-width: 1280px) 176px, (min-width: 640px) 160px, 112px" width={d.w} height={d.h} loading="lazy" decoding="async" alt={d.alt} className="aspect-[4/3] w-full rounded-md border object-cover" />
                  <div>
                    <p className="text-lg font-semibold tracking-tight">{d.title}</p>
                    <p className="mt-1 text-[0.95rem] text-muted-foreground">{d.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>

        {/* then what is inside it, as a labelled render */}
        <Reveal className="mt-12 sm:mt-16">
          <IncubatorFigure fig="Fig. 03" />
        </Reveal>

        {/* the two promises, as a ruled statement */}
        <Reveal>
          <dl className="mt-10 grid border-y sm:mt-14 md:grid-cols-2">
            {promises.map((p, i) => (
              <div key={p.n} className={cn("grid grid-cols-[2.25rem_1fr] py-7 md:py-9", i === 0 ? "md:pr-10" : "border-t md:border-t-0 md:border-l md:pl-10")}>
                <dt className="contents">
                  <span className="pt-[0.45em] font-mono text-sm text-primary">{p.n}</span>
                  <span className="text-[clamp(1.6rem,2.6vw,2.25rem)] leading-[1.05] font-semibold tracking-[-0.03em]">{p.title}</span>
                </dt>
                <dd className="col-start-2 mt-3 max-w-md text-[1.0625rem] text-muted-foreground sm:text-lg">{p.text}</dd>
              </div>
            ))}
          </dl>
        </Reveal>

        <Reveal className="mt-14 max-w-4xl sm:mt-20">
          {/* the one statement that reads itself in as you scroll */}
          <ScrollReveal
            className="text-[clamp(1.6rem,3vw,2.4rem)] leading-tight font-medium tracking-[-0.03em]"
            parts={[
              { text: "Farmers don't need to interact with LifeLoop at all " },
              { text: "until the incubation cycle completes.", className: "text-primary" },
            ]}
          />
        </Reveal>
      </div>
    </section>
  )
}
