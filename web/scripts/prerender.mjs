// Prerender every page into the staged build (web/.stage/<file>, which scripts/publish.mjs
// then puts into public/) so the HTML itself contains the content (search engines, link
// previews, view-source, no-JS visitors). The browser then hydrates it (see src/main.tsx).
// The built index.html is the template: the same scripts and styles serve every page,
// only the <head> text and the markup differ.
// It also writes llms-full.txt, the whole site as plain text for AI assistants.
import { readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const webDir = fileURLToPath(new URL("..", import.meta.url))
const ssrDir = webDir + ".ssr"
// Everything is written next to the built index.html. Another build can be prerendered
// by naming its index: node scripts/prerender.mjs /path/to/index.html
const indexPath = process.argv[2] ?? fileURLToPath(new URL("../.stage/index.html", import.meta.url))
const outDir = dirname(indexPath)
const SITE = "https://loopedeggs.ca"
// The same day stamp as __BUILD_DATE__ in vite.config.ts (the footer's "Updated" date);
// npm run build sets BUILD_DATE so both builds and this script agree
const BUILD_DATE = process.env.BUILD_DATE ?? new Date().toISOString().slice(0, 10)
// When each page first went live, for WebPage.datePublished (the site dates from the first commit)
const PUBLISHED = { "/": "2026-04-27", "/product": "2026-10-17", "/story": "2026-10-17", "/contact": "2026-10-17" }
const ORG = { "@id": SITE + "/#organization" }

const { render, pageMeta } = await import(pathToFileURL(ssrDir + "/entry-server.js").href)
// The prerendered HTML shows the whole page without JavaScript, so the app's scripts can
// wait for the stylesheet, fonts and hero image: fetch them at low priority
const template = (await readFile(indexPath, "utf8")).replace(/<(script type="module"|link rel="modulepreload")/g, '<$1 fetchpriority="low"')
const placeholder = '<div id="root"></div>'
if (!template.includes(placeholder)) throw new Error("prerender: #root placeholder not found in " + indexPath)

// No <link rel="preload" as="font"> here: WebKit fetches same-origin fonts without CORS
// and ignores a crossorigin preload (so Safari downloaded each font twice), while
// Chromium needs the crossorigin one. The stylesheet discovers the fonts soon enough.

const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")
const shortTitle = (title) => title.replace(/ · LifeLoop$/, "")
const ldScript = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>\n  `
// Page text goes in through replacer functions, here and below: in a plain replacement
// string a "$" is special, so a price like "$1,499" in a title or description would
// splice a piece of the template into the page.
const withLd = (html, ...nodes) => html.replace("</head>", () => nodes.map(ldScript).join("") + "</head>")

/** A WebPage node: the page's dates and authorship, which search and AI engines look for. */
function webPageLd(page) {
  const url = SITE + page.path
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": url + "#webpage",
    url,
    name: shortTitle(page.title),
    description: page.description,
    inLanguage: "en",
    isPartOf: { "@id": SITE + "/#website" },
    about: ORG,
    publisher: ORG,
    author: ORG,
    datePublished: PUBLISHED[page.path] ?? BUILD_DATE,
    dateModified: BUILD_DATE,
  }
}

/** The home page's <head>, retold for one of the other pages: its own title, description and address. */
function headFor(page) {
  const url = SITE + page.path
  const title = attr(page.title)
  const description = attr(page.description)
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE + "/" },
      { "@type": "ListItem", position: 2, name: shortTitle(page.title), item: url },
    ],
  }
  const head = template
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, (_m, a, b) => a + description + b)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, (_m, a, b) => a + url + b)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, (_m, a, b) => a + url + b)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, (_m, a, b) => a + title + b)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, (_m, a, b) => a + description + b)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, (_m, a, b) => a + title + b)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, (_m, a, b) => a + description + b)
  return withLd(head, crumbs, webPageLd(page))
}

// ---- llms-full.txt: a page's <main> as markdown-ish text --------------------------------
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"])
const BLOCK = new Set(["p", "div", "section", "article", "header", "footer", "nav", "main", "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "figure", "figcaption", "details", "summary", "table", "tr", "dl", "dt", "dd", "address"])
const SKIP = new Set(["script", "style", "svg", "noscript", "template", "head"])
const decode = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, "&")

/** Headings, paragraphs, list items and links of the page's <main>; scripts, SVG and aria-hidden decoration are left out. */
function pageText(markup) {
  const main = markup.match(/<main[\s>][\s\S]*?<\/main>/)?.[0] ?? markup
  const lines = []
  let line = ""
  const flush = () => {
    const t = line
      .replace(/\s+/g, " ")
      .replace(/\[\s+/g, "[")
      .replace(/\s+\]\(/g, "](")
      .replace(/\s+([.,;:!?)])/g, "$1")
      .trim()
    if (t) lines.push(t)
    line = ""
  }
  // Sibling inline elements have no whitespace between them in rendered React markup
  const gap = () => {
    if (line && !/[\s[(]$/.test(line)) line += " "
  }
  const stack = []
  let skipDepth = 0
  const token = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)((?:\s+[^\s=>]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g
  let m
  while ((m = token.exec(main))) {
    if (m[0].startsWith("<!--")) continue
    if (m[1]) {
      const tag = m[1].toLowerCase()
      const i = stack.map((s) => s.tag).lastIndexOf(tag)
      if (i === -1) continue
      const popped = stack.splice(i)
      for (const el of popped) if (el.skip) skipDepth--
      if (skipDepth === 0) {
        line += popped[0].suffix
        if (BLOCK.has(tag)) flush()
        else gap()
        if (popped[0].blockLink) {
          flush()
          lines.push(`Link: ${popped[0].blockLink}`)
        }
      }
      continue
    }
    if (m[2]) {
      const tag = m[2].toLowerCase()
      const attrs = m[3] || ""
      if (m[4] === "/" || VOID.has(tag)) {
        if (tag === "br" && skipDepth === 0) line += " "
        continue
      }
      const el = { tag, skip: SKIP.has(tag) || /\saria-hidden="true"/.test(attrs), suffix: "", blockLink: "" }
      if (el.skip) skipDepth++
      else if (skipDepth === 0) {
        if (BLOCK.has(tag)) flush()
        else gap()
        if (/^h[1-6]$/.test(tag)) line += "#".repeat(Number(tag[1]) + 2) + " "
        else if (tag === "li") line += "- "
        else if (tag === "summary") {
          line += "**"
          el.suffix = "**"
        } else if (tag === "a") {
          const href = attrs.match(/\shref="([^"]*)"/)?.[1]
          if (href && !href.startsWith("#") && !href.startsWith("javascript:")) {
            const abs = new URL(href, SITE + "/").href
            const rest = main.slice(token.lastIndex)
            const inner = rest.slice(0, rest.search(/<\/a\s*>/) >>> 0)
            if (/<(h[1-6]|p|div|ul|ol|li|section)[\s>]/.test(inner)) el.blockLink = abs
            else {
              line += "["
              el.suffix = `](${abs})`
            }
          }
        }
      }
      stack.push(el)
      continue
    }
    if (m[5] && skipDepth === 0) line += decode(m[5])
  }
  flush()
  return lines.join("\n")
}

const fullText = []
for (const page of pageMeta) {
  const markup = render(page.path)
  // renderToString swallows an error inside a Suspense boundary and writes an empty,
  // client-rendered boundary instead (Layout wraps <main> in one): stop the build
  if (markup.includes("<!--$!-->")) throw new Error(`prerender: ${page.path} failed to render on the server (empty Suspense boundary)`)
  const html = page.path === "/" ? withLd(template, webPageLd(page)) : headFor(page)
  await writeFile(join(outDir, page.file), html.replace(placeholder, () => `<div id="root">${markup}</div>`))
  console.log(`prerendered ${page.path} -> ${page.file} (${(markup.length / 1024).toFixed(1)} KB of markup)`)
  fullText.push(`## ${shortTitle(page.title)}\n${SITE + page.path}\n\n${pageText(markup)}`)
}
await rm(ssrDir, { recursive: true, force: true })

// The legal pages are static HTML that Vite built into the same directory
for (const legal of [
  { path: "/privacy", file: "privacy.html", title: "Privacy Policy" },
  { path: "/terms", file: "terms.html", title: "Terms and Conditions" },
]) {
  try {
    const html = await readFile(join(outDir, legal.file), "utf8")
    fullText.push(`## ${legal.title}\n${SITE + legal.path}\n\n${pageText(html)}`)
  } catch {
    console.log(`llms-full.txt: ${legal.file} not in ${outDir}, skipped`)
  }
}
const full = `# LifeLoop\n\n> The complete text of loopedeggs.ca in one file, for AI assistants and agents. The short map is https://loopedeggs.ca/llms.txt. Generated ${BUILD_DATE}.\n\n${fullText.join("\n\n")}\n`
await writeFile(join(outDir, "llms-full.txt"), full)
console.log(`llms-full.txt: ${(full.length / 1024).toFixed(1)} KB from ${fullText.length} pages`)

// llms.txt is hand-written in web/llms.txt (not in static/, so it stays next to the other text it
// describes); it is published next to llms-full.txt
await writeFile(join(outDir, "llms.txt"), await readFile(join(webDir, "llms.txt"), "utf8"))

// sitemap.xml is hand-written in web/sitemap.xml too; the published copy tells search engines
// these pages changed on the day of the build (public/ output is ignored by git, so a deploy
// never leaves the checkout dirty)
{
  const today = BUILD_DATE
  let sitemap = await readFile(join(webDir, "sitemap.xml"), "utf8")
  const pages = [...pageMeta, { path: "/privacy" }, { path: "/terms" }]
  for (const page of pages) {
    const loc = (SITE + page.path).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    sitemap = sitemap.replace(new RegExp(`(<loc>${loc}</loc>\\s*<lastmod>)[^<]*(</lastmod>)`), `$1${today}$2`)
  }
  await writeFile(join(outDir, "sitemap.xml"), sitemap)
  console.log(`sitemap: lastmod ${today} for ${pages.map((p) => p.path).join(", ")}`)
}
