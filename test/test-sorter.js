// Run: node test/test-sorter.js
// Direct-engine sorter (desktop-app/sorter.js) against a fake Gmail client and a real move log in a temp folder.
// REQ-004 preview writes nothing; REQ-094 reply shapes match Code.gs; REQ-097 per-move logging;
// REQ-098 undo; REQ-099 changes; REQ-101 plain errors; R12 (REQ-023) replied-to rule and 100-thread limit.
const fs = require('fs'), os = require('os'), path = require('path');
let fail = 0, count = 0;
function check(ok, msg) { count++; if (!ok) { fail++; console.log('FAIL ' + msg); } }
function eq(a, b, msg) { check(JSON.stringify(a) === JSON.stringify(b), msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }

let createSorter;
try { ({ createSorter } = require('../desktop-app/sorter.js')); }
catch (e) { console.log('FAIL desktop-app/sorter.js cannot be loaded: ' + e.message); process.exit(1); }
const { createLog } = require('../desktop-app/move-log.js');
const { classify } = require('../desktop-app/classify.js');
const { LABELS } = require('../desktop-app/gmail-client.js');
const { describeError } = require('../desktop-app/google-auth.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blobby-sorter-'));
let seq = 0;
const fresh = () => path.join(dir, 'log' + (++seq) + '.jsonl');
const AI = Object.keys(LABELS).map(k => LABELS[k]);
const WRITES = ['modifyThread', 'createLabel'];

function gerr(code, status) { const e = new Error('x'); e.name = 'GoogleError'; e.code = code; if (status) e.status = status; return e; }
function msg(from, subject, labelIds, extra) {
  const headers = [{ name: 'From', value: from }, { name: 'Subject', value: subject }].concat(extra || []);
  return { labelIds: labelIds || ['INBOX'], headers };
}

// ---- fake Gmail client: same methods as gmail-client.js, records every call, enforces "listLabels first"
function makeGmail(o) {
  o = o || {};
  const me = o.me || 'Me@Example.com';
  const threads = {}, order = [], calls = [], known = {};
  const sent = [], promo = {};
  let labels = (o.labels || AI).map((n, i) => ({ id: 'Label_' + (i + 1), name: n }));
  let active = 0, maxActive = 0;
  const g = { calls, threads, me, promo, sent, unread: o.unread || {}, failModify: null, failGet: null, failProfile: o.failProfile || null,
    failSent: o.failSent || null, beforeModify: null, labelId: n => (labels.find(l => l.name === n) || {}).id };
  g.add = (id, messages, isPromo) => { threads[id] = { id, messages }; order.push(id); if (isPromo) promo[id] = 1; return id; };
  g.count = fn => calls.filter(c => c.fn === fn).length;
  g.writes = () => calls.filter(c => WRITES.indexOf(c.fn) >= 0);
  g.maxActive = () => maxActive;
  g.forget = () => { Object.keys(known).forEach(k => delete known[k]); };
  const aiIds = () => labels.filter(l => AI.indexOf(l.name) >= 0).map(l => l.id);
  const inInbox = t => t.messages.some(m => m.labelIds.indexOf('INBOX') >= 0);
  const hasAi = t => t.messages.some(m => m.labelIds.some(x => aiIds().indexOf(x) >= 0));
  g.listThreads = async (a) => {
    calls.push({ fn: 'listThreads', q: a.q, max: a.max });
    let ids;
    if (/^in:sent/.test(a.q)) { if (g.failSent) throw g.failSent; ids = sent.slice(); }
    else if (/category:promotions/.test(a.q)) ids = order.filter(id => promo[id] && inInbox(threads[id]));
    else ids = order.filter(id => inInbox(threads[id]) && !hasAi(threads[id]));
    return ids.slice(0, a.max || 100).map(id => ({ id }));
  };
  g.getThread = async (id) => {
    calls.push({ fn: 'getThread', id });
    if (g.failGet && g.failGet(id)) throw gerr('HTTP', 500);
    const t = threads[id];
    if (!t) throw gerr('HTTP', 404);
    return JSON.parse(JSON.stringify(t));
  };
  g.listLabels = async () => { calls.push({ fn: 'listLabels' }); labels.forEach(l => { known[l.id] = 1; }); return labels.map(l => Object.assign({}, l)); };
  g.createLabel = async (name) => {
    calls.push({ fn: 'createLabel', name });
    const l = { id: 'Label_' + (labels.length + 1), name }; labels.push(l); known[l.id] = 1; return Object.assign({}, l);
  };
  g.getLabel = async (id) => {
    calls.push({ fn: 'getLabel', id });
    if (id === 'INBOX') return { id, threadsUnread: g.unread.INBOX || 0 };
    const l = labels.find(x => x.id === id);
    if (!l) throw gerr('HTTP', 404);
    return { id, name: l.name, threadsUnread: g.unread[l.name] || 0 };
  };
  g.getProfile = async () => { calls.push({ fn: 'getProfile' }); if (g.failProfile) throw g.failProfile; return { emailAddress: me }; };
  g.modifyThread = async (id, ch) => {
    calls.push({ fn: 'modifyThread', id, add: ch.add, remove: ch.remove });
    active++; maxActive = Math.max(maxActive, active);
    try {
      if (g.beforeModify) await g.beforeModify(id);
      const ai = ch.add[0] === 'INBOX' ? ch.remove[0] : ch.add[0];
      if (ch.add.length !== 1 || ch.remove.length !== 1 || !known[ai] || (aiIds().indexOf(ai) < 0 && !labels.some(l => l.id === ai))) throw new Error('label not learned via listLabels/createLabel, or bad change');
      if (g.failModify) { const e = g.failModify(id, ch); if (e) throw e; }
      const t = threads[id];
      if (!t) throw gerr('HTTP', 404);
      t.messages.forEach(m => { m.labelIds = m.labelIds.filter(x => ch.remove.indexOf(x) < 0).concat(ch.add.filter(x => m.labelIds.indexOf(x) < 0)); });
      return {};
    } finally { active--; }
  };
  g.mapLimit = async (items, fn) => {
    const out = new Array(items.length); let next = 0;
    async function w() { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }
    await Promise.all([w(), w(), w(), w(), w()].slice(0, Math.min(5, items.length)));
    return out;
  };
  return g;
}

// standard mailbox: one thread per rule path (expected action given)
function stdMailbox(g) {
  g.sent.push('s1');
  g.threads.s1 = { id: 's1', messages: [msg(g.me, 'Re: hi', ['SENT'], [{ name: 'To', value: 'Friend <friend@x.com>' }, { name: 'Cc', value: 'a@b.com, "Doe, J" <j@d.com>' }])] };
  g.add('t-junk', [msg('Shop <deals@randomshop.com>', 'Big sale')], true);
  g.add('t-subs', [msg('Medium <a@medium.com>', 'Daily Digest')]);
  g.add('t-order', [msg('Amazon <a@amazon.com.au>', 'Your order has shipped')]);
  g.add('t-bulk', [msg('Foo <a@foo-unknown.com>', 'Hello', ['INBOX'], [{ name: 'List-Unsubscribe', value: '<mailto:u@foo.com>' }])]);
  g.add('t-star', [msg('Shop <deals@randomshop.com>', 'Starred sale', ['INBOX', 'STARRED'])], true);
  g.add('t-mine', [msg('Shop <deals@randomshop.com>', 'Thread I joined'), msg(g.me, 'Re: Thread I joined', ['SENT'])], true);
  g.add('t-friend', [msg('Friend <friend@x.com>', 'Hi again')], true);
  g.add('t-cc', [msg('"Doe, J" <j@d.com>', 'Cc person')], true);
  g.add('t-draft', [msg('Shop <deals@randomshop.com>', 'Draft thread', ['INBOX', 'DRAFT'])], true);
  g.add('t-plain', [msg('Bob <bob@x.org>', 'Lunch')]);
  g.add('t-empty', []);
}
const EXPECT = { 't-junk': 'junk', 't-subs': 'subs', 't-order': 'orders', 't-bulk': 'review', 't-star': 'keep', 't-mine': 'keep',
  't-friend': 'keep', 't-cc': 'keep', 't-draft': 'keep', 't-plain': 'keep' };

function mk(o) {
  o = o || {};
  const g = o.gmail || makeGmail(o);
  if (!o.empty && !o.gmail) stdMailbox(g);
  const file = o.file || fresh();
  const real = createLog(file);
  const timeline = [];
  const log = {
    appendMove: m => { timeline.push('log:' + m.id); if (log.failAt && timeline.filter(x => x.indexOf('log:') === 0).length === log.failAt) throw new Error('disk full'); return real.appendMove(m); },
    appendUndo: u => { timeline.push('undo-line'); return real.appendUndo(u); },
    latestOpenRun: () => real.latestOpenRun(),
    latestChanges: n => real.latestChanges(n)
  };
  const clock = { t: Date.parse('2026-03-01T10:00:00Z') };
  const orig = g.modifyThread;
  g.modifyThread = async (id, ch) => { timeline.push('modify:' + id); return orig(id, ch); };
  const sorter = createSorter({ gmail: g, log, now: () => new Date(clock.t) });
  return { g, sorter, log, real, file, timeline, clock };
}
const lines = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
const tick = () => new Promise(r => setImmediate(r));
async function until(fn) { for (let i = 0; i < 200 && !fn(); i++) await tick(); }

async function t(name, fn) {
  try { await fn(); } catch (e) { fail++; count++; console.log('FAIL ' + name + ' threw: ' + (e && e.stack || e)); }
}

(async () => {
  // sanity of the fixtures themselves (against classify.js)
  await t('fixtures', async () => {
    const g = makeGmail(); stdMailbox(g);
    check(typeof classify === 'function', 'classify loads');
  });

  // ------------------------------------------------------------ status
  await t('status', async () => {
    const m = mk({ empty: true, unread: { INBOX: 7, 'ai-junk-reviewed': 2, 'ai-to-review': 5 }, labels: ['ai-junk-reviewed', 'ai-to-review'] });
    const r = await m.sorter.status();
    check(r.mode === 'status', 'REQ-094 status mode');
    check(r.inbox === 7, 'REQ-094 status inbox = unread threads of INBOX');
    eq(r.labels, { junk: 2, subs: 0, orders: 0, review: 5 }, 'REQ-094 status label counts, 0 for a missing label');
    check(m.g.writes().length === 0, 'REQ-004 status makes no write call');
    check(!('scriptVersion' in r), 'REQ-094 no scriptVersion on direct engine');
  });

  // ------------------------------------------------------------ preview
  await t('preview shape and rules', async () => {
    const m = mk();
    const r = await m.sorter.preview();
    check(r.mode === 'preview', 'REQ-094 preview mode');
    check(r.account === 'me@example.com', 'REQ-094 account is the profile address, lower case');
    check(r.scanned === 10, 'REQ-094 scanned counts threads with messages (empty thread skipped): ' + r.scanned);
    eq(r.counts, { junk: 1, subs: 1, orders: 1, review: 1, keep: 6 }, 'REQ-094 counts');
    check(r.wouldMove === 4, 'REQ-094 wouldMove = non-keep count');
    eq(r.items.map(i => i.id), ['t-junk', 't-subs', 't-order', 't-bulk', 't-star', 't-mine', 't-friend', 't-cc', 't-draft', 't-plain'], 'REQ-094 items keep input order');
    r.items.forEach(i => check(i.label === EXPECT[i.id], 'R12 label for ' + i.id + ' is ' + EXPECT[i.id] + ' (got ' + i.label + ')'));
    const j = r.items[0];
    eq(Object.keys(j).sort(), ['from', 'id', 'label', 'rule', 'subject', 'unread'], 'REQ-094 item fields (REQ-106 adds unread)');
    check(j.from === 'Shop' && j.subject === 'Big sale' && /Promotions/.test(j.rule), 'REQ-094 from has <..> stripped; rule text from classify');
    eq(Object.keys(r.samples).sort(), ['junk', 'orders', 'review', 'subs'], 'REQ-094 samples keys');
    eq(r.samples.junk, [{ from: 'Shop', subject: 'Big sale', rule: j.rule }], 'REQ-094 sample fields');
    check(!('scriptVersion' in r), 'REQ-094 no scriptVersion');
  });

  // ------------------------------------------------------------ REQ-106 unread flag
  await t('preview unread flag', async () => {
    const g = makeGmail({ empty: true });
    g.add('u-one', [msg('A <a@x.org>', 'one', ['INBOX']), msg('A <a@x.org>', 'two', ['INBOX', 'UNREAD'])]);   // unread on a later message
    g.add('u-first', [msg('B <b@x.org>', 'first', ['INBOX', 'UNREAD']), msg('B <b@x.org>', 'second', ['INBOX'])]);
    g.add('u-read', [msg('C <c@x.org>', 'read', ['INBOX']), msg('C <c@x.org>', 'read2', ['INBOX', 'STARRED'])]);
    g.add('u-junk', [msg('Shop <deals@randomshop.com>', 'Big sale', ['INBOX', 'UNREAD'])], true);   // moved category, unread
    g.add('u-keep', [msg('Bob <bob@x.org>', 'Lunch', ['INBOX', 'UNREAD'])]);                         // keep category, unread
    const m = mk({ gmail: g });
    const r = await m.sorter.preview();
    const by = {}; r.items.forEach(i => { by[i.id] = i; });
    check(by['u-one'].unread === true, 'REQ-106 UNREAD on any one message (later) -> true');
    check(by['u-first'].unread === true, 'REQ-106 UNREAD on the first message -> true');
    check(by['u-read'].unread === false, 'REQ-106 no UNREAD -> false');
    check(by['u-junk'].unread === true && by['u-junk'].label === 'junk', 'REQ-106 unread item in a move category');
    check(by['u-keep'].unread === true && by['u-keep'].label === 'keep', 'REQ-106 unread keep item');
    r.items.forEach(i => check(typeof i.unread === 'boolean', 'REQ-106 unread is boolean for ' + i.id));
    check(r.counts.keep === 4 && r.wouldMove === 1, 'REQ-106 unread does not change counts/wouldMove (' + JSON.stringify(r.counts) + ')');
  });
  await t('unread adds no Gmail calls and keeps 100 limit', async () => {
    const calls = (withUnread) => {
      const g = makeGmail({ empty: true });
      for (let i = 0; i < 5; i++) g.add('c' + i, [msg('P <p' + i + '@x.org>', 's' + i, withUnread ? ['INBOX', 'UNREAD'] : ['INBOX'])]);
      return mk({ gmail: g }).sorter.preview().then(() => g);
    };
    const a = await calls(true), b = await calls(false);
    eq(a.calls.map(c => c.fn), b.calls.map(c => c.fn), 'REQ-106 same Gmail calls whether threads are unread or not');
    check(a.count('getThread') === 5, 'REQ-106 one getThread per thread, no extra fetch (' + a.count('getThread') + ')');
    check(a.count('getLabel') === 0 || b.count('getLabel') === a.count('getLabel'), 'REQ-106 no extra label calls');
    check(a.calls.every(c => ['listThreads', 'getThread', 'listLabels', 'getLabel', 'getProfile'].indexOf(c.fn) >= 0), 'REQ-106 only existing read calls');
    const inbox = a.calls.find(c => c.fn === 'listThreads' && /^in:inbox/.test(c.q) && !/category/.test(c.q));
    check(inbox && inbox.max === 100, 'REQ-023 scan size still 100');
  });
  await t('sort reply items unaffected by unread', async () => {
    const g = makeGmail({ empty: true });
    g.add('s-1', [msg('Shop <deals@randomshop.com>', 'Big sale', ['INBOX', 'UNREAD'])], true);
    const m = mk({ gmail: g });
    const r = await m.sorter.sort();
    check(r.moved === 1 && !r.error, 'REQ-094 sort still moves an unread thread (' + JSON.stringify(r) + ')');
  });

  await t('preview writes nothing', async () => {
    const m = mk({ labels: [] });          // all four labels missing
    const r = await m.sorter.preview();
    check(m.g.writes().length === 0, 'REQ-004 preview with missing labels: zero modify/create calls (saw ' + JSON.stringify(m.g.writes()) + ')');
    check(r.mode === 'preview' && !r.error, 'REQ-004 preview still works with labels missing');
    AI.forEach(n => check(String(r.note || '').indexOf(n) >= 0, 'REQ-004 note says ' + n + ' will be created on first sort'));
    check(!fs.existsSync(m.file), 'REQ-004 preview writes no move-log line');
    const m2 = mk();
    await m2.sorter.preview();
    check(m2.g.writes().length === 0 && !fs.existsSync(m2.file), 'REQ-004 preview with labels present: zero writes, no log');
    check(m2.g.calls.every(c => ['listThreads', 'getThread', 'listLabels', 'getLabel', 'getProfile'].indexOf(c.fn) >= 0), 'REQ-004 preview uses read calls only');
  });

  await t('preview queries', async () => {
    const m = mk();
    await m.sorter.preview();
    const inbox = m.g.calls.find(c => c.fn === 'listThreads' && /^in:inbox/.test(c.q) && !/category/.test(c.q));
    check(inbox && inbox.max === 100, 'R12 inbox scan asks for at most 100 threads');
    AI.forEach(n => check(inbox && inbox.q.indexOf('-label:' + n) >= 0, 'R12 inbox query excludes label ' + n));
    const pr = m.g.calls.find(c => c.fn === 'listThreads' && /category:promotions/.test(c.q));
    check(pr && /in:inbox/.test(pr.q), 'R12 promotions query is in:inbox category:promotions');
    const se = m.g.calls.find(c => c.fn === 'listThreads' && /^in:sent/.test(c.q));
    check(se && /newer_than:365d/.test(se.q) && se.max === 300, 'R12 replied-to set from in:sent newer_than:365d, up to 300');
    check(m.g.count('listLabels') >= 1, 'REQ-004 labels resolved with listLabels');
  });

  await t('preview limit 100 and label filter', async () => {
    const m = mk({ empty: true });
    for (let i = 0; i < 150; i++) m.g.add('b' + i, [msg('Bob <bob@x.org>', 'Hello ' + i)]);
    m.g.add('done', [msg('Medium <a@medium.com>', 'Old', ['INBOX', m.g.labelId('ai-subscriptions')])]);
    const r = await m.sorter.preview();
    check(r.scanned === 100, 'R12 scanned at most 100 (got ' + r.scanned + ')');
    check(r.items.every(i => i.id !== 'done'), 'R12 thread already carrying an ai-* label is not scanned');
  });

  await t('replied cache 6 hours', async () => {
    const m = mk();
    await m.sorter.preview();
    await m.sorter.preview();
    const sentLists = () => m.g.calls.filter(c => c.fn === 'listThreads' && /^in:sent/.test(c.q)).length;
    check(sentLists() === 1, 'R12 replied-to set built once, cached in memory (built ' + sentLists() + ' times)');
    m.clock.t += 7 * 3600 * 1000;
    await m.sorter.preview();
    check(sentLists() === 2, 'R12 replied-to set rebuilt after 6 hours');
  });

  await t('replied set failure', async () => {
    const m = mk({ failSent: gerr('HTTP', 500) });
    const r = await m.sorter.preview();
    check(r.mode === 'preview' && !r.error, 'R12 preview still works when the replied-to set cannot be built');
    check(r.items.find(i => i.id === 't-friend').label === 'junk', 'R12 failed build treated as empty set');
    m.g.failSent = null;
    const r2 = await m.sorter.preview();
    check(r2.items.find(i => i.id === 't-friend').label === 'keep', 'R12 failed build is not cached');
  });

  await t('unreadable thread', async () => {
    const m = mk();
    m.g.failGet = id => id === 't-subs';
    const r = await m.sorter.preview();
    check(r.items.every(i => i.id !== 't-subs') && r.scanned === 9, 'REQ-094 unreadable thread dropped from the result');
    check(/1 thread/.test(r.note || '') && /could not be read/.test(r.note), 'REQ-101 note says how many threads could not be read');
  });

  // ------------------------------------------------------------ sort
  await t('sort creates labels first and logs each move before the next', async () => {
    const m = mk({ labels: [] });
    const r = await m.sorter.sort();
    check(r.mode === 'sort' && !r.error, 'REQ-094 sort mode');
    eq(m.g.calls.filter(c => c.fn === 'createLabel').map(c => c.name).sort(), AI.slice().sort(), 'REQ-097 missing labels created');
    const firstMod = m.g.calls.findIndex(c => c.fn === 'modifyThread');
    const lastCreate = m.g.calls.map(c => c.fn).lastIndexOf('createLabel');
    check(firstMod > lastCreate && lastCreate >= 0, 'REQ-097 labels created before the first modify');
    check(r.moved === 4 && r.wouldMove === 4 && /^run-/.test(r.runId || ''), 'REQ-094 moved, wouldMove, runId');
    eq(r.counts, { junk: 1, subs: 1, orders: 1, review: 1, keep: 6 }, 'REQ-094 sort counts');
    check(r.scanned === 10 && Array.isArray(r.items) && r.items.length === 10 && r.account === 'me@example.com', 'REQ-094 sort carries scanned, items, account');
    check(!r.note, 'REQ-097 no note when nothing failed');
    // order: modify then log, one thread at a time
    const tl = m.timeline.filter(x => /^(modify|log):/.test(x));
    check(tl.length === 8, 'REQ-097 four modifies and four log lines');
    for (let i = 0; i < tl.length; i += 2) {
      check(tl[i].indexOf('modify:') === 0 && tl[i + 1] === 'log:' + tl[i].slice(7), 'REQ-097 log line for ' + tl[i].slice(7) + ' written right after its modify, before the next one');
    }
    check(m.g.maxActive() === 1, 'REQ-097 modifies run one at a time');
    const mod = m.g.calls.find(c => c.fn === 'modifyThread' && c.id === 't-junk');
    eq([mod.add, mod.remove], [[m.g.labelId('ai-junk-reviewed')], ['INBOX']], 'REQ-094 sort adds the ai label id and removes INBOX');
    check(m.g.calls.every(c => c.fn !== 'modifyThread' || EXPECT[c.id] !== 'keep'), 'R12 keep threads are never modified');
    const L = lines(m.file);
    eq(L.map(l => l.id), ['t-junk', 't-subs', 't-order', 't-bulk'], 'REQ-097 every successful move is in the log');
    check(L.every(l => l.t === 'move' && l.runId === r.runId && l.time && l.subject && l.rule && l.label), 'REQ-097 log line has run, time, subject, label, rule');
    eq(L.map(l => l.label), ['ai-junk-reviewed', 'ai-subscriptions', 'ai-order-status', 'ai-to-review'], 'REQ-097 log label is the label name');
    check(/Shop/.test(L[0].from), 'REQ-097 log line has the sender');
    const r2 = await m.sorter.sort();
    check(r2.moved === 0 && r2.scanned === 6, 'REQ-097 moved threads leave the Inbox: a second sort moves nothing');
  });

  await t('sort uses existing labels', async () => {
    const m = mk();
    await m.sorter.sort();
    check(m.g.count('createLabel') === 0, 'REQ-097 no label created when all four exist');
  });

  await t('sort failing thread', async () => {
    const m = mk();
    m.g.failModify = id => id === 't-subs' ? gerr('HTTP', 500) : null;
    const r = await m.sorter.sort();
    check(!r.error && r.moved === 3, 'REQ-097 a failing thread does not stop the run; moved=3 (got ' + r.moved + ')');
    check(/1/.test(r.note || '') && /could not be moved/.test(r.note) && /Inbox/.test(r.note), 'REQ-097 note reports the failure count: ' + r.note);
    eq(lines(m.file).map(l => l.id), ['t-junk', 't-order', 't-bulk'], 'REQ-097 successful moves stay logged, failed one is not');
    check(m.g.calls.filter(c => c.fn === 'modifyThread').map(c => c.id).join() === 't-junk,t-subs,t-order,t-bulk', 'REQ-097 run continued after the failure');
    const u = await m.sorter.undo();
    check(u.restored === 3, 'REQ-097 the successful moves are undoable');
  });

  await t('sort stops on revoked', async () => {
    const m = mk();
    m.g.failModify = id => id === 't-subs' ? gerr('REVOKED', 401) : null;
    const r = await m.sorter.sort();
    check(m.g.count('modifyThread') === 2, 'REQ-101 REVOKED stops the run (modify calls: ' + m.g.count('modifyThread') + ')');
    check(JSON.stringify(r).indexOf(describeError(gerr('REVOKED'))) >= 0, 'REQ-101 reply says reconnect in plain words');
    eq(lines(m.file).map(l => l.id), ['t-junk'], 'REQ-097 moves before the stop stay logged');
  });

  await t('sort stops on quota', async () => {
    const m = mk();
    m.g.failModify = id => id === 't-order' ? gerr('QUOTA', 429) : null;
    const r = await m.sorter.sort();
    check(m.g.count('modifyThread') === 3, 'REQ-101 quota stops the run (modify calls: ' + m.g.count('modifyThread') + ')');
    check(/try again|retry|later|wait/i.test(JSON.stringify(r)), 'REQ-101 quota reply says to retry later');
    eq(lines(m.file).map(l => l.id), ['t-junk', 't-subs'], 'REQ-097 moves before the stop stay logged');
  });

  await t('sort log write failure', async () => {
    const m = mk();
    m.log.failAt = 2;
    const r = await m.sorter.sort();
    check(r.error && /2/.test(r.error) && /undo/i.test(r.error), 'REQ-097 log failure stops the run with an error that says undo may miss the last move: ' + JSON.stringify(r));
    check(m.g.count('modifyThread') === 2, 'REQ-097 no further thread is touched after a log failure');
  });

  await t('run mutex', async () => {
    const m = mk();
    let release; const gate = new Promise(r => { release = r; });
    m.g.beforeModify = () => gate;
    const first = m.sorter.sort();
    await until(() => m.g.count('modifyThread') >= 1);
    const second = await m.sorter.sort();
    const third = await m.sorter.undo();
    const msgText = 'Blobby is already working. Try again in a moment.';
    check(second.error === msgText, 'REQ-097 second sort while running is rejected');
    check(third.error === msgText, 'REQ-098 undo while a sort is running is rejected');
    release();
    const r = await first;
    check(r.moved === 4, 'REQ-097 the first run finishes normally');
  });

  // ------------------------------------------------------------ undo
  await t('undo takes runs newest first, appends only', async () => {
    const m = mk();
    m.g.add('as-1', [msg('Old <o@o.com>', 'Moved by Apps Script', [m.g.labelId('ai-junk-reviewed')])]);
    const a = await m.sorter.sort();
    m.clock.t += 60000;
    m.g.add('t-junk2', [msg('Shop <deals@randomshop.com>', 'Sale 2')], true);
    m.g.add('t-subs2', [msg('Medium <a@medium.com>', 'Digest 2')]);
    const b = await m.sorter.sort();
    check(a.runId !== b.runId && b.moved === 2, 'REQ-098 two distinct runs');
    const before = fs.readFileSync(m.file);
    m.g.calls.length = 0;
    // new sorter and client in the same session: labels not yet learned
    const m2 = mk({ gmail: m.g, file: m.file });
    m.g.forget();
    const u = await m2.sorter.undo();
    check(u.mode === 'undo' && u.runId === b.runId && u.restored === 2, 'REQ-098 undo restores the latest run: ' + JSON.stringify(u));
    check(!u.note, 'REQ-098 no note on a clean undo');
    const mods = m.g.calls.filter(c => c.fn === 'modifyThread');
    eq(mods.map(c => c.id).sort(), ['t-junk2', 't-subs2'], 'REQ-098 only that run\'s threads are touched');
    eq([mods[0].add, mods[0].remove.length], [['INBOX'], 1], 'REQ-098 undo adds INBOX and removes one ai label');
    check(mods.every(c => c.remove[0] === m.g.labelId(c.id === 't-junk2' ? 'ai-junk-reviewed' : 'ai-subscriptions')), 'REQ-098 removes the label recorded in the log');
    const li = m.g.calls.findIndex(c => c.fn === 'listLabels'), mi = m.g.calls.findIndex(c => c.fn === 'modifyThread');
    check(li >= 0 && li < mi, 'REQ-096 undo calls listLabels before the first modify');
    const after = fs.readFileSync(m.file);
    check(after.length > before.length && after.slice(0, before.length).equals(before), 'REQ-098 undo only appends to the log');
    const L = lines(m.file), last = L[L.length - 1];
    check(last.t === 'undo' && last.runId === b.runId && last.time, 'REQ-098 undo line recorded with run id and time');
    check(m.g.threads['t-junk2'].messages[0].labelIds.indexOf('INBOX') >= 0, 'REQ-098 thread is back in the Inbox');
    // second undo: previous run
    const u2 = await m2.sorter.undo();
    check(u2.runId === a.runId && u2.restored === 4, 'REQ-098 second undo takes the previous run: ' + JSON.stringify(u2));
    const u3 = await m2.sorter.undo();
    check(u3.mode === 'undo' && u3.restored === 0 && u3.note === 'Nothing to undo.' && !u3.runId, 'REQ-098 nothing left: plain note');
    check(m.g.calls.every(c => c.id !== 'as-1'), 'REQ-098 Apps Script runs (not in the local log) are never touched');
    check(m.g.threads['as-1'].messages[0].labelIds.indexOf('INBOX') < 0, 'REQ-098 Apps Script thread keeps its state');
    const ch = await m2.sorter.changes();
    check(ch.items.every(i => i.undone), 'REQ-099 after both undos every move is marked undone');
  });

  await t('undo with empty log', async () => {
    const m = mk();
    const u = await m.sorter.undo();
    eq(u, { mode: 'undo', restored: 0, note: 'Nothing to undo.' }, 'REQ-098 empty log gives the Code.gs nothing-to-undo reply');
    check(m.g.writes().length === 0 && !fs.existsSync(m.file), 'REQ-098 nothing written');
  });

  await t('undo partial failure appends no undo line', async () => {
    const m = mk();
    const s = await m.sorter.sort();
    check(s.moved === 4, 'setup moved 4');
    const bytes = () => fs.readFileSync(m.file);
    m.g.failModify = (id, ch) => (ch.add[0] === 'INBOX' && id === 't-order') ? gerr('HTTP', 500) : null;
    const before = bytes();
    const u = await m.sorter.undo();
    check(u.restored === 3, 'REQ-098 restored counts successes only: ' + u.restored);
    check(/1 could not be put back/.test(u.note || '') && /Press Undo again to retry/.test(u.note || ''), 'REQ-098 note: "1 could not be put back. Press Undo again to retry." got ' + u.note);
    check(lines(m.file).every(l => l.t === 'move') && bytes().equals(before), 'REQ-098 partial failure appends no undo line');
    check(m.real.latestOpenRun() && m.real.latestOpenRun().runId === s.runId, 'REQ-098 run stays open for retry');
    check(m.g.calls.filter(c => c.fn === 'modifyThread' && c.add[0] === 'INBOX').length === 4, 'REQ-098 the other threads are still processed');
    m.g.failModify = null;
    const u2 = await m.sorter.undo();
    check(u2.runId === s.runId && !u2.note, 'REQ-098 retry finishes the same run');
    check(lines(m.file).filter(l => l.t === 'undo').length === 1, 'REQ-098 undo line appended once the retry succeeds');
  });

  await t('undo thread gone (404)', async () => {
    const m = mk();
    await m.sorter.sort();
    m.g.failModify = (id, ch) => (ch.add[0] === 'INBOX' && id === 't-bulk') ? gerr('HTTP', 404) : null;
    const u = await m.sorter.undo();
    check(u.restored === 3 && !u.note, 'REQ-098 a 404 is skipped, not counted, no failure note: ' + JSON.stringify(u));
    check(lines(m.file).filter(l => l.t === 'undo').length === 1, 'REQ-098 undo line appended when only 404s were skipped');
  });

  await t('undo revoked', async () => {
    const m = mk();
    await m.sorter.sort();
    m.g.failModify = (id, ch) => ch.add[0] === 'INBOX' ? gerr('REVOKED', 401) : null;
    const u = await m.sorter.undo();
    check(u.error === describeError(gerr('REVOKED')) || /Connect Gmail/.test(JSON.stringify(u)), 'REQ-101 undo with revoked sign-in explains how to reconnect');
    check(lines(m.file).every(l => l.t === 'move'), 'REQ-098 failed undo appends no undo line');
  });

  // ------------------------------------------------------------ changes
  await t('changes', async () => {
    const m = mk({ empty: true });
    const rid = (n) => 'run-' + n;
    for (let i = 1; i <= 250; i++) m.real.appendMove({ runId: i <= 100 ? rid('A') : rid('B'), time: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(), id: 't' + i,
      from: 'Shop <a@shop.com>', subject: 'Sale ' + i, label: 'ai-junk-reviewed', rule: '10 Promotions tab' });
    m.real.appendUndo({ runId: rid('A'), time: '2026-02-01T00:00:00.000Z' });
    const r = await m.sorter.changes();
    check(r.mode === 'changes' && r.account === 'me@example.com', 'REQ-099 changes mode and account');
    check(r.items.length === 200, 'REQ-099 latest 200 moves (got ' + r.items.length + ')');
    check(r.items[0].id === 't250' && r.items[199].id === 't51', 'REQ-099 newest first');
    eq(Object.keys(r.items[0]).sort(), ['from', 'id', 'label', 'rule', 'runId', 'subject', 'time', 'undone'], 'REQ-099 item fields as Code.gs');
    check(r.items[0].from === 'Shop' && r.items[0].undone === false && r.items[0].label === 'ai-junk-reviewed' && typeof r.items[0].time === 'string', 'REQ-099 from stripped, label is the name, time is a string');
    check(r.items.find(i => i.id === 't101').undone === false && r.items.find(i => i.id === 't100').undone === true, 'REQ-099 undone moves marked');
    check(m.g.writes().length === 0, 'REQ-099 changes is read only');
    const e = await mk({ empty: true }).sorter.changes();
    eq(e.items, [], 'REQ-099 empty log gives empty items');
  });

  // ------------------------------------------------------------ reply shapes vs Code.gs and panel.js
  await t('reply shapes', async () => {
    const codeGs = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
    const panel = fs.readFileSync(path.join(__dirname, '..', 'desktop-app', 'panel.js'), 'utf8');
    const m = mk();
    const st = await m.sorter.status();
    const pv = await m.sorter.preview();
    const so = await m.sorter.sort();
    const un = await m.sorter.undo();
    const ch = await m.sorter.changes();
    const need = {
      status: [st, ['mode', 'inbox', 'labels']],
      preview: [pv, ['mode', 'account', 'scanned', 'counts', 'samples', 'items', 'wouldMove']],
      sort: [so, ['mode', 'account', 'scanned', 'counts', 'samples', 'items', 'wouldMove', 'runId', 'moved']],
      undo: [un, ['mode', 'runId', 'restored']],
      changes: [ch, ['mode', 'account', 'items']]
    };
    Object.keys(need).forEach(k => {
      const [rep, keys] = need[k];
      keys.forEach(f => {
        check(f in rep, 'REQ-094 ' + k + ' reply has field ' + f);
        check(codeGs.indexOf(f) >= 0, 'REQ-094 Code.gs also uses field ' + f);
      });
      check(rep.mode === k, 'REQ-094 ' + k + ' reply mode');
      check(!('scriptVersion' in rep) && !('error' in rep), 'REQ-094 ' + k + ' reply has no scriptVersion and no error');
    });
    ['items', 'scanned', 'account', 'moved', 'label', 'from', 'subject', 'rule'].forEach(f => check(panel.indexOf(f) >= 0, 'REQ-094 panel.js reads ' + f));
    check(pv.counts && ['junk', 'subs', 'orders', 'review', 'keep'].every(k => typeof pv.counts[k] === 'number'), 'REQ-094 counts has the five numbers');
    check(typeof so.moved === 'number' && typeof un.restored === 'number', 'REQ-094 moved and restored are numbers');
    check(JSON.stringify([st, pv, so, un, ch]).indexOf('Bearer') < 0, 'REQ-060 no token text in any reply');
  });

  // ------------------------------------------------------------ errors (REQ-101)
  await t('errors', async () => {
    const cases = [
      ['NOT_CONNECTED', gerr('NOT_CONNECTED'), /not connected/i, /Connect Gmail/],
      ['REVOKED', gerr('REVOKED', 401), /no longer accepts/i, /Connect Gmail again/],
      ['OFFLINE', gerr('OFFLINE'), /could not reach Google/i, /internet/i],
      ['QUOTA', gerr('QUOTA', 429), /too often/i, /try again/i]
    ];
    for (const [code, err, a, b] of cases) {
      for (const act of ['status', 'preview', 'sort', 'undo', 'changes']) {
        const m = mk({ failProfile: err, unread: {} });
        if (act === 'status') m.g.getLabel = async () => { throw err; };
        if (act === 'undo') { m.real.appendMove({ runId: 'run-X', time: '2026-01-01T00:00:00Z', id: 't-junk', from: 'a', subject: 's', label: 'ai-junk-reviewed', rule: 'r' }); m.g.listLabels = async () => { throw err; }; }
        let r;
        try { r = await m.sorter[act](); } catch (e) { r = { threw: String(e) }; }
        check(r && !r.threw, 'REQ-101 ' + code + ' ' + act + ': sorter returns a reply, does not throw');
        check(r && r.error === describeError(err), 'REQ-101 ' + code + ' ' + act + ' gives the plain text with a next step: ' + JSON.stringify(r));
        check(r && a.test(String(r.error)) && b.test(String(r.error)), 'REQ-101 ' + code + ' ' + act + ' text names the problem and the next step');
        check(m.g.count('modifyThread') === 0, 'REQ-101 ' + code + ' ' + act + ' moved nothing');
      }
    }
    const m = mk({ failProfile: new SyntaxError('Unexpected token < in JSON Bearer abc123') });
    const r = await m.sorter.preview();
    check(r.error === describeError(new SyntaxError('x')) && r.error.indexOf('abc123') < 0, 'REQ-101 unknown error becomes the generic text, without the raw message');
  });

  // ------------------------------------------------------------ B-013 owner label choices
  await t('sort with label choices', async () => {
    const g = makeGmail({ empty: true });
    g.add('o-1', [msg('Shop <deals@randomshop.com>', 'Sale one', ['INBOX'])], true);
    g.add('o-2', [msg('Shop <deals@randomshop.com>', 'Sale two', ['INBOX'])], true);
    g.add('o-3', [msg('Shop <deals@randomshop.com>', 'Sale three', ['INBOX'])], true);
    g.add('o-4', [msg('Shop <deals@randomshop.com>', 'Sale four', ['INBOX'])], true);
    const m = mk({ gmail: g });
    const r = await m.sorter.sort({ 'o-1': 'subs', 'o-2': { text: 'Hobby stuff' }, 'o-3': 'keep', 'o-4': { text: 'Inbox' }, 'nope': 'junk' });
    check(!r.error && r.moved === 3, 'B-013 moved 3 (' + JSON.stringify(r) + ')');
    const mods = g.calls.filter(c => c.fn === 'modifyThread');
    check(!mods.some(c => c.id === 'o-3'), 'B-013 "keep" stays in the inbox');
    const hobby = g.labelId('Hobby stuff');
    check(!!hobby && JSON.stringify(mods.find(c => c.id === 'o-2')).indexOf(hobby) > 0, 'B-013 typed label created and applied');
    check(JSON.stringify(mods.find(c => c.id === 'o-1')).indexOf(g.labelId(LABELS.subs)) > 0, 'B-013 standard choice applied');
    check(!g.labelId('Inbox'), 'B-013 reserved Gmail name is ignored, thread gets its own rule label');
    const logged = lines(m.file).filter(x => x.id === 'o-2');
    check(logged.length === 1 && logged[0].label === 'Hobby stuff', 'B-013 move log records the typed label name');
    const it = r.items.find(i => i.id === 'o-2');
    check(it.label === 'Hobby stuff' && it.custom === true, 'B-013 reply item carries the typed label');
    const u = await m.sorter.undo();
    check(u.restored === 3, 'B-013 undo puts all three back (' + JSON.stringify(u) + ')');
  });
  await t('cleanOverrides drops junk', async () => {
    const { cleanOverrides } = require('../desktop-app/sorter.js');
    eq(cleanOverrides({ a: 'bogus', b: { text: '  ' }, c: { text: 'x'.repeat(41) }, d: { text: 'a/b' }, e: { text: 'Spam' }, f: { text: ' Ok  label ' }, g: 'junk' }), { f: { text: 'Ok label' }, g: 'junk' }, 'B-013 cleanOverrides');
    eq(cleanOverrides(null), {}, 'B-013 null'); eq(cleanOverrides([1]), {}, 'B-013 array');
  });

  console.log((fail ? 'FAILED ' + fail + ' of ' : 'passed all ') + count + ' checks');
  process.exit(fail ? 1 : 0);
})();
