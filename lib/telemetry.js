'use strict';

// Telemetry: field validation/clamping + JSONL history + in-memory ring (contract §6.3, §8)

const fs = require('fs');
const fsp = require('fs').promises;
const path = require('path');
const { sanitizeDeviceId, atomicWriteFileSync } = require('./util');

const PHASES = ['idle', 'incubating', 'lockdown', 'hatching', 'done'];

function clampNum(v, lo, hi) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(hi, Math.max(lo, n));
}
function clampInt(v, lo, hi) {
  const n = typeof v === 'number' ? Math.round(v) : parseInt(v, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(hi, Math.max(lo, n));
}

// contract §8: parse + clamp, never echo raw. Returns exactly the 5 telemetry keys.
function clampTelemetry(body) {
  body = body || {};
  let phase = body.phase;
  if (typeof phase === 'string') {
    phase = phase.slice(0, 24);
    if (!PHASES.includes(phase)) phase = 'unknown';
  } else {
    phase = null;
  }
  return {
    temperature: clampNum(body.temperature, 0, 50),
    humidity: clampNum(body.humidity, 0, 100),
    eggCount: clampInt(body.eggCount, 0, 1000),
    day: clampInt(body.day, 0, 60),
    phase,
  };
}

function createTelemetryStore({ dataDir, ring = 500, maxLines = 5000, maxAgeDays = 30 } = {}) {
  const DIR = path.join(dataDir, 'telemetry');
  fs.mkdirSync(DIR, { recursive: true });

  const rings = new Map();        // sid -> [rec]
  const writeBuffers = new Map(); // sid -> [jsonLine]
  let flushTimer = null;

  function fileFor(sid) { return path.join(DIR, sid + '.jsonl'); }

  function loadRings() {
    let names;
    try { names = fs.readdirSync(DIR); } catch { return; }
    for (const n of names) {
      if (!n.endsWith('.jsonl')) continue;
      const sid = n.slice(0, -6);
      try {
        const lines = fs.readFileSync(path.join(DIR, n), 'utf8').split('\n').filter(Boolean);
        const tail = lines.slice(-ring)
          .map(l => { try { return JSON.parse(l); } catch { return null; } })
          .filter(Boolean);
        rings.set(sid, tail);
      } catch { /* skip unreadable */ }
    }
  }

  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushBuffers().catch(e => console.error('[telemetry] flush error:', e.message));
    }, 1000);
    if (flushTimer.unref) flushTimer.unref();
  }

  async function flushBuffers() {
    for (const [sid, lines] of writeBuffers) {
      if (!lines.length) continue;
      const chunk = lines.splice(0, lines.length).join('\n') + '\n';
      try { await fsp.appendFile(fileFor(sid), chunk); }
      catch (e) { console.error('[telemetry] append error:', e.message); }
    }
  }

  function flushSync() {
    for (const [sid, lines] of writeBuffers) {
      if (!lines.length) continue;
      const chunk = lines.splice(0, lines.length).join('\n') + '\n';
      try { fs.appendFileSync(fileFor(sid), chunk); } catch { /* best-effort */ }
    }
  }

  // Push to ring synchronously; enqueue JSONL line for the async batched writer.
  function append(deviceId, t, src) {
    const sid = sanitizeDeviceId(deviceId);
    const now = new Date();
    const rec = {
      temperature: t.temperature == null ? null : t.temperature,
      humidity: t.humidity == null ? null : t.humidity,
      eggCount: t.eggCount == null ? null : t.eggCount,
      day: t.day == null ? null : t.day,
      phase: t.phase == null ? null : t.phase,
      capturedAt: t.capturedAt || now.toISOString(),
      receivedAt: now.toISOString(),
      src: src === 'http' ? 'http' : 'ws',
    };
    let r = rings.get(sid);
    if (!r) { r = []; rings.set(sid, r); }
    r.push(rec);
    if (r.length > ring) r.splice(0, r.length - ring);
    let buf = writeBuffers.get(sid);
    if (!buf) { buf = []; writeBuffers.set(sid, buf); }
    buf.push(JSON.stringify(rec));
    scheduleFlush();
    return rec;
  }

  function ringOf(deviceId) { return (rings.get(sanitizeDeviceId(deviceId)) || []).slice(); }

  // Newest-first; from/to are ISO compared against receivedAt; limit clamp 1..1000 (default 200).
  function query(deviceId, { from, to, limit } = {}) {
    const sid = sanitizeDeviceId(deviceId);
    let recs = [];
    let fromFile = false;
    try {
      recs = fs.readFileSync(fileFor(sid), 'utf8').split('\n').filter(Boolean)
        .map(l => { try { return JSON.parse(l); } catch { return null; } })
        .filter(Boolean);
      fromFile = true;
    } catch {
      recs = ringOf(deviceId); // ring already includes unflushed records
    }
    // Only merge the pending write buffer when recs came from the on-disk file
    // (which lacks unflushed lines). The ring path already contains them, so
    // merging there would double-count. (review finding #4)
    if (fromFile) {
      const buf = writeBuffers.get(sid);
      if (buf && buf.length) for (const l of buf) { try { recs.push(JSON.parse(l)); } catch { /* skip */ } }
    }

    const fromT = from ? Date.parse(from) : null;
    const toT = to ? Date.parse(to) : null;
    let out = recs.filter(r => {
      const rt = Date.parse(r.receivedAt);
      if (Number.isFinite(fromT) && rt < fromT) return false;
      if (Number.isFinite(toT) && rt > toT) return false;
      return true;
    });
    out.sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
    const lim = Math.min(1000, Math.max(1, parseInt(limit, 10) || 200));
    return out.slice(0, lim);
  }

  function prune(deviceId) {
    const sid = sanitizeDeviceId(deviceId);
    let lines;
    try { lines = fs.readFileSync(fileFor(sid), 'utf8').split('\n').filter(Boolean); }
    catch { return; }
    let recs = lines.map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    const cutoff = Date.now() - maxAgeDays * 86400000;
    recs = recs.filter(r => Date.parse(r.receivedAt) >= cutoff);
    if (recs.length > maxLines) recs = recs.slice(recs.length - maxLines);
    atomicWriteFileSync(fileFor(sid), Buffer.from(recs.map(r => JSON.stringify(r)).join('\n') + (recs.length ? '\n' : '')));
  }

  function pruneAll() {
    flushSync();
    let names;
    try { names = fs.readdirSync(DIR); } catch { return; }
    for (const n of names) if (n.endsWith('.jsonl')) prune(n.slice(0, -6));
  }

  function removeDevice(deviceId) {
    const sid = sanitizeDeviceId(deviceId);
    rings.delete(sid);
    writeBuffers.delete(sid);
    try { fs.unlinkSync(fileFor(sid)); } catch { /* best-effort */ }
  }

  // Aggregate history stats for the admin overview: number of device history files
  // and total JSONL line count on disk.
  function stats() {
    let names = [];
    try { names = fs.readdirSync(DIR); } catch { return { devices: 0, lines: 0 }; }
    let devicesN = 0, lines = 0;
    for (const n of names) {
      if (!n.endsWith('.jsonl')) continue;
      devicesN += 1;
      try { lines += fs.readFileSync(path.join(DIR, n), 'utf8').split('\n').filter(Boolean).length; }
      catch { /* skip unreadable */ }
    }
    return { devices: devicesN, lines };
  }

  loadRings();

  return { clampTelemetry, append, query, ring: ringOf, prune, pruneAll, flushSync, removeDevice, stats };
}

module.exports = { createTelemetryStore, clampTelemetry };
