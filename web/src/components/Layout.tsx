import { Suspense, useEffect, type ReactNode } from "react"
import { MotionConfig } from "motion/react"

import { Navbar } from "@/components/Navbar"
import { Footer } from "@/components/Footer"
import { BackToTop } from "@/components/BackToTop"
import { startSmoothScroll } from "@/lib/smooth-scroll"
import { preparePrint } from "@/lib/print"

/** The shell every page shares: skip link, navbar, main, footer, back-to-top. */
export function Layout({ page, children }: { page: string; children: ReactNode }) {
  useEffect(() => startSmoothScroll(), [])
  useEffect(() => preparePrint(), [])

  return (
    // reducedMotion="user": every Motion animation honours the visitor's OS setting
    <MotionConfig reducedMotion="user">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-full focus:bg-yolk focus:text-ink focus:px-5 focus:py-3 focus:font-bold focus:shadow-lg"
      >
        Skip to content
      </a>
      <Navbar page={page} />
      <main id="main" tabIndex={-1} className="outline-none">
        {/* The boundary lets React hydrate the page's sections in short slices after the
            navbar, instead of in one long task that holds up taps and scrolling */}
        <Suspense fallback={null}>{children}</Suspense>
      </main>
      <Footer />
      <BackToTop />
    </MotionConfig>
  )
}
