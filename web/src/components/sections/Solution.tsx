import { Egg, Lock, RefreshCw, ScanEye, ShieldCheck, Smartphone } from "lucide-react"

import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { ScrollReveal } from "@/components/ui/scroll-reveal"
import { photos, srcSets } from "@/lib/photos"

const promises = [
  { n: "01", title: "Improve hatch rates", text: "A sealed, perfectly stable chamber means fewer lost embryos, and more eggs reaching hatch day." },
  { n: "02", title: "Reduce labour", text: "Candling, turning, dud removal, and monitoring all run themselves, reclaiming the hours incubation used to cost." },
]

const features = [
  { icon: ScanEye, title: "Computer vision candling", text: "Built-in cameras analyze each egg's development on schedule, with zero chamber exposure." },
  { icon: ShieldCheck, title: "Automated dud removal", text: "Non-viable eggs are found and removed automatically, before rot can reach the healthy batch." },
  { icon: Egg, title: "Egg tracking", text: "Every egg is tracked individually, so you can follow each embryo's progress." },
  { icon: RefreshCw, title: "Auto-turning", text: "Eggs turn automatically at the right intervals, keeping the embryo from sticking to the shell." },
  { icon: Lock, title: "Lockdown phase", text: "The final days are managed automatically, with conditions tuned for hatching, completely hands-off." },
  { icon: Smartphone, title: "eggOS app", text: "Monitor your whole flock from your phone through eggOS, with real-time updates, alerts, and cycle insights." },
]

export function Solution() {
  return (
    <section id="solution" className="border-t bg-surface py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="02" label="The solution" title="LifeLoop automates everything">
          Every task that once meant opening the incubator now happens inside the sealed chamber, automatically,
          delivering on two simple promises.
        </SectionHeader>

        <Reveal className="mt-10 grid gap-px overflow-hidden rounded-2xl border bg-border sm:mt-16 md:grid-cols-2">
          {promises.map((p) => (
            <div key={p.n} className="bg-background p-6 sm:p-8 lg:p-12">
              <p className="eyebrow text-primary">Promise {p.n}</p>
              <h3 className="mt-5 text-[clamp(1.9rem,3.2vw,2.75rem)] tracking-[-0.035em] sm:mt-8">{p.title}</h3>
              <p className="mt-3 max-w-md text-[1.0625rem] text-muted-foreground sm:mt-4 sm:text-lg">{p.text}</p>
            </div>
          ))}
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
              <span>Fig. 02 · The current LifeLoop prototype</span>
              <span className="hidden sm:inline">V3 in development</span>
            </figcaption>
          </figure>
        </Reveal>

        <div className="mt-14 sm:mt-20">
          <p className="eyebrow text-muted-foreground">Inside every LifeLoop</p>
          <Reveal className="mt-6 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="flex gap-4 bg-background p-5 sm:block sm:p-7">
                <f.icon className="mt-1 h-5 w-5 shrink-0 text-primary sm:mt-0" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <h3 className="text-lg tracking-tight sm:mt-5">{f.title}</h3>
                  <p className="mt-1.5 text-[0.95rem] text-muted-foreground sm:mt-2">{f.text}</p>
                </div>
              </div>
            ))}
          </Reveal>
        </div>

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
