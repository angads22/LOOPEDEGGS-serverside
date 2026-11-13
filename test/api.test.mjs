#!/usr/bin/env node
// Integration test for the LifeLoop server. It starts its own copy of server.js on a spare
// port, with a temporary data folder and throwaway secrets, runs every check against that
// copy and stops it again. It never reads .env, never touches data/ and never talks to the
// server on port 3000, so it is safe to run on the machine that hosts the live site.
//   npm test                    from the repo root
//   TEST_PORT=3990 npm test     if port 3995 is taken
// The page checks need a built site (cd web && npm run build); without one they are skipped.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import net from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

const srvDir = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))
if (!fs.existsSync(path.join(srvDir, 'server.js'))) { console.error('usage: node test/api.test.mjs [server dir]'); process.exit(2) }
const PORT = Number(process.env.TEST_PORT || 3995)
if (PORT === 3000) { console.error('port 3000 is the live server: pick another TEST_PORT'); process.exit(2) }
// Pages are build output (web/ builds them into public/); a fresh checkout has none yet
const built = fs.existsSync(path.join(srvDir, 'public', 'index.html'))
const BASE = `http://127.0.0.1:${PORT}`
const require = createRequire(path.join(srvDir, 'package.json'))
const { WebSocket } = require('ws')

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lifeloop-test-'))
const logFile = path.join(dataDir, 'server.log')
const ADMIN = crypto.randomBytes(24).toString('hex')
const env = {
  PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'production', PORT: String(PORT),
  DATA_DIR: dataDir, ADMIN_TOKEN: ADMIN, TOKEN_PEPPER: crypto.randomBytes(16).toString('hex'),
  ALLOWED_ORIGINS: BASE, PHOTO_MAX_IMAGE_BYTES: '200000', DISK_MIN_FREE_BYTES: '1048576',
  DEVICE_WS_AUTH_TIMEOUT_MS: '1500',
}

let child = null
// However the run ends, the server it started stops and its data folder goes
process.on('exit', () => {
  try { if (child && !child.exited) child.kill('SIGKILL') } catch { /* already gone */ }
  try { fs.rmSync(dataDir, { recursive: true, force: true }) } catch { /* already gone */ }
})
let crashes = 0
const sleep = ms => new Promise(r => setTimeout(r, ms))
let ipn = 0
const ip = () => `10.77.${(ipn >> 8) & 255}.${ipn++ & 255}`

async function start() {
  const out = fs.openSync(logFile, 'a')
  child = spawn(process.execPath, ['server.js'], { cwd: srvDir, env, stdio: ['ignore', out, out] })
  child.on('exit', (code, sig) => { child.exited = { code, sig } })
  for (let i = 0; i < 60; i++) {
    await sleep(250)
    if (child.exited) throw new Error(`server exited at start: ${JSON.stringify(child.exited)}`)
    try { const r = await fetch(BASE + '/api/health', { headers: { 'CF-Connecting-IP': ip() } }); if (r.ok) return } catch { /* not up yet */ }
  }
  throw new Error('server did not come up')
}
// True if the server survived. If it died it is started again, so later checks still run
async function alive() {
  await sleep(150)
  if (child.exited) { crashes++; await start(); return false }
  try { const r = await fetch(BASE + '/api/health', { headers: { 'CF-Connecting-IP': ip() } }); return r.ok } catch { return false }
}

async function http(method, p, { headers = {}, json, body, from } = {}) {
  const h = { 'CF-Connecting-IP': from || ip(), ...headers }
  let b = body
  if (json !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(json) }
  const res = await fetch(BASE + p, { method, headers: h, body: b, redirect: 'manual' })
  const buf = Buffer.from(await res.arrayBuffer())
  const text = buf.toString('utf8')
  let data = null; try { data = JSON.parse(text) } catch { /* not json */ }
  return { status: res.status, headers: res.headers, text, data, bytes: buf.length }
}
const bearer = tok => ({ Authorization: `Bearer ${tok}` })
const admin = () => bearer(ADMIN)

function multipart(parts, boundary = 'xLLBOUNDARYx') {
  const chunks = []
  for (const p of parts) {
    chunks.push(Buffer.from(`--${boundary}\r\n`))
    if (p.rawHeader !== undefined) chunks.push(Buffer.from(`${p.rawHeader}\r\n\r\n`), p.file || Buffer.from(p.value || ''))
    else if (p.file) chunks.push(Buffer.from(`Content-Disposition: form-data; name="${p.name}"; filename="${p.filename ?? 'a.jpg'}"\r\nContent-Type: ${p.type ?? 'image/jpeg'}\r\n\r\n`), p.file)
    else chunks.push(Buffer.from(`Content-Disposition: form-data; name="${p.name}"\r\n\r\n${p.value}`))
    chunks.push(Buffer.from('\r\n'))
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`))
  return { body: Buffer.concat(chunks), headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` } }
}
const jpeg = (n = 2048, seed = 1) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.createHash('sha512').update(String(seed)).digest(), Buffer.alloc(Math.max(0, n - 68), seed & 255)])
const png = (n = 1024) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(n, 7)])
const fields = (egg = 1, day = 3) => [{ name: 'egg_id', value: String(egg) }, { name: 'incubation_day', value: String(day) }]

function wsOpen(pathname, opts = {}) {
  return new Promise(resolve => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}${pathname}`, { headers: { 'CF-Connecting-IP': ip(), ...(opts.headers || {}) }, origin: opts.origin })
    const msgs = []; const waiters = []
    ws.on('message', d => {
      let m; try { m = JSON.parse(d.toString()) } catch { return }
      msgs.push(m)
      for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m) }
    })
    const closed = new Promise(r => ws.on('close', (code, reason) => r({ code, reason: reason.toString() })))
    const wait = (pred, ms = 3000) => {
      const hit = msgs.find(pred); if (hit) return Promise.resolve(hit)
      return new Promise((res, rej) => {
        const w = { pred, resolve: res }; waiters.push(w)
        setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); rej(new Error('timed out waiting for a websocket message')) } }, ms)
      })
    }
    ws.on('open', () => resolve({ ok: true, ws, msgs, wait, closed, send: o => ws.send(JSON.stringify(o)) }))
    ws.on('unexpected-response', (req, res) => resolve({ ok: false, status: res.statusCode }))
    ws.on('error', e => resolve({ ok: false, error: e.message }))
  })
}

const results = []
const eq = (a, b, what) => { if (a !== b) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`) }
const ok = (c, what) => { if (!c) throw new Error(what) }
async function t(name, fn, { needsBuild = false } = {}) {
  if (needsBuild && !built) { results.push({ name, ok: true, skipped: true }); return }
  try { await fn(); results.push({ name, ok: true }) }
  catch (e) { results.push({ name, ok: false, err: String(e && e.message || e).slice(0, 300) }) }
}

await start()

// ── A. pages, headers, fallbacks ────────────────────────────────────────────────
await t('health', async () => { const r = await http('GET', '/api/health'); eq(r.status, 200, 'status'); eq(r.data.status, 'ok', 'body') })
await t('home page + security headers', async () => {
  const r = await http('GET', '/'); eq(r.status, 200, 'status')
  ok(/text\/html/.test(r.headers.get('content-type')), 'html')
  ok(/default-src 'self'/.test(r.headers.get('content-security-policy') || ''), 'CSP')
  eq(r.headers.get('x-frame-options'), 'DENY', 'x-frame-options')
  ok(r.headers.get('permissions-policy'), 'permissions-policy')
  ok(r.headers.get('strict-transport-security'), 'hsts')
  eq(r.headers.get('x-powered-by'), null, 'x-powered-by hidden')
  eq(r.headers.get('cache-control'), 'no-cache', 'html cache-control')
}, { needsBuild: true })
await t('clean page routes', async () => {
  for (const p of ['/product', '/story', '/contact', '/privacy', '/terms', '/hub']) { const r = await http('GET', p); eq(r.status, 200, p) }
}, { needsBuild: true })
await t('.html redirects keep the query', async () => {
  const r = await http('GET', '/product.html?utm_source=x'); eq(r.status, 301, 'status'); eq(r.headers.get('location'), '/product?utm_source=x', 'location')
}, { needsBuild: true })
await t('404 page and /api 404 json', async () => {
  const a = await http('GET', '/nope-nothing-here'); eq(a.status, 404, 'page status'); ok(/text\/html/.test(a.headers.get('content-type')), 'page is html')
  const b = await http('GET', '/api/nope'); eq(b.status, 404, 'api status'); eq(b.data && b.data.error, 'not_found', 'api body')
}, { needsBuild: true })
await t('precompressed brotli assets', async () => {
  const dir = path.join(srvDir, 'public', 'assets')
  const f = fs.readdirSync(dir).find(n => n.endsWith('.js') && fs.existsSync(path.join(dir, n + '.br')))
  ok(f, 'a .js with a .br next to it')
  const r = await http('GET', '/assets/' + f, { headers: { 'Accept-Encoding': 'br' } })
  eq(r.status, 200, 'status'); eq(r.headers.get('content-encoding'), 'br', 'encoding')
  ok(/immutable/.test(r.headers.get('cache-control')), 'immutable'); ok(/javascript/.test(r.headers.get('content-type')), 'type')
  const plain = await http('GET', '/assets/' + f, { headers: { 'Accept-Encoding': 'identity' } })
  eq(plain.status, 200, 'plain status'); ok(plain.headers.get('content-encoding') !== 'br', 'plain not br')
}, { needsBuild: true })
await t('dotfiles and traversal are not served', async () => {
  for (const p of ['/.env', '/../.env', '/%2e%2e/.env', '/data/contacts.json', '/..%2fserver.js']) { const r = await http('GET', p); ok(r.status === 404 || r.status === 400 || r.status === 403, `${p} -> ${r.status}`); ok(!/ADMIN_TOKEN|TOKEN_PEPPER/.test(r.text), `${p} leaked`) }
})
await t('malformed and oversized JSON', async () => {
  const a = await http('POST', '/api/contact', { headers: { 'Content-Type': 'application/json' }, body: '{"name":' }); eq(a.status, 400, 'malformed'); eq(a.data && a.data.error, 'bad_request', 'malformed body')
  const b = await http('POST', '/api/contact', { json: { name: 'x', email: 'a@b.co', message: 'y'.repeat(20000) } }); eq(b.status, 413, 'oversized'); eq(b.data && b.data.error, 'payload_too_large', 'oversized body')
})

// ── B. contact form ─────────────────────────────────────────────────────────────
await t('contact: valid, duplicate, invalid', async () => {
  const msg = { name: 'Test Person', email: 'test@example.com', subject: 'hello', message: 'integration test message' }
  const a = await http('POST', '/api/contact', { json: msg }); eq(a.status, 200, 'valid'); eq(a.data.success, true, 'success')
  const b = await http('POST', '/api/contact', { json: msg }); eq(b.data.duplicate, true, 'duplicate flagged')
  const stored = JSON.parse(fs.readFileSync(path.join(dataDir, 'contacts.json'), 'utf8')); eq(stored.length, 1, 'stored once')
  eq((await http('POST', '/api/contact', { json: { name: 'x', email: 'bad', message: 'm' } })).status, 400, 'bad email')
  eq((await http('POST', '/api/contact', { json: { name: { a: 1 }, email: ['a@b.co'], message: 5 } })).status, 400, 'non-strings')
  eq((await http('POST', '/api/contact', { json: {} })).status, 400, 'empty')
})
await t('contact: no-JS form post, same-origin only', async () => {
  const body = 'name=Form+Person&email=form%40example.com&message=posted+without+javascript'
  const h = { 'Content-Type': 'application/x-www-form-urlencoded' }
  const evil = await http('POST', '/api/contact', { headers: { ...h, Origin: 'https://evil.example' }, body }); eq(evil.status, 403, 'cross-site refused')
  const good = await http('POST', '/api/contact', { headers: { ...h, Origin: BASE, 'Sec-Fetch-Site': 'same-origin' }, body }); eq(good.status, 200, 'same-origin accepted'); ok(/Message sent/.test(good.text), 'page says sent')
})
await t('contact: rate limit after 5 an hour', async () => {
  const from = ip(); let last = 0
  for (let i = 0; i < 6; i++) last = (await http('POST', '/api/contact', { from, json: { name: 'rl', email: `rl${i}@example.com`, message: `m${i}` } })).status
  eq(last, 429, 'sixth request')
})
await t('contact: an address longer than the form allows is refused', async () => {
  eq((await http('POST', '/api/contact', { json: { name: 'x', email: 'a'.repeat(120) + '@example.com', message: 'm' } })).status, 400, 'long email')
})

// ── C. admin auth ───────────────────────────────────────────────────────────────
let cookie = '', csrf = ''
await t('admin: bearer required', async () => {
  const a = await http('GET', '/api/admin/devices'); eq(a.status, 401, 'no creds'); eq(a.data.error, 'missing_admin_token', 'no creds body')
  eq((await http('GET', '/api/admin/devices', { headers: bearer('x'.repeat(48)) })).status, 401, 'wrong token')
  eq((await http('GET', '/api/admin/devices', { headers: admin() })).status, 200, 'right token')
})
await t('admin: login, session cookie flags, csrf', async () => {
  eq((await http('POST', '/api/admin/login', { json: { password: 'wrong-password' } })).status, 401, 'wrong password')
  eq((await http('POST', '/api/admin/login', { json: { password: { $ne: '' } } })).status, 401, 'object password')
  const r = await http('POST', '/api/admin/login', { json: { password: ADMIN } }); eq(r.status, 200, 'login')
  const sc = r.headers.getSetCookie()[0] || ''
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) ok(sc.includes(flag), `cookie ${flag}`)
  cookie = sc.split(';')[0]; csrf = r.data.csrf; ok(csrf && csrf.length >= 16, 'csrf token')
  const s = await http('GET', '/api/admin/session', { headers: { Cookie: cookie } }); eq(s.data.via, 'session', 'whoami')
  const noCsrf = await http('POST', '/api/admin/devices', { headers: { Cookie: cookie }, json: { name: 'no csrf' } }); eq(noCsrf.status, 403, 'post without csrf'); eq(noCsrf.data.error, 'csrf_required', 'csrf error')
  eq((await http('POST', '/api/admin/devices', { headers: { Cookie: cookie, 'X-LL-CSRF': 'nope' }, json: { name: 'bad csrf' } })).status, 403, 'post with wrong csrf')
})

// ── D. devices ──────────────────────────────────────────────────────────────────
let dev = null, dev2 = null
await t('pair two devices', async () => {
  const a = await http('POST', '/api/admin/devices', { headers: { Cookie: cookie, 'X-LL-CSRF': csrf }, json: { name: 'Coop A', location: 'Milton barn' } }); eq(a.status, 201, 'session + csrf')
  dev = a.data; ok(dev.bearer && dev.bearer.startsWith(dev.deviceId + '.'), 'bearer')
  const b = await http('POST', '/api/admin/devices', { headers: admin(), json: { name: 'Coop B' } }); eq(b.status, 201, 'bearer'); dev2 = b.data
  eq((await http('POST', '/api/admin/devices', { headers: admin(), json: { name: '' } })).status, 400, 'empty name')
  eq((await http('POST', '/api/admin/devices', { headers: admin(), json: { name: 'x'.repeat(101) } })).status, 400, 'long name')
  const list = await http('GET', '/api/admin/devices', { headers: admin() }); eq(list.data.count, 2, 'count')
  ok(!JSON.stringify(list.data).includes('tokenHash'), 'no token hash in admin list')
})
await t('public device list hides names and locations', async () => {
  const a = await http('GET', '/api/hub/incubators'); eq(a.status, 200, 'status')
  ok(!/Coop A|Milton barn/.test(a.text), 'list leaks: ' + a.text.slice(0, 160))
  const b = await http('GET', '/api/hub/incubators/' + dev.deviceId)
  ok(!/Coop A|Milton barn/.test(b.text), 'single leaks: ' + b.text.slice(0, 160))
  ok(!/tokenHash|tokenLast4/.test(a.text + b.text), 'no token material')
  for (const id of ['constructor', '__proto__', 'toString']) eq((await http('GET', '/api/hub/incubators/' + id)).status, 404, 'built-in name as a device id: ' + id)
})
await t('device auth on the data plane', async () => {
  eq((await http('POST', '/api/hub/announce', { json: { firmware: '1.0' } })).status, 401, 'no creds')
  eq((await http('POST', '/api/hub/announce', { headers: bearer(dev.deviceId + '.wrong'), json: {} })).status, 401, 'bad token')
  eq((await http('POST', '/api/hub/announce', { headers: bearer('nodot'), json: {} })).status, 401, 'malformed')
  eq((await http('POST', '/api/hub/announce', { headers: bearer(dev.bearer), json: { firmware: '1.2.3', model: 'proto', capabilities: ['camera'] } })).status, 200, 'announce')
  eq((await http('POST', `/api/hub/incubators/${dev2.deviceId}/telemetry`, { headers: bearer(dev.bearer), json: { temperature: 37 } })).status, 403, 'other device id')
})
await t('telemetry: stored, clamped, queryable', async () => {
  const a = await http('POST', `/api/hub/incubators/${dev.deviceId}/telemetry`, { headers: bearer(dev.bearer), json: { temperature: 37.6, humidity: 55, eggCount: 12, day: 3, phase: 'incubation' } }); eq(a.status, 200, 'post')
  const b = await http('POST', `/api/hub/incubators/${dev.deviceId}/telemetry`, { headers: bearer(dev.bearer), json: { temperature: 'abc', humidity: 1e9, eggCount: -5, day: [1], phase: { x: 1 } } }); eq(b.status, 200, 'junk accepted but clamped')
  const d = await http('GET', '/api/admin/devices/' + dev.deviceId, { headers: admin() }); const tel = d.data.telemetry
  ok(tel.temperature === null || (tel.temperature >= 0 && tel.temperature <= 50), 'temperature clamped: ' + tel.temperature)
  ok(tel.humidity === null || tel.humidity <= 100, 'humidity clamped: ' + tel.humidity)
  ok(tel.eggCount === null || tel.eggCount >= 0, 'eggCount clamped: ' + tel.eggCount)
  const h = await http('GET', `/api/admin/devices/${dev.deviceId}/telemetry?limit=10`, { headers: admin() }); eq(h.data.count, 2, 'history count')
  eq(h.data.samples[1].temperature, 37.6, 'first sample kept')
})
await t('rename a device', async () => {
  const r = await http('PATCH', '/api/admin/devices/' + dev2.deviceId, { headers: admin(), json: { name: 'Coop B2', location: 'shed' } }); eq(r.status, 200, 'patch'); eq(r.data.device.name, 'Coop B2', 'name')
})

// ── E. photo upload (multer) ────────────────────────────────────────────────────
const up = (parts, tok = dev.bearer, id = dev.deviceId, boundary) => { const m = multipart(parts, boundary); return http('POST', `/api/hub/incubators/${id}/photos`, { headers: { ...bearer(tok), ...m.headers }, body: m.body }) }
let imageId = null
await t('photos: refused until backup is switched on', async () => {
  const r = await up([...fields(), { name: 'image', file: jpeg() }]); eq(r.status, 403, 'status'); eq(r.data.error, 'photo_backup_disabled', 'error')
  const p = await http('PATCH', `/api/admin/devices/${dev.deviceId}/prefs`, { headers: admin(), json: { photoBackup: { enabled: true } } }); eq(p.status, 200, 'enable'); eq(p.data.prefs.photoBackup.enabled, true, 'enabled')
})
await t('photos: jpeg and png accepted, duplicate deduped', async () => {
  const img = jpeg(4096, 11)
  const a = await up([...fields(1, 3), { name: 'label', value: 'viable' }, { name: 'confidence', value: '0.93' }, { name: 'image', file: img }]); eq(a.status, 201, 'jpeg: ' + a.text.slice(0, 120))
  imageId = a.data.record.image_id; eq(a.data.record.bytes, img.length, 'bytes'); eq(a.data.record.content_type, 'image/jpeg', 'type'); eq(a.data.record.label, 'viable', 'label')
  const b = await up([...fields(1, 3), { name: 'image', file: img }]); eq(b.status, 200, 'duplicate'); eq(b.data.deduped, true, 'deduped')
  const c = await up([...fields(2, 4), { name: 'image', file: png(), filename: 'b.png', type: 'image/png' }]); eq(c.status, 201, 'png'); eq(c.data.record.content_type, 'image/png', 'png type')
})
await t('photos: bad uploads answered, not stored', async () => {
  eq((await up([...fields(), { name: 'image', file: Buffer.from('GIF89a' + 'x'.repeat(200)), filename: 'a.gif', type: 'image/gif' }])).status, 415, 'gif')
  eq((await up([...fields(), { name: 'image', file: Buffer.from('<script>alert(1)</script>'), filename: 'a.jpg' }])).status, 415, 'script named .jpg')
  eq((await up(fields())).status, 400, 'no file')
  eq((await up([{ name: 'egg_id', value: 'abc' }, { name: 'incubation_day', value: '1' }, { name: 'image', file: jpeg(900, 2) }])).status, 400, 'bad egg_id')
  const big = await up([...fields(), { name: 'image', file: jpeg(300000, 3) }]); eq(big.status, 413, 'oversize'); eq(big.data.error, 'image_too_large', 'oversize error')
  eq((await up([...fields(), { name: 'image', file: jpeg(900, 4) }, { name: 'image', file: jpeg(900, 5) }])).status, 400, 'two files')
  eq((await up([...fields(), { name: 'photo', file: jpeg(900, 6) }])).status, 400, 'wrong field name')
  eq((await up([...Array.from({ length: 25 }, (_, i) => ({ name: 'f' + i, value: 'v' })), { name: 'image', file: jpeg(900, 7) }])).status, 400, 'too many fields')
  eq((await up([...fields(), { name: 'image', file: jpeg(900, 8), filename: '../../../../etc/passwd' }])).status, 201, 'traversal filename is ignored (name is server-made)')
  const jsonBody = await http('POST', `/api/hub/incubators/${dev.deviceId}/photos`, { headers: bearer(dev.bearer), json: { egg_id: 1, incubation_day: 1 } }); eq(jsonBody.status, 400, 'json body')
})
await t('photos: malformed multipart does not take the server down', async () => {
  const post = (body, type) => http('POST', `/api/hub/incubators/${dev.deviceId}/photos`, { headers: { ...bearer(dev.bearer), 'Content-Type': type }, body }).then(r => r.status).catch(e => 'client error: ' + e.message)
  const seen = {}
  // a file part whose field name is empty (crashed multer before 2.0.1)
  seen.emptyName = await up([...fields(), { rawHeader: 'Content-Disposition: form-data; name=""; filename="a.jpg"\r\nContent-Type: image/jpeg', file: jpeg(900, 20) }]).then(r => r.status).catch(e => 'client error: ' + e.message)
  ok(await alive(), 'server died on an empty field name')
  // a part with no name at all
  seen.noName = await up([...fields(), { rawHeader: 'Content-Disposition: form-data; filename="a.jpg"\r\nContent-Type: image/jpeg', file: jpeg(900, 21) }]).then(r => r.status).catch(e => 'client error: ' + e.message)
  ok(await alive(), 'server died on a part without a name')
  // no closing boundary
  seen.unterminated = await post(Buffer.from('--xB\r\nContent-Disposition: form-data; name="image"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n' + 'A'.repeat(500)), 'multipart/form-data; boundary=xB')
  ok(await alive(), 'server died on an unterminated body')
  // garbage where the part headers belong
  seen.badHeaders = await post(Buffer.from('--xB\r\n\x00\x01garbage without a colon\r\n\r\nbody\r\n--xB--\r\n'), 'multipart/form-data; boundary=xB')
  ok(await alive(), 'server died on malformed part headers')
  // no boundary parameter
  seen.noBoundary = await post(Buffer.from('whatever'), 'multipart/form-data')
  ok(await alive(), 'server died on a missing boundary')
  // empty body
  seen.empty = await post(Buffer.alloc(0), 'multipart/form-data; boundary=xB')
  ok(await alive(), 'server died on an empty multipart body')
  for (const [k, v] of Object.entries(seen)) ok(v === 400 || v === 413 || v === 415, `${k} answered ${v}`)
})
await t('photos: upload cut off mid-body leaves the server healthy', async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise(resolve => {
      const s = net.connect(PORT, '127.0.0.1', () => {
        s.write(`POST /api/hub/incubators/${dev.deviceId}/photos HTTP/1.1\r\nHost: 127.0.0.1\r\nCF-Connecting-IP: ${ip()}\r\nAuthorization: Bearer ${dev.bearer}\r\nContent-Type: multipart/form-data; boundary=xB\r\nContent-Length: 150000\r\n\r\n`)
        s.write('--xB\r\nContent-Disposition: form-data; name="image"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n' + 'A'.repeat(20000))
        setTimeout(() => { s.destroy(); resolve() }, 200)
      })
      s.on('error', () => resolve())
    })
  }
  ok(await alive(), 'server died after aborted uploads')
  const r = await up([...fields(5, 5), { name: 'image', file: jpeg(1500, 30) }]); eq(r.status, 201, 'next upload still works')
})
await t('photos: admin can list, fetch and delete', async () => {
  const list = await http('GET', `/api/admin/devices/${dev.deviceId}/photos`, { headers: admin() }); eq(list.status, 200, 'list'); ok(JSON.stringify(list.data).includes('"image_id"'), 'list has records')
  eq((await http('GET', `/api/admin/devices/${dev.deviceId}/photos`)).status, 401, 'list needs admin')
  const latest = await http('GET', `/api/admin/devices/${dev.deviceId}/photos/latest`, { headers: admin() }); eq(latest.status, 200, 'latest')
  const img = await http('GET', `/api/admin/devices/${dev.deviceId}/photos/${imageId}`, { headers: admin() }); eq(img.status, 200, 'image'); eq(img.headers.get('content-type'), 'image/jpeg', 'image type'); eq(img.bytes, 4096, 'image bytes')
  eq((await http('GET', `/api/admin/devices/${dev.deviceId}/photos/${imageId}`)).status, 401, 'image needs admin')
  eq((await http('GET', `/api/admin/devices/${dev.deviceId}/eggs`, { headers: admin() })).status, 200, 'eggs')
  eq((await http('GET', `/api/admin/devices/${dev.deviceId}/eggs/1/timeline`, { headers: admin() })).status, 200, 'egg timeline')
  const del = await http('DELETE', `/api/admin/devices/${dev.deviceId}/photos/${imageId}`, { headers: admin() }); eq(del.status, 200, 'delete')
  eq((await http('GET', `/api/admin/devices/${dev.deviceId}/photos/${imageId}`, { headers: admin() })).status, 404, 'gone')
})

// ── F. websockets ───────────────────────────────────────────────────────────────
let pub = null, dash = null, dws = null
await t('browser ws: origin check, public tier is anonymous', async () => {
  const noOrigin = await wsOpen('/ws'); ok(!noOrigin.ok, 'no Origin must be refused')
  const evil = await wsOpen('/ws', { origin: 'https://evil.example' }); ok(!evil.ok && evil.status === 403, 'foreign Origin must be refused')
  pub = await wsOpen('/ws', { origin: BASE }); ok(pub.ok, 'allowed Origin connects')
  await pub.wait(m => m.type === 'hello')
  const init = await pub.wait(m => m.type === 'init'); eq(init.tier, 'public', 'tier')
  ok(!/Coop A|Milton barn|shed|Coop B2/.test(JSON.stringify(init)), 'public init leaks: ' + JSON.stringify(init).slice(0, 200))
})
await t('browser ws: single-use ticket unlocks the admin tier', async () => {
  dash = await wsOpen('/ws', { origin: BASE }); ok(dash.ok, 'connect')
  dash.send({ type: 'auth', ticket: 'not-a-ticket' }); await dash.wait(m => m.type === 'auth_error')
  const tk = await http('GET', '/api/admin/ws-ticket', { headers: admin() }); eq(tk.status, 200, 'ticket')
  dash.send({ type: 'auth', ticket: tk.data.ticket }); await dash.wait(m => m.type === 'auth_ok')
  const init = await dash.wait(m => m.type === 'init' && m.tier === 'admin'); ok(JSON.stringify(init).includes('Coop A'), 'admin init has names'); ok(!JSON.stringify(init).includes('tokenHash'), 'no token hash')
  const again = await wsOpen('/ws', { origin: BASE }); again.send({ type: 'auth', ticket: tk.data.ticket }); await again.wait(m => m.type === 'auth_error'); again.ws.close()
})
await t('device ws: auth, telemetry fan-out, command round trip', async () => {
  const bad = await wsOpen('/ws/device', { headers: bearer(dev.deviceId + '.wrong') }); ok(!bad.ok && bad.status === 401, 'bad token refused')
  dws = await wsOpen('/ws/device', { headers: bearer(dev.bearer) }); ok(dws.ok, 'connect')
  await dws.wait(m => m.type === 'auth_ok')
  await dash.wait(m => m.type === 'device_status' && m.deviceId === dev.deviceId && m.status === 'online')
  dws.send({ type: 'telemetry', data: { temperature: 37.5, humidity: 56, eggCount: 12, day: 4, phase: 'incubation' } })
  const tu = await dash.wait(m => m.type === 'telemetry_update' && m.telemetry.day === 4); eq(tu.telemetry.temperature, 37.5, 'dashboard got telemetry')
  const pu = await pub.wait(m => m.type === 'incubator_public_update' && m.day === 4); ok(pu.temperature === undefined && pu.name === undefined, 'public update is reduced')
  const pending = http('POST', `/api/admin/devices/${dev.deviceId}/commands`, { headers: admin(), json: { command: 'identify', params: { durationSec: 2 } } })
  const cmd = await dws.wait(m => m.type === 'command'); eq(cmd.command, 'identify', 'command'); eq(cmd.params.durationSec, 2, 'params')
  dws.send({ type: 'command_result', id: cmd.id, ok: true, data: { blinked: true } })
  const res = await pending; eq(res.status, 200, 'relay status'); eq(res.data.data.blinked, true, 'relay data')
  eq((await http('POST', `/api/admin/devices/${dev.deviceId}/commands`, { headers: admin(), json: { command: 'rm_rf', params: {} } })).status, 400, 'unknown command')
  eq((await http('POST', `/api/admin/devices/${dev.deviceId}/commands`, { headers: admin(), json: { command: 'set_targets', params: { temperature: 'hot' } } })).status, 400, 'bad params')
  const clamp = http('POST', `/api/admin/devices/${dev.deviceId}/commands`, { headers: admin(), json: { command: 'set_targets', params: { temperature: 99, humidity: 55, evil: 1 } } })
  const c2 = await dws.wait(m => m.type === 'command' && m.command === 'set_targets'); ok(c2.params.temperature <= 40, 'temperature target clamped to the safe range: ' + c2.params.temperature); eq(c2.params.evil, undefined, 'unknown keys stripped')
  dws.send({ type: 'command_result', id: c2.id, ok: false, error: 'nope' }); eq((await clamp).status, 502, 'device error surfaces')
  eq((await http('POST', `/api/admin/devices/${dev2.deviceId}/commands`, { headers: admin(), json: { command: 'identify', params: {} } })).status, 409, 'offline device')
})
await t('device ws: first-message auth and the auth timeout', async () => {
  const a = await wsOpen('/ws/device'); ok(a.ok, 'connect without header')
  a.send({ type: 'auth', deviceId: dev2.deviceId, token: dev2.token }); await a.wait(m => m.type === 'auth_ok'); a.ws.close()
  const b = await wsOpen('/ws/device'); b.send({ type: 'auth', deviceId: dev2.deviceId, token: 'wrong' }); eq((await b.closed).code, 4401, 'wrong token closes')
  const c = await wsOpen('/ws/device'); const closed = await Promise.race([c.closed, sleep(4000).then(() => null)]); ok(closed && closed.code === 4401, 'silent socket is closed: ' + JSON.stringify(closed))
})

// ── G. data admin ───────────────────────────────────────────────────────────────
await t('data admin: overview, contacts, csv, campaigns', async () => {
  const o = await http('GET', '/api/admin/overview', { headers: admin() }); eq(o.status, 200, 'overview'); eq(o.data.devices.count, 2, 'devices'); ok(o.data.contacts.count >= 2, 'contacts')
  const c = await http('GET', '/api/admin/contacts?search=integration', { headers: admin() }); eq(c.data.total, 1, 'search')
  const csv = await http('GET', '/api/admin/contacts.csv', { headers: admin() }); ok(csv.text.startsWith('id,timestamp,name,email,subject,message,ip'), 'csv header')
  const del = await http('DELETE', '/api/admin/contacts/' + c.data.contacts[0].id, { headers: admin() }); eq(del.status, 200, 'delete contact')
  eq((await http('GET', '/api/admin/contacts/' + c.data.contacts[0].id, { headers: admin() })).status, 404, 'contact gone')
  await http('GET', '/?utm_source=testsrc&utm_medium=bio', { headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1' } })
  const camp = await http('GET', '/api/admin/campaigns', { headers: admin() }); ok(JSON.stringify(camp.data).includes('testsrc'), 'campaign counted')
  eq((await http('GET', '/api/admin/overview')).status, 401, 'overview needs admin')
})

// ── I. hardening (November 2026 audit) ──────────────────────────────────────────
// the test device acknowledges photo-backup changes, as real firmware does
if (dws && dws.ws) dws.ws.on('message', d => { let m; try { m = JSON.parse(d.toString()) } catch { return } if (m.type === 'command' && m.command === 'set_photo_backup') dws.send({ type: 'command_result', id: m.id, ok: true }) })
let dev3 = null, imageUrl = null
await t('api answers are never stored; admin images stay private; eggOS files revalidate', async () => {
  for (const [p, h] of [['/api/health', {}], ['/api/nope', {}], ['/api/admin/contacts.csv', admin()], ['/api/admin/devices', {}]]) eq((await http('GET', p, { headers: h })).headers.get('cache-control'), 'no-store', p)
  const from = ip(); let limited = null
  for (let i = 0; i < 6; i++) limited = await http('POST', '/api/contact', { from, json: { name: 'c', email: `c${i}@example.com`, message: `cache ${i}` } })
  eq(limited.status, 429, 'limited'); eq(limited.headers.get('cache-control'), 'no-store', 'a 429 is not stored either')
  const latest = await http('GET', `/api/admin/devices/${dev.deviceId}/photos/latest`, { headers: admin() }); eq(latest.status, 200, 'latest'); imageUrl = latest.data.url
  const img = await http('GET', imageUrl, { headers: admin() }); ok(/private/.test(img.headers.get('cache-control')), 'image: ' + img.headers.get('cache-control'))
  const again = await http('GET', imageUrl, { headers: { ...admin(), 'If-None-Match': img.headers.get('etag') } }); eq(again.status, 304, 'not modified'); ok(/private/.test(again.headers.get('cache-control')), '304: ' + again.headers.get('cache-control'))
  for (const p of ['/js/hub.js', '/css/hub.css']) eq((await http('GET', p)).headers.get('cache-control'), 'no-cache', p)
})
await t('rate limits count an IPv6 /64 as one visitor', async () => {
  const { ipBucket } = require(path.join(srvDir, 'lib', 'util.js'))
  eq(ipBucket('2001:db8:1:2::1'), ipBucket('2001:DB8:1:2:aaaa:bbbb:cccc:dddd'), 'same /64'); ok(ipBucket('2001:db8:1:3::1') !== ipBucket('2001:db8:1:2::1'), 'another /64')
  eq(ipBucket('fe80::1%eth0'), 'fe80:0:0:0::/64', 'zone id'); eq(ipBucket('1:2:3:4:5:6:7:8%a::b'), '1:2:3:4::/64', 'zone id with ::')
  eq(ipBucket('203.0.113.7'), '203.0.113.7', 'IPv4 unchanged'); eq(ipBucket('::ffff:203.0.113.7'), '::ffff:203.0.113.7', 'mapped IPv4 unchanged'); eq(ipBucket(undefined), undefined, 'nothing in, nothing out')
  let last = 0
  for (let i = 0; i < 6; i++) last = (await http('POST', '/api/contact', { from: `2001:db8:77:1::${i + 1}`, json: { name: 'v6', email: `v6${i}@example.com`, message: `v6 ${i}` } })).status
  eq(last, 429, 'sixth address of one /64'); eq((await http('POST', '/api/contact', { from: '2001:db8:77:2::1', json: { name: 'v6', email: 'other@example.com', message: 'another line' } })).status, 200, 'another /64')
})
await t('odd command names and empty targets are refused, not fatal', async () => {
  const cmd = (command, params = {}) => http('POST', `/api/admin/devices/${dev.deviceId}/commands`, { headers: admin(), json: { command, params } })
  for (const c of ['toString', 'constructor', '__proto__', 'hasOwnProperty', ['identify']]) eq((await cmd(c)).status, 400, 'command ' + JSON.stringify(c))
  for (const v of [null, '', false, []]) eq((await cmd('set_targets', { temperature: v })).status, 400, 'temperature ' + JSON.stringify(v))
  eq((await cmd('start_cycle', { profile: { toString: 1 } })).status, 400, 'a profile that is not text')
  ok(await alive(), 'the server died')
  const pending = cmd('set_targets', { temperature: '37.5' })
  const c = await dws.wait(m => m.type === 'command' && m.params && m.params.temperature === 37.5); dws.send({ type: 'command_result', id: c.id, ok: true }); eq((await pending).status, 200, 'a number sent as text still works')
})
await t('eggOS is not held back by the public limit or by a loading gallery', async () => {
  const from = ip()
  let refused = 0 // 130 requests, six at a time like a browser tab
  for (let i = 0; i < 22; i++) refused += (await Promise.all(Array.from({ length: 6 }, () => http('GET', '/api/admin/devices', { from, headers: admin() })))).filter(r => r.status !== 200).length
  eq(refused, 0, 'admin requests refused out of 132')
  const from2 = ip()
  const imgs = await Promise.all(Array.from({ length: 30 }, () => http('GET', imageUrl, { from: from2, headers: admin() })))
  eq(imgs.filter(r => r.status !== 200).length, 0, 'images refused out of 30')
  let last = 0; const bad = ip()
  for (let i = 0; i < 11; i++) last = (await http('GET', '/api/admin/devices', { from: bad, headers: bearer('y'.repeat(48)) })).status
  eq(last, 429, 'wrong admin tokens are still cut off after ten')
  eq((await http('GET', '/api/admin/devices', { from: bad })).headers.get('cache-control'), 'no-store', 'an admin 429 is not stored')
})
await t('refused uploads do not lock a device out; wrong tokens still do', async () => {
  dev3 = (await http('POST', '/api/admin/devices', { headers: admin(), json: { name: 'Coop C' } })).data
  const from = ip()
  for (let i = 0; i < 35; i++) {
    const m = multipart([...fields(), { name: 'image', file: jpeg(600, 100 + i) }])
    const r = await http('POST', `/api/hub/incubators/${dev3.deviceId}/photos`, { from, headers: { ...bearer(dev3.bearer), ...m.headers }, body: m.body })
    if (i === 0) eq(r.status, 403, 'backup is off')
  }
  eq((await http('POST', `/api/hub/incubators/${dev3.deviceId}/telemetry`, { from, headers: bearer(dev3.bearer), json: { temperature: 37.4 } })).status, 200, 'telemetry after 35 refusals')
  let last = 0; const bad = ip()
  for (let i = 0; i < 31; i++) last = (await http('POST', '/api/hub/announce', { from: bad, headers: bearer(dev3.deviceId + '.wrong'), json: {} })).status
  eq(last, 429, 'wrong device tokens are still cut off')
})
await t('an empty telemetry post keeps the last reading', async () => {
  const history = () => http('GET', `/api/admin/devices/${dev3.deviceId}/telemetry`, { headers: admin() }).then(r => r.data.count)
  const before = await history()
  eq((await http('POST', `/api/hub/incubators/${dev3.deviceId}/telemetry`, { headers: bearer(dev3.bearer), json: {} })).status, 200, 'empty body')
  eq((await http('POST', `/api/hub/incubators/${dev3.deviceId}/telemetry`, { headers: { ...bearer(dev3.bearer), 'Content-Type': 'text/plain' }, body: 'temperature=37' })).status, 200, 'not JSON')
  eq(await history(), before, 'history rows'); eq((await http('GET', '/api/admin/devices/' + dev3.deviceId, { headers: admin() })).data.telemetry.temperature, 37.4, 'last reading')
})
await t('a retention of null or 0 does not wipe photos', async () => {
  const count = () => http('GET', '/api/admin/overview', { headers: admin() }).then(r => r.data.photos.count)
  const before = await count(); ok(before > 0, 'photos to keep')
  const p = await http('PATCH', `/api/admin/devices/${dev.deviceId}/prefs`, { headers: admin(), json: { photoBackup: { retention: { maxImages: null, maxBytes: '', maxAgeDays: false } } } }); eq(p.status, 200, 'patch')
  ok(Object.values(p.data.prefs.photoBackup.retention).every(v => typeof v === 'number'), 'only numbers are stored: ' + JSON.stringify(p.data.prefs.photoBackup.retention))
  eq((await http('PATCH', `/api/admin/devices/${dev.deviceId}/prefs`, { headers: admin(), json: { photoBackup: { retention: { maxImages: 0, maxBytes: 0 } } } })).status, 200, 'zero caps')
  eq((await up([...fields(7, 7), { name: 'image', file: jpeg(1200, 40) }])).status, 201, 'upload (which prunes)'); eq(await count(), before + 1, 'photos after')
})
await t('prefs changed while a device is offline are marked as sent when it reconnects', async () => {
  const p = await http('PATCH', `/api/admin/devices/${dev3.deviceId}/prefs`, { headers: admin(), json: { photoBackup: { enabled: true } } }); eq(p.data.relayed, false, 'offline'); eq(p.data.syncedToDeviceAt, null, 'not sent yet')
  const w = await wsOpen('/ws/device', { headers: bearer(dev3.bearer) }); const hello = await w.wait(m => m.type === 'auth_ok'); eq(hello.prefs.photoBackup.enabled, true, 'prefs in auth_ok')
  ok((await http('GET', '/api/admin/devices/' + dev3.deviceId, { headers: admin() })).data.prefs.syncedToDeviceAt, 'sent time recorded'); w.ws.close()
})
await t('crafted socket frames are refused, not fatal', async () => {
  const evil = { toString: 1 }
  const a = await wsOpen('/ws/device'); ok(a.ok, 'device socket'); a.send({ type: 'auth', deviceId: evil, token: evil })
  eq((await Promise.race([a.closed, sleep(3000).then(() => null)]) || {}).code, 4401, 'device auth with objects is refused')
  const b = await wsOpen('/ws', { origin: BASE }); ok(b.ok, 'browser socket'); b.send({ type: 'auth', ticket: evil }); await b.wait(m => m.type === 'auth_error')
  b.send({ type: 'auth', token: evil }); b.ws.close()
  const w = await wsOpen('/ws/device', { headers: bearer(dev3.bearer) }); await w.wait(m => m.type === 'auth_ok')
  w.send({ type: 'hello', firmware: evil, model: [1], capabilities: [evil] }); w.send({ type: 'event', event: evil }); w.send({ type: 'telemetry' })
  await sleep(300); w.ws.close()
  ok(await alive(), 'the server died')
  eq((await http('GET', '/api/admin/devices/' + dev3.deviceId, { headers: admin() })).data.telemetry.temperature, 37.4, 'an empty telemetry frame keeps the last reading')
})
await t('data files that cannot be read are set aside, not overwritten', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lifeloop-unit-')); const say = console.error; console.error = () => {}
  try {
    const cf = path.join(tmp, 'contacts.json'); fs.writeFileSync(cf, '[{"id":"1","name":"kept"},]')
    const store = require(path.join(srvDir, 'lib', 'contacts.js')).createContactsStore({ file: cf }); store.add({ id: '2', name: 'new' })
    ok(fs.readdirSync(tmp).some(n => n.startsWith('contacts.json.unreadable-')), 'the old contacts file is kept'); eq(store.size(), 1, 'contacts after')
    const dd = path.join(tmp, 'd'); fs.mkdirSync(dd); fs.writeFileSync(path.join(dd, 'devices.json'), '{"version":1,"devices":{"dev_x":{"deviceId":"dev_x"')
    const reg = require(path.join(srvDir, 'lib', 'devices.js')).createDeviceStore({ dataDir: dd })
    ok(fs.readdirSync(dd).some(n => n.startsWith('devices.json.corrupt-')), 'the old registry is kept'); eq(reg.size(), 0, 'registry after')
    eq(reg.get('__proto__'), null, 'no built-in found as a device'); eq(reg.rotateToken('constructor'), null, 'nor rotated')
    const target = path.join(tmp, 'a-folder'); fs.mkdirSync(target); let threw = false
    try { require(path.join(srvDir, 'lib', 'util.js')).atomicWriteFileSync(target, Buffer.from('x')) } catch { threw = true }
    ok(threw, 'writing onto a folder fails'); ok(!fs.readdirSync(tmp).some(n => n.includes('.tmp-')), 'no temp file is left behind')
  } finally { console.error = say; fs.rmSync(tmp, { recursive: true, force: true }) }
})

// ── H. revoke, purge, logout ────────────────────────────────────────────────────
await t('revoke closes the socket and kills the token', async () => {
  const r = await http('DELETE', '/api/admin/devices/' + dev.deviceId, { headers: admin() }); eq(r.status, 200, 'revoke'); eq(r.data.revoked, true, 'revoked')
  eq((await Promise.race([dws.closed, sleep(3000).then(() => ({ code: 'still open' }))])).code, 4403, 'device socket closed')
  eq((await http('POST', `/api/hub/incubators/${dev.deviceId}/telemetry`, { headers: bearer(dev.bearer), json: { temperature: 37 } })).status, 401, 'token dead')
  const p = await http('DELETE', `/api/admin/devices/${dev2.deviceId}?purge=1`, { headers: admin() }); eq(p.data.purged, true, 'purged')
  eq((await http('GET', '/api/admin/devices/' + dev2.deviceId, { headers: admin() })).status, 404, 'purged device gone')
})
await t('logout ends the session', async () => {
  eq((await http('POST', '/api/admin/logout', { headers: { Cookie: cookie, 'X-LL-CSRF': csrf } })).status, 200, 'logout')
  eq((await http('GET', '/api/admin/session', { headers: { Cookie: cookie } })).status, 401, 'session dead')
})
await t('server never crashed', async () => { eq(crashes, 0, 'crash count') })

for (const w of [pub, dash]) { try { w && w.ws && w.ws.close() } catch { /* */ } }
await t('clean shutdown flushes the device file', async () => {
  const done = new Promise(r => child.on('exit', code => r(code)))
  child.kill('SIGTERM')
  const code = await Promise.race([done, sleep(4000).then(() => 'timeout')]); eq(code, 0, 'exit code')
  JSON.parse(fs.readFileSync(path.join(dataDir, 'devices.json'), 'utf8'))
})
if (!child.exited) child.kill('SIGKILL')

const failed = results.filter(r => !r.ok)
const skipped = results.filter(r => r.skipped)
console.log(`\n${results.length - failed.length - skipped.length} passed, ${failed.length} failed${skipped.length ? `, ${skipped.length} skipped (no built site in public/)` : ''}`)
for (const r of results) console.log(`${r.skipped ? '  skip' : r.ok ? '  ok  ' : '  FAIL'} ${r.name}${r.ok ? '' : '\n         ' + r.err}`)
const errLines = fs.readFileSync(logFile, 'utf8').split('\n').filter(l => /\[error\]|Unhandled|TypeError|ReferenceError|at .*\.js:\d+/.test(l)).slice(0, 12)
if (errLines.length) console.log('\nserver log errors:\n' + errLines.join('\n'))
fs.rmSync(dataDir, { recursive: true, force: true })
process.exit(failed.length ? 1 : 0)
