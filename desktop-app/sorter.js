// Direct-engine sorter: status, preview, sort, undo, changes (REQ-094, REQ-097, REQ-098, REQ-099).
// Replies match the shapes Code.gs returns. Mail changes are label moves only, one thread at a time.
// No Electron, no network of its own: everything goes through the injected Gmail client and move log.
'use strict';
const { classify, emailOf } = require('./classify.js');
const { LABELS } = require('./gmail-client.js');
const { describeError } = require('./google-auth.js');

const BUSY = 'Blobby is already working. Try again in a moment.';
const SIX_HOURS = 6 * 3600 * 1000;
// Codes where every following call would fail too, so a run stops.
const STOP = ['REVOKED', 'NOT_CONNECTED', 'CONSENT_NEEDED', 'QUOTA', 'OFFLINE'];
const KEYS = Object.keys(LABELS);

function stops(e) { return !!e && STOP.indexOf(e.code) >= 0; }
function header(msg, name) {
  const h = (msg.headers || []).find(function (x) { return String(x.name).toLowerCase() === name.toLowerCase(); });
  return h ? String(h.value || '') : '';
}
function stripFrom(s) { return s.replace(/<.*>/, '').trim() || s; }

// Owner's label choices from the preview (B-013): { threadId: 'junk'|'subs'|'orders'|'review'|'keep' | { text: 'My label' } }.
// Anything malformed is dropped. A typed label may not clash with Gmail's own labels.
const RESERVED = ['inbox', 'sent', 'draft', 'drafts', 'spam', 'trash', 'starred', 'important', 'unread', 'chat', 'chats', 'all mail', 'category'];
const MAX_LABEL = 40;
function cleanOverrides(o) {
  const out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  Object.keys(o).forEach(function (id) {
    const v = o[id];
    if (typeof v === 'string') { if (v === 'keep' || LABELS[v]) out[id] = v; return; }
    if (!v || typeof v.text !== 'string') return;
    const t = v.text.replace(/\s+/g, ' ').trim();
    if (!t || t.length > MAX_LABEL || /[\u0000-\u001f\/\\]/.test(t)) return;
    const low = t.toLowerCase();
    if (RESERVED.indexOf(low) >= 0 || low.indexOf('category/') === 0) return;
    out[id] = { text: t };
  });
  return out;
}
// Applies choices to scanned rows. A typed name equal to a standard label name counts as that standard label.
function applyOverrides(rows, overrides) {
  return rows.map(function (r) {
    const v = overrides[r.id];
    if (!v) return r;
    const c = Object.assign({}, r, { rule: 'you chose this label' });
    if (typeof v === 'string') { c.action = v; return c; }
    const std = KEYS.filter(function (k) { return LABELS[k].toLowerCase() === v.text.toLowerCase(); })[0];
    if (std) { c.action = std; return c; }
    c.action = 'custom'; c.custom = v.text;
    return c;
  });
}
function labelNameOf(row) { return row.action === 'custom' ? row.custom : LABELS[row.action]; }

function summarise(rows, mode, account) {
  const counts = { junk: 0, subs: 0, orders: 0, review: 0, keep: 0 };
  const samples = { junk: [], subs: [], orders: [], review: [] };
  rows.forEach(function (r) {
    counts[r.action] = (counts[r.action] || 0) + 1;
    if (samples[r.action] && samples[r.action].length < 6) samples[r.action].push({ from: stripFrom(r.from), subject: r.subject, rule: r.rule });
  });
  const items = rows.map(function (r) {
    const it = { id: r.id, from: stripFrom(r.from), subject: r.subject, label: r.action === 'custom' ? r.custom : r.action, rule: r.rule, unread: !!r.unread };
    if (r.action === 'custom') it.custom = true;
    return it;
  });
  return { mode: mode, account: account, scanned: rows.length, counts: counts, samples: samples, items: items,
    wouldMove: rows.length - counts.keep };
}

function createSorter(opts) {
  const gmail = opts.gmail, log = opts.log;
  const now = opts.now || function () { return new Date(); };
  let running = false;
  let repliedCache = null; // { set, at }

  function guard(fn) {
    return async function (a) {
      try { return await fn(a); } catch (e) { return { error: describeError(e) }; }
    };
  }
  function exclusive(fn) {
    return async function (a) {
      if (running) return { error: BUSY };
      running = true;
      try { return await fn(a); } finally { running = false; }
    };
  }

  async function account() {
    const p = await gmail.getProfile();
    return String(p.emailAddress || '').toLowerCase();
  }

  async function labelMap() {
    const out = {};
    (await gmail.listLabels()).forEach(function (l) { out[l.name] = l.id; });
    return out;
  }

  async function repliedSet(me) {
    const t = now().getTime();
    if (repliedCache && t - repliedCache.at < SIX_HOURS) return repliedCache.set;
    const set = {};
    try {
      const list = await gmail.listThreads({ q: 'in:sent newer_than:365d', max: 300 });
      const threads = await gmail.mapLimit(list, function (x) { return gmail.getThread(x.id); });
      threads.forEach(function (th) {
        th.messages.forEach(function (m) {
          if (header(m, 'From').toLowerCase().indexOf(me) < 0) return;
          ['To', 'Cc'].forEach(function (h) {
            header(m, h).split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).forEach(function (p) { const e = emailOf(p); if (e) set[e] = 1; });
          });
        });
      });
    } catch (e) { return {}; } // not cached, so the next run tries again
    repliedCache = { set: set, at: t };
    return set;
  }

  // Returns { me, rows, skipped }. Same inputs and order as scan_ in Code.gs.
  async function scan(me) {
    const q = 'in:inbox ' + KEYS.map(function (k) { return '-label:' + LABELS[k]; }).join(' ');
    const list = await gmail.listThreads({ q: q, max: 100 });
    const promoIds = {};
    (await gmail.listThreads({ q: 'in:inbox category:promotions', max: 200 })).forEach(function (t) { promoIds[t.id] = 1; });
    const replied = await repliedSet(me);
    let skipped = 0;
    const threads = await gmail.mapLimit(list, async function (x) {
      try { return await gmail.getThread(x.id); } catch (e) { if (stops(e)) throw e; skipped++; return null; }
    });
    const rows = [];
    threads.forEach(function (th, i) {
      if (!th || !th.messages.length) return;
      const msgs = th.messages, first = msgs[0];
      const from = header(first, 'From');
      const info = {
        from: from,
        subject: header(first, 'Subject'),
        replied: msgs.some(function (m) { return header(m, 'From').toLowerCase().indexOf(me) >= 0; }) ||
          msgs.some(function (m) { return m.labelIds.indexOf('DRAFT') >= 0; }) || !!replied[emailOf(from)],
        starred: msgs.some(function (m) { return m.labelIds.indexOf('STARRED') >= 0; }),
        promo: !!promoIds[list[i].id],
        bulk: !!header(first, 'List-Unsubscribe') || /bulk|list/i.test(header(first, 'Precedence'))
      };
      const d = classify(info);
      rows.push({ id: list[i].id, from: from, subject: info.subject, action: d.action, rule: d.rule,
        unread: msgs.some(function (m) { return (m.labelIds || []).indexOf('UNREAD') >= 0; }) });
    });
    return { rows: rows, skipped: skipped };
  }

  function skippedNote(n) { return n ? n + (n === 1 ? ' thread' : ' threads') + ' could not be read.' : ''; }
  function join() { return Array.prototype.filter.call(arguments, Boolean).join(' '); }

  const status = guard(async function () {
    const me = await account();
    const ids = await labelMap();
    const unread = async function (id) { return id ? (await gmail.getLabel(id)).threadsUnread || 0 : 0; };
    const out = { mode: 'status', account: me, inbox: await unread('INBOX'), labels: {} };
    for (let i = 0; i < KEYS.length; i++) out.labels[KEYS[i]] = await unread(ids[LABELS[KEYS[i]]]);
    return out;
  });

  const preview = guard(async function () {
    const me = await account();
    const ids = await labelMap();
    const missing = KEYS.map(function (k) { return LABELS[k]; }).filter(function (n) { return !ids[n]; });
    const s = await scan(me);
    const r = summarise(s.rows, 'preview', me);
    const note = join(missing.length ? 'These labels will be created on the first sort: ' + missing.join(', ') + '.' : '', skippedNote(s.skipped));
    if (note) r.note = note;
    return r;
  });

  const sort = guard(exclusive(async function (overrides) {
    const me = await account();
    const ids = await labelMap();
    for (let i = 0; i < KEYS.length; i++) {
      const n = LABELS[KEYS[i]];
      if (!ids[n]) ids[n] = (await gmail.createLabel(n)).id;
    }
    const s = await scan(me);
    s.rows = applyOverrides(s.rows, cleanOverrides(overrides));
    const lowIds = {};
    Object.keys(ids).forEach(function (n) { lowIds[n.toLowerCase()] = ids[n]; });
    const r = summarise(s.rows, 'sort', me);
    const runId = 'run-' + now().toISOString();
    let moved = 0, failed = 0, stopped = null;
    for (let i = 0; i < s.rows.length && !stopped; i++) {
      const row = s.rows[i];
      if (row.action === 'keep') continue;
      const name = labelNameOf(row);
      try {
        let lid = ids[name] || lowIds[name.toLowerCase()];
        if (!lid) { lid = (await gmail.createLabel(name)).id; ids[name] = lid; lowIds[name.toLowerCase()] = lid; }
        await gmail.modifyThread(row.id, { add: [lid], remove: ['INBOX'] });
      } catch (e) {
        if (stops(e)) stopped = e; else failed++;
        continue;
      }
      moved++;
      try {
        log.appendMove({ runId: runId, time: now().toISOString(), id: row.id, from: row.from, subject: row.subject, label: name, rule: row.rule });
      } catch (e) {
        return { error: 'Moved ' + moved + ', then the move log could not be written, so I stopped. Undo may miss the last one.' };
      }
    }
    if (stopped) return { error: describeError(stopped) + (moved ? ' ' + moved + ' moved before it stopped; Undo will put them back.' : '') };
    r.runId = runId;
    r.moved = moved;
    const note = join(failed ? 'Moved ' + moved + '. ' + failed + ' could not be moved and ' + (failed === 1 ? 'was' : 'were') + ' left in the Inbox.' : '', skippedNote(s.skipped));
    if (note) r.note = note;
    return r;
  }));

  const undo = guard(exclusive(async function () {
    const run = log.latestOpenRun();
    if (!run) return { mode: 'undo', restored: 0, note: 'Nothing to undo.' };
    const ids = await labelMap();
    let restored = 0, failed = 0;
    for (let i = 0; i < run.moves.length; i++) {
      const mv = run.moves[i];
      const lid = ids[mv.label];
      if (!lid) { failed++; continue; }
      try {
        await gmail.modifyThread(mv.id, { add: ['INBOX'], remove: [lid] });
        restored++;
      } catch (e) {
        if (e && e.status === 404) continue; // thread is gone
        if (stops(e)) throw e;
        failed++;
      }
    }
    const r = { mode: 'undo', runId: run.runId, restored: restored };
    if (failed) { r.note = failed + ' could not be put back. Press Undo again to retry.'; return r; }
    log.appendUndo({ runId: run.runId, time: now().toISOString() });
    return r;
  }));

  const changes = guard(async function () {
    const me = await account();
    return { mode: 'changes', account: me, items: log.latestChanges(200) };
  });

  return { status: status, preview: preview, sort: function (o) { return sort(o); }, undo: undo, changes: changes };
}

module.exports = { createSorter: createSorter, cleanOverrides: cleanOverrides };
