import { IncubatorFigure } from "@/components/IncubatorFigure"
import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { ScrollReveal } from "@/components/ui/scroll-reveal"
import { photos, srcSets } from "@/lib/photos"
import { cn } from "@/lib/utils"

const promises = [
  { n: "01", title: "Improve hatch rates", text: "A sealed chamber stays stable, so more eggs reach hatch day." },
  { n: "02", title: "Reduce labour", text: "Candling, turning, dud removal and monitoring run themselves." },
]

export function Solution() {
  return (
    <section id="solution" className="border-t bg-surface py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="02" label="The solution" title="LifeLoop automates everything" layout="stack">
          Every job that meant opening the incubator now happens inside the sealed chamber.
        </SectionHeader>

        <Reveal className="mt-10 sm:mt-14">
          <IncubatorFigure fig="Fig. 02" />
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

        <Reveal>
          <dl className="mt-6 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-3">
            {[
              ["Chamber opens", "0"],
              ["Days hands-off", "21"],
              ["Automated", "100%"],
            ].map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 bg-background px-6 py-4 sm:block sm:px-7 sm:py-6">
                <dt className="eyebrow whitespace-nowrap text-muted-foreground">{label}</dt>
                <dd className="text-3xl font-semibold tracking-tight sm:mt-2 sm:text-4xl">{value}</dd>
              </div>
            ))}
          </dl>
        </Reveal>

        <Reveal className="mt-6">
          <figure className="overflow-hidden rounded-2xl border bg-background">
            <img
              src={photos.product1200}
              srcSet={srcSets.product}
              sizes="(min-width: 1280px) 1216px, 100vw"
              width={1200}
              height={960}
              loading="lazy"
              decoding="async"
              alt="The LifeLoop prototype: green incubator chamber with clear dome and onboard control panel"
              className="aspect-[4/3] w-full object-cover sm:aspect-[16/9]"
            />
            <figcaption className="eyebrow flex justify-between gap-4 border-t px-5 py-3 text-muted-foreground">
              <span>Fig. 03 · The current LifeLoop prototype</span>
              <span className="hidden sm:inline">V3 in development</span>
            </figcaption>
          </figure>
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
