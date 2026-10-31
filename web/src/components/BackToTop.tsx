import { useEffect, useState } from "react"
import { ArrowUp } from "lucide-react"

import { getLenis } from "@/lib/smooth-scroll"
import { cn } from "@/lib/utils"

/**
 * Takes you back to the top of the page. Past the hero it appears when you scroll back
 * up or reach the end, and tucks away while you scroll down, so it doesn't sit on top
 * of what you're reading (or on the FAQ toggles, on phones).
 */
export function BackToTop() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      // looked up each time: the hero sits in <main>, which hydrates after this
      const hero = document.getElementById("top")
      const y = window.scrollY
      const pastHero = y > (hero ? hero.offsetTop + hero.offsetHeight : 1200)
      const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 160
      if (!pastHero) setShow(false)
      else if (atEnd || y < last - 6) setShow(true)
      else if (y > last + 6) setShow(false)
      if (Math.abs(y - last) > 6) last = y
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const toTop = () => {
    const lenis = getLenis()
    if (lenis) lenis.scrollTo(0)
    else window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
    // keyboard users continue from the top of the page, not from a button that just hid
    document.querySelector<HTMLElement>('header a[data-logo]')?.focus({ preventScroll: true })
  }

  return (
    <button
      type="button"
      onClick={toTop}
      aria-label="Back to top"
      inert={!show}
      className={cn(
        "fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 grid h-11 w-11 place-items-center rounded-[10px] border border-white/10 bg-ink/90 text-on-ink backdrop-blur-md transition-[opacity,translate,background-color] duration-200 hover:bg-ink sm:right-6 sm:bottom-6 print:hidden",
        show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"
      )}
    >
      <ArrowUp className="h-5 w-5" aria-hidden="true" />
    </button>
  )
}
