'use strict';

// In-memory admin session store + single-use WS auth tickets (contract addendum §A, §E).
// Sessions are HttpOnly-cookie backed; nothing sensitive lives in the browser JS
// except the CSRF token (which is useless without the cookie). Everything is process
// memory only — a restart logs everyone out, which is fine for a single-node Pi hub.

const crypto = require('crypto');

function int(v, d) { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }

function createSessionStore(opts = {}) {
  const idleMs = opts.idleMs != null ? opts.idleMs : int(process.env.SESSION_IDLE_MS, 7200000);      // 2h
  const absMs = opts.absMs != null ? opts.absMs : int(process.env.SESSION_ABS_MS, 43200000);         // 12h
  const ticketTtlMs = opts.ticketTtlMs != null ? opts.ticketTtlMs : 30000;                            // 30s
  const cleanupMs = opts.cleanupMs != null ? opts.cleanupMs : 60000;

  const sessions = new Map(); // sessionId -> { csrf, createdAt, lastSeen, ip, identity }
  const tickets = new Map();  // ticket -> { exp, identity }

  function alive(s, now) {
    if (!s) return false;
    if (now - s.createdAt > absMs) return false; // absolute cap
    if (now - s.lastSeen > idleMs) return false; // idle cap
    return true;
  }

  function create(identity, ip) {
    const id = crypto.randomBytes(32).toString('base64url');
    const csrf = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    sessions.set(id, { csrf, createdAt: now, lastSeen: now, ip: ip || null, identity: identity || null });
    return { id, csrf, ttl: Math.floor(absMs / 1000) };
  }

  function get(id) {
    if (typeof id !== 'string' || !id) return null;
    const s = sessions.get(id);
    if (!alive(s, Date.now())) { if (s) sessions.delete(id); return null; }
    return s;
  }

  function touch(id) {
    const s = get(id);
    if (s) s.lastSeen = Date.now();
    return s;
  }

  function destroy(id) { return sessions.delete(id); }

  // Constant-time CSRF check. Length mismatch (or missing session/token) -> false,
  // never throws.
  function verifyCsrf(id, token) {
    const s = get(id);
    if (!s || typeof token !== 'string' || !token) return false;
    const a = Buffer.from(s.csrf);
    const b = Buffer.from(token);
    if (a.length !== b.length) return false;
    try { return crypto.timingSafeEqual(a, b); } catch { return false; }
  }

  // --- single-use, short-TTL WS auth tickets (browser /ws admin tier) ---
  function issueTicket(identity) {
    const t = crypto.randomBytes(32).toString('base64url');
    tickets.set(t, { exp: Date.now() + ticketTtlMs, identity: identity || null });
    return { ticket: t, ttl: Math.floor(ticketTtlMs / 1000) };
  }

  // Consume atomically: deletes on first read (single-use), then validates expiry.
  function consumeTicket(t) {
    if (typeof t !== 'string' || !t) return null;
    const e = tickets.get(t);
    if (!e) return null;
    tickets.delete(t);
    if (Date.now() > e.exp) return null;
    return e;
  }

  function cleanup() {
    const now = Date.now();
    for (const [id, s] of sessions) if (!alive(s, now)) sessions.delete(id);
    for (const [t, e] of tickets) if (now > e.exp) tickets.delete(t);
  }

  const timer = setInterval(cleanup, cleanupMs);
  if (timer.unref) timer.unref();

  return {
    create, get, touch, destroy, verifyCsrf,
    issueTicket, consumeTicket, cleanup,
    idleMs, absMs,
    _sessions: sessions, _tickets: tickets, // test/introspection only
  };
}

module.exports = { createSessionStore };
