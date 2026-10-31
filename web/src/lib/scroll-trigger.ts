import type { gsap as Gsap } from "gsap"
import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger"

import { onLenis } from "@/lib/smooth-scroll"

let loading: Promise<{ gsap: typeof Gsap; ScrollTrigger: typeof ScrollTriggerType }> | null = null

/** GSAP + ScrollTrigger, fetched on first use: only sections below the fold need them. */
export function loadScrollTrigger() {
  loading ??= Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([{ gsap }, { ScrollTrigger }]) => {
    gsap.registerPlugin(ScrollTrigger)
    // keep scrubbed animations in step with Lenis' smoothed scroll position
    onLenis((lenis) => lenis.on("scroll", ScrollTrigger.update))
    return { gsap, ScrollTrigger }
  })
  return loading
}
