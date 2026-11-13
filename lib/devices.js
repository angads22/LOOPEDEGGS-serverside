'use strict';

// Device registry over data/devices.json (contract §6.1)

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { atomicWriteFileSync } = require('./util');

function nowISO() { return new Date().toISOString(); }
function sha256hex(input) { return crypto.createHash('sha256').update(input).digest('hex'); }
function clampInt(v, lo, hi) {
  const n = typeof v === 'number' ? Math.round(v) : parseInt(v, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(hi, Math.max(lo, n));
}

function createDeviceStore({ dataDir, pepper = '', maxDevices = 100, envRetention = {} } = {}) {
  const FILE = path.join(dataDir, 'devices.json');
  fs.mkdirSync(dataDir, { recursive: true }); // do not depend on .gitkeep

  // The id -> record map has no prototype, so a lookup of '__proto__' or 'constructor'
  // finds nothing instead of a built-in object.
  let state = { version: 1, devices: Object.create(null) };
  let touchTimer = null;
  let dirty = false;

  function persistSync() {
    dirty = false;
    atomicWriteFileSync(FILE, Buffer.from(JSON.stringify(state, null, 2)));
  }
  function schedulePersist() {
    dirty = true;
    if (touchTimer) return;
    touchTimer = setTimeout(() => {
      touchTimer = null;
      if (dirty) { try { persistSync(); } catch (e) { console.error('[devices] persist error:', e.message); } }
    }, 2000);
    if (touchTimer.unref) touchTimer.unref();
  }
  function flush() {
    if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; }
    if (dirty) { try { persistSync(); } catch (e) { console.error('[devices] flush error:', e.message); } }
  }

  function load() {
    let why = null; // set when the file is there but could not be used
    try {
      const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'));
      if (parsed && parsed.devices && typeof parsed.devices === 'object') {
        state = { version: parsed.version || 1, devices: Object.assign(Object.create(null), parsed.devices) };
      } else {
        why = 'not a device registry';
      }
    } catch (e) {
      // (a parse error's own message can quote the file, so it is not logged)
      if (e.code !== 'ENOENT') why = e instanceof SyntaxError ? 'not valid JSON' : e.message;
      state = { version: 1, devices: Object.create(null) };
    }
    // The empty registry is saved just below. Move the old file aside first: it holds
    // the only copy of every pairing, and whoever repairs it will want it back.
    if (why) {
      const aside = `${FILE}.corrupt-${Date.now()}`;
      try {
        fs.renameSync(FILE, aside);
        console.error(`[devices] could not load ${FILE} (${why}). Moved it to ${aside} and started with no devices.`);
      } catch (e) {
        console.error(`[devices] could not load ${FILE} (${why}) and could not move it aside (${e.message}). Starting with no devices: that file is being overwritten.`);
      }
    }
    // Reset presence to offline on boot (WS sockets are gone).
    for (const id of Object.keys(state.devices)) {
      const d = state.devices[id];
      d.status = 'offline';
      d.statusWs = 'offline';
      d.statusHttp = 'offline';
    }
    persistSync();
  }

  function get(id) { return state.devices[id] || null; }
  function list() { return Object.values(state.devices); }
  function size() { return Object.keys(state.devices).length; }

  function newDeviceId() {
    let id;
    do { id = 'dev_' + crypto.randomBytes(8).toString('hex'); } while (state.devices[id]);
    return id;
  }

  function defaultPrefs() {
    return {
      photoBackup: {
        enabled: false,
        intervalSec: 3600,
        retention: {},
        updatedAt: nowISO(),
        updatedBy: 'admin',
      },
      prefsVersion: 1,
      syncedToDeviceAt: null,
    };
  }

  function create({ name, location }) {
    if (size() >= maxDevices) { const e = new Error('device_limit'); e.code = 'device_limit'; throw e; }
    const deviceId = newDeviceId();
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const ts = nowISO();
    const record = {
      deviceId,
      name: String(name).slice(0, 100),
      location: String(location || '').slice(0, 100),
      tokenHash: sha256hex(rawToken + pepper),
      tokenLast4: rawToken.slice(-4),
      tokenVersion: 1,
      status: 'offline',
      statusWs: 'offline',
      statusHttp: 'offline',
      createdAt: ts,
      pairedAt: ts,
      lastSeen: null,
      lastTelemetryAt: null,
      revokedAt: null,
      prefs: defaultPrefs(),
      telemetry: null,
      meta: { firmware: null, model: null, ip: null, capabilities: [] },
    };
    state.devices[deviceId] = record;
    persistSync();
    return { record, rawToken, bearer: `${deviceId}.${rawToken}` };
  }

  function rotateToken(id) {
    const d = state.devices[id];
    if (!d) return null;
    const rawToken = crypto.randomBytes(32).toString('base64url');
    d.tokenHash = sha256hex(rawToken + pepper);
    d.tokenLast4 = rawToken.slice(-4);
    d.tokenVersion = (d.tokenVersion || 1) + 1;
    d.revokedAt = null;
    persistSync();
    return { record: d, rawToken, bearer: `${id}.${rawToken}` };
  }

  function revoke(id) {
    const d = state.devices[id];
    if (!d) return null;
    d.revokedAt = nowISO();
    d.status = 'offline';
    d.statusWs = 'offline';
    d.statusHttp = 'offline';
    persistSync();
    return d;
  }

  function remove(id) {
    if (!state.devices[id]) return false;
    delete state.devices[id];
    persistSync();
    return true;
  }

  function update(id, patch) {
    const d = state.devices[id];
    if (!d) return null;
    Object.assign(d, patch);
    persistSync();
    return d;
  }

  // prefsPatch: { photoBackup: { enabled?, intervalSec?, retention?:{maxImages?,maxBytes?,maxAgeDays?} } }
  function setPrefs(id, prefsPatch) {
    const d = state.devices[id];
    if (!d) return null;
    const pb = d.prefs.photoBackup;
    const inPb = (prefsPatch && prefsPatch.photoBackup) || {};
    if (typeof inPb.enabled === 'boolean') pb.enabled = inPb.enabled;
    if (inPb.intervalSec !== undefined && Number.isFinite(Number(inPb.intervalSec))) {
      pb.intervalSec = clampInt(inPb.intervalSec, 60, 86400);
    }
    if (inPb.retention && typeof inPb.retention === 'object') {
      // Store real numbers only. null, '' and false pass the Number() check but clamp to
      // null, and a null cap made the next prune delete every photo.
      const r = {};
      const maxImages = clampInt(inPb.retention.maxImages, 0, 1000000);
      const maxBytes = clampInt(inPb.retention.maxBytes, 0, 1099511627776);
      const maxAgeDays = clampInt(inPb.retention.maxAgeDays, 0, 3650);
      if (maxImages !== null && Number.isFinite(Number(inPb.retention.maxImages))) r.maxImages = maxImages;
      if (maxBytes !== null && Number.isFinite(Number(inPb.retention.maxBytes))) r.maxBytes = maxBytes;
      if (maxAgeDays !== null && Number.isFinite(Number(inPb.retention.maxAgeDays))) r.maxAgeDays = maxAgeDays;
      pb.retention = { ...pb.retention, ...r };
    }
    pb.updatedAt = nowISO();
    pb.updatedBy = 'admin';
    d.prefs.prefsVersion = (d.prefs.prefsVersion || 1) + 1;
    persistSync();
    return d.prefs;
  }

  function markSynced(id, ts) {
    const d = state.devices[id];
    if (!d) return;
    d.prefs.syncedToDeviceAt = ts || nowISO();
    persistSync();
  }

  function touch(id, patch) {
    const d = state.devices[id];
    if (!d) return null;
    if (patch) {
      if (patch.lastSeen) d.lastSeen = patch.lastSeen;
      if (patch.status) d.status = patch.status;
      if (patch.statusWs) { d.statusWs = patch.statusWs; d.status = patch.statusWs; } // status mirrors statusWs
      if (patch.statusHttp) d.statusHttp = patch.statusHttp;
      if (patch.meta) d.meta = { ...d.meta, ...patch.meta };
      if (patch.telemetry) {
        d.telemetry = patch.telemetry;
        d.lastTelemetryAt = patch.telemetry.timestamp || nowISO();
        if (!patch.lastSeen) d.lastSeen = d.lastTelemetryAt;
      }
    }
    schedulePersist();
    return d;
  }

  // Constant-time device token verification (contract §3.1 step 3).
  function verify(id, raw) {
    const d = state.devices[id];
    if (!d || d.revokedAt) return null;
    let stored;
    try { stored = Buffer.from(d.tokenHash, 'hex'); } catch { return null; }
    if (stored.length !== 32) return null;
    const presented = crypto.createHash('sha256').update(String(raw) + pepper).digest();
    if (presented.length !== stored.length) return null;
    if (!crypto.timingSafeEqual(presented, stored)) return null;
    return d;
  }

  function retentionFor(id) {
    const d = state.devices[id];
    const override = (d && d.prefs && d.prefs.photoBackup && d.prefs.photoBackup.retention) || {};
    return { ...envRetention, ...override };
  }

  // What anyone can read without signing in. The name and location typed at pairing are
  // admin-only (they can name a customer or an address), so they are left out here.
  function publicProjection(d) {
    const t = d.telemetry || {};
    return {
      deviceId: d.deviceId,
      status: d.statusWs === 'online' ? 'online' : 'offline',
      day: t.day == null ? null : t.day,
      phase: t.phase == null ? null : t.phase,
      eggCount: t.eggCount == null ? null : t.eggCount,
    };
  }

  function redact(d) {
    const { tokenHash, ...rest } = d;
    return rest;
  }

  load();

  return {
    load, get, list, size,
    create, rotateToken, revoke, remove, update, setPrefs, markSynced, touch, verify,
    retentionFor, publicProjection, redact, flush,
  };
}

module.exports = { createDeviceStore };
