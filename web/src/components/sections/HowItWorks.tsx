import { useEffect, useRef } from "react"

import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { loadScrollTrigger } from "@/lib/scroll-trigger"
import { cn } from "@/lib/utils"

const steps = [
  { n: "01", title: "Load & start", text: "Place your fertilized eggs in the chamber and start the cycle. That's the only step you do." },
  { n: "02", title: "Automated monitoring", text: "LifeLoop manages temperature, humidity, turning, and candling, removes duds automatically, and sends updates to your phone." },
  { n: "03", title: "Watch them hatch", text: "LifeLoop tells you when hatch day arrives, your first time opening the chamber since day one." },
]

const phases = [
  { label: "Incubation", days: "1–15", width: 71, className: "bg-primary text-primary-foreground" },
  { label: "Development", days: "16–17", width: 14, className: "bg-leaf-bright text-ink" },
  { label: "Lockdown", days: "18–21", width: 15, className: "bg-yolk text-ink" },
]

const events = [
  { day: 3, label: "1st candle" },
  { day: 10, label: "2nd candle" },
  { day: 18, label: "Lockdown" },
  { day: 21, label: "Hatch" },
]
const pos = (day: number) => ((day - 0.5) / 21) * 100
const phaseOf = (day: number) => (day >= 21 ? "Hatch" : day >= 18 ? "Lockdown" : day >= 16 ? "Development" : "Incubation")

/** Scrolling past the cycle card plays the 21 days: a marker moves along the bar and
 *  milestones light up as it reaches them. Static for reduced motion. */
function useCycleScrub() {
  const card = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const el = card.current
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let cancelled = false
    let kill = () => {}
    loadScrollTrigger().then(({ ScrollTrigger }) => {
      if (cancelled) return
      const milestones = Array.from(el.querySelectorAll<HTMLElement>("[data-day]"))
      const update = (progress: number) => {
        const day = 1 + progress * 20
        const shown = Math.round(day)
        if (marker.current) {
          marker.current.style.left = `${pos(day)}%`
          marker.current.style.opacity = "1"
        }
        if (readout.current) readout.current.textContent = `Day ${shown} · ${phaseOf(shown)}`
        for (const m of milestones) m.style.opacity = shown >= Number(m.dataset.day) ? "1" : "0.4"
      }
      const trigger = ScrollTrigger.create({
        trigger: el,
        start: "top 75%",
        end: "bottom 40%",
        onUpdate: (self) => update(self.progress),
        onRefresh: (self) => update(self.progress),
      })
      kill = () => {
        trigger.kill()
        for (const m of milestones) m.style.opacity = ""
      }
    })
    return () => {
      cancelled = true
      kill()
    }
  }, [])

  return { card, marker, readout }
}

export function HowItWorks() {
  const { card, marker, readout } = useCycleScrub()
  return (
    <section id="how-it-works" className="border-t py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="03" label="How it works" title="Three steps. That's it." />

        <Reveal>
          <ol className="mt-10 grid border-t sm:mt-16 lg:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.n} className={cn("border-b py-8 lg:border-b-0 lg:py-10 lg:pr-8", i > 0 && "lg:border-l lg:pl-8")}>
                <span className="font-mono text-sm text-primary">{s.n}</span>
                <h3 className="mt-4 text-2xl">{s.title}</h3>
                <p className="mt-3 text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </Reveal>

        <div ref={card} className="mt-10 rounded-2xl border p-5 sm:mt-16 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="eyebrow text-muted-foreground">Typical 21-day chicken incubation cycle</p>
            <p ref={readout} aria-hidden="true" className="eyebrow text-foreground tabular-nums">
              Days 1–21
            </p>
          </div>
          <div className="relative mt-6">
            {/* the label carries the milestones too: from 768px up the ruler below is hidden from screen readers and the phone list is not shown */}
            <div
              className="flex h-11 overflow-hidden rounded-lg"
              role="img"
              aria-label="Incubation days 1 to 15, development days 16 to 17, lockdown days 18 to 21. Candling on days 3 and 10, hatch on day 21"
            >
              {phases.map((p, i) => (
                <div
                  key={p.label}
                  style={{ width: `${p.width}%` }}
                  className={cn("flex items-center px-3 text-xs font-semibold whitespace-nowrap", p.className)}
                >
                  <span className="hidden md:inline">
                    {p.label} <span className="font-mono font-normal">{i === 0 ? `Days ${p.days}` : p.days}</span>
                  </span>
                </div>
              ))}
            </div>
            {/* today, while the card scrolls past */}
            <div
              ref={marker}
              aria-hidden="true"
              className="pointer-events-none absolute -top-1.5 -bottom-1.5 left-0 w-0.5 print:hidden -translate-x-1/2 rounded-full bg-foreground opacity-0 shadow-[0_0_0_2px_var(--background)] transition-opacity duration-300"
            />
          </div>
          {/* day ruler */}
          <div className="relative mt-2 hidden h-12 md:block" aria-hidden="true">
            {Array.from({ length: 21 }, (_, i) => (
              <span
                key={i}
                style={{ left: `${pos(i + 1)}%` }}
                className={cn("absolute top-0 block w-px", events.some((e) => e.day === i + 1) ? "h-3 bg-foreground/40" : "h-1.5 bg-border")}
              />
            ))}
            {events.map((e) => (
              <p key={e.day} data-day={e.day} className="absolute top-4 -translate-x-1/2 text-center whitespace-nowrap transition-opacity duration-300" style={{ left: `${pos(e.day)}%` }}>
                <span className="font-mono text-xs text-foreground">Day {e.day}</span>
                <span className="block text-xs text-muted-foreground">{e.label}</span>
              </p>
            ))}
          </div>
          {/* phones: the bar is too narrow for labels, so list phases and milestones below it */}
          <div className="md:hidden">
            <ul className="mt-5 border-t text-sm">
              {phases.map((p) => (
                <li key={p.label} className="flex items-center gap-2.5 border-b py-2.5">
                  <span className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", p.className)} aria-hidden="true" />
                  {p.label}
                  <span className="ml-auto font-mono text-xs text-muted-foreground">Days {p.days}</span>
                </li>
              ))}
            </ul>
            <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4">
              {events.map((e) => (
                <li key={e.day} data-day={e.day} className="transition-opacity duration-300">
                  <span className="block font-mono text-xs text-foreground">Day {e.day}</span>
                  <span className="text-sm text-muted-foreground">{e.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
