'use strict';

// Data-admin endpoints (secure-admin addendum §D). All requireAdmin. Mounted BEFORE
// the 404 fallback. Contacts go through the shared in-memory store so the running
// server's copy and the on-disk file stay consistent. Device/photo/telemetry mutations
// reuse the existing stores + path-escape guards — ids are looked up by value and never
// used to build a filesystem path directly.

const fs = require('fs');
const { asyncRoute } = require('./util');

function clampInt(v, lo, hi, dflt) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}

// RFC-4180 CSV field escaping + a leading-quote guard against spreadsheet formula
// injection (=,+,-,@,tab,CR). Everything is coerced to a string first.
function csvField(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function contactMatches(c, q) {
  if (!q) return true;
  const hay = `${c.name || ''}\n${c.email || ''}\n${c.subject || ''}\n${c.message || ''}`.toLowerCase();
  return hay.includes(q);
}

function registerDataAdminRoutes(app, deps) {
  const { devices, telemetry, contacts, photos, requireAdmin, dataDir } = deps;

  // ── Overview ────────────────────────────────────────────────────────────────
  app.get('/api/admin/overview', requireAdmin, (req, res) => {
    const photoStats = photos && photos.globalStats ? photos.globalStats() : { count: 0, bytes: 0 };
    const teleStats = telemetry && telemetry.stats ? telemetry.stats() : { devices: 0, lines: 0 };
    let disk = { freeBytes: null, totalBytes: null };
    try {
      if (typeof fs.statfsSync === 'function') {
        const s = fs.statfsSync(dataDir);
        disk = { freeBytes: s.bavail * s.bsize, totalBytes: s.blocks * s.bsize };
      }
    } catch { /* best-effort; leave nulls */ }
    res.json({
      devices: { count: devices.size() },
      contacts: { count: contacts.size() },
      photos: { count: photoStats.count, bytes: photoStats.bytes },
      telemetry: { devices: teleStats.devices, lines: teleStats.lines },
      disk,
    });
  });

  // ── Contacts ────────────────────────────────────────────────────────────────
  // CSV export first (distinct literal path; also avoids any ':id' confusion).
  app.get('/api/admin/contacts.csv', requireAdmin, (req, res) => {
    const rows = contacts.all().slice().reverse(); // newest first
    const cols = ['id', 'timestamp', 'name', 'email', 'subject', 'message', 'ip'];
    const lines = [cols.join(',')];
    for (const c of rows) lines.push(cols.map(k => csvField(c[k])).join(','));
    const body = lines.join('\r\n') + '\r\n';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="contacts.csv"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(body);
  });

  app.get('/api/admin/contacts', requireAdmin, (req, res) => {
    const q = req.query.search ? String(req.query.search).toLowerCase().trim() : '';
    const pageSize = clampInt(req.query.pageSize, 1, 200, 25);
    let page = clampInt(req.query.page, 1, Number.MAX_SAFE_INTEGER, 1);
    // Newest first (store is append-order oldest-first).
    const filtered = contacts.all().slice().reverse().filter(c => contactMatches(c, q));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (page > totalPages) page = totalPages;
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);
    res.json({ page, pageSize, total, totalPages, search: q || null, contacts: items });
  });

  app.get('/api/admin/contacts/:id', requireAdmin, (req, res) => {
    const c = contacts.get(req.params.id);
    if (!c) return res.status(404).json({ error: 'not_found' });
    res.json(c);
  });

  app.delete('/api/admin/contacts/:id', requireAdmin, (req, res) => {
    const removed = contacts.remove(req.params.id); // atomic write inside the store
    if (!removed) return res.status(404).json({ error: 'not_found' });
    res.json({ deleted: true });
  });

  // ── Devices: rename / edit ──────────────────────────────────────────────────
  app.patch('/api/admin/devices/:deviceId', requireAdmin, (req, res) => {
    const d = devices.get(req.params.deviceId);
    if (!d) return res.status(404).json({ error: 'unknown_device' });
    const b = req.body || {};
    const patch = {};
    if (b.name !== undefined) {
      if (typeof b.name !== 'string' || !b.name.trim() || b.name.length > 100) {
        return res.status(400).json({ error: 'invalid_params', details: ['name must be a non-empty string <=100 chars'] });
      }
      patch.name = b.name.trim();
    }
    if (b.location !== undefined) {
      if (typeof b.location !== 'string' || b.location.length > 100) {
        return res.status(400).json({ error: 'invalid_params', details: ['location must be a string <=100 chars'] });
      }
      patch.location = b.location.trim();
    }
    if (!Object.keys(patch).length) {
      return res.status(400).json({ error: 'invalid_params', details: ['name or location required'] });
    }
    const updated = devices.update(req.params.deviceId, patch);
    res.json({ ok: true, device: devices.redact(updated) });
  });

  // ── Photos: delete ONE image ────────────────────────────────────────────────
  app.delete('/api/admin/devices/:deviceId/photos/:imageId', requireAdmin, asyncRoute(async (req, res) => {
    const deviceId = req.params.deviceId;
    if (!devices.get(deviceId)) return res.status(404).json({ error: 'unknown_device' });
    const imageId = parseInt(req.params.imageId, 10);
    if (!Number.isFinite(imageId)) return res.status(404).json({ error: 'image_not_found' });
    try {
      const out = await photos.deleteImage(deviceId, imageId);
      if (!out || !out.deleted) return res.status(404).json({ error: 'image_not_found' });
      res.json({ deleted: true });
    } catch (e) {
      console.error('[dataadmin] photo delete:', e && e.message);
      res.status(500).json({ error: 'delete_failed' });
    }
  }));

  // ── Telemetry: clear history ────────────────────────────────────────────────
  app.delete('/api/admin/devices/:deviceId/telemetry', requireAdmin, (req, res) => {
    const deviceId = req.params.deviceId;
    if (!devices.get(deviceId)) return res.status(404).json({ error: 'unknown_device' });
    telemetry.removeDevice(deviceId); // removes jsonl + in-memory ring + write buffer
    res.json({ cleared: true });
  });
}

module.exports = { registerDataAdminRoutes };
