import { lazy, Suspense, useEffect, useState } from "react"

import { ErrorBoundary } from "@/components/ErrorBoundary"
import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { cn } from "@/lib/utils"

// A faint grid of dots that leans away from the cursor (React Bits DotGrid, WebGL2).
// Loaded after mount and only on screens with a mouse; it's decoration, so phones skip it,
// and if it fails to load the section simply goes without (ErrorBoundary).
const DotGrid = lazy(() => import("@/components/ui/dot-grid"))

// Sample data for the preview (labelled as such in the UI): no performance claims
const stats = [
  { value: "3", label: "Incubators" },
  { value: "247", label: "Eggs in progress" },
  { value: "02:14", label: "Next candling" },
]

const units = [
  { name: "Barn Unit A", status: "Online", temp: "37.5°C", rh: "55% RH", eggs: "82 eggs", day: "Day 12", progress: 57 },
  { name: "Coop Unit B", status: "Online", temp: "37.5°C", rh: "57% RH", eggs: "96 eggs", day: "Day 7", progress: 33 },
  { name: "Storage Unit C", status: "Lockdown", temp: "37.8°C", rh: "65% RH", eggs: "69 eggs", day: "Day 19", progress: 90 },
]

const nav = ["Dashboard", "Incubators", "Analytics", "Alerts", "Settings"]

export function Hub() {
  const [grid, setGrid] = useState(false)
  useEffect(() => setGrid(window.matchMedia("(hover: hover) and (pointer: fine)").matches), [])

  return (
    <section id="hub" className="relative isolate overflow-hidden bg-ink py-16 text-on-ink sm:py-24 lg:py-32">
      {grid && (
        <ErrorBoundary>
          <Suspense fallback={null}>
            <DotGrid
              className="absolute! inset-0 -z-10 [mask-image:radial-gradient(ellipse_80%_70%_at_50%_45%,black_35%,transparent_100%)]"
              dotSize={2.5}
              gap={26}
              baseColor="#26372A"
              activeColor="#7CC25A"
              proximity={130}
              strength={0.7}
              glow={0.35}
              intro={false}
              clickShock={false}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      <div className="container-page">
        <SectionHeader index="04" label="eggOS" title="Monitor every LifeLoop from one place" tone="ink">
          eggOS connects all your incubators into a single real-time dashboard and app, accessible from anywhere.
        </SectionHeader>

        <Reveal className="mt-10 sm:mt-14">
          <div
            role="img"
            aria-label="Illustration of the eggOS dashboard with sample data: three incubators, their temperature, humidity, egg count and cycle progress"
            className="overflow-hidden rounded-2xl border border-white/10 bg-ink-2 print:break-inside-avoid"
          >
            <div aria-hidden="true">
              <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
                <div className="flex gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                </div>
                <span className="eyebrow mx-auto text-[0.66rem] text-ink-muted">loopedeggs.ca/hub</span>
                <span className="eyebrow rounded bg-white/[0.08] px-2 py-0.5 text-[0.6rem] text-on-ink">Sample data</span>
              </div>
              <div className="flex">
                <div className="hidden w-44 shrink-0 border-r border-white/10 p-3 md:block">
                  <p className="mb-3 px-3 font-mono text-[0.78rem] font-semibold tracking-tight text-leaf-bright">eggOS</p>
                  {nav.map((item, i) => (
                    <div key={item} className={cn("rounded-md px-3 py-2 text-sm", i === 0 ? "bg-white/[0.06] font-semibold text-on-ink" : "text-ink-muted")}>
                      {item}
                    </div>
                  ))}
                </div>
                <div className="flex-1 p-4 sm:p-6">
                  <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-white/10 bg-white/10">
                    {stats.map((s) => (
                      <div key={s.label} className="flex flex-col bg-ink-2 p-3 sm:p-4">
                        <p className="eyebrow text-[0.62rem] text-ink-muted">{s.label}</p>
                        <p className="mt-auto pt-1 font-mono text-2xl text-on-ink sm:text-3xl">{s.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 grid gap-3 lg:grid-cols-3">
                    {units.map((u) => (
                      <div key={u.name} className="rounded-lg border border-white/10 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-on-ink">{u.name}</span>
                          <span className={cn("eyebrow rounded px-1.5 py-0.5 text-[0.6rem]", u.status === "Lockdown" ? "bg-yolk text-ink" : "bg-leaf-bright/15 text-leaf-bright")}>
                            {u.status}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs text-ink-muted">
                          <span>{u.temp}</span><span>{u.rh}</span><span>{u.eggs}</span><span>{u.day}</span>
                        </div>
                        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            style={{ width: `${u.progress}%` }}
                            className={cn("h-full rounded-full", u.status === "Lockdown" ? "bg-yolk" : "bg-leaf-bright")}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
        <p className="eyebrow mt-5 text-ink-muted">Preview with sample data · full integration ships with LifeLoop V3</p>
      </div>
    </section>
  )
}
