// How smoothly the hero's scroll story runs on a slowed-down device: the live 3D model
// against its still frames (see HERO-SEQUENCE.md). It scrolls the whole story at a steady
// pace inside the page and reports the gaps between the frames the browser drew.
//   node scripts/hero-smoothness.mjs <dir-with-playwright-core> http://127.0.0.1:8094/ [cpu-slowdown ...]
// Each slowdown (default 1 4 6) is Chrome's CPU throttle; it does not slow the GPU, so on a
// machine with a weak GPU the live model's numbers are that GPU's. Needs /usr/bin/chromium.
import { createRequire } from "node:module"
const [, , dir, url, ...rates] = process.argv
if (!dir || !url) {
  console.error("usage: node scripts/hero-smoothness.mjs <dir-with-playwright-core> <url> [cpu-slowdown ...]")
  process.exit(1)
}
const { chromium } = createRequire(dir + "/package.json")("playwright-core")
const SCROLL_MS = 9000

async function run(mode, rate) {
  const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true, args: ["--hide-scrollbars"] })
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  if (mode === "frames") await context.addInitScript(() => localStorage.setItem("lifeloop-weak-device", JSON.stringify({ weak: true, at: Date.now() })))
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate })
  await page.goto(url, { waitUntil: "load", timeout: 120000 })
  const t0 = Date.now()
  await page.touchscreen.tap(200, 300)
  let ready = null
  try {
    await page.waitForSelector("#top .hero-poster-box.opacity-0", { timeout: 90000 })
    ready = Date.now() - t0
  } catch {
    // the scene never drew: the scroll below is of the poster
  }
  await page.waitForTimeout(1500)
  const r = await page.evaluate(
    (ms) =>
      new Promise((done) => {
        const total = document.querySelector("#top").offsetHeight - innerHeight
        const gaps = []
        const seen = new Set()
        const start = performance.now()
        let last = start
        const tick = (now) => {
          gaps.push(now - last)
          last = now
          const seq = document.querySelector("#top canvas.hero-poster")
          if (seq) seen.add(seq.dataset.frame)
          const t = Math.min(1, (now - start) / ms)
          scrollTo({ top: total * t, behavior: "instant" })
          if (t < 1) requestAnimationFrame(tick)
          else {
            gaps.shift()
            const s = [...gaps].sort((a, b) => a - b)
            done({
              drawn: gaps.length,
              median: s[s.length >> 1],
              p95: s[Math.floor(s.length * 0.95)],
              worst: s[s.length - 1],
              over50: gaps.filter((g) => g > 50).length,
              stills: seen.size,
              live: [...document.querySelectorAll("#top canvas")].some((c) => !c.classList.contains("hero-poster")),
            })
          }
        }
        requestAnimationFrame(tick)
      }),
    SCROLL_MS
  )
  await browser.close()
  const f = (v) => v.toFixed(0).padStart(4)
  console.log(
    `${mode.padEnd(6)} cpu ${rate}x  ready ${ready == null ? "never" : (ready / 1000).toFixed(1) + " s"}`.padEnd(34) +
      `${f(1000 / r.median)} fps  median ${f(r.median)} ms  95th ${f(r.p95)} ms  worst ${f(r.worst)} ms  over 50 ms: ${String(r.over50).padStart(3)} of ${r.drawn}` +
      (mode === "frames" ? `  stills shown: ${r.stills}` : `  live at the end: ${r.live}`)
  )
}

for (const rate of rates.length ? rates.map(Number) : [1, 4, 6]) {
  await run("frames", rate)
  await run("live", rate)
}
