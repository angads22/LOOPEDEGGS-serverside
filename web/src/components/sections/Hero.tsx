import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react"
import {
  motion,
  useInView,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react"
import { ArrowRight, Play, Trophy } from "lucide-react"

import { ButtonLink } from "@/components/Button"
import { CtaGlare } from "@/components/CtaGlare"
import { ErrorBoundary } from "@/components/ErrorBoundary"
import DecryptedText from "@/components/ui/decrypted-text"
import { hasWebGL, noteWeakDevice, SIDE_QUERY, slowConnection, weakDevice, whenStill } from "@/components/hero/env"
import { scanOf, stageOf, type Stage } from "@/components/hero/timeline"
import poster from "@/assets/hero-poster.webp"
import heroSequence from "@/hero-sequence.json"
import { cn } from "@/lib/utils"

// three.js is heavy: load the 3D scene in its own chunk so the headline paints first
const loadCanvas = () => import("@/components/hero/IncubatorCanvas")
const IncubatorCanvas = lazy(loadCanvas)
// The same story as still frames of the model (scripts/hero-frames.mjs), for devices the
// live scene is too much for: no GPU, or one that draws it too slowly. See HERO-SEQUENCE.md.
const SequenceCanvas = lazy(() => import("@/components/hero/SequenceCanvas"))
const HAS_SEQUENCE = heroSequence.frames > 0
const chapters = [
  {
    range: [0.17, 0.22, 0.34, 0.39],
    eyebrow: "01 · Sealed chamber",
    title: "Everything happens inside.",
    text: "The clear dome stays shut for the whole cycle. Temperature, humidity, and every egg are handled from within.",
  },
  {
    range: [0.41, 0.46, 0.58, 0.63],
    eyebrow: "02 · Computer vision candling",
    title: "Every egg, candled on schedule.",
    text: "A built-in camera checks each embryo's development, with zero chamber exposure.",
  },
  {
    range: [0.65, 0.69, 0.77, 0.81],
    eyebrow: "03 · Automated dud removal",
    title: "Duds out, automatically.",
    text: "Non-viable eggs are found and removed before rot can reach the healthy batch.",
  },
  {
    range: [0.84, 0.89, 1, 1.01],
    eyebrow: "04 · 21 days, hands-off",
    title: "Set it. Forget it.",
    text: "LifeLoop turns the eggs, manages the climate, and tells you when hatch day arrives.",
    cta: true,
  },
]

const rail = ["Sealed", "Candling", "Dud removal", "Hatch day"]

// The 3D scene starts on the first sign the visitor is exploring, or this long after load
const INTENT_EVENTS = ["scroll", "wheel", "pointerdown", "keydown", "touchstart"] as const
const START_3D_AFTER_LOAD_MS = 4000
// How long the 3D scene may take from its first build step to its first frame before the
// still frames take over (this Pi, a slow machine, needs about 8 seconds on a wide screen
// counted from the first tap, which includes fetching three.js; this counts from after that)
const SCENE_TIMEOUT_MS = 12000

function Chapter({ progress, range, children }: { progress: MotionValue<number>; range: number[]; children: ReactNode }) {
  const opacity = useTransform(progress, range, [0, 1, 1, 0])
  const y = useTransform(opacity, [0, 1], [18, 0])
  const visibility = useTransform(opacity, (v) => (v < 0.02 ? "hidden" : "visible"))
  return (
    // phones: the caption sits right under the incubator; wide screens: centred beside it
    <motion.div aria-hidden="true" style={{ opacity, y, visibility }} className="absolute inset-x-0 top-0 side:top-1/2 side:-translate-y-1/2">
      {children}
    </motion.div>
  )
}

/** Still render of the 3D model: the first thing drawn, and what stays for visitors who get
 *  neither the live scene nor its still frames (a slow connection, or no JavaScript). */
function Poster() {
  return <img src={poster} width={1092} height={1100} alt="" fetchPriority="high" className="hero-poster" />
}

/** Runs `run` once when it is put on the page: the 3D scene's error boundary shows this in the scene's place */
function OnMount({ run }: { run: () => void }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(run, [])
  return null
}

type HeroProps = {
  /** the headline; the home page's default names the product, the product page's names the promise */
  title?: ReactNode
  lede?: string
  /** where "Watch the pitch" goes: the pitch lives on the home page */
  pitchHref?: string
}

export function Hero({
  title = (
    <>
      LifeLoop, the egg incubator that <span className="text-leaf-bright">candles itself.</span>
    </>
  ),
  lede = "It checks, turns and sorts every egg inside a sealed chamber, so small farms hatch more chicks with a fraction of the work.",
  pitchHref = "#pitch",
}: HeroProps = {}) {
  // The page is prerendered to HTML at build time, so the first browser render must
  // match it: device-dependent bits (WebGL, reduced motion) switch on after mount.
  const prefersReduced = useReducedMotion()
  const [mounted, setMounted] = useState(false)
  const [webgl, setWebgl] = useState(false)
  // the story's still frames are wanted instead: there is no GPU, or the device is a weak one
  const [frames, setFrames] = useState(false)
  // a frame is on screen, so the live scene over it (if it had started) can go
  const [framesUp, setFramesUp] = useState(false)
  // the 3D scene's first frame (or a still frame) is on screen, so the poster over it can fade out
  const [shown, setShown] = useState(false)
  // scripts/hero-frames.mjs renders the story to still frames: it pins the model's pose with this event
  const [pose, setPose] = useState<number>()
  useEffect(() => {
    const on = (e: Event) => setPose((e as CustomEvent<number>).detail)
    window.addEventListener("hero-pose", on)
    return () => window.removeEventListener("hero-pose", on)
  }, [])
  useEffect(() => {
    setMounted(true)
    // Fetch the 3D scene when the visitor first scrolls, taps or types, or a few seconds
    // after the page has loaded. Until then the poster (a still of the same model) shows,
    // so nothing visibly changes, and the page answers taps without three.js competing.
    // Visitors on a slow connection keep the poster. A device with no GPU, or one that drew
    // the scene too slowly before, gets the story's still frames instead of the scene.
    const idle = "requestIdleCallback" in window
    let started = false
    let timer = 0
    let id = 0
    const start = () => {
      if (started) return
      started = true
      stop()
      const check = () => {
        if (slowConnection()) return
        const gpu = hasWebGL()
        if (HAS_SEQUENCE && (!gpu || weakDevice())) setFrames(true)
        else setWebgl(gpu)
      }
      id = idle ? window.requestIdleCallback(check, { timeout: 300 }) : window.setTimeout(check, 50)
    }
    const onLoad = () => {
      timer = window.setTimeout(start, START_3D_AFTER_LOAD_MS)
    }
    const stop = () => {
      for (const e of INTENT_EVENTS) window.removeEventListener(e, start)
      window.removeEventListener("load", onLoad)
      window.clearTimeout(timer)
    }
    for (const e of INTENT_EVENTS) window.addEventListener(e, start, { passive: true })
    // a reload or Back that restores the scroll lands mid-story with no scroll event to come
    if (window.scrollY > 0) start()
    if (document.readyState === "complete") onLoad()
    else window.addEventListener("load", onLoad, { once: true })
    return () => {
      stop()
      if (idle) window.cancelIdleCallback(id)
      else window.clearTimeout(id)
    }
  }, [])
  const reduce = mounted && !!prefersReduced
  // the one pose a still hero shows: the opened-up view for reduced motion, or the frame being captured
  const fixed = reduce ? 0.28 : pose
  // phones render the 3D scene at a lower resolution
  const [lite, setLite] = useState(false)
  // side-by-side layout (the `side` variant in index.css), where the canvas runs under the navbar
  const [side, setSide] = useState(false)
  useEffect(() => {
    setLite(window.matchMedia("(max-width: 767px)").matches)
    const mq = window.matchMedia(SIDE_QUERY)
    const update = () => setSide(mq.matches)
    update()
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [])
  const ref = useRef<HTMLElement>(null)
  const inView = useInView(ref, { margin: "100px" })
  // three.js is fetched as soon as the scene is wanted, but the scene is put together only
  // while the hero is on screen and the page isn't scrolling (whenStill in hero/env.ts)
  const [build, setBuild] = useState(false)
  useEffect(() => {
    if (!webgl || build) return
    let live = true
    const chunk = loadCanvas()
    // (if the chunk fails to download, the poster stays)
    if (inView) chunk.then(whenStill).then(() => live && setBuild(true), () => {})
    else chunk.catch(() => {})
    return () => {
      live = false
    }
  }, [webgl, build, inView])
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] })
  // Phones scroll in quick flicks with no Lenis smoothing in front, so the story follows
  // the finger a little more closely there
  const progress = useSpring(scrollYProgress, lite ? { stiffness: 160, damping: 30, restDelta: 0.0005 } : { stiffness: 120, damping: 28, restDelta: 0.0005 })

  // The live scene measured itself as too slow for this device (hero/IncubatorCanvas.tsx):
  // remember that, and bring in the still frames. The scene stays until the first one is up.
  const onSlow = () => {
    noteWeakDevice()
    if (HAS_SEQUENCE) setFrames(true)
  }

  // A scene that has drawn nothing this long after it began to build, with the hero on
  // screen the whole time, is taking too long on this device: the same verdict.
  useEffect(() => {
    if (!HAS_SEQUENCE || !build || shown || frames || !inView) return
    const timer = window.setTimeout(onSlow, SCENE_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, shown, frames, inView])

  const [stage, setStage] = useState<Stage>(0)
  const [scan, setScan] = useState(-1)
  useEffect(() => {
    if (reduce) setStage(1) // static exploded view shows the stage-1 labels
  }, [reduce])
  useMotionValueEvent(progress, "change", (v) => {
    if (reduce) return
    const s = stageOf(v)
    setStage((prev) => (prev === s ? prev : s))
    const sc = scanOf(v)
    setScan((prev) => (prev === sc ? prev : sc))
  })

  const introOpacity = useTransform(progress, [0, 0.1, 0.15], [1, 1, 0])
  const introY = useTransform(introOpacity, [0, 1], [-14, 0])
  const introEvents = useTransform(introOpacity, (v) => (v < 0.3 ? "none" : "auto"))
  const cueOpacity = useTransform(progress, [0, 0.05], [1, 0])
  const railFill = useTransform(progress, [0.16, 1], [0, 1])

  // keyboard users tabbing into the faded headline get scrolled back to it
  const onIntroFocus = () => {
    if (!ref.current || progress.get() < 0.1) return
    window.scrollTo({ top: ref.current.offsetTop, behavior: reduce ? "auto" : "smooth" })
  }

  return (
    // motion-reduce: the prerendered HTML already has the static layout, so visitors with reduced
    // motion don't see the tall pinned hero collapse once the script has mounted
    <section id="top" ref={ref} className={cn("relative bg-ink text-on-ink", !reduce && "h-[280vh] side:h-[330vh] motion-reduce:h-auto")}>
      {/* phones: the incubator fills the space above the copy; wide screens: side by side.
          data-hero-box: the 3D canvas paints this box's background glow under itself (hero/IncubatorCanvas.tsx) */}
      <div data-hero-box className={cn("flex flex-col overflow-hidden side:block", reduce ? "relative h-svh" : "sticky top-0 h-svh motion-reduce:relative")}>
        {/* studio floor light under the product */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_36%_at_50%_38%,rgba(124,194,90,0.09),transparent_70%)] side:bg-[radial-gradient(ellipse_42%_48%_at_66%_58%,rgba(124,194,90,0.10),transparent_70%)]"
        />

        {/* the incubator */}
        <div aria-hidden="true" className="relative mt-16 min-h-0 flex-1 side:absolute side:inset-y-0 side:right-0 side:mt-0 side:w-[62%]">
          {/* the still frames, under the live scene: in the poster's own box, so they sit
              exactly where the poster does */}
          {frames && (
            <div className="hero-poster-box pointer-events-none absolute inset-0">
              <Suspense fallback={null}>
                <SequenceCanvas
                  progress={progress}
                  staticPose={fixed}
                  small={lite}
                  onShown={() => {
                    setFramesUp(true)
                    setShown(true)
                  }}
                />
              </Suspense>
            </div>
          )}
          {/* if the 3D scene fails (no WebGL context after all, say), the still frames take its place */}
          {build && !(frames && framesUp) && (
            <ErrorBoundary fallback={HAS_SEQUENCE ? <OnMount run={() => setFrames(true)} /> : undefined}>
              <Suspense fallback={null}>
                <IncubatorCanvas
                  progress={progress}
                  active={inView}
                  staticPose={fixed}
                  stage={pose != null ? stageOf(pose) : stage}
                  scan={pose != null ? scanOf(pose) : scan}
                  lite={lite}
                  side={side}
                  topInset={side ? 64 : 0}
                  onShown={() => setShown(true)}
                  onSlow={onSlow}
                />
              </Suspense>
            </ErrorBoundary>
          )}
          {/* over the canvas until the scene has drawn its first frame, then it fades out */}
          <div className={cn("hero-poster-box pointer-events-none absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none", shown && "opacity-0")}>
            <Poster />
          </div>
        </div>

        {/* copy */}
        <div className="container-page relative pt-2 pb-8 sm:pb-12 side:flex side:h-full side:flex-col side:justify-center side:pt-16 side:pb-0">
          <div className="relative side:min-h-[min(26rem,100%)] side:max-w-[min(30rem,44vw)]">
            {/* in the flow on phones (it sets the copy's height); centred on wide screens */}
            <motion.div
              style={reduce ? undefined : { opacity: introOpacity, y: introY, pointerEvents: introEvents }}
              onFocusCapture={onIntroFocus}
              className="relative side:absolute side:inset-x-0 side:top-1/2 side:-translate-y-1/2"
            >
              <p className="eyebrow flex items-center gap-2 text-[0.7rem] tracking-[0.08em] text-ink-muted min-[360px]:whitespace-nowrap sm:text-xs sm:tracking-[0.12em]">
                <Trophy className="h-3.5 w-3.5 shrink-0 text-yolk" aria-hidden="true" />
                1st place · Ontario AgRobotics finals
              </p>
              <h1 className="mt-4 text-[clamp(2.2rem,9.6vw,2.9rem)] leading-[0.98] tracking-[-0.04em] text-on-ink side:mt-5 side:text-[min(clamp(2.6rem,5.4vw,4.75rem),9.5svh)]">
                {title}
              </h1>
              <p className="mt-4 max-w-md text-[0.95rem] text-ink-muted sm:text-lg side:mt-5">{lede}</p>
              <div className="mt-6 flex flex-wrap gap-2 sm:gap-3 side:mt-7 print:hidden">
                <CtaGlare>
                  <ButtonLink href="#waitlist" variant="yolk" className="px-3 text-[0.9rem] sm:px-5 sm:text-[0.95rem]">
                    Join the waitlist
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </ButtonLink>
                </CtaGlare>
                <ButtonLink href={pitchHref} variant="outline-ink" className="px-3 text-[0.9rem] sm:px-5 sm:text-[0.95rem]">
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Watch the pitch
                </ButtonLink>
              </div>
            </motion.div>

            {/* the animated chapters exist only in the browser: the HTML carries the story once, in the list below */}
            {mounted &&
              !reduce &&
              chapters.map((c, i) => (
                <Chapter key={c.eyebrow} progress={progress} range={c.range}>
                  <p className="eyebrow text-leaf-bright">
                    {/* the label decodes like a scanner readout as its chapter comes in */}
                    {stage === i + 1 ? (
                      <DecryptedText text={c.eyebrow} animateOn="view" sequential speed={26} characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" encryptedClassName="opacity-50" />
                    ) : (
                      c.eyebrow
                    )}
                  </p>
                  <h2 className="mt-3 text-[clamp(2rem,8.6vw,2.6rem)] leading-[1] tracking-[-0.04em] text-on-ink side:mt-4 side:text-[min(clamp(2.2rem,4.4vw,3.6rem),8.5svh)]">{c.title}</h2>
                  <p className="mt-3 max-w-md text-[0.95rem] text-ink-muted sm:text-lg side:mt-4">{c.text}</p>
                  {c.cta && (
                    <CtaGlare className="mt-6">
                      <ButtonLink href="#waitlist" variant="yolk" tabIndex={-1}>
                        Join the waitlist
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </ButtonLink>
                    </CtaGlare>
                  )}
                </Chapter>
              ))}
          </div>
        </div>

        {/* the story as text: for screen readers, crawlers and browsers without JavaScript (the chapters above are visual only) */}
        <div className="sr-only">
          <h2>How LifeLoop works</h2>
          <ul>
            {chapters.map((c) => (
              <li key={c.eyebrow}>
                {c.title} {c.text}
              </li>
            ))}
          </ul>
        </div>

        {!reduce && (
          <>
            <motion.div aria-hidden="true" style={{ opacity: cueOpacity }} className="eyebrow absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-[0.66rem] text-ink-muted lg:flex">
              Scroll to explore
              <span className="relative h-8 w-px overflow-hidden bg-white/15">
                <span className="absolute inset-x-0 top-0 h-3 animate-[cue_1.6s_ease-in-out_infinite] bg-leaf-bright" />
              </span>
            </motion.div>
            <div aria-hidden="true" className="container-page absolute inset-x-0 bottom-6 hidden lg:block">
              <div className="ml-auto w-[min(26rem,40%)]">
                <div className="flex justify-between">
                  {rail.map((r) => (
                    <span key={r} className="eyebrow text-[0.6rem] text-ink-muted">
                      {r}
                    </span>
                  ))}
                </div>
                <div className="mt-2 h-px bg-white/15">
                  <motion.div style={{ scaleX: railFill }} className="h-px origin-left bg-leaf-bright" />
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
