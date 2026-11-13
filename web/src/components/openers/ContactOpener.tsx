import { lazy, Suspense, useEffect, useState } from "react"
import { ArrowRight } from "lucide-react"

import { ButtonLink } from "@/components/Button"
import { CtaGlare } from "@/components/CtaGlare"
import { ErrorBoundary } from "@/components/ErrorBoundary"
import DecryptedText from "@/components/ui/decrypted-text"
import { founders } from "@/lib/photos"

// A field of dots that leans away from the cursor (React Bits DotGrid, WebGL2). Loaded
// after mount and only on screens with a mouse; phones keep the still CSS dot field, and
// so does a screen where the grid fails to load.
const DotGrid = lazy(() => import("@/components/ui/dot-grid"))

const DOT_MASK = "[mask-image:radial-gradient(ellipse_75%_80%_at_62%_50%,black_30%,transparent_100%)]"
const stillDots = <div aria-hidden="true" className={`absolute inset-0 -z-10 bg-[radial-gradient(circle,#26372A_1.25px,transparent_1.75px)] bg-[size:26px_26px] ${DOT_MASK}`} />

/** How the Contact page opens: the headline, the two actions, and the three faces you'd be writing to. */
export function ContactOpener() {
  const [grid, setGrid] = useState(false)
  useEffect(() => setGrid(window.matchMedia("(hover: hover) and (pointer: fine)").matches), [])

  return (
    <section id="top" className="relative isolate overflow-hidden bg-ink text-on-ink">
      {grid ? (
        <ErrorBoundary fallback={stillDots}>
          <Suspense fallback={null}>
            <DotGrid className={`absolute! inset-0 -z-10 ${DOT_MASK}`} dotSize={2.5} gap={26} baseColor="#26372A" activeColor="#7CC25A" proximity={150} strength={0.8} glow={0.4} intro clickShock />
          </Suspense>
        </ErrorBoundary>
      ) : (
        stillDots
      )}
      <div className="container-page pt-16">
        <div className="grid gap-12 py-14 sm:py-20 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-24">
          <div className="lg:col-span-7">
            <p className="eyebrow text-leaf-bright">
              <DecryptedText text="Contact" animateOn="view" sequential speed={26} characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" encryptedClassName="opacity-50" />
            </p>
            <h1 className="mt-4 text-[clamp(2.4rem,6.5vw,4.5rem)] leading-[1] tracking-[-0.04em] text-on-ink">
              Talk to <span className="text-leaf-bright">the team.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink-muted">Investor, farmer or advisor, send us a note and one of the founders will reply.</p>
            <div className="mt-8 flex flex-wrap gap-3 print:hidden">
              <CtaGlare>
                <ButtonLink href="#contact" variant="yolk">
                  Send a message
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </ButtonLink>
              </CtaGlare>
              <ButtonLink href="/#waitlist" variant="outline-ink">
                Join the waitlist
              </ButtonLink>
            </div>
          </div>
          {/* the founders, rising in one after another (CSS keyframes in index.css) */}
          <ul className="grid grid-cols-3 gap-3 sm:gap-5 lg:col-span-5">
            {founders.map((f, i) => (
              <li key={f.name} style={{ animationDelay: `${0.3 + i * 0.15}s` }} className="animate-[rise_0.7s_cubic-bezier(0.22,1,0.36,1)_both]">
                <img src={f.image} alt={f.name} width={320} height={320} loading="eager" decoding="async" className="aspect-square w-full rounded-xl border border-white/10 object-cover" />
                <p className="mt-3 min-h-10 text-sm font-semibold text-on-ink sm:min-h-12 sm:text-base">{f.name}</p>
                <p className="eyebrow mt-1 text-[0.62rem] text-leaf-bright">{f.designation}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
