import { IncubatorFigure } from "@/components/IncubatorFigure"
import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { ScrollReveal } from "@/components/ui/scroll-reveal"
import { cn } from "@/lib/utils"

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
