'use strict';

// /api/hub/* public + device data-plane (contract §2.2, §2.3)

function registerHubRoutes(app, deps) {
  const { devices, telemetry, requireDevice, deviceApiLimiter, broadcastPublic, broadcastDashboard } = deps;

  // DEPRECATED: anonymous device creation is gone (D12).
  app.post('/api/hub/incubators/register', (req, res) => {
    res.status(410).json({ error: 'register_deprecated', hint: 'admin pairing via POST /api/admin/devices' });
  });

  // Public list (reduced projection only).
  app.get('/api/hub/incubators', (req, res) => {
    res.json({ count: devices.size(), incubators: devices.list().map(d => devices.publicProjection(d)) });
  });

  // Public single (reduced projection).
  app.get('/api/hub/incubators/:deviceId', (req, res) => {
    const d = devices.get(req.params.deviceId);
    if (!d) return res.status(404).json({ error: 'not_found' });
    res.json(devices.publicProjection(d));
  });

  // Device announce (updates meta.*).
  app.post('/api/hub/announce', requireDevice, deviceApiLimiter, (req, res) => {
    const b = req.body || {};
    const meta = {};
    if (b.firmware) meta.firmware = String(b.firmware).slice(0, 64);
    if (b.model) meta.model = String(b.model).slice(0, 64);
    if (Array.isArray(b.capabilities)) meta.capabilities = b.capabilities.slice(0, 16).map(c => String(c).slice(0, 32));
    devices.touch(req.authDeviceId, { meta });
    res.json({ ok: true });
  });

  // Device telemetry over HTTP. :deviceId forced == token identity by requireDevice;
  // body deviceId ignored; values validated/clamped; appended to history.
  app.post('/api/hub/incubators/:deviceId/telemetry', requireDevice, deviceApiLimiter, (req, res) => {
    const t = telemetry.clampTelemetry(req.body);
    // Nothing usable was sent (an empty body, or one without the JSON content type):
    // answer as usual but store nothing, so the last real reading stays on show.
    // requireDevice has already noted that the device was seen.
    if (Object.values(t).every(v => v === null)) return res.json({ success: true });
    const stamped = { ...t, timestamp: new Date().toISOString() };
    devices.touch(req.authDeviceId, { telemetry: stamped, statusHttp: 'online' });
    telemetry.append(req.authDeviceId, t, 'http');
    const dev = devices.get(req.authDeviceId);
    broadcastDashboard({ type: 'telemetry_update', deviceId: req.authDeviceId, telemetry: stamped });
    broadcastPublic({
      type: 'incubator_public_update',
      deviceId: req.authDeviceId,
      status: dev && dev.statusWs === 'online' ? 'online' : 'offline',
      day: t.day,
      phase: t.phase,
      eggCount: t.eggCount,
    });
    res.json({ success: true });
  });
}

module.exports = { registerHubRoutes };
