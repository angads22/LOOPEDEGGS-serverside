// Brotli-compresses the build's scripts and styles once, at the highest level, so the
// server can send them about a fifth smaller than its on-the-fly compression (server.js
// serves the .br file to browsers that accept it). Runs in `npm run build` straight after
// the client build, which has already put pages naming these files in place.
import { readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { brotliCompressSync, constants } from "node:zlib"

const dir = new URL("../../public/assets/", import.meta.url)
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
  // written aside and renamed in, so the running server never sends a half-written file
  const tmp = new URL(`${name}.br.tmp`, dir)
  writeFileSync(tmp, br)
  renameSync(tmp, new URL(`${name}.br`, dir))
  raw += data.length
  packed += br.length
}
console.log(`precompress: ${Math.round(raw / 1024)} KB of scripts and styles -> ${Math.round(packed / 1024)} KB brotli`)
