'use strict';

// /ws/device server: upgrade verify, heartbeat, presence, message router (contract §4.2-4.7)

const { WebSocketServer } = require('ws');
const { upgradeClientIp, str } = require('./util');

function safeSend(ws, obj) {
  if (ws.readyState === 1) {
    try { ws.send(JSON.stringify(obj)); } catch { /* ignore */ }
  }
}

function createDeviceWs(deps) {
  const {
    maxPayload,
    devices,
    telemetry,
    relay,
    broadcastPublic,
    broadcastDashboard,
    heartbeatMs = 30000,
    authTimeoutMs = 5000,
    msgRate = 40,
  } = deps;

  const wssDevice = new WebSocketServer({ noServer: true, maxPayload });
  const deviceSockets = new Map(); // deviceId -> the single live authed ws

  function getSocket(deviceId) { return deviceSockets.get(deviceId) || null; }

  // preAuthRecord: device record if the Authorization header validated pre-handshake, else null.
  function handleUpgrade(req, socket, head, preAuthRecord, onUpgraded) {
    wssDevice.handleUpgrade(req, socket, head, ws => {
      ws.ip = upgradeClientIp(req);
      ws.isAlive = true;
      ws.badFrames = 0;
      ws.msgWindow = { count: 0, ts: Date.now() };
      if (preAuthRecord) { ws.deviceId = preAuthRecord.deviceId; ws.authed = true; }
      else { ws.authed = false; }
      if (typeof onUpgraded === 'function') onUpgraded(ws);
      wssDevice.emit('connection', ws, req);
    });
  }

  wssDevice.on('connection', ws => {
    if (ws.authed) {
      onAuthed(ws);
    } else {
      ws.authTimer = setTimeout(() => { try { ws.close(4401, 'auth_timeout'); } catch { /* */ } }, authTimeoutMs);
    }
    ws.on('pong', () => { ws.isAlive = true; });
    // A bad frame must never take the server down with it
    ws.on('message', data => {
      try { routeDeviceMessage(ws, data); }
      catch (e) { console.error('[devicews] message:', e.message); try { ws.close(4400, 'bad_frame'); } catch { /* */ } }
    });
    ws.on('close', () => onClosed(ws));
    ws.on('error', e => console.error('[devicews]', e.message));
  });

  function onAuthed(ws) {
    const deviceId = ws.deviceId;
    if (ws.authTimer) { clearTimeout(ws.authTimer); ws.authTimer = null; }
    const prev = deviceSockets.get(deviceId);
    if (prev && prev !== ws) { try { prev.close(4000, 'superseded'); } catch { /* */ } }
    deviceSockets.set(deviceId, ws);
    devices.touch(deviceId, { status: 'online', statusWs: 'online', lastSeen: new Date().toISOString() });
    const dev = devices.get(deviceId);
    const prefs = dev ? dev.prefs : null;
    safeSend(ws, { type: 'auth_ok', serverTime: new Date().toISOString(), prefs });
    // auth_ok is how prefs changed while the device was offline reach it, so note the
    // time (sent, not acknowledged). Only when the stored time is older than the last
    // change, so a device that keeps reconnecting does not rewrite devices.json each
    // time; and a failed write here must not take the server down.
    try {
      const p = dev && dev.prefs;
      if (p && (!p.syncedToDeviceAt || p.syncedToDeviceAt < p.photoBackup.updatedAt)) devices.markSynced(deviceId);
    } catch (e) { console.error('[devicews] markSynced:', e.message); }
    broadcastDashboard({
      type: 'device_status',
      deviceId,
      status: 'online',
      statusHttp: dev ? dev.statusHttp : 'offline',
      statusWs: 'online',
    });
    broadcastPublic({ type: 'device_status', deviceId, status: 'online' });
  }

  // Entire body gated by ownership so a superseded socket's close cannot flap presence.
  function onClosed(ws) {
    if (ws.authTimer) { clearTimeout(ws.authTimer); ws.authTimer = null; }
    if (!ws.deviceId) return;
    if (deviceSockets.get(ws.deviceId) !== ws) return; // superseded — do nothing else
    deviceSockets.delete(ws.deviceId);
    devices.touch(ws.deviceId, { status: 'offline', statusWs: 'offline' });
    const rec = devices.get(ws.deviceId);
    broadcastDashboard({ type: 'device_status', deviceId: ws.deviceId, status: 'offline', statusHttp: rec ? rec.statusHttp : 'offline', statusWs: 'offline' });
    broadcastPublic({ type: 'device_status', deviceId: ws.deviceId, status: 'offline' });
    relay.rejectPendingFor(ws.deviceId, 'device_offline');
  }

  function closeDevice(deviceId, code) {
    const ws = deviceSockets.get(deviceId);
    if (ws) { try { ws.close(code || 4403, 'revoked'); } catch { /* */ } }
  }

  function routeDeviceMessage(ws, data) {
    // A socket the server has started closing (revoked, superseded, rate-limited) keeps
    // delivering frames until the peer answers the close. Those are dropped.
    if (ws.readyState !== 1) return;
    // message-rate cap over a fixed 1s window
    const now = Date.now();
    if (now - ws.msgWindow.ts >= 1000) ws.msgWindow = { count: 0, ts: now };
    if (++ws.msgWindow.count > msgRate) { try { ws.close(4400, 'rate'); } catch { /* */ } return; }

    let msg;
    try { msg = JSON.parse(data.toString()); }
    catch { if (++ws.badFrames >= 5) { try { ws.close(4400, 'bad_frame'); } catch { /* */ } } return; }
    if (!msg || typeof msg.type !== 'string') {
      if (++ws.badFrames >= 5) { try { ws.close(4400, 'bad_frame'); } catch { /* */ } }
      return;
    }

    // Unauthed: only the first-message auth frame is accepted; everything else ignored.
    if (!ws.authed) {
      if (msg.type !== 'auth') return;
      const deviceId = str(msg.deviceId);
      const token = str(msg.token);
      const rec = devices.verify(deviceId, token);
      if (!rec) { try { ws.close(4401, 'invalid_first_message'); } catch { /* */ } return; }
      ws.deviceId = deviceId;
      ws.authed = true;
      onAuthed(ws);
      return;
    }

    switch (msg.type) {
      case 'hello': {
        const caps = Array.isArray(msg.capabilities)
          ? msg.capabilities.slice(0, 16).map(c => str(c, 32))
          : [];
        devices.touch(ws.deviceId, {
          meta: {
            firmware: str(msg.firmware, 64) || null,
            model: str(msg.model, 64) || null,
            ip: ws.ip,
            capabilities: caps,
          },
        });
        break;
      }
      case 'telemetry': {
        const t = telemetry.clampTelemetry(msg.data || {});
        // Nothing usable in the frame: the device is alive, but there is no reading to
        // store, and the last real one stays on show.
        if (Object.values(t).every(v => v === null)) { devices.touch(ws.deviceId, { lastSeen: new Date().toISOString() }); break; }
        const stamped = { ...t, timestamp: new Date().toISOString() };
        devices.touch(ws.deviceId, { telemetry: stamped, statusWs: 'online' });
        telemetry.append(ws.deviceId, t, 'ws');
        broadcastDashboard({ type: 'telemetry_update', deviceId: ws.deviceId, telemetry: stamped });
        broadcastPublic({
          type: 'incubator_public_update',
          deviceId: ws.deviceId,
          status: 'online',
          day: t.day,
          phase: t.phase,
          eggCount: t.eggCount,
        });
        break;
      }
      case 'command_result':
        relay.onCommandResult(msg, ws);
        break;
      case 'event':
        broadcastDashboard({
          type: 'device_event',
          deviceId: ws.deviceId,
          event: str(msg.event, 32),
          data: msg.data == null ? null : msg.data,
        });
        break;
      case 'pong':
        ws.isAlive = true;
        break;
      default:
        break;
    }
  }

  const hb = setInterval(() => {
    wssDevice.clients.forEach(ws => {
      if (!ws.isAlive) { try { ws.terminate(); } catch { /* */ } return; }
      ws.isAlive = false;
      try { ws.ping(); } catch { /* */ }
    });
  }, heartbeatMs);
  if (hb.unref) hb.unref();

  return { wssDevice, handleUpgrade, getSocket, closeDevice, deviceSockets };
}

module.exports = { createDeviceWs };
