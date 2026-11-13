'use strict';

// Browser session auth for the admin dashboard (secure-admin addendum §A, §E).
//   POST /api/admin/login   { password }         -> sets ll_sess cookie, returns { ok, csrf, ttl }
//   POST /api/admin/logout                        -> destroys session, clears cookie
//   GET  /api/admin/session                       -> whoami (session OR bearer; no CSRF)
//   GET  /api/admin/ws-ticket                     -> single-use short-TTL ws auth ticket
//
// The raw ADMIN_TOKEN never enters the browser anymore; the dashboard authenticates
// with a password, holds only the CSRF token in JS memory, and rides the HttpOnly
// session cookie. CLI/curl continues to use the Bearer token directly.

const crypto = require('crypto');
const { sha256 } = require('./auth');
const { getCookie, asyncRoute } = require('./util');

// Constant-time equality via fixed-length SHA-256 digests (no length leak / throw).
function constEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function cookieStr(id, absMs) {
  const maxAge = Math.floor(absMs / 1000);
  return `ll_sess=${id}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}
function clearCookieStr() {
  return 'll_sess=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';
}

function registerAdminAuthRoutes(app, deps) {
  const { sessions, cfaccess, requireAdmin, loginLimiter } = deps;

  // Replicated CF Access gate for the pre-session login (mirrors requireAdmin step 2).
  // Resolves { ok:true, email } or { ok:false } (caller answers 403).
  async function cfGate(req) {
    if (!(cfaccess && cfaccess.enforced)) return { ok: true, email: null };
    const jwt = req.get('cf-access-jwt-assertion') || getCookie(req, 'CF_Authorization');
    const claims = jwt ? await cfaccess.verify(jwt) : null;
    if (!claims) return { ok: false };
    return { ok: true, email: claims.email || null };
  }

  // POST /api/admin/login — pre-session; own rate limits (global adminAuthFailLimiter +
  // a login-specific slow limiter). Never logs the password.
  app.post('/api/admin/login', loginLimiter, asyncRoute(async (req, res) => {
    const gate = await cfGate(req);
    if (!gate.ok) return res.status(403).json({ error: 'cf_access_required' });
    if (gate.email) req.cfAccess = { email: gate.email };

    const pw = req.body && req.body.password;
    if (typeof pw !== 'string' || !pw) return res.status(401).json({ error: 'invalid_credentials' });

    const adminPw = process.env.ADMIN_PASSWORD;
    const adminTok = process.env.ADMIN_TOKEN;
    let ok = false;
    // Minimum length mirrors the ADMIN_TOKEN>=32 philosophy for the now-primary browser
    // credential — a too-weak ADMIN_PASSWORD can't silently become a valid login.
    if (adminPw && adminPw.length >= 12 && constEq(pw, adminPw)) ok = true;
    if (!ok && adminTok && adminTok.length >= 32 && constEq(pw, adminTok)) ok = true;
    if (!ok) return res.status(401).json({ error: 'invalid_credentials' });

    const identity = req.cfAccess ? { email: req.cfAccess.email } : null;
    const s = sessions.create(identity, req.ip);
    res.setHeader('Set-Cookie', cookieStr(s.id, sessions.absMs));
    res.json({ ok: true, csrf: s.csrf, ttl: s.ttl });
  }));

  // POST /api/admin/logout — requireAdmin so a SESSION-authed logout carries CSRF
  // (bearer-authed logout is CSRF-exempt, same as any bearer request).
  app.post('/api/admin/logout', requireAdmin, (req, res) => {
    if (req.adminSessionId) sessions.destroy(req.adminSessionId);
    res.setHeader('Set-Cookie', clearCookieStr());
    res.json({ ok: true });
  });

  // GET /api/admin/session — whoami. Works with session OR bearer; GET => no CSRF.
  app.get('/api/admin/session', requireAdmin, (req, res) => {
    const out = { authed: true, via: req.adminVia };
    if (req.adminVia === 'session' && req.adminSession) out.csrf = req.adminSession.csrf;
    out.access = req.cfAccess ? { email: req.cfAccess.email } : null;
    res.json(out);
  });

  // GET /api/admin/ws-ticket — single-use, 30s ticket for the browser /ws admin tier.
  app.get('/api/admin/ws-ticket', requireAdmin, (req, res) => {
    const identity = req.cfAccess || (req.adminSession && req.adminSession.identity) || null;
    const t = sessions.issueTicket(identity);
    res.json({ ticket: t.ticket, ttl: t.ttl });
  });
}

module.exports = { registerAdminAuthRoutes };
