// Browser checks the hero (sections/Hero.tsx) needs before it can show the 3D scene

// keep in sync with @custom-variant side in index.css
export const SIDE_QUERY = "(min-width: 64rem), (orientation: landscape) and (max-height: 32rem)"

/** WebGL2 on a real GPU. three.js no longer draws with WebGL1, and without a GPU the
 *  browser falls back to a software renderer that would draw the scene at a few frames a
 *  second, so those visitors keep the poster. */
export function hasWebGL() {
  try {
    const c = document.createElement("canvas")
    const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true })
    // release the test context now rather than whenever it's garbage collected
    gl?.getExtension("WEBGL_lose_context")?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

type NetworkInformation = { saveData?: boolean; effectiveType?: string }
// Below this many bytes a millisecond (about 150 KB/s), three.js would take seconds to arrive
const SLOW_BYTES_PER_MS = 150
// The last verdict, kept a week for visits when everything comes from the cache
const SLOW_KEY = "lifeloop-slow-connection"
const REMEMBER_MS = 7 * 24 * 60 * 60 * 1000

/** How fast the connection carried `anchor` and whatever downloaded alongside it, in bytes
 *  a millisecond (one response alone gets only its share of the link). Only responses
 *  that crossed the network count: not the cache, nor a 304 that only revalidated. */
function linkRate(anchor?: PerformanceEntry) {
  const crossed = (e: PerformanceResourceTiming) => e.transferSize > e.encodedBodySize && e.responseEnd > 0
  const a = anchor as PerformanceResourceTiming | undefined
  if (!a || !crossed(a) || a.encodedBodySize < 4096) return
  const all = [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")] as PerformanceResourceTiming[]
  const along = all.filter((e) => crossed(e) && e.responseStart < a.responseEnd && e.responseEnd > a.responseStart)
  const ms = Math.max(...along.map((e) => e.responseEnd)) - Math.min(...along.map((e) => e.responseStart))
  return ms > 0 ? along.reduce((n, e) => n + e.encodedBodySize, 0) / ms : undefined
}

function remember(slow: boolean) {
  try {
    localStorage.setItem(SLOW_KEY, JSON.stringify({ slow, at: Date.now() }))
  } catch {
    // storage blocked: this visit still goes by what it measured
  }
}

function remembered() {
  try {
    const v = JSON.parse(localStorage.getItem(SLOW_KEY) ?? "null")
    return v?.slow === true && Date.now() - v.at < REMEMBER_MS
  } catch {
    return false
  }
}

/** A connection too slow (or metered) for the 3D scene's 200 KB of three.js: those
 *  visitors keep the poster, a still of the same model. Chrome describes the connection;
 *  Safari doesn't, so it's also judged by how fast this page's own script, or else the
 *  page itself, came down, and on a visit with nothing to time, by the last verdict. */
export function slowConnection() {
  const c = (navigator as Navigator & { connection?: NetworkInformation }).connection
  if (c?.saveData || /2g|3g/.test(c?.effectiveType ?? "")) return true
  const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src
  const rate = linkRate(src ? performance.getEntriesByName(src)[0] : undefined) ?? linkRate(performance.getEntriesByType("navigation")[0])
  if (rate === undefined) return remembered()
  const slow = rate < SLOW_BYTES_PER_MS
  remember(slow)
  return slow
}

/** Times the 3D scene's own download, for the next visit, when it will come from the cache */
export function noteDownload(url: string) {
  const rate = linkRate(performance.getEntriesByName(url)[0])
  if (rate !== undefined) remember(rate < SLOW_BYTES_PER_MS)
}

// A device the live 3D model drew too slowly on, kept a month: its next visits go straight
// to the story's still frames (hero/SequenceCanvas.tsx) and never fetch three.js
const WEAK_KEY = "lifeloop-weak-device"
const WEAK_MS = 30 * 24 * 60 * 60 * 1000

/** A device better served by the still frames than the live model: one that drew the model
 *  too slowly before (see noteWeakDevice), or that Chrome says has 2 GB of memory or less. */
export function weakDevice() {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  if (memory !== undefined && memory <= 2) return true
  try {
    const v = JSON.parse(localStorage.getItem(WEAK_KEY) ?? "null")
    return v?.weak === true && Date.now() - v.at < WEAK_MS
  } catch {
    return false
  }
}

/** The live model ran too slowly here (IncubatorCanvas measured it while it was scrolled) */
export function noteWeakDevice() {
  try {
    localStorage.setItem(WEAK_KEY, JSON.stringify({ weak: true, at: Date.now() }))
  } catch {
    // storage blocked: this visit still switches to the frames
  }
}

// When the page last scrolled, and how long it must then be still before the 3D scene's next build step
let lastScroll = -Infinity
const STILL_MS = 250
if (typeof window !== "undefined") window.addEventListener("scroll", () => (lastScroll = performance.now()), { passive: true })

/** Resolves in a new task once the page has stopped scrolling for a moment. Assembling the
 *  3D scene mid-scroll made the page stutter, most of all when a slow connection delivered
 *  three.js after the visitor had started scrolling. */
export function whenStill() {
  return new Promise<void>((resolve) => {
    const check = () => {
      const wait = lastScroll + STILL_MS - performance.now()
      if (wait <= 0) resolve()
      else setTimeout(check, wait)
    }
    setTimeout(check)
  })
}

/** Each build step of the 3D scene starts in a new task, so the browser can paint and
 *  handle input in between, and only while the page is still */
export const nextTask = whenStill
