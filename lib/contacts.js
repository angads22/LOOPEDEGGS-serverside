'use strict';

// Shared contacts store over data/contacts.json (contract addendum §D).
//
// CONSISTENCY APPROACH: a single in-memory array is the source of truth while the
// process runs; every mutation writes the whole array back to disk atomically. BOTH
// the public POST /api/contact route AND the admin data-admin routes go through this
// one accessor, so the in-memory copy and the file never diverge. The on-disk shape
// is unchanged: a JSON array of { id, name, email, subject, message, ip, timestamp }
// pretty-printed with 2-space indent (byte-compatible with the previous writer).

const fs = require('fs');
const { atomicWriteFileSync } = require('./util');

function createContactsStore({ file }) {
  let list = [];

  // A missing file means no messages yet. A file that is there but cannot be read or
  // understood is moved aside first: every save writes the whole list, so starting
  // empty on top of it would replace all earlier messages with the next one.
  function load() {
    list = [];
    let raw = null, why = null;
    try { raw = fs.readFileSync(file, 'utf8'); }
    catch (e) { if (e.code !== 'ENOENT') why = e.message; }
    if (raw !== null) {
      // (the parser's own message can quote the file, so it is not logged)
      try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) list = parsed; else why = 'not a list'; }
      catch { why = 'not valid JSON'; }
    }
    if (why) {
      const aside = `${file}.unreadable-${Date.now()}`;
      try {
        fs.renameSync(file, aside);
        console.error(`[contacts] could not load ${file} (${why}). Moved it to ${aside} and started empty.`);
      } catch (e) {
        console.error(`[contacts] could not load ${file} (${why}) and could not move it aside (${e.message}). Started empty: the next saved message WILL overwrite that file.`);
      }
    }
    return list;
  }

  function save() {
    atomicWriteFileSync(file, Buffer.from(JSON.stringify(list, null, 2)));
  }

  function all() { return list; }
  function size() { return list.length; }
  function get(id) {
    const sid = String(id);
    return list.find(c => String(c.id) === sid) || null;
  }
  // A message that could not be saved is not kept in memory either, so the caller's
  // error is the truth and a restart cannot quietly lose it later.
  function add(entry) {
    list.push(entry);
    try { save(); } catch (e) { list.pop(); throw e; }
    return entry;
  }
  function remove(id) {
    const sid = String(id);
    const i = list.findIndex(c => String(c.id) === sid);
    if (i === -1) return false;
    list.splice(i, 1);
    save();
    return true;
  }

  load();
  return { load, save, all, size, get, add, remove };
}

module.exports = { createContactsStore };
