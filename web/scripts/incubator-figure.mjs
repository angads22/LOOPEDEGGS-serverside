// Capture the still behind the labelled figure in the Solution section
// (src/assets/figure/incubator-open-*.webp, drawn by src/components/IncubatorFigure.tsx):
// the 3D incubator in the hero's static opened-up pose, the one visitors who ask for
// reduced motion see. Capture it again whenever the 3D model's look changes, then check
// the label points in IncubatorFigure.tsx against the new picture.
// Needs playwright-core (any dir that has it installed), /usr/bin/chromium and a GPU (the
// hero keeps its poster on software WebGL); serve a build first (npm run preview).
//   node scripts/incubator-figure.mjs <dir-with-playwright-core> http://localhost:4173/ /tmp/figure.png
//   python3 -I scripts/incubator-figure.py /tmp/figure.png src/assets/figure
// Viewport 1761x1100 makes the side-by-side canvas 1092x1100 CSS px, as for the poster
// (scripts/hero-poster.mjs); the whole viewport is saved at 2x and the canvas is cut out
// of it afterwards, because a clipped screenshot of a still WebGL canvas can come out blank.
import { createRequire } from "node:module"
const [, , dir, url, out] = process.argv
if (!dir || !url || !out) {
  console.error("usage: node scripts/incubator-figure.mjs <dir-with-playwright-core> <url> <out.png>")
  process.exit(2)
}
const { chromium } = createRequire(dir + "/package.json")("playwright-core")
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--hide-scrollbars"] })
// bypassCSP: the real server's policy refuses injected styles
const context = await browser.newContext({ viewport: { width: 1761, height: 1100 }, deviceScaleFactor: 2, reducedMotion: "reduce", bypassCSP: true })
const page = await context.newPage()
await page.goto(url, { waitUntil: "load", timeout: 180000 })
// the 3D scene starts on the first sign of interest
await page.mouse.move(900, 500)
await page.mouse.wheel(0, 1)
// the hero marks the poster box opacity-0 once the scene has drawn its first frame
await page.waitForSelector("#top .hero-poster-box.opacity-0", { timeout: 120000 })
// hide the navbar, the text, the part labels and the poster; leave the scene a moment to settle
await page.addStyleTag({ content: "header{display:none!important} #top .container-page, #top .eyebrow, #top .sr-only, #top .hero-poster-box{visibility:hidden!important}" })
await page.waitForTimeout(4000)
const box = await page.locator("#top canvas").boundingBox()
console.log("canvas css px:", Math.round(box.width), "x", Math.round(box.height), "at x", Math.round(box.x))
await page.screenshot({ path: out })
await browser.close()
console.log("captured", out)
