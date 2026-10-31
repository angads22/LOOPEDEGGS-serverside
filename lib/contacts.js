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
const path = require('path');
const { atomicWriteFileSync } = require('./util');

function createContactsStore({ file }) {
  let list = [];

  function load() {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      list = Array.isArray(parsed) ? parsed : [];
    } catch { list = []; }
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
  function add(entry) { list.push(entry); save(); return entry; }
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
