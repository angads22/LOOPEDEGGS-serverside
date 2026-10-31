'use strict';

// Shared trust-boundary + path helpers (contract §3, §4.1, §7.4)

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Path-component sanitizer: strips anything that could escape a directory.
// dev_<16hex> already passes unchanged.
const sanitizeDeviceId = id =>
  String(id == null ? '' : id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

// WebSocket upgrade client IP (contract §4.1): CF-Connecting-IP || socket peer.
const upgradeClientIp = req =>
  (req.headers && req.headers['cf-connecting-ip']) ||
  (req.socket && req.socket.remoteAddress) ||
  'unknown';

// HTTP rate-limiter key (contract §9.1): CF-Connecting-IP || req.ip.
const httpLimiterKey = req =>
  (req.headers && req.headers['cf-connecting-ip']) || req.ip || 'unknown';

// Atomic write: write to a unique tmp file, fsync, then rename over the target.
// A crash / ENOSPC mid-write leaves the PRIOR file intact (rename is atomic).
function atomicWriteFileSync(finalPath, buf) {
  const dir = path.dirname(finalPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${finalPath}.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, buf);
    try { fs.fsyncSync(fd); } catch { /* best-effort */ }
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, finalPath);
}

// Pure-JS cookie header parser (no dependency). Returns { name: value } with the
// FIRST occurrence of each name winning. Values are percent-decoded best-effort
// and surrounding double-quotes stripped.
function parseCookies(header) {
  const out = {};
  if (typeof header !== 'string' || !header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (!k || Object.prototype.hasOwnProperty.call(out, k)) continue;
    let v = part.slice(idx + 1).trim();
    if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') v = v.slice(1, -1);
    try { v = decodeURIComponent(v); } catch { /* keep raw */ }
    out[k] = v;
  }
  return out;
}

// getCookie(req, name): reads a single cookie off an Express req / raw IncomingMessage.
// Parsed map is memoized on the request object.
function getCookie(req, name) {
  if (!req) return null;
  if (!req._llCookies) req._llCookies = parseCookies(req.headers && req.headers.cookie);
  const v = req._llCookies[name];
  return v === undefined ? null : v;
}

module.exports = {
  sanitizeDeviceId, upgradeClientIp, httpLimiterKey, atomicWriteFileSync,
  parseCookies, getCookie,
};
