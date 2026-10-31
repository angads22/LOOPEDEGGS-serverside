import { useEffect, useRef, useState } from "react"
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react"

import DecryptedText from "@/components/ui/decrypted-text"
import { photos, srcSets } from "@/lib/photos"

type Tile = { src: string; srcSet?: string; w: number; h: number; alt: string; caption: string; position?: string }

// Four moments from the story, in two columns. Each tile develops in behind a scan line
// when the page loads (CSS keyframes in index.css, so it also plays without JavaScript
// and goes still for reduced motion), and the columns drift apart a little as you scroll.
const left: Tile[] = [
  { src: photos.win1200, srcSet: srcSets.win, w: 1200, h: 900, alt: "The team at the provincial finals with the first-place award", caption: "Fig. 01 · First place, Ontario" },
  { src: photos.product1200, srcSet: srcSets.product, w: 1200, h: 960, alt: "The LifeLoop prototype: green incubator chamber with clear dome and onboard control panel", caption: "Fig. 03 · The prototype" },
]
const right: Tile[] = [
  { src: photos.showcase1200, srcSet: srcSets.showcase, w: 900, h: 1200, alt: "Presenting LifeLoop at the Western Fair District Agricultural Showcase", caption: "Fig. 02 · Western Fair showcase", position: "50% 40%" },
  { src: photos.team1200, srcSet: srcSets.team, w: 1200, h: 900, alt: "The three LifeLoop founders outside Milton District High School", caption: "Fig. 04 · The founders" },
]

function Tile({ t, order }: { t: Tile; order: number }) {
  // tiles develop one after another, in reading order
  const delay = `${0.3 + order * 0.2}s`
  return (
    <figure>
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-ink-2">
        <img
          src={t.src}
          srcSet={t.srcSet}
          sizes="(min-width: 1024px) 24vw, 44vw"
          width={t.w}
          height={t.h}
          alt={t.alt}
          loading="eager"
          decoding="async"
          style={{ objectPosition: t.position, animationDelay: delay }}
          className="aspect-[4/3] w-full object-cover animate-[develop_1s_cubic-bezier(0.22,1,0.36,1)_both]"
        />
        {/* the scan line the image develops behind, like the candling beam */}
        <span
          aria-hidden="true"
          style={{ animationDelay: delay }}
          className="pointer-events-none absolute inset-x-0 h-px bg-leaf-bright shadow-[0_0_10px_rgba(124,194,90,0.9)] animate-[scanline_1s_cubic-bezier(0.22,1,0.36,1)_both]"
        />
      </div>
      <figcaption style={{ animationDelay: `${0.3 + order * 0.2 + 0.6}s` }} className="eyebrow mt-2 text-[0.66rem] text-ink-muted animate-[rise_0.6s_cubic-bezier(0.22,1,0.36,1)_both]">
        {t.caption}
      </figcaption>
    </figure>
  )
}

/** How the Story page opens: the headline beside a mosaic of four real photos. */
export function StoryOpener() {
  const ref = useRef<HTMLElement>(null)
  // Prerendered HTML must match the first browser render: motion preferences apply after mount
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const prefersReduced = useReducedMotion()
  const reduce = mounted && !!prefersReduced
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] })
  const yLeft = useTransform(scrollYProgress, [0, 1], [0, -36])
  const yRight = useTransform(scrollYProgress, [0, 1], [0, 36])

  return (
    <section id="top" ref={ref} className="relative overflow-hidden bg-ink text-on-ink">
      <div className="container-page pt-16">
        <div className="grid gap-10 py-14 sm:py-20 lg:grid-cols-12 lg:items-center lg:gap-12 lg:py-24">
          <div className="lg:col-span-5">
            <p className="eyebrow text-leaf-bright">
              {/* decodes like a scanner readout, as the hero's chapter labels do */}
              <DecryptedText text="Our story" animateOn="view" sequential speed={26} characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" encryptedClassName="opacity-50" />
            </p>
            <h1 className="mt-4 text-[clamp(2.4rem,6.5vw,4.5rem)] leading-[1] tracking-[-0.04em] text-on-ink">
              From a farm visit to <span className="text-leaf-bright">first in Ontario.</span>
            </h1>
            <p className="mt-5 max-w-md text-lg text-ink-muted">
              Three students from Milton, a real problem at a real farm, and a prototype that won the province.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-7">
            <motion.div style={reduce ? undefined : { y: yLeft }} className="grid content-start gap-3 sm:gap-4">
              {left.map((t, i) => (
                <Tile key={t.caption} t={t} order={i * 2} />
              ))}
            </motion.div>
            <motion.div style={reduce ? undefined : { y: yRight }} className="grid content-start gap-3 sm:gap-4 lg:mt-12">
              {right.map((t, i) => (
                <Tile key={t.caption} t={t} order={i * 2 + 1} />
              ))}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
