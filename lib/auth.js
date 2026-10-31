'use strict';

// Auth helpers + middleware factories (contract §3 + secure-admin addendum §B)

const crypto = require('crypto');
const { getCookie } = require('./util');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// sha256(input) -> Buffer(32)
const sha256 = input => crypto.createHash('sha256').update(input).digest();

// Parse "Authorization: Bearer <cred>" from an Express req OR a raw http.IncomingMessage.
function parseBearer(req) {
  const header =
    (typeof req.get === 'function' ? req.get('authorization') : null) ||
    (req.headers && req.headers.authorization) ||
    '';
  const m = /^Bearer\s+(.+)$/i.exec(header);
  return m ? m[1].trim() : null;
}

// Device credential is "<deviceId>.<rawToken>" split on the FIRST dot (contract §3.1).
function splitDeviceCred(cred) {
  if (typeof cred !== 'string') return null;
  const i = cred.indexOf('.');
  if (i <= 0 || i >= cred.length - 1) return null; // no dot, or empty side
  const deviceId = cred.slice(0, i);
  const raw = cred.slice(i + 1);
  if (!deviceId || !raw) return null;
  return { deviceId, raw };
}

// Verify a raw device credential string against the registry. Returns record|null.
function verifyDeviceCred(devices, cred) {
  const parsed = splitDeviceCred(cred);
  if (!parsed) return null;
  return devices.verify(parsed.deviceId, parsed.raw);
}

// requireDevice: default-deny middleware for /api/hub/* device data-plane (header-only,
// safe to run before multer).
function makeRequireDevice(devices) {
  return function requireDevice(req, res, next) {
    const cred = parseBearer(req);
    if (!cred) return res.status(401).json({ error: 'missing_credentials' });
    const parsed = splitDeviceCred(cred);
    if (!parsed) return res.status(401).json({ error: 'malformed_token' });
    const dev = devices.get(parsed.deviceId);
    if (!dev || dev.revokedAt) return res.status(401).json({ error: 'unknown_or_revoked' });
    const ok = devices.verify(parsed.deviceId, parsed.raw);
    if (!ok) return res.status(401).json({ error: 'invalid_token' });
    if (req.params && req.params.deviceId && req.params.deviceId !== parsed.deviceId) {
      return res.status(403).json({ error: 'device_scope_mismatch' });
    }
    devices.touch(parsed.deviceId, { lastSeen: new Date().toISOString(), statusHttp: 'online' });
    req.device = ok;
    req.authDeviceId = parsed.deviceId;
    next();
  };
}

// Constant-time bearer check against ADMIN_TOKEN. Hash both sides -> fixed 32-byte
// length -> no length leak / throw. Returns true on match.
function bearerMatches(cred, expected) {
  if (typeof cred !== 'string' || typeof expected !== 'string') return false;
  return crypto.timingSafeEqual(sha256(cred), sha256(expected));
}

// requireAdmin (secure-admin addendum §B). Resolution ORDER matters:
//   1. App auth: valid session cookie (ll_sess) OR admin Bearer token.
//   2. Cloudflare Access gate (only when enforced) — for sessions/browsers and
//      unauthenticated callers. The on-box admin Bearer (CLI) is EXEMPT so `curl`
//      keeps working (matches the /ws raw-token model + the hard rule).
//   3. Fail-closed: 503 when still unauthed AND neither ADMIN_TOKEN (>=32) nor
//      ADMIN_PASSWORD is configured; 401 otherwise.
//   4. CSRF: for state-changing methods authed via SESSION, require X-LL-CSRF ===
//      session.csrf (constant-time). Bearer-authed requests are EXEMPT. GET/HEAD exempt.
//
// deps: { sessions, cfaccess }. Called once at boot; the returned middleware is async
// (CF Access verification awaits a JWKS lookup) but always calls next()/res exactly once.
function makeRequireAdmin(deps = {}) {
  const { sessions, cfaccess } = deps;

  return async function requireAdmin(req, res, next) {
    try {
      // ── Step 1: app auth (session cookie OR admin bearer) ─────────────────────
      let via = null;
      const sessId = getCookie(req, 'll_sess');
      if (sessId && sessions) {
        const s = sessions.touch(sessId);
        if (s) { via = 'session'; req.adminSession = s; req.adminSessionId = sessId; }
      }
      if (!via) {
        const expected = process.env.ADMIN_TOKEN;
        const cred = parseBearer(req);
        if (cred && expected && expected.length >= 32 && bearerMatches(cred, expected)) via = 'bearer';
      }

      // ── Step 2: Cloudflare Access gate — sessions/browsers + unauthenticated only.
      // The on-box admin Bearer (CLI) is EXEMPT: the origin binds 127.0.0.1 and is only
      // reachable via the Cloudflare tunnel/edge, so any remote caller has already passed
      // CF Access; only a local holder of the 256-bit token skips it. (Apply CF Access at
      // HOSTNAME scope so the edge also fronts /ws, whose raw-token path is likewise exempt.)
      if (via !== 'bearer' && cfaccess && cfaccess.enforced) {
        const jwt = req.get('cf-access-jwt-assertion') || getCookie(req, 'CF_Authorization');
        const claims = jwt ? await cfaccess.verify(jwt) : null;
        if (!claims) return res.status(403).json({ error: 'cf_access_required' });
        req.cfAccess = { email: claims.email || null };
      }

      // ── Step 3: still unauthenticated -> fail-closed 503 / 401 ────────────────
      if (!via) {
        const expected = process.env.ADMIN_TOKEN;
        const hasToken = !!(expected && expected.length >= 32);
        const hasPassword = !!process.env.ADMIN_PASSWORD;
        if (!hasToken && !hasPassword) {
          return res.status(503).json({ error: 'admin_not_configured' }); // fail closed
        }
        const cred = parseBearer(req);
        if (!cred) return res.status(401).json({ error: 'missing_admin_token' });
        return res.status(401).json({ error: 'invalid_admin_token' });
      }
      req.adminVia = via;

      // ── Step 4: CSRF (session-authed, state-changing only) ────────────────────
      if (via === 'session' && !SAFE_METHODS.has(req.method)) {
        const token = req.get('x-ll-csrf');
        if (!sessions.verifyCsrf(sessId, token)) {
          return res.status(403).json({ error: 'csrf_required' });
        }
      }
    } catch (e) {
      console.error('[requireAdmin]', e && e.message);
      if (!res.headersSent) res.status(500).json({ error: 'auth_error' });
      return undefined;
    }
    // Outside the try so a synchronous throw from a downstream admin handler reaches
    // Express's error path with its real identity instead of being relabeled auth_error.
    return next();
  };
}

module.exports = {
  sha256,
  parseBearer,
  splitDeviceCred,
  verifyDeviceCred,
  makeRequireDevice,
  makeRequireAdmin,
};
