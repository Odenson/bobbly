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

t('REQ-062 SCRIPT_VERSION is a positive integer (value 1)', () => {
  const ctx = load();
  const v = vm.runInContext('typeof SCRIPT_VERSION === "undefined" ? undefined : SCRIPT_VERSION', ctx);
  if (v !== 1) throw new Error('SCRIPT_VERSION is ' + v + ', expected 1');
});
t('REQ-062 source has bump comment near SCRIPT_VERSION', () => {
  if (!/bump[^\n]*behaviou?r/i.test(code)) throw new Error('no "bump when behaviour changes" comment');
});
for (const a of ['status', 'preview', 'sort', 'undo', 'changes']) {
  t('REQ-062 ' + a + ' reply has scriptVersion', () => {
    const ctx = load(), r = reply(ctx, { token: 'good-secret', action: a });
    if (r.scriptVersion !== 1) throw new Error('scriptVersion=' + r.scriptVersion);
  });
}
t('REQ-062 error reply after valid secret has scriptVersion', () => {
  const ctx = load(); ctx.status_ = () => { throw new Error('boom'); };
  const r = reply(ctx, { token: 'good-secret', action: 'status' });
  if (!r.error) throw new Error('expected error reply');
  if (r.scriptVersion !== 1) throw new Error('scriptVersion=' + r.scriptVersion);
});
t('REQ-062 wrong-token reply has scriptVersion (spec choice)', () => {
  const ctx = load(), r = reply(ctx, { token: 'bad', action: 'status' });
  if (!r.error) throw new Error('expected error reply');
  if (r.scriptVersion !== 1) throw new Error('scriptVersion=' + r.scriptVersion);
});
t('REQ-062 reply keeps its own fields', () => {
  const ctx = load(); ctx.status_ = () => ({ ok: true, n: 7 });
  const r = reply(ctx, { token: 'good-secret' });
  if (r.n !== 7 || r.ok !== true) throw new Error('fields lost');
});
process.exit(fail ? 1 : 0);
