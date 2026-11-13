'use strict';

// Photo upload (device) + retention + photo/egg reads (admin) (contract §7)

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { sanitizeDeviceId, atomicWriteFileSync } = require('./util');

const SOFT_LABELS = new Set(['viable', 'dud', 'unclear', 'early', 'empty']);

// Magic-byte sniff; declared MIME is never trusted (contract §7.3).
function sniff(buf) {
  if (!buf || buf.length < 8) return null;
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return { ext: 'jpg', type: 'image/jpeg' };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 &&
      buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A) {
    return { ext: 'png', type: 'image/png' };
  }
  return null;
}

function vInt(v, lo, hi) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n) || n < lo || n > hi) return null;
  return n;
}

function registerPhotoRoutes(app, deps) {
  const { devices, requireDevice, requireAdmin, broadcastDashboard, photoUploadLimiter } = deps;
  const cfg = deps.config || {};
  const PHOTO_ROOT = cfg.PHOTO_ROOT;
  const maxImageBytes = cfg.maxImageBytes || 3145728;
  const globalMaxBytes = cfg.globalMaxBytes || 8589934592;
  const diskMinFree = cfg.diskMinFree || 1073741824;
  const defaultRetention = cfg.defaultRetention || { maxImages: 2000, maxBytes: 524288000, maxAgeDays: 60 };

  fs.mkdirSync(PHOTO_ROOT, { recursive: true });

  // --- path safety ---
  function deviceBase(deviceId) { return path.resolve(PHOTO_ROOT, sanitizeDeviceId(deviceId)); }
  function safeJoin(base, rel) {
    const dest = path.resolve(base, rel);
    if (dest !== base && !dest.startsWith(base + path.sep)) {
      const e = new Error('path_escape'); e.code = 'path_escape'; throw e;
    }
    return dest;
  }
  function indexPath(deviceId) { return path.join(deviceBase(deviceId), 'index.jsonl'); }
  function metaPath(deviceId) { return path.join(deviceBase(deviceId), 'meta.json'); }

  // --- index / meta ---
  function readIndex(deviceId) {
    let raw;
    try { raw = fs.readFileSync(indexPath(deviceId), 'utf8'); } catch { return []; }
    return raw.split('\n').filter(Boolean)
      .map(l => { try { return JSON.parse(l); } catch { return null; } })
      .filter(Boolean);
  }
  function readMeta(deviceId) {
    try { return JSON.parse(fs.readFileSync(metaPath(deviceId), 'utf8')); }
    catch { return { nextImageId: 1, totalCount: 0, totalBytes: 0, lastUploadAt: null, schemaVersion: 1 }; }
  }
  function writeMeta(deviceId, meta) {
    atomicWriteFileSync(metaPath(deviceId), Buffer.from(JSON.stringify(meta, null, 2)));
  }
  function writeIndex(deviceId, records) {
    atomicWriteFileSync(
      indexPath(deviceId),
      Buffer.from(records.map(r => JSON.stringify(r)).join('\n') + (records.length ? '\n' : '')),
    );
  }
  function appendIndex(deviceId, record) {
    fs.mkdirSync(deviceBase(deviceId), { recursive: true });
    fs.appendFileSync(indexPath(deviceId), JSON.stringify(record) + '\n');
  }

  // Self-heal: drop index entries whose files vanished, recompute counters.
  function rebuildIndex(deviceId) {
    const recs = readIndex(deviceId);
    const base = deviceBase(deviceId);
    const survivors = [];
    let totalBytes = 0, maxId = 0;
    for (const r of recs) {
      let dest;
      try { dest = safeJoin(base, r.rel_path); } catch { continue; }
      try {
        const st = fs.statSync(dest);
        r.bytes = st.size;
        survivors.push(r);
        totalBytes += st.size;
        if (r.image_id > maxId) maxId = r.image_id;
      } catch { /* file gone -> drop */ }
    }
    writeIndex(deviceId, survivors);
    const meta = readMeta(deviceId);
    meta.totalCount = survivors.length;
    meta.totalBytes = totalBytes;
    meta.nextImageId = Math.max(meta.nextImageId || 1, maxId + 1);
    writeMeta(deviceId, meta);
    bumpUsageCache();
    return survivors;
  }

  // --- global usage / disk guards ---
  let usageCache = { ts: 0, bytes: 0 };
  function globalUsageBytes() {
    const now = Date.now();
    if (now - usageCache.ts < 30000) return usageCache.bytes;
    let total = 0, dirs = [];
    try { dirs = fs.readdirSync(PHOTO_ROOT); } catch { /* */ }
    for (const d of dirs) {
      try { total += JSON.parse(fs.readFileSync(path.join(PHOTO_ROOT, d, 'meta.json'), 'utf8')).totalBytes || 0; }
      catch { /* */ }
    }
    usageCache = { ts: now, bytes: total };
    return total;
  }
  function bumpUsageCache() { usageCache.ts = 0; }
  function freeDiskBytes() {
    try { const s = fs.statfsSync(PHOTO_ROOT); return s.bavail * s.bsize; }
    catch { return Infinity; }
  }

  // --- per-device mutex (tail-chained promise) ---
  const mutexes = new Map();
  function withMutex(id, fn) {
    const prev = mutexes.get(id) || Promise.resolve();
    const run = prev.then(fn, fn);
    mutexes.set(id, run.catch(() => {}));
    return run;
  }

  // --- response shapes ---
  function listElement(deviceId, r) {
    return {
      image_id: r.image_id,
      egg_id: r.egg_id,
      incubation_day: r.incubation_day,
      captured_at: r.captured_at,
      label: r.label,
      confidence: r.confidence,
      content_type: r.content_type,
      bytes: r.bytes,
      url: `/api/admin/devices/${deviceId}/photos/${r.image_id}`,
    };
  }
  function metaOnly(r) {
    return {
      image_id: r.image_id,
      egg_id: r.egg_id,
      incubation_day: r.incubation_day,
      captured_at: r.captured_at,
      received_at: r.received_at,
      label: r.label,
      confidence: r.confidence,
      content_type: r.content_type,
      bytes: r.bytes,
      flags: r.flags,
    };
  }

  // --- retention (contract §7.7) ---
  function prunePhotosInternal(deviceId) {
    const ret = devices.retentionFor(deviceId);
    const maxImages = ret.maxImages !== undefined ? ret.maxImages : defaultRetention.maxImages;
    const maxBytes = ret.maxBytes !== undefined ? ret.maxBytes : defaultRetention.maxBytes;
    const maxAgeDays = ret.maxAgeDays !== undefined ? ret.maxAgeDays : defaultRetention.maxAgeDays;

    const recs = readIndex(deviceId);
    if (!recs.length) return;
    const now = Date.now();
    const base = deviceBase(deviceId);
    const survivors = [];
    const victims = [];

    // Age pass (by received_at, server clock).
    for (const r of recs) {
      if (maxAgeDays > 0 && now - Date.parse(r.received_at) > maxAgeDays * 86400000) victims.push(r);
      else survivors.push(r);
    }
    // Cap pass over survivors, oldest first.
    survivors.sort((a, b) => (Date.parse(a.received_at) - Date.parse(b.received_at)) || (a.image_id - b.image_id));
    let count = survivors.length;
    let bytes = survivors.reduce((s, r) => s + (r.bytes || 0), 0);
    // A cap that is not a positive number means "no cap", as it does for maxAgeDays above
    // and at upload: 0 or a stray null must never read as "keep nothing".
    while (survivors.length && ((maxImages > 0 && count > maxImages) || (maxBytes > 0 && bytes > maxBytes))) {
      const v = survivors.shift();
      victims.push(v);
      count -= 1;
      bytes -= (v.bytes || 0);
    }
    if (!victims.length) return;

    // Unlink victim files FIRST, then rewrite index+meta (crash => dangling entry,
    // self-healed by rebuildIndex). Pruning therefore never leaves a file with no
    // record. An upload can: it writes the file before it adds the index line.
    for (const v of victims) {
      try { fs.unlinkSync(safeJoin(base, v.rel_path)); }
      catch (e) { if (e.code !== 'ENOENT' && e.code !== 'path_escape') console.error('[photos] unlink:', e.message); }
    }
    writeIndex(deviceId, survivors);
    const meta = readMeta(deviceId);
    meta.totalCount = survivors.length;
    meta.totalBytes = survivors.reduce((s, r) => s + (r.bytes || 0), 0);
    writeMeta(deviceId, meta);
    bumpUsageCache();
  }
  function prunePhotos(deviceId) { return withMutex(deviceId, () => { prunePhotosInternal(deviceId); }); }
  function pruneAllPhotos() {
    let dirs = [];
    try { dirs = fs.readdirSync(PHOTO_ROOT); } catch { return; }
    for (const d of dirs) prunePhotos(d);
  }
  function removeDevicePhotos(deviceId) {
    try { fs.rmSync(deviceBase(deviceId), { recursive: true, force: true }); } catch { /* */ }
    bumpUsageCache();
  }

  // Delete ONE image (admin). Resolve the record BY VALUE (never build a path from the
  // client id), unlink its stored rel_path through the safeJoin path-escape guard, drop
  // the index.jsonl record atomically, and update the meta counters. Serialized on the
  // per-device mutex so it can't race an upload/prune. Resolves { deleted:boolean }.
  function deleteImage(deviceId, imageId) {
    return withMutex(deviceId, () => {
      const recs = readIndex(deviceId);
      const idx = recs.findIndex(r => r.image_id === imageId);
      if (idx === -1) return { deleted: false };
      const rec = recs[idx];
      let dest = null;
      try { dest = safeJoin(deviceBase(deviceId), rec.rel_path); } catch { dest = null; }
      if (dest) {
        try { fs.unlinkSync(dest); }
        catch (e) { if (e.code !== 'ENOENT') console.error('[photos] delete unlink:', e.message); }
      }
      recs.splice(idx, 1);
      writeIndex(deviceId, recs);
      const meta = readMeta(deviceId);
      meta.totalCount = recs.length;
      meta.totalBytes = recs.reduce((s, r) => s + (r.bytes || 0), 0);
      writeMeta(deviceId, meta);
      bumpUsageCache();
      return { deleted: true };
    });
  }

  // Aggregate photo usage across all device dirs (admin overview). Reads meta.json
  // counters (cheap; no per-file stat).
  function globalStats() {
    let dirs = [];
    try { dirs = fs.readdirSync(PHOTO_ROOT); } catch { /* */ }
    let count = 0, bytes = 0;
    for (const d of dirs) {
      try {
        const m = JSON.parse(fs.readFileSync(path.join(PHOTO_ROOT, d, 'meta.json'), 'utf8'));
        count += m.totalCount || 0;
        bytes += m.totalBytes || 0;
      } catch { /* not a device dir / unreadable */ }
    }
    return { count, bytes };
  }

  // --- middleware ---
  function optInGate(req, res, next) {
    const dev = devices.get(req.authDeviceId);
    if (!dev) return res.status(404).json({ error: 'unknown_device' });
    if (!dev.prefs || !dev.prefs.photoBackup || dev.prefs.photoBackup.enabled !== true) {
      return res.status(403).json({ error: 'photo_backup_disabled' });
    }
    next();
  }
  function budgetGate(req, res, next) {
    if (freeDiskBytes() < diskMinFree) return res.status(507).json({ error: 'device_quota_exhausted' });
    if (globalUsageBytes() >= globalMaxBytes) return res.status(507).json({ error: 'device_quota_exhausted' });
    next();
  }

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxImageBytes, files: 1, fields: 20, fieldSize: 16384, fieldNameSize: 64, parts: 30 },
  });
  function runUpload(req, res, next) {
    upload.single('image')(req, res, err => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'image_too_large', limit: maxImageBytes });
        return res.status(400).json({ error: 'invalid_upload' });
      }
      next();
    });
  }

  function uploadHandler(req, res) {
    const deviceId = req.authDeviceId;
    const body = req.body || {};

    const egg_id = vInt(body.egg_id, 0, 100000);
    if (egg_id === null) return res.status(400).json({ error: 'invalid_field', field: 'egg_id' });
    const incubation_day = vInt(body.incubation_day, 0, 60);
    if (incubation_day === null) return res.status(400).json({ error: 'invalid_field', field: 'incubation_day' });

    const captured_at = (body.captured_at && !Number.isNaN(Date.parse(body.captured_at)))
      ? new Date(body.captured_at).toISOString()
      : new Date().toISOString();

    const flags = [];
    let label = body.label !== undefined ? String(body.label).toLowerCase().slice(0, 32) : null;
    if (label !== null && !SOFT_LABELS.has(label)) flags.push('label_unknown');

    let confidence = null;
    if (body.confidence !== undefined) {
      const c = parseFloat(body.confidence);
      if (Number.isFinite(c)) { confidence = Math.min(1, Math.max(0, c)); if (c < 0 || c > 1) flags.push('confidence_clamped'); }
      else flags.push('confidence_invalid');
    }
    const signals = body.signals !== undefined ? String(body.signals).slice(0, 4096) : null;
    const notes = body.notes !== undefined ? String(body.notes).slice(0, 2048) : null;
    const client_image_id = body.client_image_id !== undefined ? vInt(body.client_image_id, 0, Number.MAX_SAFE_INTEGER) : null;
    const client_analysis_id = body.client_analysis_id !== undefined ? vInt(body.client_analysis_id, 0, Number.MAX_SAFE_INTEGER) : null;

    if (!req.file || !req.file.buffer || !req.file.buffer.length) return res.status(400).json({ error: 'missing_image' });
    const sn = sniff(req.file.buffer);
    if (!sn) return res.status(415).json({ error: 'unsupported_media_type', allowed: ['image/jpeg', 'image/png'] });
    const buf = req.file.buffer;
    if (buf.length > maxImageBytes) return res.status(413).json({ error: 'image_too_large', limit: maxImageBytes });

    const ret = devices.retentionFor(deviceId);
    if (ret.maxBytes !== undefined && ret.maxBytes > 0 && buf.length > ret.maxBytes) {
      return res.status(507).json({ error: 'device_quota_exhausted' });
    }
    const contentSha = crypto.createHash('sha256').update(buf).digest('hex');

    withMutex(deviceId, async () => {
      // idempotency (inside mutex so concurrent identical uploads can't both pass)
      const idx = readIndex(deviceId);
      let dup = null;
      if (client_image_id !== null) dup = idx.find(r => r.client_image_id === client_image_id);
      if (!dup) dup = idx.find(r => r.sha256 === contentSha);
      if (dup) { res.status(200).json({ success: true, deduped: true, record: dup }); return; }

      const meta = readMeta(deviceId);
      // The index is consulted too: if the counter was not saved after an earlier upload
      // (a failed write, a power cut), it alone would hand out an id already in use.
      const imageId = Math.max(meta.nextImageId || 1, idx.reduce((m, r) => Math.max(m, r.image_id || 0), 0) + 1);
      const sha8 = contentSha.slice(0, 8);
      const ts = captured_at.replace(/[-:]/g, '').replace(/\..+/, '');
      const rel = path.join('egg-' + egg_id, 'day-' + incubation_day, `${ts}_${imageId}_${sha8}.${sn.ext}`);
      const base = deviceBase(deviceId);
      const dest = safeJoin(base, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      atomicWriteFileSync(dest, buf);

      const record = {
        image_id: imageId,
        device_id: deviceId,
        egg_id,
        incubation_day,
        captured_at,
        received_at: new Date().toISOString(),
        rel_path: rel.split(path.sep).join('/'),
        content_type: sn.type,
        bytes: buf.length,
        sha256: contentSha,
        label,
        confidence,
        signals,
        notes,
        client_image_id,
        client_analysis_id,
        flags,
      };
      appendIndex(deviceId, record);
      meta.nextImageId = imageId + 1;
      meta.totalCount = (meta.totalCount || 0) + 1;
      meta.totalBytes = (meta.totalBytes || 0) + buf.length;
      meta.lastUploadAt = record.received_at;
      writeMeta(deviceId, meta);
      bumpUsageCache();

      prunePhotosInternal(deviceId);

      broadcastDashboard({ type: 'photo_added', deviceId, record: metaOnly(record) });
      res.status(201).json({ success: true, record });
    }).catch(err => {
      console.error('[photos] upload error:', err && err.message);
      if (!res.headersSent) res.status(500).json({ error: 'storage_failed' });
    });
  }

  // ---- device upload route (auth + gates BEFORE multer buffers the body) ----
  app.post(
    '/api/hub/incubators/:deviceId/photos',
    requireDevice,
    photoUploadLimiter,
    optInGate,
    budgetGate,
    runUpload,
    uploadHandler,
  );

  // ---- admin read routes (requireAdmin; global adminLimiter applied in server.js) ----
  // 'latest' BEFORE ':imageId' so it is not shadowed.
  app.get('/api/admin/devices/:deviceId/photos/latest', requireAdmin, (req, res) => {
    const deviceId = req.params.deviceId;
    if (!devices.get(deviceId)) return res.status(404).json({ error: 'unknown_device' });
    let recs = readIndex(deviceId);
    if (req.query.egg_id !== undefined) {
      const e = parseInt(req.query.egg_id, 10);
      recs = recs.filter(r => r.egg_id === e);
    }
    if (!recs.length) return res.status(404).json({ error: 'no_images' });
    recs.sort((a, b) => (Date.parse(b.captured_at) - Date.parse(a.captured_at)) || (b.image_id - a.image_id));
    res.json(listElement(deviceId, recs[0]));
  });

  app.get('/api/admin/devices/:deviceId/photos/:imageId', requireAdmin, (req, res) => {
    const deviceId = req.params.deviceId;
    if (!devices.get(deviceId)) return res.status(404).json({ error: 'unknown_device' });
    const imageId = parseInt(req.params.imageId, 10);
    if (!Number.isFinite(imageId)) return res.status(404).json({ error: 'image_not_found' });
    const rec = readIndex(deviceId).find(r => r.image_id === imageId);
    if (!rec) return res.status(404).json({ error: 'image_not_found' });
    let dest;
    try { dest = safeJoin(deviceBase(deviceId), rec.rel_path); }
    catch { return res.status(404).json({ error: 'image_not_found' }); }
    let st;
    try { st = fs.statSync(dest); }
    catch { setImmediate(() => { try { rebuildIndex(deviceId); } catch { /* */ } }); return res.status(404).json({ error: 'image_not_found' }); }

    const etag = `"${rec.sha256}"`;
    // Set before the 304 below: every /api answer starts out as no-store (server.js), and
    // a 304 that still said so would stop the browser from keeping its copy of the image.
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'private, max-age=604800, immutable');
    res.setHeader('Vary', 'Authorization');
    if (req.headers['if-none-match'] === etag) { res.status(304).end(); return; }
    res.setHeader('Content-Type', rec.content_type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${path.basename(rec.rel_path)}"`);
    res.setHeader('Content-Length', st.size);
    fs.createReadStream(dest)
      .on('error', () => { if (!res.headersSent) res.status(500).end(); })
      .pipe(res);
  });

  app.get('/api/admin/devices/:deviceId/photos', requireAdmin, (req, res) => {
    const deviceId = req.params.deviceId;
    if (!devices.get(deviceId)) return res.status(404).json({ error: 'unknown_device' });
    let recs = readIndex(deviceId);
    const filters = {};
    if (req.query.egg_id !== undefined) { const e = parseInt(req.query.egg_id, 10); filters.egg_id = e; recs = recs.filter(r => r.egg_id === e); }
    if (req.query.day !== undefined) { const d = parseInt(req.query.day, 10); filters.day = d; recs = recs.filter(r => r.incubation_day === d); }
    if (req.query.label !== undefined) { const l = String(req.query.label).toLowerCase(); filters.label = l; recs = recs.filter(r => r.label === l); }
    const order = req.query.order === 'asc' ? 'asc' : 'desc';
    recs.sort((a, b) => { const d = Date.parse(a.captured_at) - Date.parse(b.captured_at); return order === 'asc' ? d : -d; });
    const pageSize = Math.min(200, Math.max(1, parseInt(req.query.pageSize, 10) || 50));
    let page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const total = recs.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (page > totalPages) page = totalPages;
    const start = (page - 1) * pageSize;
    const images = recs.slice(start, start + pageSize).map(r => listElement(deviceId, r));
    res.json({ deviceId, page, pageSize, total, totalPages, filters, images });
  });

  app.get('/api/admin/devices/:deviceId/eggs/:eggId/timeline', requireAdmin, (req, res) => {
    const deviceId = req.params.deviceId;
    if (!devices.get(deviceId)) return res.status(404).json({ error: 'unknown_device' });
    const eggId = parseInt(req.params.eggId, 10);
    let recs = readIndex(deviceId).filter(r => r.egg_id === eggId);
    const order = req.query.order === 'desc' ? 'desc' : 'asc';
    recs.sort((a, b) => {
      const d = (a.incubation_day - b.incubation_day) || (Date.parse(a.captured_at) - Date.parse(b.captured_at));
      return order === 'asc' ? d : -d;
    });
    const frames = recs.map(r => ({
      image_id: r.image_id,
      incubation_day: r.incubation_day,
      captured_at: r.captured_at,
      label: r.label,
      confidence: r.confidence,
      url: `/api/admin/devices/${deviceId}/photos/${r.image_id}`,
    }));
    res.json({ deviceId, egg_id: eggId, count: frames.length, frames });
  });

  app.get('/api/admin/devices/:deviceId/eggs', requireAdmin, (req, res) => {
    const deviceId = req.params.deviceId;
    if (!devices.get(deviceId)) return res.status(404).json({ error: 'unknown_device' });
    const recs = readIndex(deviceId);
    const byEgg = new Map();
    for (const r of recs) {
      let e = byEgg.get(r.egg_id);
      if (!e) { e = { egg_id: r.egg_id, imageCount: 0, latest: null }; byEgg.set(r.egg_id, e); }
      e.imageCount += 1;
      if (!e.latest || Date.parse(r.captured_at) >= Date.parse(e.latest.captured_at)) e.latest = r;
    }
    const eggs = [...byEgg.values()].sort((a, b) => a.egg_id - b.egg_id).map(e => ({
      egg_id: e.egg_id,
      imageCount: e.imageCount,
      latestDay: e.latest ? e.latest.incubation_day : null,
      latestLabel: e.latest ? e.latest.label : null,
      latestConfidence: e.latest ? e.latest.confidence : null,
      latestUrl: e.latest ? `/api/admin/devices/${deviceId}/photos/${e.latest.image_id}` : null,
    }));
    res.json({ deviceId, eggs });
  });

  return { prunePhotos, pruneAllPhotos, rebuildIndex, removeDevicePhotos, deleteImage, globalStats };
}

module.exports = { registerPhotoRoutes };
