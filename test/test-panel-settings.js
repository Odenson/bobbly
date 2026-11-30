// Run: node test/test-panel-settings.js
// Settings tab upgrades (settings-upgrades, T-09, T-10): behaviour of desktop-app/panel.js
// showSettings in a vm with a small hand-made fake DOM and a stubbed window.blobby.
// REQ-075, REQ-076, REQ-077, REQ-078, REQ-079, REQ-080 (text kept), REQ-081 (button disabled), REQ-083.
// Add to both workflows (test.yml and publish-ui.yml): node test/test-panel-settings.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'desktop-app', 'panel.js'), 'utf8');

let fail = 0;
const tests = [];
function t(name, fn) { tests.push([name, fn]); }
function ok(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); }

// ---- fake DOM ----
function mk(tag) {
  const e = {
    nodeType: 1, tag, attrs: {}, children: [], listeners: {}, className: '', checked: false, _disabled: false,
    setAttribute(k, v) { e.attrs[k] = String(v); },
    getAttribute(k) { return k in e.attrs ? e.attrs[k] : null; },
    removeAttribute(k) { delete e.attrs[k]; },
    append(...kids) { kids.forEach((k) => e.children.push(k)); },
    replaceChildren(...kids) { e.children = kids; },
    addEventListener(type, fn) { (e.listeners[type] = e.listeners[type] || []).push(fn); },
    get type() { return e.attrs.type; }, set type(v) { e.attrs.type = String(v); },
    get value() { return e.attrs.value || ''; }, set value(v) { e.attrs.value = String(v); },
    get disabled() { return e._disabled || 'disabled' in e.attrs; },
    set disabled(v) { e._disabled = !!v; if (!v) delete e.attrs.disabled; },
    get textContent() { return e.children.map((c) => (c.nodeType === 3 ? c.data : c.textContent)).join(''); },
    set textContent(v) { e.children = [{ nodeType: 3, data: String(v) }]; },
  };
  return e;
}
const walk = (n, out = []) => { out.push(n); (n.children || []).forEach((c) => c.nodeType === 1 && walk(c, out)); return out; };

function setup(api) {
  const sheet = mk('div');
  let viewCb = null;
  const saved = [];
  const blobby = Object.assign({
    onView: (cb) => { viewCb = cb; }, closePanel() {}, cmd() {}, setCfg: (c) => saved.push(c),
  }, api || {});
  const document = {
    getElementById: (id) => (id === 'sheet' ? sheet : mk('div')),
    createElement: mk,
    createTextNode: (d) => ({ nodeType: 3, data: String(d) }),
  };
  const ctx = { document, console, setTimeout, clearTimeout, window: null };
  ctx.window = ctx; ctx.blobby = blobby; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'panel.js' });
  const open = (v) => viewCb(Object.assign({ type: 'settings', cfg: { url: 'https://u', token: 'sekret' } }, v || {}));
  const all = () => walk(sheet);
  const text = () => sheet.textContent;
  const tok = () => all().find((e) => e.attrs.id === 'tok');
  const url = () => all().find((e) => e.attrs.id === 'url');
  const show = () => all().find((e) => e.tag === 'input' && e.attrs.type === 'checkbox');
  const btn = (re) => all().find((e) => e.tag === 'button' && re.test(e.textContent));
  const checkBtn = () => btn(/new look/i);
  const click = (b) => b.onclick && b.onclick({ target: b });
  const tick = () => new Promise((r) => setImmediate(r));
  const toggle = (box, on) => { box.checked = on; if (box.onchange) box.onchange({ target: box }); (box.listeners.change || []).forEach((f) => f({ target: box })); };
  return { sheet, open, all, text, tok, url, show, btn, checkBtn, click, tick, toggle, saved };
}
const full = (over) => Object.assign({
  getVersions: async () => ({ app: '1.2.0', ui: 'abc1234', source: 'cache' }),
  checkUiNow: async () => ({ status: 'latest' }),
}, over || {});

// ---- REQ-075 / REQ-076: Show checkbox ----
t('REQ-075: Settings has a Show checkbox; secret starts masked', () => {
  const s = setup(full()); s.open();
  ok(s.show(), 'Show checkbox missing');
  ok(/Show/.test(s.text()), 'no "Show" text');
  eq(s.tok().type, 'password'); eq(s.show().checked, false);
});
t('REQ-075: ticking Show makes the secret text; unticking masks it again', () => {
  const s = setup(full()); s.open();
  s.toggle(s.show(), true); eq(s.tok().type, 'text');
  s.toggle(s.show(), false); eq(s.tok().type, 'password');
});
t('REQ-075: Show keeps the secret value', () => {
  const s = setup(full()); s.open(); s.toggle(s.show(), true); eq(s.tok().value, 'sekret');
});
t('REQ-076: reopening Settings after Show gives a masked, unticked box', () => {
  const s = setup(full()); s.open(); s.toggle(s.show(), true); eq(s.tok().type, 'text');
  s.open(); eq(s.tok().type, 'password'); eq(s.show().checked, false);
});
t('REQ-075: Show works even when getVersions and checkUiNow are missing', () => {
  const s = setup(); s.open(); ok(s.show(), 'Show missing'); s.toggle(s.show(), true); eq(s.tok().type, 'text');
});

// ---- REQ-077: version lines ----
t('REQ-077: shows Blobby app version and downloaded look code', async () => {
  const s = setup(full()); s.open(); await s.tick();
  ok(s.text().includes('Blobby 1.2.0'), 'app line missing: ' + s.text());
  ok(s.text().includes('Look abc1234 (downloaded)'), 'look line missing: ' + s.text());
});
t('REQ-077: built-in look shows "Look (built in)" with no code', async () => {
  const s = setup(full({ getVersions: async () => ({ app: '1.2.0', ui: null, source: 'builtin' }) })); s.open(); await s.tick();
  ok(s.text().includes('Look (built in)'), 'built-in line missing: ' + s.text());
  ok(!/Look [0-9a-f]{7}/.test(s.text()), 'code shown for built-in');
});
t('REQ-077: source builtin hides any code even if ui is set', async () => {
  const s = setup(full({ getVersions: async () => ({ app: '1.2.0', ui: 'abc1234', source: 'builtin' }) })); s.open(); await s.tick();
  ok(s.text().includes('Look (built in)'), 'built-in line missing');
  ok(!s.text().includes('abc1234'), 'code shown for built-in');
});
t('REQ-077/083: if getVersions throws, version lines are hidden and Settings still shows', async () => {
  const s = setup(full({ getVersions: async () => { throw new Error('boom'); } })); s.open(); await s.tick();
  ok(s.tok(), 'settings not rendered');
  ok(!/Blobby 1\.2\.0/.test(s.text()) && !/Look \(|Look [0-9a-f]/.test(s.text()), 'version lines still shown');
});

// ---- REQ-078 / 079 / 081: check button ----
t('REQ-078: Settings has a "Check for a new look now" button with a status line', () => {
  const s = setup(full()); s.open();
  ok(s.btn(/Check for a new look now/), 'button missing');
});
t('REQ-078/081: click calls checkUiNow once, shows Checking... and disables the button', async () => {
  let calls = 0, done;
  const s = setup(full({ checkUiNow: () => { calls++; return new Promise((r) => { done = r; }); } })); s.open();
  const b = s.checkBtn(); s.click(b); await s.tick();
  eq(calls, 1); ok(b.disabled, 'button not disabled while running');
  ok(s.text().includes('Checking...'), 'no Checking... text');
  s.click(b); await s.tick(); eq(calls, 1, 'second click started another check');
  done({ status: 'latest' }); await s.tick();
});
const outcomes = [
  ['latest', "You're on the latest look"],
  ['ready', 'New look ready. It switches when you close this sheet'],
  ['needs-app-update', 'I need an app update first'],
];
for (const [status, msg] of outcomes) {
  t('REQ-079: status ' + status + ' shows "' + msg + '" and re-enables the button', async () => {
    const s = setup(full({ checkUiNow: async () => ({ status }) })); s.open();
    s.click(s.checkBtn()); await s.tick();
    ok(s.text().includes(msg), 'message missing: ' + s.text());
    ok(!s.text().includes('Checking...'), 'still says Checking...');
    ok(!s.checkBtn().disabled, 'button still disabled');
  });
}
t('REQ-079: status failed shows a plain failure message and re-enables the button', async () => {
  const s = setup(full({ checkUiNow: async () => ({ status: 'failed' }) })); s.open();
  s.click(s.checkBtn()); await s.tick();
  ok(s.text().includes("I couldn't check for a new look. Check your internet and try again."), 'failure text missing: ' + s.text());
  ok(!s.checkBtn().disabled, 'button still disabled');
});
t('REQ-079: a thrown error shows the failure message and re-enables the button', async () => {
  const s = setup(full({ checkUiNow: async () => { throw new Error('ipc'); } })); s.open();
  s.click(s.checkBtn()); await s.tick();
  ok(s.text().includes("I couldn't check for a new look"), 'failure text missing: ' + s.text());
  ok(!s.checkBtn().disabled, 'button still disabled');
});
t('REQ-079/081: status busy shows "A check is already running. Try again soon." and re-enables the button', async () => {
  const s = setup(full({ checkUiNow: async () => ({ status: 'busy' }) })); s.open();
  s.click(s.checkBtn()); await s.tick();
  ok(s.text().includes('A check is already running. Try again soon.'), 'busy text missing: ' + s.text());
  ok(!s.text().includes('Checking...'), 'stuck on Checking...');
  ok(!s.checkBtn().disabled, 'button stuck disabled');
});
t('REQ-079: a new result replaces the old status text', async () => {
  let n = 0;
  const s = setup(full({ checkUiNow: async () => ({ status: n++ ? 'ready' : 'latest' }) })); s.open();
  s.click(s.checkBtn()); await s.tick(); s.click(s.checkBtn()); await s.tick();
  ok(s.text().includes('New look ready'), 'second result missing');
  ok(!s.text().includes("You're on the latest look"), 'old result still shown');
});

// ---- REQ-080: typed text survives a check ----
t('REQ-080: typed link and secret stay in the boxes during and after a check', async () => {
  const s = setup(full({ checkUiNow: async () => ({ status: 'ready' }) })); s.open();
  const u = s.url(), k = s.tok(); u.value = 'https://typed'; k.value = 'typed-secret';
  s.click(s.checkBtn()); await s.tick();
  ok(s.url() === u && s.tok() === k, 'Settings was re-rendered');
  eq(s.url().value, 'https://typed'); eq(s.tok().value, 'typed-secret');
});

// ---- REQ-083: feature detection ----
t('REQ-083: no getVersions -> no version lines; button still there', async () => {
  const a = full(); delete a.getVersions;
  const s = setup(a); s.open(); await s.tick();
  ok(!/Blobby \d|Look \(|Look [0-9a-f]{7}/.test(s.text()), 'version lines shown: ' + s.text());
  ok(s.checkBtn(), 'check button should still show');
});
t('REQ-083: no checkUiNow -> no check button or status; version lines still there', async () => {
  const a = full(); delete a.checkUiNow;
  const s = setup(a); s.open(); await s.tick();
  ok(!s.checkBtn(), 'check button shown without checkUiNow');
  ok(!/Check for a new look/.test(s.text()), 'button text shown');
  ok(s.text().includes('Blobby 1.2.0'), 'version lines should still show');
});
t('REQ-083: neither function -> plain Settings that still saves link and secret', async () => {
  const s = setup(); s.open(); await s.tick();
  ok(!/Check for a new look|Blobby \d|Look \(/.test(s.text()), 'extras shown: ' + s.text());
  s.url().value = 'https://x'; s.tok().value = 'y';
  s.click(s.btn(/^Save$/)); eq(s.saved, [{ url: 'https://x', token: 'y' }]);
});
t('REQ-083: Save still works with both functions present', async () => {
  const s = setup(full()); s.open(); await s.tick();
  s.click(s.btn(/^Save$/)); eq(s.saved, [{ url: 'https://u', token: 'sekret' }]);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message); }
  }
  console.log(fail ? fail + ' of ' + tests.length + ' failed' : 'all ' + tests.length + ' passed');
  process.exit(fail ? 1 : 0);
})();
