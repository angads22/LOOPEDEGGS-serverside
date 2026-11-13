'use strict';

// Shared trust-boundary + path helpers (contract §3, §4.1, §7.4)

const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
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

// What a per-address limit counts as one visitor. An IPv6 line owns a whole /64, so
// its addresses share one bucket (otherwise changing address resets every limit).
// IPv4, IPv4-mapped addresses and anything unrecognised are returned unchanged.
function ipBucket(ip) {
  if (typeof ip !== 'string' || !net.isIPv6(ip) || ip.includes('.')) return ip;
  // A zone id ('%eth0') is not part of the address, and it may itself contain '::'
  const [head, tail] = ip.split('%')[0].split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return full.slice(0, 4).map(g => parseInt(g, 16).toString(16)).join(':') + '::/64';
}

// HTTP rate-limiter key (contract §9.1): CF-Connecting-IP || req.ip, IPv6 per /64.
const httpLimiterKey = req =>
  ipBucket((req.headers && req.headers['cf-connecting-ip']) || req.ip) || 'unknown';

// A text field from a client, as a string. Anything else (a number, an object, an array)
// becomes ''. String() on an object such as {"toString":1} throws, and inside a WebSocket
// message handler that throw would stop the whole server.
const str = (v, max) => (typeof v === 'string' ? (max ? v.slice(0, max) : v) : '');

// Express 4 does not catch a rejected promise from an async route handler, and Node
// treats an unhandled rejection as fatal. Wrapped like this, a failure reaches the
// error handler (a 500) instead of stopping the whole server.
const asyncRoute = fn => (req, res, next) =>
  Promise.resolve().then(() => fn(req, res, next)).catch(next);

// Atomic write: write to a unique tmp file, fsync, then rename over the target.
// A crash / ENOSPC mid-write leaves the PRIOR file intact (rename is atomic).
function atomicWriteFileSync(finalPath, buf) {
  const dir = path.dirname(finalPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${finalPath}.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  try {
    const fd = fs.openSync(tmp, 'w');
    try {
      fs.writeFileSync(fd, buf);
      try { fs.fsyncSync(fd); } catch { /* best-effort */ }
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, finalPath);
  } catch (e) {
    // A failed write or rename removes its own temp file: callers retry, and every
    // attempt uses a new name, so leftovers would pile up on a full disk.
    try { fs.unlinkSync(tmp); } catch { /* nothing to remove */ }
    throw e;
  }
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
  sanitizeDeviceId, upgradeClientIp, ipBucket, httpLimiterKey, asyncRoute, atomicWriteFileSync, str,
  parseCookies, getCookie,
};
