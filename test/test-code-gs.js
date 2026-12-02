// Run: node test/test-code-gs.js   (loads Code.gs with stubbed Google globals)
// REQ-062: every doGet reply carries scriptVersion.
const fs = require('fs'), vm = require('vm'), path = require('path');
const code = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
let fail = 0;
function t(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + ' -> ' + e.message); }
}
function load() {
  const ctx = {
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: s => ({ s, setMimeType() { return this; }, getContent() { return this.s; } })
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  ctx.CONFIG.SECRET = 'good-secret';
  ctx.status_ = () => ({ ok: true });
  ctx.preview_ = () => ({ ok: true });
  ctx.sort_ = () => ({ ok: true });
  ctx.undo_ = () => ({ ok: true });
  ctx.changes_ = () => ({ ok: true });
  return ctx;
}
const reply = (ctx, p) => JSON.parse(ctx.doGet({ parameter: p }).getContent());

t('REQ-062 SCRIPT_VERSION is a positive integer (value 2)', () => {
  const ctx = load();
  const v = vm.runInContext('typeof SCRIPT_VERSION === "undefined" ? undefined : SCRIPT_VERSION', ctx);
  if (v !== 2) throw new Error('SCRIPT_VERSION is ' + v + ', expected 2');
});
t('REQ-062 source has bump comment near SCRIPT_VERSION', () => {
  if (!/bump[^\n]*behaviou?r/i.test(code)) throw new Error('no "bump when behaviour changes" comment');
});
for (const a of ['status', 'preview', 'sort', 'undo', 'changes']) {
  t('REQ-062 ' + a + ' reply has scriptVersion', () => {
    const ctx = load(), r = reply(ctx, { token: 'good-secret', action: a });
    if (r.scriptVersion !== 2) throw new Error('scriptVersion=' + r.scriptVersion);
  });
}
t('REQ-062 error reply after valid secret has scriptVersion', () => {
  const ctx = load(); ctx.status_ = () => { throw new Error('boom'); };
  const r = reply(ctx, { token: 'good-secret', action: 'status' });
  if (!r.error) throw new Error('expected error reply');
  if (r.scriptVersion !== 2) throw new Error('scriptVersion=' + r.scriptVersion);
});
t('REQ-062 wrong-token reply has scriptVersion (spec choice)', () => {
  const ctx = load(), r = reply(ctx, { token: 'bad', action: 'status' });
  if (!r.error) throw new Error('expected error reply');
  if (r.scriptVersion !== 2) throw new Error('scriptVersion=' + r.scriptVersion);
});
t('REQ-062 reply keeps its own fields', () => {
  const ctx = load(); ctx.status_ = () => ({ ok: true, n: 7 });
  const r = reply(ctx, { token: 'good-secret' });
  if (r.n !== 7 || r.ok !== true) throw new Error('fields lost');
});
// REQ-005 / REQ-084: three different token messages, no action runs, scriptVersion kept.
const PLACEHOLDER = 'CHANGE-ME-to-a-long-random-phrase';
function loadSpy(secret) {
  const ctx = load(), ran = [];
  for (const a of ['status', 'preview', 'sort', 'undo', 'changes']) ctx[a + '_'] = () => { ran.push(a); return { ok: true }; };
  ctx.CONFIG.SECRET = secret;
  return { ctx, ran };
}
function msgs() {
  const a = loadSpy(PLACEHOLDER), b = loadSpy('good-secret'), c = loadSpy('good-secret');
  return {
    a: reply(a.ctx, { token: 'anything', action: 'sort' }), aRan: a.ran,
    a2: reply(loadSpy(PLACEHOLDER).ctx, { action: 'sort' }),
    b: reply(b.ctx, { action: 'sort' }), bRan: b.ran,
    b2: reply(loadSpy('good-secret').ctx, { token: '', action: 'sort' }),
    c: reply(c.ctx, { token: 'bad', action: 'sort' }), cRan: c.ran
  };
}
t('REQ-084 (a) placeholder secret + token sent -> "not been set yet" message, nothing runs', () => {
  const m = msgs();
  if (!/has not been set yet/.test(m.a.error || '')) throw new Error('got: ' + m.a.error);
  if (!/CONFIG\.SECRET/.test(m.a.error)) throw new Error('should name CONFIG.SECRET');
  if (m.aRan.length) throw new Error('action ran: ' + m.aRan);
});
t('REQ-084 (a) placeholder secret + the placeholder itself as token still refused', () => {
  const { ctx, ran } = loadSpy(PLACEHOLDER);
  const r = reply(ctx, { token: PLACEHOLDER, action: 'sort' });
  if (!/has not been set yet/.test(r.error || '')) throw new Error('got: ' + r.error);
  if (ran.length) throw new Error('action ran');
});
t('REQ-084 (a) placeholder secret + no token -> still message (a)', () => {
  const m = msgs();
  if (!/has not been set yet/.test(m.a2.error || '')) throw new Error('got: ' + m.a2.error);
});
t('REQ-084 (b) no token -> "sent no secret" message, nothing runs', () => {
  const m = msgs();
  if (!/sent no secret/.test(m.b.error || '')) throw new Error('got: ' + m.b.error);
  if (m.bRan.length) throw new Error('action ran');
});
t('REQ-084 (b) empty token counts as no token', () => {
  const m = msgs();
  if (!/sent no secret/.test(m.b2.error || '')) throw new Error('got: ' + m.b2.error);
});
t('REQ-084 (c) wrong token -> "does not match" message, nothing runs', () => {
  const m = msgs();
  if (!/does not match/.test(m.c.error || '')) throw new Error('got: ' + m.c.error);
  if (m.cRan.length) throw new Error('action ran');
});
t('REQ-084 the three messages differ', () => {
  const m = msgs();
  if (new Set([m.a.error, m.b.error, m.c.error]).size !== 3) throw new Error('not 3 distinct: ' + [m.a.error, m.b.error, m.c.error].join(' | '));
});
t('REQ-084 old single message is gone', () => {
  const m = msgs();
  for (const e of [m.a.error, m.b.error, m.c.error])
    if (/Wrong or missing token/.test(e || '')) throw new Error('old message still used');
});
t('REQ-084 each error reply has scriptVersion 2', () => {
  const m = msgs();
  for (const k of ['a', 'a2', 'b', 'b2', 'c'])
    if (m[k].scriptVersion !== 2) throw new Error(k + ' scriptVersion=' + m[k].scriptVersion);
});
t('REQ-005 error replies never contain the real secret', () => {
  const real = 'good-secret-xyz-123';
  for (const p of [{ action: 'sort' }, { token: '', action: 'sort' }, { token: 'bad', action: 'sort' }]) {
    const { ctx } = loadSpy(real);
    const s = ctx.doGet({ parameter: p }).getContent();
    if (s.indexOf(real) !== -1) throw new Error('secret leaked in reply');
  }
});
t('REQ-005 correct secret still works and runs the action', () => {
  const { ctx, ran } = loadSpy('good-secret');
  const r = reply(ctx, { token: 'good-secret', action: 'sort' });
  if (r.error || r.ok !== true) throw new Error('rejected: ' + JSON.stringify(r));
  if (ran.join() !== 'sort') throw new Error('ran: ' + ran);
});
t('REQ-084 / REQ-106 SCRIPT_VERSION is the integer 2 (raised by REQ-106)', () => {
  const v = vm.runInContext('SCRIPT_VERSION', load());
  if (v !== 2) throw new Error('SCRIPT_VERSION is ' + v);
});

// ---- REQ-106: unread flag on items (scan_ / summarise_) ----
function mkMsg(from, subject) {
  return { getFrom: () => from, getSubject: () => subject, getHeader: () => '', isDraft: () => false };
}
function mkThread(id, unread, withMethod) {
  const t = { getId: () => id, hasStarredMessages: () => false };
  if (withMethod !== false) t.isUnread = () => unread;
  return t;
}
function loadScan(threads) {
  const ctx = load();
  ctx.me_ = () => 'me@example.com';
  ctx.repliedToSet_ = () => ({});
  ctx.GmailApp = {
    search: (q) => (/category:promotions/.test(q) ? [] : threads),
    getMessagesForThreads: (ts) => ts.map(t => [mkMsg('Bob <bob@x.org>', 'Lunch ' + t.getId())])
  };
  return ctx;
}
t('REQ-106 scan_ row: unread thread gives unread true, read thread gives false', () => {
  const ctx = loadScan([mkThread('a', true), mkThread('b', false)]);
  const rows = ctx.scan_(100);
  if (rows.length !== 2) throw new Error('rows=' + rows.length);
  if (rows[0].unread !== true) throw new Error('a unread=' + rows[0].unread);
  if (rows[1].unread !== false) throw new Error('b unread=' + rows[1].unread);
});
t('REQ-106 preview items carry a boolean unread (true and false)', () => {
  const ctx = loadScan([mkThread('a', true), mkThread('b', false)]);
  const r = ctx.summarise_(ctx.scan_(100), 'preview');
  if (r.items[0].unread !== true || r.items[1].unread !== false) throw new Error(JSON.stringify(r.items));
  r.items.forEach(i => { if (typeof i.unread !== 'boolean') throw new Error('not boolean'); });
});
t('REQ-106 summarise_: row with no unread gives false (older data)', () => {
  const ctx = load(); ctx.me_ = () => 'me@example.com';
  const r = ctx.summarise_([{ id: 'x', from: 'A <a@b.c>', subject: 's', action: 'keep', rule: 'r' }], 'preview');
  if (r.items[0].unread !== false) throw new Error('unread=' + r.items[0].unread);
});
t('REQ-106 summarise_: unread keep item is true too', () => {
  const ctx = load(); ctx.me_ = () => 'me@example.com';
  const r = ctx.summarise_([{ id: 'x', from: 'A', subject: 's', action: 'keep', rule: 'r', unread: true }], 'preview');
  if (r.items[0].unread !== true) throw new Error('unread=' + r.items[0].unread);
});
t('REQ-106 unread does not change counts, wouldMove or samples', () => {
  const ctx = load(); ctx.me_ = () => 'me@example.com';
  const mkRows = (u) => [
    { id: '1', from: 'A <a@b.c>', subject: 's1', action: 'junk', rule: 'r1', unread: u },
    { id: '2', from: 'B', subject: 's2', action: 'keep', rule: 'r2', unread: u },
    { id: '3', from: 'C', subject: 's3', action: 'subs', rule: 'r3', unread: u }];
  const a = ctx.summarise_(mkRows(true), 'preview'), b = ctx.summarise_(mkRows(false), 'preview');
  if (JSON.stringify(a.counts) !== JSON.stringify({ junk: 1, subs: 1, orders: 0, review: 0, keep: 1 })) throw new Error('counts ' + JSON.stringify(a.counts));
  if (a.wouldMove !== 2 || b.wouldMove !== 2) throw new Error('wouldMove');
  if (JSON.stringify(a.counts) !== JSON.stringify(b.counts) || JSON.stringify(a.samples) !== JSON.stringify(b.samples)) throw new Error('differs by unread');
  if ('unread' in a.samples.junk[0]) throw new Error('samples must not carry unread');
});
process.exit(fail ? 1 : 0);
