import type Lenis from "lenis"

let lenis: Lenis | null = null
let stopped = false
const waiting: ((l: Lenis) => void)[] = []

/**
 * Smooth wheel scrolling (Lenis), for visitors with a mouse or trackpad. Phones keep their
 * own scrolling (there Lenis would only add a loop running every frame), and visitors who
 * ask for reduced motion get plain scrolling. Lenis is fetched once the page is up, so it
 * stays out of the first download. Anchor links stay native, so the skip link still moves
 * focus; Lenis picks up wherever they land.
 */
export function startSmoothScroll() {
  stopped = false
  if (!lenis && window.matchMedia("(any-pointer: fine)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    import("lenis").then(({ default: Lenis }) => {
      if (stopped || lenis) return
      lenis = new Lenis({ lerp: 0.12, autoRaf: true })
      for (const cb of waiting.splice(0)) cb(lenis)
    })
  }
  return () => {
    stopped = true
    lenis?.destroy()
    lenis = null
  }
}

export const getLenis = () => lenis

/** Calls `cb` with Lenis once it's running (straight away if it already is). */
export function onLenis(cb: (l: Lenis) => void) {
  if (lenis) cb(lenis)
  else waiting.push(cb)
}
