'use strict';

// /api/admin/* control plane (contract §2.1). requireAdmin per route; global
// adminLimiter + adminAuthFailLimiter mounted in server.js.

const crypto = require('crypto');
const { asyncRoute } = require('./util');

function tokenFp(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 8);
}

function registerAdminRoutes(app, deps) {
  const { devices, telemetry, relay, deviceWs, requireAdmin, broadcastDashboard, photos } = deps;
  const { validateCommand, relayCommand } = relay;
  const ONCE_NOTE = 'Save this token now — it is shown only once.';

  function detail(d) {
    const online = deviceWs.deviceSockets.has(d.deviceId);
    return { ...devices.redact(d), online, wsOnline: online };
  }

  // POST /api/admin/devices
  app.post('/api/admin/devices', requireAdmin, (req, res) => {
    const b = req.body || {};
    if (typeof b.name !== 'string' || !b.name.trim() || b.name.length > 100) {
      return res.status(400).json({ error: 'invalid_params', details: ['name required, string <=100 chars'] });
    }
    if (b.location !== undefined && (typeof b.location !== 'string' || b.location.length > 100)) {
      return res.status(400).json({ error: 'invalid_params', details: ['location must be a string <=100 chars'] });
    }
    let out;
    try { out = devices.create({ name: b.name.trim(), location: b.location ? b.location.trim() : '' }); }
    catch (e) {
      if (e.code === 'device_limit') return res.status(507).json({ error: 'device_quota_exhausted' });
      throw e;
    }
    console.log(`[admin] paired device ${out.record.deviceId} tokenfp=${tokenFp(out.rawToken)}`);
    res.status(201).json({
      deviceId: out.record.deviceId,
      token: out.rawToken,
      bearer: out.bearer,
      name: out.record.name,
      createdAt: out.record.createdAt,
      note: ONCE_NOTE,
    });
  });

  // GET /api/admin/devices
  app.get('/api/admin/devices', requireAdmin, (req, res) => {
    res.json({ count: devices.size(), devices: devices.list().map(d => devices.redact(d)) });
  });

  // POST /api/admin/devices/:deviceId/rotate-token
  app.post('/api/admin/devices/:deviceId/rotate-token', requireAdmin, (req, res) => {
    const out = devices.rotateToken(req.params.deviceId);
    if (!out) return res.status(404).json({ error: 'unknown_device' });
    deviceWs.closeDevice(req.params.deviceId, 4403);
    console.log(`[admin] rotated token for ${req.params.deviceId} tokenfp=${tokenFp(out.rawToken)}`);
    res.json({ deviceId: req.params.deviceId, token: out.rawToken, bearer: out.bearer, note: ONCE_NOTE });
  });

  // PATCH /api/admin/devices/:deviceId/prefs
  app.patch('/api/admin/devices/:deviceId/prefs', requireAdmin, asyncRoute(async (req, res) => {
    if (!devices.get(req.params.deviceId)) return res.status(404).json({ error: 'unknown_device' });
    const pb = req.body && req.body.photoBackup;
    if (!pb || typeof pb !== 'object') {
      return res.status(400).json({ error: 'invalid_params', details: ['photoBackup object required'] });
    }
    if (pb.enabled !== undefined && typeof pb.enabled !== 'boolean') {
      return res.status(400).json({ error: 'invalid_params', details: ['enabled must be a boolean'] });
    }
    if (pb.intervalSec !== undefined && !Number.isFinite(Number(pb.intervalSec))) {
      return res.status(400).json({ error: 'invalid_params', details: ['intervalSec must be a number'] });
    }
    const prefs = devices.setPrefs(req.params.deviceId, {
      photoBackup: {
        enabled: pb.enabled,
        intervalSec: pb.intervalSec !== undefined ? Number(pb.intervalSec) : undefined,
        retention: pb.retention,
      },
    });

    let relayed = false;
    let syncedToDeviceAt = prefs.syncedToDeviceAt;
    if (deviceWs.deviceSockets.has(req.params.deviceId)) {
      try {
        const params = { enabled: prefs.photoBackup.enabled };
        if (prefs.photoBackup.intervalSec !== undefined) params.intervalSec = prefs.photoBackup.intervalSec;
        await relayCommand(req.params.deviceId, 'set_photo_backup', params, 10000);
        relayed = true;
        syncedToDeviceAt = new Date().toISOString();
        devices.markSynced(req.params.deviceId, syncedToDeviceAt);
      } catch { relayed = false; } // relay failure is not an HTTP failure
    }
    // `prefs` is the device's own prefs object (markSynced updates it in place), so this
    // still answers if the device was purged while the relay was waiting.
    res.json({ prefs, relayed, syncedToDeviceAt });
  }));

  // POST /api/admin/devices/:deviceId/commands
  app.post('/api/admin/devices/:deviceId/commands', requireAdmin, asyncRoute(async (req, res) => {
    const d = devices.get(req.params.deviceId);
    if (!d) return res.status(404).json({ error: 'unknown_device' });
    if (d.revokedAt) return res.status(409).json({ error: 'device_revoked' });
    const command = req.body && req.body.command;
    const params = (req.body && req.body.params) || {};
    const v = validateCommand(command, params);
    if (v.invalidCommand) return res.status(400).json({ error: 'invalid_command' });
    if (!v.ok) return res.status(400).json({ error: 'invalid_params', details: v.errors });
    try {
      const result = await relayCommand(req.params.deviceId, command, v.value, v.timeout);
      broadcastDashboard({ type: 'command_ack', deviceId: req.params.deviceId, id: result.id, command, ok: true });
      res.json({ ok: true, command, data: result.data == null ? null : result.data });
    } catch (err) {
      const code = err && err.code;
      if (code === 'device_offline') return res.status(409).json({ error: 'device_offline' });
      if (code === 'timeout') return res.status(504).json({ error: 'device_timeout' });
      if (code === 'device_error') return res.status(502).json({ error: 'device_error', detail: err.error });
      return res.status(500).json({ error: 'relay_failed' });
    }
  }));

  // GET /api/admin/devices/:deviceId/telemetry
  app.get('/api/admin/devices/:deviceId/telemetry', requireAdmin, (req, res) => {
    if (!devices.get(req.params.deviceId)) return res.status(404).json({ error: 'unknown_device' });
    const samples = telemetry.query(req.params.deviceId, {
      from: req.query.from,
      to: req.query.to,
      limit: req.query.limit,
    });
    res.json({ deviceId: req.params.deviceId, count: samples.length, samples });
  });

  // GET /api/admin/devices/:deviceId  (generic detail)
  app.get('/api/admin/devices/:deviceId', requireAdmin, (req, res) => {
    const d = devices.get(req.params.deviceId);
    if (!d) return res.status(404).json({ error: 'unknown_device' });
    res.json(detail(d));
  });

  // DELETE /api/admin/devices/:deviceId?purge=1
  app.delete('/api/admin/devices/:deviceId', requireAdmin, (req, res) => {
    const d = devices.get(req.params.deviceId);
    if (!d) return res.status(404).json({ error: 'unknown_device' });
    devices.revoke(req.params.deviceId);
    deviceWs.closeDevice(req.params.deviceId, 4403);
    let purged = false;
    if (req.query.purge === '1' || req.query.purge === 'true') {
      devices.remove(req.params.deviceId);
      if (photos && photos.removeDevicePhotos) photos.removeDevicePhotos(req.params.deviceId);
      if (telemetry.removeDevice) telemetry.removeDevice(req.params.deviceId);
      purged = true;
    }
    res.json({ revoked: true, purged });
  });
}

module.exports = { registerAdminRoutes };
