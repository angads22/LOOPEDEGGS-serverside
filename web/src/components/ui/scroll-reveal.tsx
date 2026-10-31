// ScrollReveal: React Bits by David Haz (https://reactbits.dev), MIT + Commons Clause.
// Copyright (c) 2026 David Haz. Full notice in web/THIRD_PARTY_NOTICES.md.
// LifeLoop changes: renders a plain <p> (upstream wrapped it in an <h2>), words stay
// inline so the line breaks match the static text, opacity only (no blur or tilt),
// coloured segments, cleans up only its own triggers, GSAP loads lazily, and it does
// nothing for visitors who ask for reduced motion.

import { useEffect, useRef } from "react"

import { loadScrollTrigger } from "@/lib/scroll-trigger"

export interface RevealPart {
  text: string
  className?: string
}

export function ScrollReveal({ parts, className, baseOpacity = 0.15 }: { parts: RevealPart[]; className?: string; baseOpacity?: number }) {
  const ref = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let cancelled = false
    let revert = () => {}
    loadScrollTrigger().then(({ gsap }) => {
      if (cancelled) return
      const ctx = gsap.context(() => {
        gsap.fromTo(
          el.querySelectorAll(".reveal-word"),
          { opacity: baseOpacity },
          { opacity: 1, ease: "none", stagger: 0.05, scrollTrigger: { trigger: el, start: "top 85%", end: "bottom 55%", scrub: true } }
        )
      }, el)
      revert = () => ctx.revert()
    })
    return () => {
      cancelled = true
      revert()
    }
  }, [baseOpacity])

  return (
    <p ref={ref} className={className}>
      {parts.map((part, i) => (
        <span key={i} className={part.className}>
          {part.text.split(/(\s+)/).map((word, j) =>
            /^\s+$/.test(word) || !word ? word : (
              <span key={j} className="reveal-word">
                {word}
              </span>
            )
          )}
        </span>
      ))}
    </p>
  )
}
