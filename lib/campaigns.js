'use strict';

// Campaign (UTM) visit counts over data/campaigns.json.
//
// When a page is opened from a tagged link (e.g. ?utm_source=instagram&utm_medium=bio),
// the visit is counted under its source / medium / campaign. Nothing about the visitor
// is stored: no IP address, no cookie, no user agent. Obvious bots are skipped, tag
// values are cleaned and length-capped, and the number of distinct campaigns is capped
// so junk links can't grow the file without bound. Writes are batched (every 10s).

const fs = require('fs');
const { atomicWriteFileSync } = require('./util');

const MAX_KEYS = 300;
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|discord|telegram|curl|wget|python|headless/i;

function clean(v) {
  if (typeof v !== 'string') return '';
  return v.toLowerCase().trim().replace(/[^a-z0-9._ -]/g, '').replace(/\s+/g, '-').slice(0, 40);
}

function createCampaignStore({ file }) {
  let rows = {};
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) rows = parsed;
  } catch { rows = {}; }

  let dirty = false;
  const flush = () => {
    if (!dirty) return;
    dirty = false;
    try { atomicWriteFileSync(file, Buffer.from(JSON.stringify(rows, null, 2))); } catch (e) { console.error('[campaigns] save', e.message); }
  };
  const timer = setInterval(flush, 10000);
  if (timer.unref) timer.unref();

  /** Count a page view if its query string carries a utm_source. */
  function record(query, userAgent) {
    const source = clean(query && query.utm_source);
    if (!source || BOT_UA.test(String(userAgent || ''))) return;
    const medium = clean(query.utm_medium) || '-';
    const campaign = clean(query.utm_campaign) || '-';
    const key = `${source}|${medium}|${campaign}`;
    const now = new Date().toISOString();
    if (!rows[key]) {
      if (Object.keys(rows).length >= MAX_KEYS) return;
      rows[key] = { source, medium, campaign, visits: 0, firstSeen: now, lastSeen: now };
    }
    rows[key].visits += 1;
    rows[key].lastSeen = now;
    dirty = true;
  }

  function list() {
    return Object.values(rows).sort((a, b) => b.visits - a.visits || b.lastSeen.localeCompare(a.lastSeen));
  }

  return { record, list, flush };
}

module.exports = { createCampaignStore };
