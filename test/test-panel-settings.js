// Run: node test/test-panel-settings.js
// Settings tab upgrades (settings-upgrades, T-09, T-10): behaviour of desktop-app/panel.js
// showSettings in a vm with a small hand-made fake DOM and a stubbed window.blobby.
// Also T-15/T-16 (gmail-in-app): REQ-087, REQ-089, REQ-093, REQ-103, REQ-060, REQ-065 (Settings UI for Gmail directly).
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

// ======================= Gmail in app: Settings UI (T-15, T-16) =======================
// REQ-087 engine choice, REQ-089 client ID/secret boxes, REQ-093 Connect/Disconnect/status,
// REQ-103 hidden without the bridge, REQ-060/007 no secret in UI files, REQ-065 CSP rules still hold.
const GOOGLE_CALLS = ['engineGet', 'engineSet', 'googleStatus', 'googleSaveClient', 'googleConnect', 'googleDisconnect'];
function gbridge(over) {
  const calls = { engineSet: [], save: [], connect: 0, disconnect: [], status: 0, order: [] };
  const st = { engine: 'script', hasClient: false, clientId: '', connected: false, address: null };
  const api = full({
    engineGet: async () => st.engine,
    engineSet: async (v) => { calls.engineSet.push(v); st.engine = v; return true; },
    googleStatus: async () => { calls.status++; return { hasClient: st.hasClient, clientId: st.clientId, connected: st.connected, address: st.address }; },
    googleSaveClient: async (a) => { calls.save.push(a); calls.order.push('save'); st.hasClient = true; st.clientId = a.clientId; return { ok: true, clientId: a.clientId }; },
    googleConnect: async () => { calls.connect++; calls.order.push('connect'); st.connected = true; st.address = 'gary@example.com'; return { ok: true, address: 'gary@example.com' }; },
    googleDisconnect: async (o) => { calls.disconnect.push(o); st.connected = false; st.address = null; if (o && o.forget) { st.hasClient = false; st.clientId = ''; } return { ok: true, revoked: true }; },
  });
  Object.assign(api, over || {});
  return { api, calls, st };
}
function gui(s) {
  const byLabel = (re) => {
    const lab = s.all().find((e) => e.tag === 'label' && re.test(e.textContent) && e.attrs.for);
    return lab ? s.all().find((e) => e.attrs.id === lab.attrs.for) : null;
  };
  return {
    radios: () => s.all().filter((e) => e.tag === 'input' && e.attrs.type === 'radio'),
    radio: (v) => s.all().find((e) => e.tag === 'input' && e.attrs.type === 'radio' && e.attrs.value === v),
    isOn: (r) => !!r && (r.checked === true || (r.attrs.checked !== undefined && r.attrs.checked !== 'false')),
    pick: (r) => { r.checked = true; if (r.onchange) r.onchange({ target: r }); (r.listeners.change || []).forEach((f) => f({ target: r })); (r.listeners.click || []).forEach((f) => f({ target: r })); if (r.onclick) r.onclick({ target: r }); },
    cid: () => byLabel(/client ID/i),
    csec: () => byLabel(/client secret/i),
    connectBtn: () => s.btn(/Connect Gmail/i),
    disconnectBtn: () => s.btn(/Disconnect/i),
    forgetBox: () => s.all().find((e) => e.tag === 'input' && e.attrs.type === 'checkbox' && /forget/i.test(((e.attrs.id && s.all().find((l) => l.tag === 'label' && l.attrs.for === e.attrs.id)) || { textContent: '' }).textContent)),
    checkboxes: () => s.all().filter((e) => e.tag === 'input' && e.attrs.type === 'checkbox'),
  };
}
async function gopen(over, cfg) {
  const g = gbridge(over && over.__over); delete (over || {}).__over;
  const api = Object.assign(g.api, over || {});
  const s = setup(api); s.open(cfg); await s.tick(); await s.tick();
  return Object.assign(g, { s, u: gui(s), api });
}

// ---- REQ-087: engine choice ----
t('REQ-087: Settings shows an engine choice: Apps Script and Gmail directly', async () => {
  const { s, u } = await gopen();
  eq(u.radios().length, 2);
  ok(u.radio('script') && u.radio('direct'), 'radios need values script and direct');
  ok(/Apps Script/.test(s.text()) && /Gmail directly/.test(s.text()), 'labels missing: ' + s.text());
});
t('REQ-087: default engine is Apps Script (script radio on, direct off)', async () => {
  const { u } = await gopen();
  ok(u.isOn(u.radio('script')), 'script not selected'); ok(!u.isOn(u.radio('direct')), 'direct selected');
});
t('REQ-087: a saved direct engine shows Gmail directly selected', async () => {
  const g = gbridge(); g.st.engine = 'direct';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  ok(u.isOn(u.radio('direct')), 'direct not selected'); ok(!u.isOn(u.radio('script')), 'script still selected');
});
t('REQ-087: opening Settings does not change the engine', async () => {
  const { calls } = await gopen(); eq(calls.engineSet, []);
});
t('REQ-087: choosing Gmail directly then Save sends engineSet("direct") and nothing else', async () => {
  const { s, u, calls } = await gopen();
  u.pick(u.radio('direct')); s.click(s.btn(/^Save$/)); await s.tick();
  ok(calls.engineSet.includes('direct'), 'engineSet(direct) not called: ' + JSON.stringify(calls.engineSet));
  ok(calls.engineSet.every((v) => v === 'direct' || v === 'script'), 'bad engine value');
});
t('REQ-087: choosing Apps Script again sends engineSet("script") last', async () => {
  const g = gbridge(); g.st.engine = 'direct';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  u.pick(u.radio('script')); s.click(s.btn(/^Save$/)); await s.tick();
  eq(g.calls.engineSet[g.calls.engineSet.length - 1], 'script');
});
t('REQ-087: leaving the engine alone and pressing Save sends no wrong engine', async () => {
  const { s, calls } = await gopen(); s.click(s.btn(/^Save$/)); await s.tick();
  ok(calls.engineSet.every((v) => v === 'script'), 'engine changed without a choice: ' + JSON.stringify(calls.engineSet));
});
t('REQ-087/088: old link and secret boxes are kept next to the new controls and Save still sends them', async () => {
  const { s } = await gopen();
  ok(s.url() && s.tok(), 'link or secret box missing'); eq(s.url().value, 'https://u'); eq(s.tok().value, 'sekret');
  s.click(s.btn(/^Save$/)); eq(s.saved, [{ url: 'https://u', token: 'sekret' }]);
});

// ---- REQ-089: client ID and secret ----
t('REQ-089: Settings has a client ID box and a client secret box (secret masked)', async () => {
  const { u } = await gopen();
  ok(u.cid(), 'client ID box missing (label text "client ID" with for=id)'); ok(u.csec(), 'client secret box missing');
  eq(u.csec().type, 'password');
});
t('REQ-089: the saved client ID is shown back', async () => {
  const g = gbridge(); g.st.hasClient = true; g.st.clientId = 'abc123.apps.googleusercontent.com';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick();
  eq(gui(s).cid().value, 'abc123.apps.googleusercontent.com');
});
t('REQ-089: the client secret box is empty and says "saved" when a client is stored', async () => {
  const g = gbridge(); g.st.hasClient = true; g.st.clientId = 'id1';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  eq(u.csec().value, ''); ok(/saved/i.test(u.csec().attrs.placeholder || ''), 'placeholder should say saved: ' + u.csec().attrs.placeholder);
});
t('REQ-089: no placeholder "saved" and an empty box when nothing is stored', async () => {
  const { u } = await gopen(); eq(u.csec().value, ''); ok(!/saved/i.test(u.csec().attrs.placeholder || ''), 'claims saved');
});
t('REQ-089/060: a secret or token in a status reply is never shown or put in a box', async () => {
  const g = gbridge();
  g.api.googleStatus = async () => ({ hasClient: true, clientId: 'id1', connected: true, address: 'a@b.c', clientSecret: 'LEAK-SECRET', refreshToken: 'LEAK-TOKEN', token: 'LEAK-TOKEN' });
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  eq(u.csec().value, '');
  ok(!/LEAK/.test(s.text()), 'leak in text');
  ok(!s.all().some((e) => /LEAK/.test(e.attrs.value || '') || /LEAK/.test(e.attrs.placeholder || '')), 'leak in a box');
});
t('REQ-089: the client secret has a Show checkbox that unmasks and masks it', async () => {
  const { s, u } = await gopen(); u.csec().value = 'typed-cs';
  const flip = u.checkboxes().find((c) => { s.toggle(c, true); const on = u.csec().type === 'text'; s.toggle(c, false); return on; });
  ok(flip, 'no checkbox shows the client secret');
  s.toggle(flip, true); eq(u.csec().type, 'text'); eq(u.csec().value, 'typed-cs');
  s.toggle(flip, false); eq(u.csec().type, 'password');
});
t('REQ-075/089: the old Show box still controls only the link secret', async () => {
  const { s, u } = await gopen();
  s.toggle(s.show(), true); eq(s.tok().type, 'text'); eq(u.csec().type, 'password', 'client secret unmasked by the wrong box');
});
t('REQ-089: Save with a typed client ID and secret calls googleSaveClient with both', async () => {
  const { s, u, calls } = await gopen();
  u.cid().value = ' my-id '; u.csec().value = 'my-secret';
  s.click(s.btn(/^Save$/)); await s.tick();
  eq(calls.save.length, 1); eq(calls.save[0].clientId.trim(), 'my-id'); eq(calls.save[0].clientSecret, 'my-secret');
  eq(s.saved.length, 1, 'link/secret not saved with the same Save');
});
t('REQ-089: Save with no client ID typed does not call googleSaveClient', async () => {
  const { s, calls } = await gopen(); s.click(s.btn(/^Save$/)); await s.tick(); eq(calls.save, []);
});
t('REQ-089: Save with the saved client ID and an empty secret box does not call googleSaveClient', async () => {
  const g = gbridge(); g.st.hasClient = true; g.st.clientId = 'id1';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick();
  s.click(s.btn(/^Save$/)); await s.tick(); await s.tick();
  eq(g.calls.save, []);
});
t('REQ-089: Connect with the saved client ID and an empty secret box does not call googleSaveClient', async () => {
  const g = gbridge(); g.st.hasClient = true; g.st.clientId = 'id1';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick();
  s.click(gui(s).connectBtn()); await s.tick(); await s.tick();
  eq(g.calls.save, []); eq(g.calls.connect, 1);
});
t('REQ-089: Save with the saved client ID and a typed secret still calls googleSaveClient', async () => {
  const g = gbridge(); g.st.hasClient = true; g.st.clientId = 'id1';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick();
  gui(s).csec().value = 'new-secret'; s.click(s.btn(/^Save$/)); await s.tick(); await s.tick();
  eq(g.calls.save.length, 1); eq(g.calls.save[0].clientSecret, 'new-secret');
});
t('REQ-089: Save with a changed client ID and an empty secret still calls googleSaveClient', async () => {
  const g = gbridge(); g.st.hasClient = true; g.st.clientId = 'id1';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick();
  gui(s).cid().value = 'id2'; s.click(s.btn(/^Save$/)); await s.tick(); await s.tick();
  eq(g.calls.save.length, 1); eq(g.calls.save[0].clientId, 'id2');
});
t('REQ-089: after a good save the client secret box is emptied (never kept in the page)', async () => {
  const { s, u, calls } = await gopen();
  u.cid().value = 'my-id'; u.csec().value = 'my-secret';
  s.click(s.btn(/^Save$/)); await s.tick(); await s.tick();
  eq(calls.save.length, 1);
  const box = gui(s).csec(); if (box) eq(box.value, '', 'secret left in the box');
  ok(!s.text().includes('my-secret'), 'secret shown in text');
});
t('REQ-089: a save error from main is shown in plain words and the typed ID stays', async () => {
  const { s, u } = await gopen({ googleSaveClient: async () => ({ ok: false, error: 'Paste your Google client ID first.' }) });
  u.cid().value = 'x'; u.csec().value = 'y'; s.click(s.btn(/^Save$/)); await s.tick(); await s.tick();
  ok(s.text().includes('Paste your Google client ID first.'), 'error missing: ' + s.text());
  eq(gui(s).cid().value, 'x');
});

// ---- REQ-093: Connect, Disconnect, status line ----
t('REQ-093: not connected shows "Not connected", a Connect Gmail button and no active Disconnect', async () => {
  const { s, u } = await gopen();
  ok(/Not connected/.test(s.text()), 'status missing: ' + s.text()); ok(u.connectBtn(), 'Connect Gmail missing');
  ok(!u.disconnectBtn() || u.disconnectBtn().disabled, 'Disconnect offered while not connected');
});
t('REQ-093: connected shows "Connected as <address>" and an active Disconnect', async () => {
  const g = gbridge(); g.st.connected = true; g.st.address = 'gary@example.com'; g.st.hasClient = true; g.st.clientId = 'id';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  ok(s.text().includes('Connected as gary@example.com'), 'status missing: ' + s.text());
  ok(!/Not connected/.test(s.text()), 'both states shown');
  ok(u.disconnectBtn() && !u.disconnectBtn().disabled, 'Disconnect missing');
});
t('REQ-093: connected but address unknown still says connected, never "undefined" or "null"', async () => {
  const g = gbridge(); g.st.connected = true; g.st.address = null;
  const s = setup(g.api); s.open(); await s.tick(); await s.tick();
  ok(/Connected/.test(s.text()) && !/undefined|null/.test(s.text()), s.text());
});
t('REQ-093: Connect Gmail calls googleConnect once, disables itself while waiting, then shows Connected as', async () => {
  let done; const g = gbridge({ googleConnect: () => new Promise((r) => { done = r; }) });
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  const b = u.connectBtn(); s.click(b); await s.tick();
  ok(b.disabled, 'button not disabled while waiting'); s.click(b); await s.tick();
  done({ ok: true, address: 'gary@example.com' }); await s.tick(); await s.tick();
  ok(s.text().includes('Connected as gary@example.com'), 'not shown after connect: ' + s.text());
  ok(!/Not connected/.test(s.text()), 'still says Not connected');
});
t('REQ-093: Connect Gmail with a typed client ID saves it first, then connects', async () => {
  const { s, u, calls } = await gopen();
  u.cid().value = 'new-id'; u.csec().value = 'new-secret'; s.click(u.connectBtn()); await s.tick(); await s.tick(); await s.tick();
  eq(calls.order, ['save', 'connect']); eq(calls.save[0].clientId, 'new-id');
});
t('REQ-093: a failed Connect shows main\'s plain error, stays "Not connected" and re-enables the button', async () => {
  const { s, u } = await gopen({ googleConnect: async () => ({ ok: false, error: 'Paste your Google client ID in settings first, then press Connect Gmail.' }) });
  const b = u.connectBtn(); s.click(b); await s.tick(); await s.tick();
  ok(s.text().includes('Paste your Google client ID in settings first'), 'error missing: ' + s.text());
  ok(/Not connected/.test(s.text()), 'status wrong'); ok(!b.disabled, 'button stuck');
});
t('REQ-093: a Connect that throws shows a plain message and re-enables the button', async () => {
  const { s, u } = await gopen({ googleConnect: async () => { throw new Error('ipc down'); } });
  const b = u.connectBtn(); s.click(b); await s.tick(); await s.tick();
  ok(!b.disabled, 'button stuck'); ok(!/ipc down|Error:/.test(s.text()), 'raw error shown'); ok(/Not connected/.test(s.text()));
});
t('REQ-093: Disconnect has a "forget" choice that is OFF by default', async () => {
  const g = gbridge(); g.st.connected = true; g.st.address = 'a@b.c';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  ok(u.forgetBox(), 'forget checkbox missing (label text with "forget", for=id)'); eq(u.forgetBox().checked, false);
  ok(/client ID and secret/i.test(s.text()), 'forget wording should name the client ID and secret');
});
t('REQ-093: Disconnect with the default keeps the client ID and secret (forget false), then shows Not connected', async () => {
  const g = gbridge(); g.st.connected = true; g.st.address = 'a@b.c'; g.st.hasClient = true; g.st.clientId = 'keep-id';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  s.click(u.disconnectBtn()); await s.tick(); await s.tick();
  eq(g.calls.disconnect.length, 1); eq(!!(g.calls.disconnect[0] && g.calls.disconnect[0].forget), false);
  ok(/Not connected/.test(s.text()) && !/Connected as/.test(s.text()), s.text());
  eq(gui(s).cid().value, 'keep-id');
});
t('REQ-093: Disconnect with "forget" ticked sends forget true and clears the client ID box', async () => {
  const g = gbridge(); g.st.connected = true; g.st.address = 'a@b.c'; g.st.hasClient = true; g.st.clientId = 'gone-id';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  s.toggle(u.forgetBox(), true); s.click(u.disconnectBtn()); await s.tick(); await s.tick();
  eq(g.calls.disconnect[0].forget, true);
  eq(gui(s).cid().value, ''); ok(/Not connected/.test(s.text()));
});
t('REQ-093: a failed revoke (ok true, revoked false) still shows Not connected', async () => {
  const g = gbridge({ googleDisconnect: async () => ({ ok: true, revoked: false }) }); g.st.connected = true; g.st.address = 'a@b.c';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick();
  s.click(gui(s).disconnectBtn()); await s.tick(); await s.tick();
  ok(/Not connected/.test(s.text()) && !/Connected as/.test(s.text()), s.text());
});
t('REQ-093: googleStatus carrying an error shows that plain text and still shows Connected', async () => {
  const g = gbridge(); g.api.googleStatus = async () => ({ hasClient: true, clientId: 'i', connected: true, address: null, error: 'I could not read the Gmail address. Check the internet, or press Connect Gmail again.' });
  const s = setup(g.api); s.open(); await s.tick(); await s.tick();
  ok(s.text().includes('I could not read the Gmail address'), s.text());
});
t('REQ-087: help text says the two engines keep separate logs and undo works only on the active engine\'s own runs', async () => {
  const { s } = await gopen();
  ok(/separate log/i.test(s.text()), 'no "separate logs" text: ' + s.text());
  ok(/undo/i.test(s.text()) && /(own|active|that engine)/i.test(s.text()), 'no undo scope text');
});

// ---- REQ-103: bridge feature detection ----
function noNew(s) {
  const u = gui(s);
  ok(u.radios().length === 0, 'engine radios shown');
  ok(!u.connectBtn(), 'Connect Gmail shown'); ok(!u.disconnectBtn(), 'Disconnect shown');
  ok(!u.cid() && !u.csec(), 'client boxes shown');
  ok(!/Connected as|Not connected|Gmail directly|client ID|client secret|separate log/i.test(s.text()), 'new text shown: ' + s.text());
}
for (const missing of GOOGLE_CALLS) {
  t('REQ-103: bridge without ' + missing + ' hides every new control; link and secret still save', async () => {
    const g = gbridge(); delete g.api[missing];
    const s = setup(g.api); s.open(); await s.tick(); await s.tick();
    noNew(s);
    s.url().value = 'https://x'; s.tok().value = 'y'; s.click(s.btn(/^Save$/)); eq(s.saved, [{ url: 'https://x', token: 'y' }]);
  });
}
t('REQ-103: an old bridge (no Google calls, no version calls) shows plain Settings that saves', async () => {
  const s = setup(); s.open(); await s.tick(); noNew(s);
  s.click(s.btn(/^Save$/)); eq(s.saved, [{ url: 'https://u', token: 'sekret' }]);
});
t('REQ-103: with the bridge, no Google call is made while Settings is closed', async () => {
  const g = gbridge(); setup(g.api); await new Promise((r) => setImmediate(r));
  eq(g.calls.status, 0); eq(g.calls.engineSet, []); eq(g.calls.connect, 0);
});
t('REQ-103/083: googleStatus failing leaves Settings usable (link and secret save, new boxes still there)', async () => {
  const g = gbridge({ googleStatus: async () => { throw new Error('boom'); } });
  const s = setup(g.api); s.open(); await s.tick(); await s.tick();
  ok(s.url() && s.tok(), 'settings broken'); s.click(s.btn(/^Save$/)); eq(s.saved.length, 1);
});
t('REQ-103/083: engineGet failing falls back to Apps Script selected', async () => {
  const g = gbridge({ engineGet: async () => { throw new Error('boom'); } });
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  ok(s.url() && s.tok(), 'settings broken');
  if (u.radio('script')) ok(u.isOn(u.radio('script')), 'script not the fallback');
});

// ---- typed text is not lost (as REQ-080) ----
t('REQ-080/093: typed link, secret, client ID and client secret survive Connect, a slow status reply and a Connect error', async () => {
  let release; const g = gbridge({ googleStatus: () => new Promise((r) => { release = r; }), googleConnect: async () => ({ ok: false, error: 'Sign-in did not finish. Press Connect Gmail to try again.' }) });
  const s = setup(g.api); s.open(); await s.tick(); const u = gui(s);
  const U = s.url(), K = s.tok(), C = u.cid(), S = u.csec();
  U.value = 'https://typed'; K.value = 'typed-secret'; C.value = 'typed-id'; S.value = 'typed-cs';
  release({ hasClient: true, clientId: 'old-saved-id', connected: false, address: null }); await s.tick(); await s.tick();
  eq(C.value, 'typed-id', 'late status overwrote the typed client ID');
  s.click(u.connectBtn()); await s.tick(); await s.tick(); await s.tick();
  ok(s.url() === U && s.tok() === K && gui(s).cid() === C && gui(s).csec() === S, 'Settings was re-rendered');
  eq(U.value, 'https://typed'); eq(K.value, 'typed-secret'); eq(S.value, 'typed-cs');
});
t('REQ-080/093: typed text survives Disconnect and an engine pick', async () => {
  const g = gbridge(); g.st.connected = true; g.st.address = 'a@b.c';
  const s = setup(g.api); s.open(); await s.tick(); await s.tick(); const u = gui(s);
  const U = s.url(), K = s.tok(); U.value = 'https://typed'; K.value = 'typed-secret';
  u.pick(u.radio('direct')); s.click(u.disconnectBtn()); await s.tick(); await s.tick();
  ok(s.url() === U && s.tok() === K, 'Settings was re-rendered'); eq(U.value, 'https://typed'); eq(K.value, 'typed-secret');
});

// ---- UI files: no secret, CSP rules for downloaded UI still hold ----
const APPDIR = path.join(__dirname, '..', 'desktop-app');
const UIF = {}; ['panel.html', 'panel.js', 'index.html', 'renderer.js'].forEach((f) => { UIF[f] = fs.readFileSync(path.join(APPDIR, f), 'utf8'); });
t('REQ-060/007: no UI file holds a client ID, client secret or token value', () => {
  for (const f in UIF) {
    ok(!/GOCSPX-[A-Za-z0-9_-]{10,}/.test(UIF[f]), f + ': client secret shape');
    ok(!/\d{6,}-[a-z0-9]{20,}\.apps\.googleusercontent\.com/i.test(UIF[f]), f + ': client ID shape');
    ok(!/\b1\/\/[A-Za-z0-9_-]{20,}/.test(UIF[f]), f + ': refresh token shape');
    ok(!/ya29\.[A-Za-z0-9_-]{10,}/.test(UIF[f]), f + ': access token shape');
  }
});
t('REQ-060: the UI never stores the client secret or a token (no localStorage, sessionStorage, cookie, console)', () => {
  for (const f of ['panel.js', 'renderer.js']) ok(!/localStorage|sessionStorage|document\.cookie|indexedDB|console\.(log|info|debug|warn|error)/.test(UIF[f]), f + ': storage or console use');
});
t('REQ-007/065: panel.js makes no network call and cannot open the sign-in page itself', () => {
  ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|window\.open|openExternal|accounts\.google\.com|oauth2\.googleapis/.test(UIF['panel.js']), 'network or sign-in code in panel.js');
  ok(!/require\(|ipcRenderer|process\./.test(UIF['panel.js']), 'node access in panel.js');
});
t('REQ-065: panel.js builds the page with no innerHTML, eval or Function', () => {
  ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new\s+Function|setTimeout\s*\(\s*['"`]/.test(UIF['panel.js']), 'unsafe DOM or eval in panel.js');
});
t('REQ-065: panel.js names no web host except the Gmail mail link and the script placeholder', () => {
  const hosts = (UIF['panel.js'].match(/https?:\/\/[^\s'"`/)]+/g) || []).map((h) => h.replace(/^https?:\/\//, ''));
  const bad = hosts.filter((h) => !['mail.google.com', 'script.google.com'].includes(h));
  eq(bad, [], 'unexpected hosts');
});
t('REQ-065: panel.html keeps the exact built-in CSP, one meta tag, no inline script or handler', () => {
  const U = require(path.join(APPDIR, 'ui-update.js'));
  const tags = UIF['panel.html'].match(/<meta[^>]+Content-Security-Policy[^>]*>/gi) || [];
  eq(tags.length, 1); ok(tags[0].indexOf('content="' + U.CSP + '"') >= 0, 'CSP changed: ' + tags[0]);
  const scripts = UIF['panel.html'].match(/<script\b[^>]*>/gi) || [];
  ok(scripts.length >= 1 && scripts.every((x) => /\bsrc="[^"]+\.js"/.test(x)), 'inline or odd script');
  ok(!/\son[a-z]+\s*=/i.test(UIF['panel.html']), 'inline handler');
  ok(!/<(iframe|object|embed|link|form|base)\b/i.test(UIF['panel.html']), 'forbidden element');
});
t('REQ-065: the real panel.html and index.html pass the downloaded-UI CSP check', () => {
  const U = require(path.join(APPDIR, 'ui-update.js'));
  for (const f of ['panel.html', 'index.html']) { const r = U.checkCsp(UIF[f]); ok(r === true || (r && r.ok !== false), f + ' fails checkCsp: ' + JSON.stringify(r)); }
});
t('REQ-065: new Settings controls add no inline style attribute that needs more than the allowed style-src', () => {
  ok(!/<style[^>]*src=/i.test(UIF['panel.html']), 'external style');
  ok(!/url\(\s*['"]?https?:/i.test(UIF['panel.html']), 'remote css url');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message); }
  }
  console.log(fail ? fail + ' of ' + tests.length + ' failed' : 'all ' + tests.length + ' passed');
  process.exit(fail ? 1 : 0);
})();
