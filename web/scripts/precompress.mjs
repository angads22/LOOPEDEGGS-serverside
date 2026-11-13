// Brotli-compresses the build's scripts and styles once, at the highest level, so the
// server can send them about a fifth smaller than its on-the-fly compression (server.js
// serves the .br file to browsers that accept it). Runs in `npm run build` straight after
// the client build, on the staged build (web/.stage/assets), so the .br files are published
// together with the files they belong to (scripts/publish.mjs).
//   node scripts/precompress.mjs [assetsDir]
import { readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { brotliCompressSync, constants } from "node:zlib"

// (the trailing slash makes the file names below resolve inside the folder)
const dir = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + "/") : new URL("../.stage/assets/", import.meta.url)
let raw = 0
let packed = 0
for (const name of readdirSync(dir)) {
  if (!/\.(js|css)$/.test(name)) continue
  const data = readFileSync(new URL(name, dir))
  const br = brotliCompressSync(data, {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
      [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
      [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
    },
  })
  // written aside and renamed in, so a half-written file never carries the final name
  // (the folder given may be one the server is reading)
  const tmp = new URL(`${name}.br.tmp`, dir)
  writeFileSync(tmp, br)
  renameSync(tmp, new URL(`${name}.br`, dir))
  raw += data.length
  packed += br.length
}
console.log(`precompress: ${Math.round(raw / 1024)} KB of scripts and styles -> ${Math.round(packed / 1024)} KB brotli`)
