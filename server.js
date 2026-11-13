'use strict';

// Comments here and in lib/ cite a "contract" and a "secure-admin addendum" by section
// (§). Those were design notes and are not in this repository.

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const { createDeviceStore } = require('./lib/devices');
const { createTelemetryStore } = require('./lib/telemetry');
const { createDeviceWs } = require('./lib/devicews');
const relay = require('./lib/relay');
const {
  sha256, parseBearer, verifyDeviceCred, makeRequireDevice, makeRequireAdmin,
} = require('./lib/auth');
const { registerPhotoRoutes } = require('./lib/photos');
const { registerAdminRoutes } = require('./lib/admin');
const { registerHubRoutes } = require('./lib/hub');
const { registerAdminAuthRoutes } = require('./lib/adminauth');
const { registerDataAdminRoutes } = require('./lib/dataadmin');
const { createSessionStore } = require('./lib/session');
const { createCfAccess } = require('./lib/cfaccess');
const { createContactsStore } = require('./lib/contacts');
const { createCampaignStore } = require('./lib/campaigns');
const { upgradeClientIp, ipBucket, httpLimiterKey, str } = require('./lib/util');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Config (numerics via parseInt||default) ────────────────────────────────────
function int(v, d) { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }
const cfg = {
  WS_MAX_PAYLOAD: int(process.env.WS_MAX_PAYLOAD, 65536),
  WS_MAX_CLIENTS_BROWSER: int(process.env.WS_MAX_CLIENTS_BROWSER, 200),
  WS_MAX_CLIENTS_DEVICE: int(process.env.WS_MAX_CLIENTS_DEVICE, 200),
  WS_MAX_PER_IP: int(process.env.WS_MAX_PER_IP, 10),
  DEVICE_WS_AUTH_TIMEOUT_MS: int(process.env.DEVICE_WS_AUTH_TIMEOUT_MS, 5000),
  HEARTBEAT_INTERVAL_MS: int(process.env.HEARTBEAT_INTERVAL_MS, 30000),
  TELEMETRY_HISTORY_MAX: int(process.env.TELEMETRY_HISTORY_MAX, 5000),
  TELEMETRY_HISTORY_MAX_AGE_DAYS: int(process.env.TELEMETRY_HISTORY_MAX_AGE_DAYS, 30),
  TELEMETRY_RING: int(process.env.TELEMETRY_RING, 500),
  PHOTO_MAX_IMAGE_BYTES: int(process.env.PHOTO_MAX_IMAGE_BYTES, 3145728),
  PHOTO_MAX_IMAGES_PER_DEVICE: int(process.env.PHOTO_MAX_IMAGES_PER_DEVICE, 2000),
  PHOTO_MAX_BYTES_PER_DEVICE: int(process.env.PHOTO_MAX_BYTES_PER_DEVICE, 524288000),
  PHOTO_MAX_AGE_DAYS: int(process.env.PHOTO_MAX_AGE_DAYS, 60),
  PHOTO_UPLOAD_RATE_MAX: int(process.env.PHOTO_UPLOAD_RATE_MAX, 300),
  PHOTO_GLOBAL_MAX_BYTES: int(process.env.PHOTO_GLOBAL_MAX_BYTES, 8589934592),
  DISK_MIN_FREE_BYTES: int(process.env.DISK_MIN_FREE_BYTES, 1073741824),
  MAX_DEVICES: int(process.env.MAX_DEVICES, 100),
};

// DATA_DIR is env-overridable (mandatory for isolated smoke runs; prod defaults to ./data).
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PHOTO_ROOT = process.env.PHOTO_ROOT || path.join(DATA_DIR, 'photos');
const CONTACTS_FILE = path.join(DATA_DIR, 'contacts.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

// ── Contacts store (shared accessor; addendum §D) ──────────────────────────────
// Single source of truth: an in-memory array persisted atomically on every mutation.
// The public POST /api/contact route AND the admin data-admin routes both go through
// this store, so the running copy and data/contacts.json never diverge. On-disk shape
// (JSON array, 2-space indent) is byte-compatible with the previous writer.
const contacts = createContactsStore({ file: CONTACTS_FILE });
// Visits from tagged links (?utm_source=…), counted per campaign; nothing about the visitor
const campaigns = createCampaignStore({ file: path.join(DATA_DIR, 'campaigns.json') });

// ── Stores ─────────────────────────────────────────────────────────────────────
const devices = createDeviceStore({
  dataDir: DATA_DIR,
  pepper: process.env.TOKEN_PEPPER || '',
  maxDevices: cfg.MAX_DEVICES,
  envRetention: {
    maxImages: cfg.PHOTO_MAX_IMAGES_PER_DEVICE,
    maxBytes: cfg.PHOTO_MAX_BYTES_PER_DEVICE,
    maxAgeDays: cfg.PHOTO_MAX_AGE_DAYS,
  },
});
const telemetry = createTelemetryStore({
  dataDir: DATA_DIR,
  ring: cfg.TELEMETRY_RING,
  maxLines: cfg.TELEMETRY_HISTORY_MAX,
  maxAgeDays: cfg.TELEMETRY_HISTORY_MAX_AGE_DAYS,
});

// ── Secure admin layer: sessions + Cloudflare Access (addendum §A–C) ────────────
const sessions = createSessionStore();               // in-memory; idle 2h / abs 12h
const cfaccess = createCfAccess();                   // enforced only when CF_ACCESS_* set
if (cfaccess.enforced) {
  console.log(`[cfaccess] enforcement ON · iss=${cfaccess.iss} aud=set`);
}

// ── Trust boundary (do FIRST) ──────────────────────────────────────────────────
app.set('trust proxy', 'loopback'); // exactly the one loopback hop (cloudflared)

const ALLOWED = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
  : ['http://localhost:3000', 'https://loopedeggs.ca', 'https://www.loopedeggs.ca'];
// The same origins, as WebSocket URLs, for the CSP (the Hub connects to wss://<host>/ws)
const WS_ORIGINS = ALLOWED.map(o => o.replace(/^http/, 'ws'));

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      // + Cloudflare Web Analytics beacon, auto-injected at the edge (it reports to same-origin /cdn-cgi/rum).
      // One inline script is allowed, by hash: the landing, legal and 404 pages' one-line
      // theme check in <head> (web/index.html). Any other inline script is refused.
      // `npm run build` stops if the pages' inline script and this hash disagree.
      scriptSrc: ["'self'", 'https://static.cloudflareinsights.com', "'sha256-j3R2nA4RJQ6xVVUSNG/QU3WpmLW4lKZ86jeW5U0XdnU='"],
      // Styles: our own files, plus exactly two tiny inline <style> blocks in the landing
      // page (allowed by hash: the dark page background, and the no-JS hero height).
      // Style *attributes* stay allowed because React, Motion and GSAP set them on
      // elements. Browsers without -elem/-attr support fall back to styleSrc.
      styleSrc: ["'self'", "'unsafe-inline'"],
      styleSrcElem: ["'self'", "'sha256-IRxfgf/V5qN+HWr6YZhXoaRX2MSW7jjBJHIb+3TMWOE='", "'sha256-h6lHMPLJQzq1HhnxOw/VLSUgdwVoqJj1FC+ZI6TMHbM='"],
      styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ["'self'"], // fonts are self-hosted (no Google Fonts)
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", ...WS_ORIGINS],
      frameSrc: ['https://www.youtube-nocookie.com'], // pitch video embed only

      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],
    },
  },
  frameguard: { action: 'deny' }, // matches frame-ancestors 'none' for older browsers
}));
// No page uses these browser features, so say so: an injected script couldn't either
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()');
  next();
});

// No /api answer may be stored by a browser or by Cloudflare: the edge caches some file
// types by default (.csv among them) and would hand a signed-in export to anyone. Set
// first, so every answer says it (a 400, a 413, a 429). Admin images set their own
// private caching.
app.use('/api', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

app.use(cors({ origin: ALLOWED }));

// Compress pages, scripts and styles before they cross the tunnel (fonts and images
// are already compressed). /api answers are left alone: they're small, and compressing
// user-supplied input next to a secret is what the BREACH attack relies on.
app.use(compression({ filter: (req, res) => !req.path.startsWith('/api') && compression.filter(req, res) }));

app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '10kb' })); // multipart never reaches this

// ── One canonical host for search engines: www.loopedeggs.ca → loopedeggs.ca ──────
// Pages only (no file extension, or .html). Assets, API calls, WebSockets and the Hub
// keep working on www, so devices or an operator signed in there aren't disrupted.
app.use((req, res, next) => {
  if (req.hostname !== 'www.loopedeggs.ca' || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
  const isPage = req.path.endsWith('.html') || !/\.[a-z0-9]+$/i.test(req.path);
  if (!isPage || /^\/(api|ws|hub)(\/|\.|$)/.test(req.path)) return next();
  res.redirect(301, `https://loopedeggs.ca${req.originalUrl}`);
});

// Campaign tracking: count page views that arrive with a utm_source tag
app.use((req, res, next) => {
  if (req.method === 'GET' && req.query.utm_source && !req.path.startsWith('/api')
      && (req.path.endsWith('.html') || !/\.[a-z0-9]+$/i.test(req.path))) {
    campaigns.record(req.query, req.get('user-agent'));
  }
  next();
});

// ── Rate limiters (key off CF-Connecting-IP || req.ip; contract §9.1/§9.3) ──────
// An IPv6 visitor is counted per /64 (ipBucket in lib/util.js): one line owns that many
// addresses, and counting each on its own would let it step around every limit.
const RL_BASE = {
  windowMs: 15 * 60 * 1000,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false },
};
const HOT_PATH = /^\/hub\/(announce|incubators\/[^/]+\/(telemetry|photos))$/; // req.path is mount-relative under /api/
// Admin candling-image GETs (req.path mount-relative under /api/admin). A gallery asks
// for many at once, so adminAuthFailLimiter below leaves them out.
const ADMIN_PHOTO_GET = /^\/devices\/[^/]+\/photos\/(?!latest$)[^/]+$/; // (latest answers JSON, so it still counts)

// The public limit. It does not cover /api/admin: eggOS would use it up in normal use.
// That surface is governed by adminLimiter + adminAuthFailLimiter (plus loginLimiter on
// the sign-in route), all mounted below.
const apiLimiter = rateLimit({ ...RL_BASE, max: 100, keyGenerator: httpLimiterKey, skip: req => HOT_PATH.test(req.path) || req.path.startsWith('/admin/') });
const contactLimiter = rateLimit({ ...RL_BASE, windowMs: 60 * 60 * 1000, max: 5, keyGenerator: httpLimiterKey });
const photoUploadLimiter = rateLimit({ ...RL_BASE, windowMs: 60 * 60 * 1000, max: cfg.PHOTO_UPLOAD_RATE_MAX, keyGenerator: req => req.authDeviceId || httpLimiterKey(req) });
const deviceApiLimiter = rateLimit({ ...RL_BASE, max: 600, keyGenerator: req => req.authDeviceId || httpLimiterKey(req) });
const adminLimiter = rateLimit({ ...RL_BASE, max: 300, keyGenerator: httpLimiterKey });
// Count ONLY real auth failures (401/403), not every 4xx — otherwise benign admin CRUD
// (delete-already-deleted 404s, a gallery hitting deleted-photo 404s, invalid params) could
// 429-lock the operator out of the whole admin surface, including login.
// Image GETs are skipped altogether: a request counts from the moment it arrives until
// its answer has finished, so the 11th image of a gallery that is still loading would
// be refused although nothing failed, and an aborted download would stay counted. They
// remain requireAdmin-gated and bounded by adminLimiter.
const adminAuthFailLimiter = rateLimit({ ...RL_BASE, max: 10, skipSuccessfulRequests: true, keyGenerator: httpLimiterKey, skip: req => req.method === 'GET' && ADMIN_PHOTO_GET.test(req.path), requestWasSuccessful: (req, res) => res.statusCode !== 401 && res.statusCode !== 403 });
// Devices: count ONLY a refused credential (401). A device with a valid token can be turned
// down for other reasons (photo backup off, quota, a bad field), and a run of those must
// not block its telemetry or the other incubators behind the same router.
const authFailLimiter = rateLimit({ ...RL_BASE, max: 30, skipSuccessfulRequests: true, keyGenerator: httpLimiterKey, requestWasSuccessful: (req, res) => res.statusCode !== 401 });
// Login-specific slow limiter: caps session creation (counts successes too), on top of
// the IP-keyed adminAuthFailLimiter that throttles wrong-password attempts.
const loginLimiter = rateLimit({ ...RL_BASE, max: 20, keyGenerator: httpLimiterKey });

app.use('/api/', apiLimiter);
app.use('/api/admin', adminLimiter, adminAuthFailLimiter);
app.use('/api/hub', authFailLimiter);

// ── Static ────────────────────────────────────────────────────────────────────
// HTML is never cached long, so an update lands immediately. The same goes for eggOS's
// script and stylesheet (js/hub.js, css/hub.css), which keep fixed addresses. The landing
// page's build output in /assets has content-hashed filenames, so it can be cached for a
// year; other files (img/, proof/, favicons) get a week.
// Clean URLs for the prerendered pages and the legal pages; the .html addresses redirect to them.
for (const name of ['product', 'story', 'contact', 'privacy', 'terms', 'hub']) {
  app.get(`/${name}.html`, (req, res) => {
    const q = req.url.indexOf('?');
    res.redirect(301, `/${name}${q >= 0 ? req.url.slice(q) : ''}`);
  });
  app.get(`/${name}`, (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', `${name}.html`));
  });
}
const HASHED_ASSETS = path.join(__dirname, 'public', 'assets') + path.sep;
// The build also brotli-compresses those scripts and styles at the highest level
// (web/scripts/precompress.mjs): about a fifth smaller than compressing on the fly,
// which matters most on a slow connection. Anything without a .br falls through.
app.use('/assets', (req, res, next) => {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !/^\/[\w.-]+\.(js|css)$/.test(req.path)) return next();
  res.vary('Accept-Encoding');
  if (!req.acceptsEncodings('br')) return next();
  const file = HASHED_ASSETS + req.path.slice(1) + '.br';
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return next();
    res.type(path.extname(req.path));
    res.setHeader('Content-Encoding', 'br');
    res.sendFile(file, { maxAge: 31536000 * 1000, immutable: true }, sendErr => {
      if (!sendErr || res.headersSent || sendErr.code === 'ECONNABORTED' || sendErr.syscall === 'write') return;
      // (a failed precondition, an unsatisfiable range, the file just gone) the plain
      // file answers instead, without labels that belong to the compressed one
      for (const h of ['Content-Encoding', 'Content-Type', 'Cache-Control', 'ETag', 'Last-Modified', 'Content-Range']) res.removeHeader(h);
      next();
    });
  });
});
const HUB_FILES = new Set([path.join(__dirname, 'public', 'js', 'hub.js'), path.join(__dirname, 'public', 'css', 'hub.css')]);
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html') || HUB_FILES.has(filePath)) res.setHeader('Cache-Control', 'no-cache');
    else if (filePath.startsWith(HASHED_ASSETS)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  },
}));

// ── WebSocket servers + broadcast (must exist before route wiring uses them) ────
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: cfg.WS_MAX_PAYLOAD }); // browser /ws

function broadcastPublic(payload) {
  const msg = JSON.stringify(payload);
  wss.clients.forEach(c => { if (c.readyState === 1) c.send(msg); });
}
function broadcastDashboard(payload) {
  const msg = JSON.stringify(payload);
  wss.clients.forEach(c => { if (c.readyState === 1 && c.isAdmin === true) c.send(msg); });
}
function wsSafeSend(ws, obj) { if (ws.readyState === 1) { try { ws.send(JSON.stringify(obj)); } catch { /* */ } } }

const deviceWs = createDeviceWs({
  maxPayload: cfg.WS_MAX_PAYLOAD,
  devices, telemetry, relay,
  broadcastPublic, broadcastDashboard,
  heartbeatMs: cfg.HEARTBEAT_INTERVAL_MS,
  authTimeoutMs: cfg.DEVICE_WS_AUTH_TIMEOUT_MS,
});
relay.init({ getSocket: deviceWs.getSocket });

const requireDevice = makeRequireDevice(devices);
const requireAdmin = makeRequireAdmin({ sessions, cfaccess });

// ── API ───────────────────────────────────────────────────────────────────────
app.get('/api/admin/campaigns', requireAdmin, (req, res) => res.json({ campaigns: campaigns.list() }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), incubators: devices.size(), timestamp: new Date().toISOString() });
});

// A double-click or a retry after a slow connection shouldn't store the same message
// twice: an identical email + message within 10 minutes is acknowledged, not re-saved.
const recentContacts = new Map(); // sha256(email + message) -> timestamp
const CONTACT_DEDUPE_MS = 10 * 60 * 1000;

// A browser without JavaScript posts the form itself (urlencoded) instead of through fetch,
// and gets a page back rather than JSON. Only this site's own pages may post that way: a
// cross-site form can send a urlencoded body without a CORS preflight, JSON cannot.
const contactForm = express.urlencoded({ extended: false, limit: '10kb' });
const formPage = (res, status, title, text) => res.status(status).type('html').send(
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
  + `<meta name="robots" content="noindex"><title>${title} · LifeLoop</title></head>`
  + '<body style="margin:0;min-height:100svh;display:grid;place-items:center;background:#0a130c;color:#fff;font:16px/1.5 system-ui,sans-serif">'
  + '<main style="max-width:28rem;padding:2rem"><p style="margin:0 0 1rem;font-size:.75rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#7cc25a">LifeLoop</p>'
  + `<h1 style="margin:0;font-size:2rem;line-height:1.1;letter-spacing:-.02em">${title}</h1><p style="margin:1rem 0 1.5rem;color:#b9c4bb">${text}</p>`
  + '<a href="/contact#contact" style="color:#fff">Back to the contact page</a></main></body></html>'
);
app.post('/api/contact', contactLimiter, contactForm, (req, res) => {
  const isForm = !!req.is('application/x-www-form-urlencoded');
  if (isForm) {
    const origin = req.get('origin'), site = req.get('sec-fetch-site');
    if ((origin && !ALLOWED.includes(origin)) || (site && site !== 'same-origin' && site !== 'none')) {
      return formPage(res, 403, 'Not sent', 'That form was posted from another website. Please use the form on loopedeggs.ca.');
    }
  }
  // Coerce first: a JSON body can carry objects or arrays where strings belong
  const str = v => (typeof v === 'string' ? v : '');
  const name = str(req.body?.name), email = str(req.body?.email), subject = str(req.body?.subject), message = str(req.body?.message);
  if (!name.trim() || !email.trim() || !message.trim()) {
    return isForm
      ? formPage(res, 400, 'Something is missing', 'Please fill in your name, your email and a short message, then send it again.')
      : res.status(400).json({ error: 'name, email, and message are required' });
  }
  // Length first: the form allows 120 characters, a longer address would be stored cut
  // off, and the pattern below gets slow on very long input.
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return isForm
      ? formPage(res, 400, "That email doesn't look right", 'Please check the address and send the message again.')
      : res.status(400).json({ error: 'Invalid email address' });
  }
  const now = Date.now();
  for (const [k, t] of recentContacts) if (now - t > CONTACT_DEDUPE_MS) recentContacts.delete(k);
  const key = sha256(`${email.trim().toLowerCase()}\n${message.trim()}`).toString('hex');
  const sent = duplicate => (isForm
    ? formPage(res, 200, 'Message sent', "Thanks. We'll be in touch soon.")
    : res.json(duplicate ? { success: true, duplicate: true } : { success: true }));
  if (recentContacts.has(key)) return sent(true);
  const entry = {
    id: Date.now().toString(),
    name: String(name).slice(0, 120),
    email: String(email).slice(0, 120),
    subject: String(subject || 'other').slice(0, 60),
    message: String(message).slice(0, 2000),
    ip: req.ip,
    timestamp: new Date().toISOString(),
  };
  try { contacts.add(entry); } catch (e) {
    console.error('[contact] save failed:', e.message);
    return isForm
      ? formPage(res, 500, 'Not sent', 'Something went wrong on our side. Please try again in a few minutes.')
      : res.status(500).json({ error: 'server_error' });
  }
  // Remembered only once it is saved: after a failed save, a retry must be saved, not
  // told it was already received.
  recentContacts.set(key, now);
  // No name or email in the log: the journal outlives a deleted message. The subject is
  // quoted so a line break in it cannot forge a log line.
  console.log(`[contact] new message ${entry.id} subject=${JSON.stringify(entry.subject)}`);
  sent(false);
});

// Hub / admin / photo routes (all BEFORE the 404 fallback).
const photos = registerPhotoRoutes(app, {
  devices, requireDevice, requireAdmin, broadcastDashboard, photoUploadLimiter,
  config: {
    PHOTO_ROOT,
    maxImageBytes: cfg.PHOTO_MAX_IMAGE_BYTES,
    globalMaxBytes: cfg.PHOTO_GLOBAL_MAX_BYTES,
    diskMinFree: cfg.DISK_MIN_FREE_BYTES,
    defaultRetention: {
      maxImages: cfg.PHOTO_MAX_IMAGES_PER_DEVICE,
      maxBytes: cfg.PHOTO_MAX_BYTES_PER_DEVICE,
      maxAgeDays: cfg.PHOTO_MAX_AGE_DAYS,
    },
  },
});
registerAdminRoutes(app, { devices, telemetry, relay, deviceWs, requireAdmin, broadcastDashboard, photos });
// Secure-admin addendum: session auth + data-admin (both BEFORE the 404 fallback).
registerAdminAuthRoutes(app, { sessions, cfaccess, requireAdmin, loginLimiter });
registerDataAdminRoutes(app, { devices, telemetry, contacts, photos, requireAdmin, dataDir: DATA_DIR });
registerHubRoutes(app, { devices, telemetry, requireDevice, deviceApiLimiter, broadcastPublic, broadcastDashboard });


// ── Fallbacks (LAST): /api miss -> JSON 404; everything else -> the 404 page ────
app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));
// Unknown pages get a real 404 (not a "soft 404" copy of the homepage). The landing
// page is served by express.static above, the other pages and /hub by their routes.
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

// Errors (LAST): malformed JSON, oversized bodies and anything unexpected. API callers
// get JSON they can act on instead of Express's HTML error page; nothing internal leaks.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('[error]', req.method, req.path, err.message);
  if (res.headersSent) return;
  const code = status === 413 ? 'payload_too_large' : status === 400 ? 'bad_request' : status >= 500 ? 'server_error' : 'request_error';
  if (req.path.startsWith('/api')) return res.status(status).json({ error: code });
  res.status(status).type('text').send(status >= 500 ? 'Something went wrong. Please try again shortly.' : 'Bad request.');
});

// ── Browser /ws (two-tier) ──────────────────────────────────────────────────────
wss.on('connection', ws => {
  ws.isAlive = true;
  ws.isAdmin = false;
  ws.on('pong', () => { ws.isAlive = true; });
  wsSafeSend(ws, { type: 'hello', authRequiredForPrivate: true });
  wsSafeSend(ws, { type: 'init', tier: 'public', incubators: devices.list().map(d => devices.publicProjection(d)) });

  ws.on('message', data => {
    let msg; try { msg = JSON.parse(data.toString()); } catch { return; }
    if (!msg || msg.type !== 'auth') return;
    // (str() keeps only strings: String() on a crafted object throws and would stop the server)
    let ok = false;
    if (msg.ticket !== undefined) {
      // Browser dashboard: single-use, short-TTL ws ticket (the raw admin token no
      // longer lives in the browser). Consumed exactly once.
      ok = !!sessions.consumeTicket(str(msg.ticket));
    } else {
      // CLI/legacy: raw admin token, constant-time compared.
      const expected = process.env.ADMIN_TOKEN;
      if (!expected || expected.length < 32) { wsSafeSend(ws, { type: 'auth_error' }); return; }
      const token = str(msg.token);
      try { ok = crypto.timingSafeEqual(sha256(token), sha256(expected)); } catch { ok = false; }
    }
    if (ok) {
      ws.isAdmin = true;
      wsSafeSend(ws, { type: 'auth_ok', tier: 'admin' });
      wsSafeSend(ws, { type: 'init', tier: 'admin', incubators: devices.list().map(d => devices.redact(d)) });
    } else {
      wsSafeSend(ws, { type: 'auth_error' }); // contract §4.6: stays public, not closed
    }
  });
  ws.on('error', e => console.error('[ws]', e.message));
});

const browserHb = setInterval(() => {
  wss.clients.forEach(ws => {
    if (!ws.isAlive) { try { ws.terminate(); } catch { /* */ } return; }
    ws.isAlive = false;
    try { ws.ping(); } catch { /* */ }
  });
}, cfg.HEARTBEAT_INTERVAL_MS);
if (browserHb.unref) browserHb.unref();

// ── Upgrade router: /ws (browser) + /ws/device ─────────────────────────────────
const wsConns = new Map(); // ip -> count (an IPv6 /64 counts as one address)
function overCaps(req, kind) {
  const ip = ipBucket(upgradeClientIp(req));
  const perIp = wsConns.get(ip) || 0;
  const cap = kind === 'browser' ? cfg.WS_MAX_CLIENTS_BROWSER : cfg.WS_MAX_CLIENTS_DEVICE;
  const total = kind === 'browser' ? wss.clients.size : deviceWs.wssDevice.clients.size;
  return perIp >= cfg.WS_MAX_PER_IP || total >= cap;
}
function originAllowed(req) { const o = req.headers.origin; return !!o && ALLOWED.includes(o); }
function rejectUpgrade(socket, code) {
  const txt = code === 401 ? 'Unauthorized' : code === 403 ? 'Forbidden' : 'Too Many Requests';
  try { socket.write(`HTTP/1.1 ${code} ${txt}\r\nConnection: close\r\n\r\n`); } catch { /* */ }
  try { socket.destroy(); } catch { /* */ }
}
function trackConn(req, ws) {
  const ip = ipBucket(upgradeClientIp(req));
  wsConns.set(ip, (wsConns.get(ip) || 0) + 1);
  ws.on('close', () => {
    const n = (wsConns.get(ip) || 1) - 1;
    if (n <= 0) wsConns.delete(ip); else wsConns.set(ip, n);
  });
}

server.on('upgrade', (req, socket, head) => {
  let pathname;
  try { pathname = new URL(req.url, 'http://x').pathname; } catch { return socket.destroy(); }

  if (pathname === '/ws') {
    if (overCaps(req, 'browser')) return rejectUpgrade(socket, 429);
    if (!originAllowed(req)) return rejectUpgrade(socket, 403); // CSWSH guard
    wss.handleUpgrade(req, socket, head, ws => { trackConn(req, ws); wss.emit('connection', ws, req); });
  } else if (pathname === '/ws/device') {
    if (overCaps(req, 'device')) return rejectUpgrade(socket, 429);
    const cred = parseBearer(req);
    if (cred) {
      const dev = verifyDeviceCred(devices, cred);
      if (!dev) return rejectUpgrade(socket, 401); // header present but invalid -> hard 401, no fallback
      deviceWs.handleUpgrade(req, socket, head, dev, ws => trackConn(req, ws));
    } else {
      deviceWs.handleUpgrade(req, socket, head, null, ws => trackConn(req, ws)); // first-message path
    }
  } else {
    socket.destroy();
  }
});

// ── Periodic retention + graceful shutdown ─────────────────────────────────────
const pruneTimer = setInterval(() => {
  try { telemetry.pruneAll(); } catch (e) { console.error('[prune] telemetry', e.message); }
  try { photos.pruneAllPhotos(); } catch (e) { console.error('[prune] photos', e.message); }
}, 3600000);
if (pruneTimer.unref) pruneTimer.unref();

function shutdown() {
  try { devices.flush(); } catch { /* */ }
  try { campaigns.flush(); } catch { /* */ }
  try { telemetry.flushSync(); } catch { /* */ }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// ── Start (bind loopback only; tunnel-only ingress) ─────────────────────────────
server.listen(PORT, '127.0.0.1', () => {
  console.log(`LifeLoop Hub · http://127.0.0.1:${PORT} · ${process.env.NODE_ENV || 'development'}`);
  const hasToken = process.env.ADMIN_TOKEN && process.env.ADMIN_TOKEN.length >= 32;
  const hasPassword = !!process.env.ADMIN_PASSWORD;
  if (!hasToken && !hasPassword) {
    console.warn('WARN: neither ADMIN_TOKEN (>=32) nor ADMIN_PASSWORD configured — admin API & dashboard disabled (503)');
  } else if (!hasToken) {
    console.warn('WARN: ADMIN_TOKEN not configured — CLI/curl bearer + ws token disabled; browser session login via ADMIN_PASSWORD only');
  }
});
