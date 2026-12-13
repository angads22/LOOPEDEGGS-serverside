// Render the hero's scroll story to still frames, for devices the live 3D model is too
// much for (see HERO-SEQUENCE.md). It opens a served build in headless Chromium, pins the
// model at evenly spaced points of the story (the "hero-pose" event in sections/Hero.tsx)
// and photographs the canvas at each one. Needs playwright-core (any folder that has it
// installed), /usr/bin/chromium and a GPU: on software WebGL the hero never starts the scene.
//   node scripts/hero-frames.mjs <dir-with-playwright-core> http://127.0.0.1:8094/ <out-dir> [frames]
//   python3 scripts/hero-frames.py <out-dir>
// The viewport is the poster's (scripts/hero-poster.mjs): 1761x1100 makes the side-by-side
// canvas exactly 1092x1100 CSS px, so every frame is the picture the poster is.
import { createRequire } from "node:module"
import { mkdirSync, writeFileSync } from "node:fs"
const [, , dir, url, out, count = "97"] = process.argv
if (!dir || !url || !out) {
  console.error("usage: node scripts/hero-frames.mjs <dir-with-playwright-core> <url> <out-dir> [frames]")
  process.exit(1)
}
const frames = Number(count)
const { chromium } = createRequire(dir + "/package.json")("playwright-core")
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true, args: ["--hide-scrollbars"] })
// the real server's CSP refuses injected styles
const context = await browser.newContext({ viewport: { width: 1761, height: 1100 }, deviceScaleFactor: 1, bypassCSP: true })
const page = await context.newPage()
await page.goto(url, { waitUntil: "load", timeout: 180000 })
// the scene starts on the first sign of a visitor
await page.mouse.move(400, 400)
await page.mouse.down()
await page.mouse.up()
await page.waitForSelector("#top .hero-poster-box.opacity-0", { timeout: 120000 })
// only the canvas: no text, no poster, no part labels (those are HTML laid over the canvas)
await page.addStyleTag({
  content: "header{display:none!important} #top .container-page, #top .eyebrow, #top .sr-only, #top .hero-poster-box, #top canvas ~ div{visibility:hidden!important}",
})
const canvas = page.locator("#top canvas").first()
const box = await canvas.boundingBox()
console.log("canvas css px:", Math.round(box.width), "x", Math.round(box.height))
const settled = () => page.evaluate(() => new Promise((done) => {
  let n = 0
  const tick = () => (++n < 10 ? requestAnimationFrame(tick) : done())
  requestAnimationFrame(tick)
}))
for (let i = 0; i < frames; i++) {
  const p = i / (frames - 1)
  await page.evaluate((v) => window.dispatchEvent(new CustomEvent("hero-pose", { detail: v })), p)
  await settled()
  // the whole viewport, cropped to the canvas afterwards: a clipped screenshot of a canvas
  // that isn't redrawing can come out blank
  await page.screenshot({ path: `${out}/${String(i + 1).padStart(3, "0")}.png` })
  if (i % 16 === 0) console.log(`frame ${i + 1}/${frames}  p=${p.toFixed(3)}`)
}
writeFileSync(`${out}/box.json`, JSON.stringify({ x: box.x, y: box.y, w: box.width, h: box.height, frames }))
await browser.close()
console.log("captured", frames, "frames in", out)
