'use strict';

// Cloudflare Access JWT verification (contract addendum §C). Security-critical.
//
// This proves a request actually traversed your Cloudflare Access edge (defense
// against someone who discovers the origin/tunnel and tries to hit it directly).
//
// Hard rules enforced here:
//   - RS256 ONLY. header.alg must be exactly 'RS256'. 'none' and 'HS256' are
//     rejected outright (alg-confusion guard) — we never let the token pick the
//     algorithm family.
//   - Signature verified with a public key sourced from the team's JWKS, matched
//     by kid, using crypto.createPublicKey({format:'jwk'}) + crypto.verify.
//   - iss === https://<team_domain>, aud includes CF_ACCESS_AUD, exp/nbf/iat within
//     a small clock skew.
//   - ANY failure -> null (deny). Fail CLOSED: if JWKS is unreachable while
//     enforcement is on, verification returns null.
//
// Enforcement is ON only when BOTH CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD are set.
// When OFF, `enforced` is false and requireAdmin skips the Access gate entirely.

const crypto = require('crypto');

function decodeSegJson(seg) {
  try { return JSON.parse(Buffer.from(seg, 'base64url').toString('utf8')); }
  catch { return null; }
}

function createCfAccess(opts = {}) {
  const teamDomain = (opts.teamDomain !== undefined ? opts.teamDomain : process.env.CF_ACCESS_TEAM_DOMAIN) || '';
  const aud = (opts.aud !== undefined ? opts.aud : process.env.CF_ACCESS_AUD) || '';
  const enforced = !!(teamDomain && aud);
  const iss = teamDomain ? `https://${teamDomain}` : '';
  // certsUrl is injectable for local testing; otherwise derived from the team domain.
  const certsUrl = opts.certsUrl || (teamDomain ? `https://${teamDomain}/cdn-cgi/access/certs` : '');
  const fetchImpl = opts.fetchImpl || ((...a) => fetch(...a));
  const clockSkewSec = opts.clockSkewSec != null ? opts.clockSkewSec : 60;
  const KEY_TTL_MS = opts.keyTtlMs != null ? opts.keyTtlMs : 3600000;            // ~1h cache
  const REFRESH_MIN_MS = opts.refreshMinIntervalMs != null ? opts.refreshMinIntervalMs : 300000; // <=1 refresh / 5min

  let keys = new Map();        // kid -> crypto.KeyObject (RSA public)
  let keysFetchedAt = 0;
  let lastRefreshAttempt = 0;
  let inflight = null;

  async function fetchJwks() {
    // Bounded fetch: a hung certs endpoint must not stall admin auth (undici defaults ~300s).
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 5000);
    let res;
    try {
      res = await fetchImpl(certsUrl, { headers: { accept: 'application/json' }, signal: ac.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!res || !res.ok) throw new Error('jwks_http_' + (res ? res.status : 'noresp'));
    const body = await res.json();
    if (!body || !Array.isArray(body.keys)) throw new Error('jwks_shape');
    const next = new Map();
    for (const jwk of body.keys) {
      if (!jwk || jwk.kty !== 'RSA' || !jwk.kid) continue;
      try { next.set(jwk.kid, crypto.createPublicKey({ format: 'jwk', key: jwk })); }
      catch { /* skip a malformed key, keep the rest */ }
    }
    keys = next;
    keysFetchedAt = Date.now();
    return keys;
  }

  // De-duped refresh: concurrent verifies share one in-flight fetch. Failures are
  // swallowed (keys map is left as-is), so a transient JWKS outage keeps working off
  // the cache and a cold outage yields an empty map -> deny (fail closed).
  async function tryRefresh() {
    lastRefreshAttempt = Date.now();
    if (inflight) { try { await inflight; } catch { /* */ } return; }
    inflight = fetchJwks();
    try { await inflight; } catch (e) { /* keep old keys; deny on missing kid */ }
    finally { inflight = null; }
  }

  async function getKey(kid) {
    const now = Date.now();
    const stale = now - keysFetchedAt > KEY_TTL_MS;
    // Initial load, or TTL-expired refresh (rate-limited once we already hold keys).
    if (!keys.size || stale) {
      if (!keys.size || now - lastRefreshAttempt >= REFRESH_MIN_MS) await tryRefresh();
    }
    let k = keys.get(kid);
    if (k) return k;
    // Unknown kid: keys may have rotated. One bounded refresh, then give up (deny).
    if (Date.now() - lastRefreshAttempt >= REFRESH_MIN_MS) {
      await tryRefresh();
      k = keys.get(kid);
    }
    return k || null;
  }

  // verify(token) -> { email, sub } on success, null on ANY failure.
  async function verify(token) {
    if (typeof token !== 'string' || !token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const header = decodeSegJson(parts[0]);
    const payload = decodeSegJson(parts[1]);
    if (!header || !payload) return null;

    // alg-confusion guard: only RS256, never 'none'/HS256/etc. Do this BEFORE any
    // key lookup or signature work so an attacker can't steer the algorithm.
    if (header.alg !== 'RS256') return null;
    if (typeof header.kid !== 'string' || !header.kid) return null;

    const key = await getKey(header.kid);
    if (!key) return null; // unknown kid or JWKS unreachable -> fail closed
    if (key.asymmetricKeyType !== 'rsa') return null;

    let sig;
    try { sig = Buffer.from(parts[2], 'base64url'); } catch { return null; }
    if (!sig.length) return null;
    const signingInput = Buffer.from(parts[0] + '.' + parts[1]);

    let ok = false;
    try { ok = crypto.verify('RSA-SHA256', signingInput, key, sig); } catch { return null; }
    if (!ok) return null;

    // Claims — only trusted AFTER the signature check.
    if (iss && payload.iss !== iss) return null;
    const auds = Array.isArray(payload.aud) ? payload.aud : (payload.aud != null ? [payload.aud] : []);
    if (!auds.includes(aud)) return null;

    const now = Math.floor(Date.now() / 1000);
    // exp is MANDATORY — a signed token with no expiry is rejected (CF always issues exp).
    const exp = Number(payload.exp);
    if (!Number.isFinite(exp) || now > exp + clockSkewSec) return null;
    if (payload.nbf != null) { const nbf = Number(payload.nbf); if (!Number.isFinite(nbf) || now < nbf - clockSkewSec) return null; }
    if (payload.iat != null) { const iat = Number(payload.iat); if (!Number.isFinite(iat) || now < iat - clockSkewSec) return null; }

    const email =
      (typeof payload.email === 'string' && payload.email) ||
      (payload.identity && typeof payload.identity.email === 'string' && payload.identity.email) ||
      null;
    return { email, sub: (typeof payload.sub === 'string' && payload.sub) || null };
  }

  return { enforced, verify, teamDomain, aud, iss, certsUrl, _fetchJwks: fetchJwks };
}

module.exports = { createCfAccess };
