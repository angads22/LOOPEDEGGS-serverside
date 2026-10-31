'use strict';

// LifeLoop Hub admin dashboard.
//
// Auth model (secure-admin addendum §E): the browser authenticates with a password
// (POST /api/admin/login) and rides an HttpOnly session cookie. NOTHING sensitive is
// stored in the browser — only the CSRF token is held in a JS variable and sent as
// 'X-LL-CSRF' on every mutating request. All admin fetches use credentials:'include'.
// The /ws admin tier authenticates with a single-use ws-ticket (never the raw token).
//
// All server/device-supplied strings are rendered via textContent / DOM nodes — never
// innerHTML. Images are fetched with the session cookie and shown via blob: URLs.

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var state = {
    csrf: null, deviceId: null, ws: null, devices: new Map(), backoff: 1000,
    tab: 'overview', contactsPage: 1, contactsSearch: '', identity: null,
  };

  // ---- fetch wrappers (session cookie + CSRF) ----
  function adminFetch(path, opts) {
    opts = opts || {};
    var method = (opts.method || 'GET').toUpperCase();
    var headers = Object.assign({}, opts.headers || {});
    if (method !== 'GET' && method !== 'HEAD' && state.csrf) headers['X-LL-CSRF'] = state.csrf;
    return fetch(path, Object.assign({}, opts, { headers: headers, credentials: 'include' })).then(function (res) {
      if (res.status === 401) {
        onUnauth('Session expired — please sign in again.');
        var err = new Error('unauthorized'); err.handled = true; throw err;
      }
      if (res.status === 503) {
        onUnauth('Admin not configured on the server.');
        var e2 = new Error('unconfigured'); e2.handled = true; throw e2;
      }
      return res;
    });
  }
  function adminJson(path, opts) {
    return adminFetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j }; });
    });
  }

  // ---- auth lifecycle ----
  function onUnauth(msg) {
    state.csrf = null;
    if (state.ws) { try { state.ws.close(); } catch (e) {} state.ws = null; }
    hideChrome();
    showGate(msg || '');
  }

  function showGate(msg) {
    hideChrome();
    var err = $('gate-error');
    if (msg) { err.textContent = msg; err.hidden = false; } else { err.hidden = true; }
    var dlg = $('gate');
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
  }
  function hideGate() {
    var dlg = $('gate');
    if (dlg.open) dlg.close();
  }
  function hideChrome() {
    $('tabs').hidden = true;
    $('lock-btn').hidden = true;
    ['overview', 'devices', 'contacts'].forEach(function (t) { $('tab-' + t).hidden = true; });
    $('identity').textContent = '';
  }
  function showChrome() {
    hideGate();
    $('tabs').hidden = false;
    $('lock-btn').hidden = false;
    if (state.identity && state.identity.email) $('identity').textContent = state.identity.email;
    selectTab(state.tab || 'overview');
  }

  function login(password) {
    return fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: password }),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j }; });
    }).then(function (r) {
      if (r.status === 200 && r.body.ok) {
        state.csrf = r.body.csrf;
        return fetchSession().then(bootApp);
      }
      if (r.status === 403) { showGate('Cloudflare Access required — sign in via SSO first.'); return; }
      showGate('Invalid credentials.');
    }).catch(function () { showGate('Could not reach the server.'); });
  }

  function logout() {
    adminFetch('/api/admin/logout', { method: 'POST' }).then(function () {}).catch(function () {}).then(function () {
      state.csrf = null;
      if (state.ws) { try { state.ws.close(); } catch (e) {} state.ws = null; }
      hideChrome();
      showGate('');
    });
  }

  // GET /api/admin/session — detect an existing session, capture csrf + identity.
  function fetchSession() {
    return adminJson('/api/admin/session').then(function (r) {
      if (r.status === 200 && r.body.authed) {
        if (r.body.csrf) state.csrf = r.body.csrf;
        state.identity = r.body.access || null;
        return true;
      }
      return false;
    });
  }

  function bootApp(ok) {
    if (!ok) { showGate(''); return; }
    showChrome();
    loadOverview();
    refresh();
    openWs();
  }

  // ---- tabs ----
  function selectTab(tab) {
    state.tab = tab;
    document.querySelectorAll('.tab').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    ['overview', 'devices', 'contacts'].forEach(function (t) { $('tab-' + t).hidden = (t !== tab); });
    if (tab === 'overview') loadOverview();
    if (tab === 'contacts') loadContacts();
  }

  // ---- overview ----
  function loadOverview() {
    adminJson('/api/admin/overview').then(function (r) {
      if (r.status !== 200) return;
      var b = r.body;
      $('ov-devices').textContent = String((b.devices && b.devices.count) || 0);
      $('ov-contacts').textContent = String((b.contacts && b.contacts.count) || 0);
      $('ov-photos').textContent = String((b.photos && b.photos.count) || 0);
      $('ov-photo-bytes').textContent = fmtBytes(b.photos && b.photos.bytes);
      $('ov-tele').textContent = String((b.telemetry && b.telemetry.lines) || 0);
      var disk = b.disk || {};
      $('ov-disk').textContent = (disk.freeBytes == null) ? '—'
        : fmtBytes(disk.freeBytes) + (disk.totalBytes ? ' / ' + fmtBytes(disk.totalBytes) : '');
    }).catch(function () {});
    loadCampaigns();
  }
  function loadCampaigns() {
    var tb = $('ov-campaigns');
    if (!tb) return;
    adminJson('/api/admin/campaigns').then(function (r) {
      tb.textContent = '';
      var list = (r.status === 200 && r.body.campaigns) || [];
      if (!list.length) {
        var tr = document.createElement('tr'), td = document.createElement('td');
        td.colSpan = 5; td.className = 'muted';
        td.textContent = 'No tagged visits yet. Share links like loopedeggs.ca/?utm_source=instagram&utm_medium=bio to see them here.';
        tr.appendChild(td); tb.appendChild(tr);
        return;
      }
      list.forEach(function (c) {
        var tr = document.createElement('tr');
        [c.source, c.medium, c.campaign, String(c.visits), fmtTime(c.lastSeen)].forEach(function (v) {
          var td = document.createElement('td'); td.textContent = v; tr.appendChild(td);
        });
        tb.appendChild(tr);
      });
    }).catch(function () {});
  }
  function fmtBytes(n) {
    if (n == null || !isFinite(n)) return '—';
    var u = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0, v = Number(n);
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (i === 0 ? v : v.toFixed(1)) + ' ' + u[i];
  }

  // ---- device list ----
  function renderDevices(list) {
    state.devices = new Map();
    var ul = $('device-list');
    ul.textContent = '';
    list.forEach(function (d) {
      state.devices.set(d.deviceId, d);
      ul.appendChild(deviceRow(d));
    });
  }
  function deviceRow(d) {
    var li = document.createElement('li');
    li.className = 'device-row';
    li.setAttribute('data-id', d.deviceId);
    if (d.deviceId === state.deviceId) li.classList.add('active');

    var dot = document.createElement('span');
    var online = d.online || d.statusWs === 'online' || d.status === 'online';
    dot.className = 'dot ' + (online ? 'dot-on' : 'dot-off');
    li.appendChild(dot);

    var col = document.createElement('div');
    col.className = 'device-col';
    var name = document.createElement('span');
    name.className = 'device-name';
    name.textContent = d.name || d.deviceId;
    var sub = document.createElement('span');
    sub.className = 'device-sub';
    sub.textContent = d.location || d.deviceId;
    col.appendChild(name);
    col.appendChild(sub);
    li.appendChild(col);

    li.addEventListener('click', function () { openDevice(d.deviceId); });
    return li;
  }

  function updateDeviceRowStatus(deviceId, online) {
    var row = document.querySelector('.device-row[data-id="' + cssEsc(deviceId) + '"]');
    if (!row) return;
    var dot = row.querySelector('.dot');
    if (dot) dot.className = 'dot ' + (online ? 'dot-on' : 'dot-off');
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  // ---- device detail ----
  function openDevice(deviceId) {
    state.deviceId = deviceId;
    document.querySelectorAll('.device-row').forEach(function (r) {
      r.classList.toggle('active', r.getAttribute('data-id') === deviceId);
    });
    $('detail-empty').hidden = true;
    $('detail').hidden = false;
    adminJson('/api/admin/devices/' + encodeURIComponent(deviceId)).then(function (r) {
      if (r.status !== 200) return;
      renderDetail(r.body);
    }).catch(function () {});
    loadRoster(deviceId);
    $('timeline').textContent = '';
    $('egg-select').selectedIndex = 0;
  }

  function renderDetail(d) {
    $('d-name').textContent = d.name || d.deviceId;
    $('d-id').textContent = d.deviceId;
    $('d-location').textContent = d.location || '—';
    $('e-name').value = d.name || '';
    $('e-location').value = d.location || '';
    $('e-msg').textContent = '';
    setStatusBadge(d.online || d.statusWs === 'online');
    renderTelemetry(d.telemetry || null);
    var pb = (d.prefs && d.prefs.photoBackup) || {};
    $('pb-enabled').checked = pb.enabled === true;
    if (pb.intervalSec) $('pb-interval').value = pb.intervalSec;
    $('pb-synced').textContent = d.prefs && d.prefs.syncedToDeviceAt ? 'synced ' + fmtTime(d.prefs.syncedToDeviceAt) : 'not yet synced';
  }
  function setStatusBadge(online) {
    var b = $('d-status');
    b.textContent = online ? 'online' : 'offline';
    b.className = 'badge ' + (online ? 'badge-on' : 'badge-off');
  }
  function renderTelemetry(t) {
    t = t || {};
    $('t-temp').textContent = numOr(t.temperature);
    $('t-hum').textContent = numOr(t.humidity);
    $('t-eggs').textContent = numOr(t.eggCount);
    $('t-day').textContent = numOr(t.day);
    $('t-phase').textContent = t.phase == null ? '—' : String(t.phase);
    $('t-ts').textContent = t.timestamp ? fmtTime(t.timestamp) : '—';
  }
  function numOr(v) { return (v === null || v === undefined || v === '') ? '—' : String(v); }
  function setPasswordVisible(show) {
    $('admin-password').type = show ? 'text' : 'password';
    $('pw-toggle').textContent = show ? 'Hide' : 'Show';
    $('pw-toggle').setAttribute('aria-pressed', String(show));
  }
  function fmtTime(iso) { try { return new Date(iso).toLocaleString(); } catch (e) { return String(iso); } }

  // ---- inline rename / edit ----
  function saveDevice() {
    if (!state.deviceId) return;
    var body = { name: $('e-name').value.trim(), location: $('e-location').value.trim() };
    if (!body.name) { $('e-msg').textContent = 'name required'; return; }
    adminJson('/api/admin/devices/' + encodeURIComponent(state.deviceId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(function (r) {
      if (r.status === 200) {
        $('e-msg').textContent = 'saved';
        renderDetail(r.body.device || {});
        refresh();
      } else {
        $('e-msg').textContent = 'save failed: ' + (r.body.error || r.status);
      }
    }).catch(function (e) { if (!e.handled) $('e-msg').textContent = 'error'; });
  }

  // ---- clear telemetry ----
  function clearTelemetry() {
    if (!state.deviceId) return;
    if (!window.confirm('Clear all telemetry history for this device?')) return;
    adminJson('/api/admin/devices/' + encodeURIComponent(state.deviceId) + '/telemetry', { method: 'DELETE' })
      .then(function (r) {
        if (r.status === 200) { renderTelemetry(null); loadOverview(); }
        else window.alert('Clear failed: ' + (r.body.error || r.status));
      }).catch(function () {});
  }

  // ---- commands ----
  function sendCommand(command, params) {
    if (!state.deviceId) return;
    showCmd('Sending ' + command + '…', '');
    adminJson('/api/admin/devices/' + encodeURIComponent(state.deviceId) + '/commands', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: command, params: params || {} }),
    }).then(function (r) {
      if (r.status === 200 && r.body.ok) showCmd(command + ' ok', 'ok');
      else showCmd(command + ' failed: ' + (r.body.error || r.status) + (r.body.detail ? ' (' + r.body.detail + ')' : ''), 'err');
    }).catch(function (e) { if (!e.handled) showCmd(command + ' error', 'err'); });
  }
  function showCmd(text, kind) {
    var el = $('cmd-result');
    el.textContent = text;
    el.className = 'cmd-result' + (kind ? ' ' + kind : '');
  }

  // ---- photo backup ----
  function savePrefs() {
    if (!state.deviceId) return;
    var body = { photoBackup: { enabled: $('pb-enabled').checked, intervalSec: parseInt($('pb-interval').value, 10) || 3600 } };
    adminJson('/api/admin/devices/' + encodeURIComponent(state.deviceId) + '/prefs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(function (r) {
      if (r.status === 200) {
        var synced = r.body.syncedToDeviceAt;
        $('pb-synced').textContent = r.body.relayed && synced ? 'synced ' + fmtTime(synced) : 'saved (device offline — will sync on connect)';
      } else {
        $('pb-synced').textContent = 'save failed: ' + (r.body.error || r.status);
      }
    }).catch(function () {});
  }

  // ---- candling gallery ----
  function loadRoster(deviceId) {
    var roster = $('egg-roster');
    roster.textContent = '';
    var sel = $('egg-select');
    while (sel.options.length > 1) sel.remove(1);
    adminJson('/api/admin/devices/' + encodeURIComponent(deviceId) + '/eggs').then(function (r) {
      if (r.status !== 200) return;
      (r.body.eggs || []).forEach(function (egg) {
        var opt = document.createElement('option');
        opt.value = String(egg.egg_id);
        opt.textContent = 'Egg ' + egg.egg_id + ' (' + egg.imageCount + ')';
        sel.appendChild(opt);
        roster.appendChild(rosterCard(deviceId, egg));
      });
      if (!(r.body.eggs || []).length) roster.appendChild(emptyNote('No candling images yet.'));
    }).catch(function () {});
  }
  function rosterCard(deviceId, egg) {
    var card = document.createElement('div');
    card.className = 'egg-card';
    card.addEventListener('click', function () {
      $('egg-select').value = String(egg.egg_id);
      loadTimeline(deviceId, egg.egg_id);
    });
    var thumb = document.createElement('div');
    thumb.className = 'thumb';
    if (egg.latestUrl) loadImage(egg.latestUrl, thumb);
    card.appendChild(thumb);
    var meta = document.createElement('div');
    meta.className = 'egg-meta';
    var title = document.createElement('span');
    title.className = 'egg-title';
    title.textContent = 'Egg ' + egg.egg_id;
    meta.appendChild(title);
    meta.appendChild(labelChip(egg.latestLabel, egg.latestConfidence));
    var day = document.createElement('span');
    day.className = 'egg-day';
    day.textContent = egg.latestDay == null ? '' : 'day ' + egg.latestDay;
    meta.appendChild(day);
    card.appendChild(meta);
    return card;
  }

  function loadTimeline(deviceId, eggId) {
    var tl = $('timeline');
    tl.textContent = '';
    tl.appendChild(emptyNote('Loading…'));
    adminJson('/api/admin/devices/' + encodeURIComponent(deviceId) + '/eggs/' + encodeURIComponent(eggId) + '/timeline?order=asc').then(function (r) {
      tl.textContent = '';
      if (r.status !== 200) { tl.appendChild(emptyNote('No timeline.')); return; }
      var frames = r.body.frames || [];
      if (!frames.length) { tl.appendChild(emptyNote('No frames for this egg.')); return; }
      frames.forEach(function (f) { tl.appendChild(timelineFrame(deviceId, eggId, f)); });
    }).catch(function () {});
  }
  function timelineFrame(deviceId, eggId, f) {
    var el = document.createElement('div');
    el.className = 'frame';
    var thumb = document.createElement('div');
    thumb.className = 'thumb';
    if (f.url) loadImage(f.url, thumb);
    el.appendChild(thumb);
    var cap = document.createElement('div');
    cap.className = 'frame-cap';
    var day = document.createElement('span');
    day.textContent = 'day ' + (f.incubation_day == null ? '?' : f.incubation_day);
    cap.appendChild(day);
    cap.appendChild(labelChip(f.label, f.confidence));
    var del = document.createElement('button');
    del.className = 'btn btn-danger btn-sm';
    del.type = 'button';
    del.textContent = 'Delete';
    del.addEventListener('click', function (ev) {
      ev.stopPropagation();
      deletePhoto(deviceId, eggId, f.image_id);
    });
    cap.appendChild(del);
    el.appendChild(cap);
    return el;
  }

  function deletePhoto(deviceId, eggId, imageId) {
    if (imageId == null) return;
    if (!window.confirm('Delete this candling image? This cannot be undone.')) return;
    adminJson('/api/admin/devices/' + encodeURIComponent(deviceId) + '/photos/' + encodeURIComponent(imageId), { method: 'DELETE' })
      .then(function (r) {
        if (r.status === 200) { loadTimeline(deviceId, eggId); loadRoster(deviceId); loadOverview(); }
        else window.alert('Delete failed: ' + (r.body.error || r.status));
      }).catch(function () {});
  }

  function labelChip(label, confidence) {
    var chip = document.createElement('span');
    var cls = 'chip';
    if (label) cls += ' chip-' + String(label).replace(/[^a-z]/gi, '');
    chip.className = cls;
    var txt = label ? String(label) : 'unlabeled';
    if (confidence !== null && confidence !== undefined) txt += ' ' + Math.round(confidence * 100) + '%';
    chip.textContent = txt; // device-supplied -> textContent
    return chip;
  }

  // Fetch image with the session cookie, render as blob into the given container.
  function loadImage(url, container) {
    adminFetch(url).then(function (r) {
      if (!r.ok) throw new Error('img');
      return r.blob();
    }).then(function (blob) {
      var img = document.createElement('img');
      var obj = URL.createObjectURL(blob);
      img.src = obj;
      img.alt = 'candling image';
      img.addEventListener('load', function () { URL.revokeObjectURL(obj); });
      container.textContent = '';
      container.appendChild(img);
    }).catch(function () { container.classList.add('thumb-fail'); });
  }

  function emptyNote(text) {
    var p = document.createElement('p');
    p.className = 'muted';
    p.textContent = text;
    return p;
  }

  // ---- contacts ----
  function loadContacts() {
    var q = state.contactsSearch;
    var url = '/api/admin/contacts?page=' + state.contactsPage + '&pageSize=25' + (q ? '&search=' + encodeURIComponent(q) : '');
    adminJson(url).then(function (r) {
      if (r.status !== 200) return;
      renderContacts(r.body);
    }).catch(function () {});
  }
  function renderContacts(data) {
    var body = $('ct-body');
    body.textContent = '';
    (data.contacts || []).forEach(function (c) { body.appendChild(contactRow(c)); });
    if (!(data.contacts || []).length) {
      var tr = document.createElement('tr');
      var td = document.createElement('td');
      td.colSpan = 5; td.className = 'muted'; td.textContent = 'No contacts.';
      tr.appendChild(td); body.appendChild(tr);
    }
    var page = data.page || 1, totalPages = data.totalPages || 1, total = data.total || 0;
    $('ct-pageinfo').textContent = 'page ' + page + ' / ' + totalPages + ' · ' + total + ' total';
    $('ct-prev').disabled = page <= 1;
    $('ct-next').disabled = page >= totalPages;
  }
  function contactRow(c) {
    var tr = document.createElement('tr');
    tr.appendChild(td(fmtTime(c.timestamp)));
    tr.appendChild(td(c.name || ''));
    tr.appendChild(td(c.email || ''));
    tr.appendChild(td(c.subject || ''));
    var actions = document.createElement('td');
    var view = document.createElement('button');
    view.className = 'btn btn-ghost btn-sm'; view.type = 'button'; view.textContent = 'View';
    view.addEventListener('click', function () { viewContact(c.id); });
    actions.appendChild(view);
    tr.appendChild(actions);
    return tr;
  }
  function td(text) { var el = document.createElement('td'); el.textContent = text; return el; }

  function viewContact(id) {
    adminJson('/api/admin/contacts/' + encodeURIComponent(id)).then(function (r) {
      if (r.status !== 200) { window.alert('Not found'); return; }
      var c = r.body;
      $('ct-v-subject').textContent = c.subject || '(no subject)';
      $('ct-v-name').textContent = c.name || '';
      $('ct-v-email').textContent = c.email || '';
      $('ct-v-when').textContent = fmtTime(c.timestamp);
      $('ct-v-ip').textContent = c.ip || '';
      $('ct-v-message').textContent = c.message || '';
      $('ct-view').hidden = false;
      $('ct-v-delete').onclick = function () { deleteContact(c.id); };
      $('ct-view').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }).catch(function () {});
  }
  function deleteContact(id) {
    if (!window.confirm('Delete this contact message?')) return;
    adminJson('/api/admin/contacts/' + encodeURIComponent(id), { method: 'DELETE' }).then(function (r) {
      if (r.status === 200) { $('ct-view').hidden = true; loadContacts(); loadOverview(); }
      else window.alert('Delete failed: ' + (r.body.error || r.status));
    }).catch(function () {});
  }
  function exportCsv() {
    adminFetch('/api/admin/contacts.csv').then(function (r) {
      if (!r.ok) throw new Error('csv');
      return r.blob();
    }).then(function (blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'contacts.csv';
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }).catch(function () { window.alert('CSV export failed.'); });
  }

  // ---- one-time token dialog (copy button) ----
  function showToken(title, bearer) {
    var dlg = $('token-dialog');
    if (!dlg || typeof dlg.showModal !== 'function') { window.prompt(title + ' (shown once):', bearer); return; }
    $('token-title').textContent = title;
    $('token-value').value = bearer;
    $('token-copied').textContent = '';
    dlg.showModal();
    $('token-value').select();
  }
  function copyToken() {
    var input = $('token-value');
    var done = function () { $('token-copied').textContent = 'Copied to the clipboard.'; };
    var fallback = function () {
      input.select();
      try { document.execCommand('copy'); done(); } catch (e) { $('token-copied').textContent = 'Select the token and copy it manually.'; }
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(input.value).then(done, fallback);
    else fallback();
  }

  // ---- pairing / rotate / delete ----
  function pairDevice() {
    var name = window.prompt('Device name?');
    if (!name) return;
    var location = window.prompt('Location? (optional)') || '';
    adminJson('/api/admin/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, location: location }),
    }).then(function (r) {
      if (r.status === 201) {
        showToken('Device paired', r.body.bearer);
        refresh(); loadOverview();
      } else {
        window.alert('Pair failed: ' + (r.body.error || r.status));
      }
    }).catch(function () {});
  }
  function rotateToken() {
    if (!state.deviceId) return;
    if (!window.confirm('Rotate token? The device will be disconnected until re-paired.')) return;
    adminJson('/api/admin/devices/' + encodeURIComponent(state.deviceId) + '/rotate-token', { method: 'POST' }).then(function (r) {
      if (r.status === 200) showToken('New device token', r.body.bearer);
      else window.alert('Rotate failed: ' + (r.body.error || r.status));
    }).catch(function () {});
  }
  function deleteDevice() {
    if (!state.deviceId) return;
    var id = state.deviceId;
    var dlg = $('revoke-dialog');
    if (!dlg || typeof dlg.showModal !== 'function') {
      if (window.confirm('Revoke this device?')) revokeDevice(id, window.confirm('Also delete all its photos and telemetry?'));
      return;
    }
    dlg.returnValue = '';
    dlg.addEventListener('close', function () {
      if (dlg.returnValue === 'revoke') revokeDevice(id, false);
      else if (dlg.returnValue === 'purge') revokeDevice(id, true);
    }, { once: true });
    dlg.showModal();
  }
  function revokeDevice(id, purge) {
    var url = '/api/admin/devices/' + encodeURIComponent(id) + (purge ? '?purge=1' : '');
    adminJson(url, { method: 'DELETE' }).then(function (r) {
      if (r.status === 200) { state.deviceId = null; $('detail').hidden = true; $('detail-empty').hidden = false; refresh(); loadOverview(); }
      else window.alert('Revoke failed: ' + (r.body.error || r.status));
    }).catch(function () {});
  }

  function refresh() {
    adminJson('/api/admin/devices').then(function (r) {
      if (r.status === 200) renderDevices(r.body.devices || []);
    }).catch(function () {});
  }

  // ---- websocket (admin tier via single-use ws-ticket) ----
  function openWs() {
    if (state.ws) { try { state.ws.close(); } catch (e) {} state.ws = null; }
    adminJson('/api/admin/ws-ticket').then(function (r) {
      if (r.status !== 200 || !r.body.ticket) return;
      var ticket = r.body.ticket;
      var proto = location.protocol === 'https:' ? 'wss' : 'ws';
      var ws = new WebSocket(proto + '://' + location.host + '/ws');
      state.ws = ws;
      ws.addEventListener('open', function () {
        setWsBadge('connecting');
        ws.send(JSON.stringify({ type: 'auth', ticket: ticket }));
      });
      ws.addEventListener('message', function (ev) {
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        handleWs(m);
      });
      ws.addEventListener('close', function () {
        setWsBadge('offline');
        if (state.csrf) {
          state.backoff = Math.min(60000, state.backoff * 2);
          setTimeout(function () { if (state.csrf) openWs(); }, jitter(state.backoff));
        }
      });
      ws.addEventListener('error', function () { try { ws.close(); } catch (e) {} });
    }).catch(function () {});
  }
  function jitter(ms) { return Math.round(ms * (0.8 + Math.random() * 0.4)); }

  function handleWs(m) {
    switch (m.type) {
      case 'auth_ok':
        setWsBadge('admin');
        state.backoff = 1000;
        break;
      case 'auth_error':
        setWsBadge('public');
        break;
      case 'telemetry_update':
        if (m.deviceId === state.deviceId) renderTelemetry(m.telemetry);
        break;
      case 'device_status':
        updateDeviceRowStatus(m.deviceId, m.status === 'online');
        if (m.deviceId === state.deviceId) setStatusBadge(m.status === 'online');
        break;
      case 'photo_added':
        if (m.deviceId === state.deviceId) loadRoster(state.deviceId);
        break;
      default:
        break;
    }
  }
  function setWsBadge(kind) {
    var b = $('ws-badge');
    var map = { admin: ['ws: live', 'badge-on'], public: ['ws: read-only', 'badge-warn'], connecting: ['ws: …', 'badge-warn'], offline: ['ws: offline', 'badge-off'] };
    var v = map[kind] || map.offline;
    b.textContent = v[0];
    b.className = 'badge ' + v[1];
  }

  // ---- wiring ----
  function init() {
    $('gate-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var p = $('admin-password').value;
      if (p) { login(p); $('admin-password').value = ''; setPasswordVisible(false); }
    });
    $('pw-toggle').addEventListener('click', function () {
      setPasswordVisible($('admin-password').type === 'password');
      $('admin-password').focus();
    });
    $('token-copy').addEventListener('click', copyToken);
    // the token isn't kept in the page once the dialog closes
    $('token-dialog').addEventListener('close', function () { $('token-value').value = ''; });
    $('lock-btn').addEventListener('click', logout);

    document.querySelectorAll('.tab').forEach(function (b) {
      b.addEventListener('click', function () { selectTab(b.getAttribute('data-tab')); });
    });

    $('ov-refresh').addEventListener('click', loadOverview);

    $('refresh-btn').addEventListener('click', refresh);
    $('pair-btn').addEventListener('click', pairDevice);
    $('d-rotate').addEventListener('click', rotateToken);
    $('d-delete').addEventListener('click', deleteDevice);
    $('e-save').addEventListener('click', saveDevice);
    $('tele-clear').addEventListener('click', clearTelemetry);
    $('pb-save').addEventListener('click', savePrefs);
    $('egg-refresh').addEventListener('click', function () { if (state.deviceId) loadRoster(state.deviceId); });
    $('egg-select').addEventListener('change', function () {
      var v = $('egg-select').value;
      if (v && state.deviceId) loadTimeline(state.deviceId, v);
    });

    $('c-set-targets').addEventListener('click', function () {
      var p = {};
      var t = parseFloat($('c-temp').value); if (!isNaN(t)) p.temperature = t;
      var h = parseFloat($('c-hum').value); if (!isNaN(h)) p.humidity = h;
      sendCommand('set_targets', p);
    });
    $('c-start').addEventListener('click', function () {
      sendCommand('start_cycle', { day: parseInt($('c-day').value, 10) || 0, profile: $('c-profile').value });
    });
    $('c-stop').addEventListener('click', function () { sendCommand('stop_cycle', {}); });
    $('c-capture').addEventListener('click', function () {
      var p = { all: $('c-all').checked, upload: $('c-upload').checked };
      var e = parseInt($('c-eggid').value, 10); if (!isNaN(e)) p.eggId = e;
      sendCommand('capture_now', p);
    });
    $('c-identify').addEventListener('click', function () {
      sendCommand('identify', { durationSec: parseInt($('c-idsecs').value, 10) || 5 });
    });

    // contacts controls
    $('ct-search-btn').addEventListener('click', function () {
      state.contactsSearch = $('ct-search').value.trim();
      state.contactsPage = 1;
      loadContacts();
    });
    $('ct-search').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { state.contactsSearch = $('ct-search').value.trim(); state.contactsPage = 1; loadContacts(); }
    });
    $('ct-csv').addEventListener('click', exportCsv);
    $('ct-prev').addEventListener('click', function () { if (state.contactsPage > 1) { state.contactsPage--; loadContacts(); } });
    $('ct-next').addEventListener('click', function () { state.contactsPage++; loadContacts(); });
    $('ct-view').hidden = true;
    $('ct-v-close').addEventListener('click', function () { $('ct-view').hidden = true; });

    // On load: detect an existing session, else show login.
    fetchSession().then(function (ok) {
      if (ok) bootApp(true); else showGate('');
    }).catch(function () { showGate(''); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
