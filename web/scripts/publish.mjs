// Puts a finished build live. `npm run build` builds into web/.stage and runs this as its
// last step, so a build that fails on the way leaves the folder the server is serving
// (../public) exactly as it was, and a good one is swapped in within milliseconds.
//   node scripts/publish.mjs [stageDir] [destDir]   (defaults: web/.stage and ../public)
// Give it another destDir to rehearse against a copy of public/. The stage folder is
// deleted once it has been published.
// Only the build's own files are written: assets/, the .html pages, llms.txt, llms-full.txt,
// sitemap.xml and what static/ holds (img/, proof/, favicon.ico, robots.txt). eggOS (hub.html,
// js/, css/) and the server's other files are never touched, and nothing outside assets/ is
// ever deleted.
// The assets of the build that was live until now stay for one more publish, so a visitor
// who opened a page just before a deploy can still fetch the scripts and photos it names.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const stage = resolve(process.argv[2] ?? fileURLToPath(new URL("../.stage", import.meta.url)))
const dest = resolve(process.argv[3] ?? fileURLToPath(new URL("../../public", import.meta.url)))
const stageAssets = join(stage, "assets")
const destAssets = join(dest, "assets")
// the asset names of the last published build (a dotfile: the server doesn't serve those)
const listFile = join(destAssets, ".build.json")

const filesIn = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => e.name)
    : []
// written aside and renamed in, so the running server never sends a half-written file
const place = (from, to) => {
  copyFileSync(from, to + ".tmp")
  renameSync(to + ".tmp", to)
}

// A stage with no index.html or no assets is not a build. One whose index.html is still the
// empty app shell was left behind by a build that failed before the pages were prerendered.
const assets = filesIn(stageAssets).sort()
const index = join(stage, "index.html")
if (!existsSync(index) || assets.length === 0 || readFileSync(index, "utf8").includes('<div id="root"></div>')) {
  console.error(`publish: no finished build in ${stage} (index.html or assets/ is missing, or the pages were not prerendered). Nothing was changed.`)
  process.exit(1)
}

// 1. The new assets first. A name carries a hash of the file's content, so one that is
//    already there is the same file and is left alone.
mkdirSync(destAssets, { recursive: true })
const before = filesIn(destAssets)
const fresh = assets.filter((name) => !before.includes(name))
for (const name of fresh) place(join(stageAssets, name), join(destAssets, name))

// 2. The site's own images and icons (copied from static/ by Vite), file by file. They are
//    overwritten in place, never removed: an old page may still name one.
const dirsIn = (dir) => readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
const placeTree = (from, to) => {
  mkdirSync(to, { recursive: true })
  for (const name of filesIn(from)) place(join(from, name), join(to, name))
  for (const name of dirsIn(from)) placeTree(join(from, name), join(to, name))
}
for (const name of dirsIn(stage).filter((name) => name !== "assets")) placeTree(join(stage, name), join(dest, name))

// 3. Then the top-level files, and the pages last: a page goes live only once every file it
//    names is in place.
const top = filesIn(stage)
const pages = top.filter((name) => name.endsWith(".html"))
for (const name of [...top.filter((name) => !pages.includes(name)), ...pages]) place(join(stage, name), join(dest, name))

// 4. Keep this build's assets and those of the build that was live until now, and remove
//    the rest. With no list yet (the first publish) or an unreadable one, everything that
//    was there is kept. Publishing the same build again brings nothing new, so it removes
//    nothing either: the build before it is still the previous one.
let previous = before
try {
  const list = JSON.parse(readFileSync(listFile, "utf8"))
  if (Array.isArray(list)) previous = list
} catch {}
// (the new list is saved before anything is removed: if this stops in between, the list is
// right and the next publish removes what is left over)
writeFileSync(listFile + ".tmp", JSON.stringify(assets, null, 1) + "\n")
renameSync(listFile + ".tmp", listFile)
const keep = new Set([...assets, ...previous, ".build.json"])
const old = fresh.length ? filesIn(destAssets).filter((name) => !keep.has(name)) : []
for (const name of old) unlinkSync(join(destAssets, name))

// 5. The stage has done its job
rmSync(stage, { recursive: true, force: true })
console.log(`publish: ${pages.length} pages, ${top.length - pages.length} text files and ${assets.length} assets (${fresh.length} new) are live in ${dest}; ${old.length} old files removed`)
