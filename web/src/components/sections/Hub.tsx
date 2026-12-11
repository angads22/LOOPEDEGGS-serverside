import { lazy, Suspense, useEffect, useState } from "react"

import { ErrorBoundary } from "@/components/ErrorBoundary"
import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import status from "@/assets/eggos/status-780.webp"
import outputs from "@/assets/eggos/outputs-780.webp"
import camera from "@/assets/eggos/camera-780.webp"

// A faint grid of dots that leans away from the cursor (React Bits DotGrid, WebGL2).
// Loaded after mount and only on screens with a mouse; it's decoration, so phones skip it,
// and if it fails to load the section simply goes without (ErrorBoundary).
const DotGrid = lazy(() => import("@/components/ui/dot-grid"))

// Real screens of eggOS 0.2.0, the incubator's own page, at phone size (390 x 844, saved at
// twice that). They were taken from a copy running on a computer with a simulated incubator
// and camera, and the screens say so themselves ("Simulated"). Nothing here is drawn for
// the website. To retake them: run eggOS with --dev, start a chicken hatch, and capture
// Status (top, and scrolled to the readings) and Camera in the dark colour scheme.
const screens = [
  {
    src: status,
    fig: "Fig. 04",
    caption: "Status: day and hatch ruler",
    alt: "eggOS Status screen, marked Simulated: day 10 of a 21-day chicken hatch, a ruler of the days with candling on days 7, 14 and 18 and lockdown from day 18, then temperature 37.5 °C and humidity 50% against their targets",
  },
  {
    src: outputs,
    fig: "Fig. 05",
    caption: "Status: readings and outputs",
    alt: "eggOS Status screen, further down: ruled temperature and humidity scales with their targets, lamps for the heater, fan, humidifier and light, the next candling on day 14, and the controls",
  },
  {
    src: camera,
    fig: "Fig. 06",
    caption: "Camera: candling photos",
    alt: "eggOS Camera screen, marked Simulated: twelve eggs to pick from, Take photo and Candle all eggs, and recent candling photos, each with what the check made of it",
  },
]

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
        <SectionHeader index="04" label="eggOS" title="eggOS runs on the incubator itself" tone="ink">
          It opens on a phone with or without Wi-Fi, and accounts are at{" "}
          <a href="/hub" className="text-on-ink underline decoration-white/30 underline-offset-4 hover:decoration-leaf-bright">
            loopedeggs.ca/hub
          </a>
          .
        </SectionHeader>

        {/* phones: one screen at a time, the next one showing at the edge; from 768px all three in a row */}
        <Reveal className="mt-10 sm:mt-14">
          <ul
            aria-label="eggOS screens"
            className="-mx-[clamp(1.25rem,4.5vw,2.5rem)] flex snap-x snap-mandatory scroll-px-[clamp(1.25rem,4.5vw,2.5rem)] gap-4 overflow-x-auto px-[clamp(1.25rem,4.5vw,2.5rem)] [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 lg:gap-10 print:break-inside-avoid [&::-webkit-scrollbar]:hidden"
          >
            {screens.map((s) => (
              <li key={s.fig} className="w-[76%] max-w-[390px] shrink-0 snap-start md:w-auto md:max-w-none">
                <figure>
                  <img
                    src={s.src}
                    width={390}
                    height={844}
                    loading="lazy"
                    decoding="async"
                    alt={s.alt}
                    className="block h-auto w-full rounded-[6px] border border-white/15"
                  />
                  <figcaption className="eyebrow mt-3 text-ink-muted">
                    {s.fig} · {s.caption}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </Reveal>
        <p className="eyebrow mt-8 border-t border-white/10 pt-5 text-ink-muted">Real eggOS screens, running on the simulator</p>
      </div>
    </section>
  )
}
