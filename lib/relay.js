'use strict';

// Command allowlist + validators + relay primitive (contract §5)

const crypto = require('crypto');
const { str } = require('./util');

// Numbers and numeric strings only. Number() would turn null, '', false and [] into 0,
// which was then clamped up to the lowest allowed value instead of being refused.
function clampNum(v, lo, hi) {
  if (typeof v === 'string' && v.trim() !== '') v = Number(v);
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.min(hi, Math.max(lo, v));
}
function clampInt(v, lo, hi) {
  const n = typeof v === 'number' ? Math.round(v) : parseInt(v, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(hi, Math.max(lo, n));
}

const PROFILES = ['chicken', 'quail', 'duck', 'custom'];

// Default per-command relay timeout (contract §1.1). capture_now overrides to 60s.
const DEFAULT_CMD_TIMEOUT = (() => {
  const n = parseInt(process.env.COMMAND_TIMEOUT_MS, 10);
  return Number.isFinite(n) ? n : 10000;
})();

// Each validator returns { ok, value, errors }; unknown keys are stripped, numbers clamped.
const COMMANDS = {
  set_targets: {
    timeout: DEFAULT_CMD_TIMEOUT,
    validate(p) {
      p = p || {};
      const value = {};
      const errors = [];
      if (p.temperature !== undefined) {
        const t = clampNum(p.temperature, 20, 40);
        if (t === null) errors.push('temperature must be a number'); else value.temperature = t;
      }
      if (p.humidity !== undefined) {
        const h = clampNum(p.humidity, 0, 100);
        if (h === null) errors.push('humidity must be a number'); else value.humidity = h;
      }
      if (value.temperature === undefined && value.humidity === undefined) {
        errors.push('temperature or humidity required');
      }
      return { ok: errors.length === 0, value, errors };
    },
  },
  start_cycle: {
    timeout: DEFAULT_CMD_TIMEOUT,
    validate(p) {
      p = p || {};
      const value = {};
      const errors = [];
      const day = clampInt(p.day === undefined ? 0 : p.day, 0, 100000);
      value.day = day === null ? 0 : day;
      const profile = p.profile === undefined ? 'chicken' : str(p.profile);
      if (!PROFILES.includes(profile)) errors.push('invalid profile'); else value.profile = profile;
      return { ok: errors.length === 0, value, errors };
    },
  },
  stop_cycle: {
    timeout: DEFAULT_CMD_TIMEOUT,
    validate() { return { ok: true, value: {}, errors: [] }; },
  },
  capture_now: {
    timeout: 60000,
    validate(p) {
      p = p || {};
      const value = {};
      const errors = [];
      if (p.eggId !== undefined) {
        const e = clampInt(p.eggId, 1, 100000);
        if (e === null) errors.push('eggId must be an integer'); else value.eggId = e;
      }
      value.all = p.all === true || p.all === 'true';
      value.upload = p.upload === undefined ? true : (p.upload === true || p.upload === 'true');
      return { ok: errors.length === 0, value, errors };
    },
  },
  set_photo_backup: {
    timeout: DEFAULT_CMD_TIMEOUT,
    validate(p) {
      p = p || {};
      const value = {};
      const errors = [];
      if (typeof p.enabled !== 'boolean') errors.push('enabled (bool) required'); else value.enabled = p.enabled;
      if (p.intervalSec !== undefined) {
        const i = clampInt(p.intervalSec, 60, 86400);
        if (i === null) errors.push('intervalSec must be an integer'); else value.intervalSec = i;
      }
      return { ok: errors.length === 0, value, errors };
    },
  },
  identify: {
    timeout: DEFAULT_CMD_TIMEOUT,
    validate(p) {
      p = p || {};
      const value = {};
      const d = p.durationSec === undefined ? 5 : clampInt(p.durationSec, 1, 60);
      value.durationSec = d === null ? 5 : d;
      return { ok: true, value, errors: [] };
    },
  },
};

function validateCommand(command, params) {
  // Own names only: 'constructor' or 'toString' would otherwise be found on the object's
  // prototype and pass for a command.
  const spec = typeof command === 'string' && Object.prototype.hasOwnProperty.call(COMMANDS, command)
    ? COMMANDS[command] : null;
  if (!spec) return { ok: false, value: null, errors: ['invalid_command'], invalidCommand: true };
  const r = spec.validate(params);
  return { ok: r.ok, value: r.value, errors: r.errors, timeout: spec.timeout, invalidCommand: false };
}

// --- relay primitive ---------------------------------------------------------

const pending = new Map(); // id -> { resolve, reject, timer, deviceId }
let getSocket = null;

function init(deps) {
  getSocket = deps.getSocket;
}

function relayCommand(deviceId, command, params, timeoutMs) {
  return new Promise((resolve, reject) => {
    const ws = getSocket && getSocket(deviceId);
    if (!ws || ws.readyState !== 1) return reject({ code: 'device_offline' });
    const id = crypto.randomUUID(); // server-generated; never accept a client id
    const timer = setTimeout(() => { pending.delete(id); reject({ code: 'timeout' }); }, timeoutMs);
    pending.set(id, { resolve, reject, timer, deviceId });
    try {
      ws.send(JSON.stringify({ type: 'command', id, command, params, issuedAt: new Date().toISOString() }));
    } catch (e) {
      clearTimeout(timer);
      pending.delete(id);
      reject({ code: 'relay_failed', error: e.message });
    }
  });
}

// Accept a command_result ONLY if its id is pending AND arrives on the targeted
// device's own socket (anti-forgery, contract §5.3 / C P0-11).
function onCommandResult(msg, ws) {
  if (!msg || typeof msg.id !== 'string') return;
  const entry = pending.get(msg.id);
  if (!entry) return;
  if (entry.deviceId !== ws.deviceId) return;
  clearTimeout(entry.timer);
  pending.delete(msg.id);
  if (msg.ok) entry.resolve({ id: msg.id, data: msg.data == null ? null : msg.data });
  else entry.reject({ code: 'device_error', error: str(msg.error, 200) });
}

// Reject all in-flight commands for a device (fires on socket close).
function rejectPendingFor(deviceId, code) {
  for (const [id, entry] of pending) {
    if (entry.deviceId === deviceId) {
      clearTimeout(entry.timer);
      pending.delete(id);
      entry.reject({ code });
    }
  }
}

module.exports = {
  COMMANDS,
  validateCommand,
  init,
  relayCommand,
  onCommandResult,
  rejectPendingFor,
};
