import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { cn } from "@/lib/utils"

const steps = [
  { n: "01", title: "Load and start", text: "Put the eggs in and start the cycle." },
  { n: "02", title: "It runs shut", text: "LifeLoop holds the climate, turns and candles the eggs, and removes duds." },
  { n: "03", title: "Open on hatch day", text: "Your first time opening the chamber since day one." },
]

// The chicken hatch as eggOS runs it. These are the numbers in the incubator's own species
// settings (eggOS, eggos/profiles.py): change them there first, then here and in the FAQ.
const DAYS = 21
const CANDLING = [7, 14, 18]
const LOCKDOWN = 18
const LABELLED = [1, ...CANDLING, DAYS]
const days = Array.from({ length: DAYS }, (_, i) => i + 1)

// the diagonal hatching eggOS draws over its lockdown days
const hatch = "bg-[repeating-linear-gradient(135deg,transparent_0_2.5px,var(--background)_2.5px_4.5px)]"

/** The hatch ruler: one block per day, drawn the way the incubator's own Status screen
 *  draws it (eggOS, web/static/app.css: .ruler). A square pip marks a candling day,
 *  lockdown is hatched and hatch day stands tall, in the brighter green (--hatch-day in
 *  index.css, so it stays the brighter one in the dark theme too). Nothing moves. */
function HatchRuler() {
  return (
    <figure className="mt-10 lg:mt-16 lg:border-t lg:pt-8 print:break-inside-avoid">
      <figcaption className="eyebrow text-muted-foreground">The hatch ruler · chicken, {DAYS} days</figcaption>
      <div
        role="img"
        aria-label={`A ruler of the ${DAYS} days of a chicken hatch. Candling on days ${CANDLING.slice(0, -1).join(", ")} and ${CANDLING[CANDLING.length - 1]}. Lockdown from day ${LOCKDOWN}. Hatch on day ${DAYS}.`}
        className="mt-9"
      >
        <ol aria-hidden="true" className="grid h-6 auto-cols-fr grid-flow-col gap-[2px] sm:h-8 sm:gap-[3px]">
          {days.map((d) => (
            <li
              key={d}
              className={cn(
                "relative rounded-[1.5px]",
                d === DAYS ? "-my-1 bg-(--hatch-day)" : "bg-brand",
                d >= LOCKDOWN && d < DAYS && hatch,
                CANDLING.includes(d) && "before:absolute before:-top-3.5 before:left-1/2 before:size-[7px] before:-translate-x-1/2 before:border-[1.5px] before:border-gold before:bg-yolk sm:before:-top-4 sm:before:size-2"
              )}
            />
          ))}
        </ol>
        <ol aria-hidden="true" className="mt-2.5 grid auto-cols-fr grid-flow-col gap-[2px] font-mono text-xs font-medium text-muted-foreground sm:gap-[3px]">
          {days.map((d) => (
            <li key={d} className={cn("flex justify-center whitespace-nowrap", d === DAYS && "font-bold text-foreground")}>
              {LABELLED.includes(d) ? d : ""}
            </li>
          ))}
        </ol>
      </div>
      <ul className="eyebrow mt-6 flex flex-col gap-x-8 gap-y-3 text-muted-foreground sm:flex-row sm:flex-wrap">
        <li className="flex items-center gap-2.5">
          <i aria-hidden="true" className="block size-[7px] shrink-0 border-[1.5px] border-gold bg-yolk" />
          <span>
            Candling <span className="text-foreground">days {CANDLING.slice(0, -1).join(", ")} and {CANDLING[CANDLING.length - 1]}</span>
          </span>
        </li>
        <li className="flex items-center gap-2.5">
          <i aria-hidden="true" className={cn("block h-2.5 w-3.5 shrink-0 rounded-[1.5px] bg-brand", hatch)} />
          <span>
            Lockdown <span className="text-foreground">from day {LOCKDOWN}</span>
          </span>
        </li>
        <li className="flex items-center gap-2.5">
          <i aria-hidden="true" className="block h-3 w-[5px] shrink-0 rounded-[1.5px] bg-(--hatch-day)" />
          <span>
            Hatch <span className="text-foreground">day {DAYS}</span>
          </span>
        </li>
      </ul>
    </figure>
  )
}

export function HowItWorks() {
  return (
    <section id="how-it-works" className="border-t py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="03" label="How it works" title="How a hatch runs">
          A chicken hatch takes {DAYS} days, and the chamber stays shut for all of them.
        </SectionHeader>

        <Reveal>
          <ol className="mt-10 grid border-t sm:mt-16 lg:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.n} className={cn("border-b py-7 lg:border-b-0 lg:py-10 lg:pr-8", i > 0 && "lg:border-l lg:pl-8")}>
                <span className="font-mono text-sm text-primary">{s.n}</span>
                <h3 className="mt-4 text-2xl">{s.title}</h3>
                <p className="mt-3 text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </Reveal>

        <HatchRuler />
      </div>
    </section>
  )
}
