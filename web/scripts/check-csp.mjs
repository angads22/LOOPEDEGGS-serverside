// The server's Content-Security-Policy allows the pages' few inline <script> and <style>
// blocks by hash (server.js). Run before a build: if a page's inline block changed and
// server.js wasn't updated, it stops here, before the old site is touched, and prints
// the hash to add. (Vite copies these blocks into the built pages unchanged.)
import { readFile } from "node:fs/promises"
import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"

const webDir = fileURLToPath(new URL("..", import.meta.url))
// web/ sits inside the server's folder, so server.js is one folder up
const server = await readFile(new URL("../../server.js", import.meta.url), "utf8").catch(() => {
  console.error("check-csp: ../server.js not found. Build the site from web/ inside the server's folder.")
  process.exit(1)
})
const hash = (text) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`

const missing = []
for (const file of ["index.html", "privacy.html", "terms.html", "404.html"]) {
  const html = await readFile(webDir + file, "utf8")
  // inline scripts the browser runs (not JSON-LD data blocks, not external files)
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=/.test(attrs) || /type="application\/ld\+json"/.test(attrs)) continue
    if (!server.includes(hash(body))) missing.push(`${file}: inline <script> needs ${hash(body)} in scriptSrc`)
  }
  for (const [, body] of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
    if (!server.includes(hash(body))) missing.push(`${file}: inline <style> needs ${hash(body)} in styleSrcElem`)
  }
}
if (missing.length) {
  console.error("check-csp: server.js doesn't allow these inline blocks, so browsers would refuse them:\n  " + missing.join("\n  "))
  process.exit(1)
}
console.log("check-csp: every inline script and style is allowed by server.js")
