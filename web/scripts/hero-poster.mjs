// Re-capture src/assets/hero-poster.webp after the 3D model changes: the poster is the
// closed incubator exactly as the canvas first draws it. Needs puppeteer-core (any dir
// that has it installed), /usr/bin/chromium and a GPU (the hero keeps the poster on
// software WebGL); serve a build first (npm run preview).
//   node scripts/hero-poster.mjs <dir-with-puppeteer-core> http://localhost:4173/ /tmp/poster.png
//   python3 scripts/hero-poster-webp.py /tmp/poster.png src/assets/hero-poster.webp
// (arguments: <dir-with-puppeteer-core> <url> <out.png>)
// Viewport 1761x1100 makes the side-by-side canvas exactly 1092x1100 CSS px (62% wide,
// full height), the poster's size; dpr 2 gives a sharp source to downscale from.
import { createRequire } from "node:module"
const [, , verifyDir, url, out] = process.argv
const puppeteer = createRequire(verifyDir + "/package.json")("puppeteer-core")
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--hide-scrollbars"],
})
const page = await browser.newPage()
await page.setViewport({ width: 1761, height: 1100, deviceScaleFactor: 2 })
// the real server's CSP refuses injected styles
await page.setBypassCSP(true)
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 180000 })
// hide the text and the current poster, then catch the scene's first frame: the hero marks
// the poster box opacity-0 as soon as it's drawn, before the idle sway has moved the model
await page.addStyleTag({ content: "header{display:none!important} #top .container-page, #top .eyebrow, #top .sr-only, #top .hero-poster-box{visibility:hidden!important}" })
await page.waitForSelector("#top .hero-poster-box.opacity-0", { timeout: 60000 })
const el = await page.$("#top canvas")
const box = await el.boundingBox()
console.log("canvas css px:", Math.round(box.width), "x", Math.round(box.height))
await el.screenshot({ path: out })
await browser.close()
console.log("captured", out)
