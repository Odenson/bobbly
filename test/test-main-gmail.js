// Run: node test/test-main-gmail.js
// G4 (T-11 to T-14): main.js engine switch, Google IPC, first start, open-link rule, secret hygiene,
// preload bridge, gmail-client forced refresh. main.js is loaded with a stubbed electron module and
// stubbed google-auth / gmail-client / sorter / move-log (injected by module name).
// REQ-006, REQ-007, REQ-037, REQ-060, REQ-082, REQ-087, REQ-088, REQ-089, REQ-093, REQ-100, REQ-102.
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const APP = path.join(__dirname, '..', 'desktop-app');
const mainSrc = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');

let fail = 0;
const tests = [];
function t(name, fn) { tests.push([name, fn]); }
function ok(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); }
const tick = (n) => new Promise(r => setTimeout(r, n || 5));
const deferred = () => { let res; const p = new Promise(r => { res = r; }); return { p, res }; };

const SECRET = 'SEKRET-client-secret-123';
const TOKEN = 'RT-refresh-token-456';
const SCRIPT = 'https://script.google.com/macros/s/abc/exec';
const SIGNIN = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x&state=y';
const MODIFY = 'https://www.googleapis.com/auth/gmail.modify';
const FIVE = ['status', 'preview', 'sort', 'undo', 'changes'];

// Build a main.js instance. opts: cfg (object or null for no file), auth (overrides), gmail, sorter, check
function boot(opts) {
  opts = opts || {};
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'blobby-g4-'));
  if (opts.cfg) fs.writeFileSync(path.join(ud, 'config.json'), JSON.stringify(opts.cfg));
  const noop = () => {};
  const handlers = {}, ons = {}, wins = [], opened = [], sent = [];
  let readyCb = null;
  const mk = (isPanel) => {
    const w = { visible: false, isDestroyed: () => false, isVisible: () => w.visible,
      webContents: { send: (ch, v) => { if (isPanel) sent.push([ch, v]); }, on: noop, once: (ev, f) => { if (isPanel && ev === 'did-finish-load') w.finish = f; }, setWindowOpenHandler: noop },
      setAlwaysOnTop: noop, loadFile: noop, on: noop, once: noop, show() { w.visible = true; }, hide() { w.visible = false; }, setBounds: noop, getBounds: () => ({ x: 0, y: 0, width: 1, height: 1 }) };
    wins.push(w); return w;
  };
  let n = 0;
  const sess = { webRequest: { onBeforeRequest: noop }, setPermissionRequestHandler: noop };
  const safeStorage = { isEncryptionAvailable: () => true, encryptString: s => Buffer.from(String(s)), decryptString: b => String(b) };
  const electron = {
    app: { whenReady: () => ({ then: f => { readyCb = f; } }), on: noop, quit: noop, getPath: () => ud, getVersion: () => '1.3.0', isPackaged: false },
    ipcMain: { on: (c, f) => { ons[c] = f; }, handle: (c, f) => { handlers[c] = f; } },
    BrowserWindow: function () { return mk(n++ % 2 === 1); },
    screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 800 } }), getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 800 } }) },
    shell: { openExternal: u => { opened.push(u); } },
    session: { fromPartition: () => sess, defaultSession: sess },
    safeStorage,
  };
  const calls = { auth: [], gmail: [], sorter: [], log: [] };
  const created = { auth: [], gmail: [], sorter: [], log: [] };
  const state = Object.assign({ hasClient: false, clientId: '', connected: false, scopes: [] }, opts.state || {});
  const authStub = Object.assign({
    getState: () => (calls.auth.push('getState'), Object.assign({}, state)),
    saveClient: async (a) => { calls.auth.push(['saveClient', a]); return { ok: true, clientId: a.clientId, clientSecret: SECRET }; },
    beginConnect: () => { calls.auth.push('beginConnect'); return { url: SIGNIN, done: Promise.resolve({ ok: true }) }; },
    cancelConnect: noop,
    getAccessToken: async (sc, o) => { calls.auth.push(['getAccessToken', sc, o]); return 'AT'; },
    disconnect: async (o) => { calls.auth.push(['disconnect', o]); return { ok: true, revoked: true }; },
  }, opts.auth || {});
  const gmailStub = Object.assign({
    getProfile: async () => { calls.gmail.push('getProfile'); return { emailAddress: 'gary@example.com' }; },
  }, opts.gmail || {});
  const sorterStub = {};
  FIVE.forEach(a => { sorterStub[a] = async () => { calls.sorter.push(a); return (opts.sorter && opts.sorter[a]) ? opts.sorter[a]() : { mode: a, scanned: 1 }; }; });
  const stubs = {
    'google-auth': { createAuth: o => { created.auth.push(o); return authStub; }, GMAIL_MODIFY: MODIFY, GoogleError: class extends Error {}, describeError: e => 'Plain: ' + (e && e.message) },
    'gmail-client': { createGmail: o => { created.gmail.push(o); return new Proxy(gmailStub, { get: (tg, k) => (typeof tg[k] === 'function' ? (...a) => { calls.gmail.push(k); return tg[k](...a); } : tg[k]) }); }, LABELS: {} },
    'sorter': { createSorter: o => { created.sorter.push(o); return sorterStub; } },
    'move-log': { createLog: f => { created.log.push(f); return { file: f }; } },
  };
  const uiStub = {
    checkAndInstall: () => Promise.resolve({ ok: true, changed: false }),
    pickUiDir: () => ({ dir: APP, manifest: null, source: 'builtin' }),
    clearCacheOnAppChange: noop,
  };
  const req = Module.createRequire(path.join(APP, 'main.js'));
  const fakeRequire = id => {
    if (id === 'electron') return electron;
    if (/ui-update/.test(id)) return uiStub;
    for (const k in stubs) if (new RegExp('(^|/)' + k + '(\\.js)?$').test(id)) return stubs[k];
    return req(id);
  };
  const src = mainSrc + '\n;return { callApi, createWindows, setMood(f) { mood = f; } };';
  const api = new Function('require', '__dirname', '__filename', 'module', 'exports', src)(fakeRequire, APP, path.join(APP, 'main.js'), { exports: {} }, {});
  const msgs = [];
  api.setMood((m, s) => msgs.push(String(s)));
  const cfgPath = path.join(ud, 'config.json');
  api.createWindows(); // as the app does at ready; start() runs it again, so the panel is always the newest window pair
  return Object.assign(api, {
    ud, handlers, ons, opened, sent, calls, created, msgs, electron, wins, authStub,
    start: async () => { ok(readyCb, 'app.whenReady().then(...) not used'); await readyCb(); await tick(); },
    panelLoaded: async () => { const p = wins[wins.length - 1]; ok(p.finish, 'panel did-finish-load not registered'); await p.finish(); await tick(); },
    cfg: () => JSON.parse(fs.readFileSync(cfgPath, 'utf8')),
  });
}
async function withFetch(impl, fn) {
  const real = global.fetch; global.fetch = impl;
  try { return await fn(); } finally { global.fetch = real; }
}
function spyFetch(reply) {
  const urls = [];
  const f = async (u) => { urls.push(String(u)); return { text: async () => JSON.stringify(reply || { scanned: 3, scriptVersion: 1 }) }; };
  return { f, urls };
}
const h = (m, name, ...a) => { ok(typeof m.handlers[name] === 'function', name + ' handler missing'); return m.handlers[name]({}, ...a); };

// ---------------- T-11: engine switch (REQ-087, REQ-088) ----------------
t('REQ-087 engine:get is "script" for an old config.json without engine', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 't' } });
  eq(await h(m, 'engine:get'), 'script');
});
t('REQ-087 engine:get is "script" with no config file, and for an unknown stored value', async () => {
  eq(await h(boot({}), 'engine:get'), 'script');
  eq(await h(boot({ cfg: { engine: 'banana' } }), 'engine:get'), 'script');
});
t('REQ-087 engine:set "direct" returns true, persists in config.json and keeps link and secret', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 't' } });
  eq(await h(m, 'engine:set', 'direct'), true);
  eq(m.cfg().engine, 'direct');
  eq(m.cfg().url, SCRIPT); eq(m.cfg().token, 't');
  eq(await h(m, 'engine:get'), 'direct');
});
t('REQ-087 engine:set persists across a restart (new instance reads the same file)', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 't' } });
  await h(m, 'engine:set', 'direct');
  const m2 = boot({});
  fs.writeFileSync(path.join(m2.ud, 'config.json'), fs.readFileSync(path.join(m.ud, 'config.json')));
  eq(await h(m2, 'engine:get'), 'direct');
});
t('REQ-087 engine:set can go back to "script"', async () => {
  const m = boot({ cfg: { engine: 'direct' } });
  eq(await h(m, 'engine:set', 'script'), true);
  eq(await h(m, 'engine:get'), 'script');
});
t('REQ-087 engine:set with anything else returns false and changes nothing', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 't', engine: 'direct' } });
  for (const bad of ['evil', '', 'DIRECT', undefined, null, 1, {}, ['direct']]) {
    eq(await h(m, 'engine:set', bad), false, JSON.stringify(bad));
  }
  eq(m.cfg().engine, 'direct');
  eq(await h(m, 'engine:get'), 'direct');
});
t('REQ-087 cfg:set keeps engine (and other keys) while updating link and secret', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 't', engine: 'direct', extra: 'keep' } });
  await h(m, 'cfg:set', { url: '  https://script.google.com/macros/s/new/exec ', token: ' t2 ' });
  const c = m.cfg();
  eq(c.engine, 'direct'); eq(c.extra, 'keep');
  eq(c.url, 'https://script.google.com/macros/s/new/exec'); eq(c.token, 't2');
});
t('REQ-087 cfg:set on a config with no engine does not invent one that switches the engine', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 't' } });
  await h(m, 'cfg:set', { url: SCRIPT, token: 't3' });
  eq(await h(m, 'engine:get'), 'script');
});
t('REQ-060 cfg:set does not write any Google secret from the renderer into config.json', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 't' } });
  await h(m, 'cfg:set', { url: SCRIPT, token: 't', clientSecret: SECRET, refreshToken: TOKEN });
  const raw = fs.readFileSync(path.join(m.ud, 'config.json'), 'utf8');
  ok(!raw.includes(SECRET) && !raw.includes(TOKEN), 'secret written to config.json');
});

t('REQ-088 script engine: callApi uses fetch to the script link, sorter never touched, reply unchanged', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 'tok' } });
  const s = spyFetch({ scanned: 3, scriptVersion: 1 });
  const r = await withFetch(s.f, () => m.callApi('preview'));
  eq(r, { scanned: 3, scriptVersion: 1 });
  eq(s.urls.length, 1);
  ok(/^https:\/\/script\.google\.com\//.test(s.urls[0]) && /action=preview/.test(s.urls[0]) && /token=tok/.test(s.urls[0]), s.urls[0]);
  eq(m.calls.sorter, []);
  eq(m.calls.gmail, []);
});
t('REQ-088 script engine: still needs link and secret, same message', async () => {
  const m = boot({ cfg: {} });
  const r = await withFetch(async () => { throw new Error('no fetch expected'); }, () => m.callApi('status'));
  ok(/Open settings/.test(r.error), JSON.stringify(r));
});
t('REQ-088 script engine: the script-version warning still shows (reply has no scriptVersion)', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 'tok' } });
  await withFetch(spyFetch({ scanned: 1 }).f, () => m.callApi('status'));
  ok(m.msgs.some(x => /out of date|RELEASING/i.test(x)), 'no warning');
});
t('REQ-006/088 an unknown action is refused on both engines, no fetch, no sorter call', async () => {
  for (const engine of ['script', 'direct']) {
    const m = boot({ cfg: { url: SCRIPT, token: 'tok', engine } });
    const s = spyFetch();
    const r = await withFetch(s.f, () => m.callApi('delete'));
    eq(r, { error: 'Unknown action' }, engine);
    eq(s.urls.length, 0); eq(m.calls.sorter, []);
  }
});
t('REQ-087 direct engine: each of the five actions goes to the sorter, no fetch, reply unchanged', async () => {
  const m = boot({ cfg: { engine: 'direct' } });
  const s = spyFetch();
  for (const a of FIVE) {
    const r = await withFetch(s.f, () => m.callApi(a));
    eq(r, { mode: a, scanned: 1 }, a);
  }
  eq(m.calls.sorter, FIVE);
  eq(s.urls.length, 0, 'fetch used on the direct engine');
});
t('REQ-087 direct engine: no link or secret needed', async () => {
  const m = boot({ cfg: { engine: 'direct' } });
  const r = await m.callApi('status');
  ok(!r.error, JSON.stringify(r));
});
t('REQ-088 direct engine: no script-version warning', async () => {
  const m = boot({ cfg: { engine: 'direct' } });
  await m.callApi('status'); await m.callApi('preview');
  eq(m.msgs.filter(x => /out of date|RELEASING|redeploy/i.test(x)), []);
});
t('REQ-087 direct engine: a throwing sorter becomes { error } with plain text, never a throw', async () => {
  const m = boot({ cfg: { engine: 'direct' }, sorter: { preview: () => { throw new Error('boom'); } } });
  const r = await m.callApi('preview');
  ok(r && typeof r.error === 'string' && r.error.length > 0, JSON.stringify(r));
});
t('REQ-087 engine:set takes effect at once for callApi (no restart)', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 'tok' } });
  const s = spyFetch();
  await withFetch(s.f, () => m.callApi('status'));
  eq(s.urls.length, 1); eq(m.calls.sorter, []);
  await h(m, 'engine:set', 'direct');
  await withFetch(s.f, () => m.callApi('status'));
  eq(s.urls.length, 1, 'fetch used after switching to direct'); eq(m.calls.sorter, ['status']);
  await h(m, 'engine:set', 'script');
  await withFetch(s.f, () => m.callApi('status'));
  eq(s.urls.length, 2); eq(m.calls.sorter, ['status']);
});
t('REQ-087 one sorter for the whole app life (replied-to cache and run mutex live in it)', async () => {
  const m = boot({ cfg: { engine: 'direct' } });
  await m.callApi('status'); await m.callApi('preview'); await m.callApi('sort');
  await h(m, 'engine:set', 'script'); await h(m, 'engine:set', 'direct'); await m.callApi('changes');
  eq(m.created.sorter.length, 1, 'createSorter calls');
  ok(m.created.sorter[0].gmail && m.created.sorter[0].log, 'sorter needs gmail and log');
});
t('REQ-087 wiring: log file is move-log.jsonl in the user data folder; auth gets dir and safeStorage', async () => {
  const m = boot({ cfg: { engine: 'direct' } });
  await m.callApi('status');
  eq(m.created.log.length >= 1 && m.created.log[0], path.join(m.ud, 'move-log.jsonl'));
  ok(m.created.auth.length >= 1, 'createAuth not called');
  eq(m.created.auth[0].dir, m.ud);
  ok(m.created.auth[0].safeStorage === m.electron.safeStorage, 'safeStorage not passed');
});
t('REQ-087 the sort button on the direct engine shows the preview view and errors show as error view', async () => {
  let m = boot({ cfg: { engine: 'direct' }, sorter: { preview: () => ({ mode: 'preview', scanned: 5, wouldMove: 2, counts: {}, samples: {}, items: [] }) } });
  await m.panelLoaded(); m.sent.length = 0;
  m.ons.cmd({}, 'preview'); await tick(30);
  ok(m.sent.some(([ch, v]) => ch === 'view' && v && v.type === 'preview'), JSON.stringify(m.sent.map(x => x[1] && x[1].type)));
  m = boot({ cfg: { engine: 'direct' }, sorter: { preview: () => ({ error: 'Nope, offline.' }) } });
  await m.panelLoaded(); m.sent.length = 0;
  m.ons.cmd({}, 'preview'); await tick(30);
  ok(m.sent.some(([ch, v]) => ch === 'view' && v && v.type === 'error' && v.text === 'Nope, offline.'));
});

// ---- startup (REQ-088, REQ-102) ----
t('REQ-088 startup: script engine with link and secret makes the one status call', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 'tok' } });
  const s = spyFetch();
  await withFetch(s.f, () => m.start());
  eq(s.urls.length, 1);
  ok(/action=status/.test(s.urls[0]), s.urls[0]);
});
t('REQ-088/102 startup: direct engine makes no status call, no fetch, no sorter, no Gmail, no token call', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 'tok', engine: 'direct' }, state: { hasClient: true, clientId: 'cid', connected: true } });
  const s = spyFetch();
  await withFetch(s.f, () => m.start());
  eq(s.urls.length, 0); eq(m.calls.sorter, []); eq(m.calls.gmail, []);
  ok(!m.calls.auth.some(c => Array.isArray(c) && c[0] === 'getAccessToken'), 'token requested at startup');
  ok(!m.calls.auth.includes('beginConnect'), 'sign-in started at startup');
});
t('REQ-102 startup on the script engine: no Gmail call and no token even when connected', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 'tok' }, state: { hasClient: true, clientId: 'cid', connected: true } });
  await withFetch(spyFetch().f, () => m.start());
  eq(m.calls.gmail, []); eq(m.calls.sorter, []);
  ok(!m.calls.auth.some(c => Array.isArray(c) && c[0] === 'getAccessToken'));
  ok(!m.calls.auth.includes('beginConnect'));
});
t('REQ-102 no Gmail call while the engine is script, whatever the IPC does except Connect', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 'tok' }, state: { hasClient: true, clientId: 'cid', connected: false } });
  await h(m, 'engine:get'); await h(m, 'google:status');
  await withFetch(spyFetch().f, async () => { for (const a of FIVE) await m.callApi(a); });
  eq(m.calls.gmail, []); eq(m.calls.sorter, []);
});

// ---- gmail wiring: forced refresh (G1 note 1, G2 note 1) ----
t('REQ-091 main passes getToken: first call asks for gmail.modify, a forced call passes { force: true } on', async () => {
  const m = boot({ cfg: { engine: 'direct' } });
  await m.callApi('status');
  ok(m.created.gmail.length >= 1, 'createGmail not called');
  const gt = m.created.gmail[0].getToken;
  ok(typeof gt === 'function', 'getToken missing');
  eq(await gt(), 'AT');
  const c1 = m.calls.auth.filter(c => Array.isArray(c) && c[0] === 'getAccessToken');
  eq(c1[0][1], [MODIFY]);
  ok(!c1[0][2] || !c1[0][2].force, 'first call must not force');
  await gt({ force: true });
  const c2 = m.calls.auth.filter(c => Array.isArray(c) && c[0] === 'getAccessToken');
  eq(c2[1][1], [MODIFY]);
  ok(c2[1][2] && c2[1][2].force === true, 'forced call lost the force flag');
});
t('REQ-091 gmail-client asks getToken({ force: true }) on its 401 retry, and not on the first try', async () => {
  const { createGmail } = require(path.join(APP, 'gmail-client.js'));
  const args = [];
  let n = 0;
  const g = createGmail({
    getToken: async (o) => { args.push(o); return 'T' + args.length; },
    fetch: async () => { n++; return n === 1 ? { ok: false, status: 401, text: async () => '{}' } : { ok: true, status: 200, text: async () => '{"emailAddress":"a@b.c"}' }; },
    sleep: async () => {},
  });
  const p = await g.getProfile();
  eq(p.emailAddress, 'a@b.c');
  eq(args.length, 2);
  ok(!args[0] || !args[0].force, 'first try must not force');
  ok(args[1] && args[1].force === true, 'retry after 401 must force a refresh');
});

// ---------------- T-12: first start (REQ-037) ----------------
async function firstStart(opts) {
  const m = boot(opts);
  await m.panelLoaded();
  return m.sent.filter(([ch, v]) => ch === 'view' && v && v.type === 'settings');
}
t('REQ-037 first start: no link and no Google client or connection opens Settings (first: true)', async () => {
  const v = await firstStart({ cfg: {} });
  eq(v.length, 1); eq(v[0][1].first, true);
});
t('REQ-037 first start: no config file at all also opens Settings', async () => {
  eq((await firstStart({})).length, 1);
});
t('REQ-037 first start: a saved link keeps Settings closed', async () => {
  eq((await firstStart({ cfg: { url: SCRIPT, token: 't' } })).length, 0);
});
t('REQ-037 first start: a saved Google client ID (not connected) keeps Settings closed', async () => {
  eq((await firstStart({ cfg: {}, state: { hasClient: true, clientId: 'cid', connected: false } })).length, 0);
});
t('REQ-037 first start: a Google connection keeps Settings closed', async () => {
  eq((await firstStart({ cfg: {}, state: { hasClient: true, clientId: 'cid', connected: true } })).length, 0);
});
t('REQ-037 first start: the Google check is a local state read (no connect, no token, no Gmail)', async () => {
  const m = boot({ cfg: {} }); await m.panelLoaded();
  eq(m.calls.gmail, []);
  ok(!m.calls.auth.includes('beginConnect'));
  ok(!m.calls.auth.some(c => Array.isArray(c) && c[0] === 'getAccessToken'));
});

// ---------------- T-12: open-link rule (REQ-007) ----------------
t('REQ-007 open:mail still opens a Gmail mail link', () => {
  const m = boot({ cfg: {} });
  m.ons['open:mail']({}, 'https://mail.google.com/mail/u/0/#inbox/abc');
  eq(m.opened, ['https://mail.google.com/mail/u/0/#inbox/abc']);
});
t('REQ-007 open:mail refuses other links, including a sign-in URL sent by the renderer', () => {
  const m = boot({ cfg: {} });
  for (const u of [SIGNIN, 'https://accounts.google.com/', 'https://evil.example/', 'http://mail.google.com/mail/u/0/', 'https://mail.google.com/other', 'file:///c:/x', 42, null, undefined, {}]) {
    m.ons['open:mail']({}, u);
  }
  eq(m.opened, []);
});
t('REQ-007 google:connect opens exactly the URL main got from beginConnect, before sign-in finishes', async () => {
  const d = deferred();
  const m = boot({ cfg: {}, state: { hasClient: true, clientId: 'cid' }, auth: { beginConnect: () => ({ url: SIGNIN, done: d.p }) } });
  const p = h(m, 'google:connect');
  await tick();
  eq(m.opened, [SIGNIN]);
  d.res({ ok: true });
  const r = await p;
  eq(r, { ok: true, address: 'gary@example.com' });
  eq(m.opened.length, 1);
});
t('REQ-007 google:connect ignores any argument from the renderer', async () => {
  const m = boot({ cfg: {} });
  const r = await m.handlers['google:connect']({}, 'https://evil.example/phish');
  eq(m.opened, [SIGNIN]);
  ok(r.ok);
});
t('REQ-007 google:connect never opens a URL that is not the Google sign-in page', async () => {
  for (const bad of ['https://evil.example/o/oauth2/v2/auth?x=1', 'http://accounts.google.com/o/oauth2/v2/auth?x=1', 'https://accounts.google.com.evil.example/o/oauth2/v2/auth?x=1', 'https://accounts.google.com/other?x=1', 'javascript:alert(1)']) {
    const m = boot({ cfg: {}, auth: { beginConnect: () => ({ url: bad, done: Promise.resolve({ ok: false, code: 'X', error: 'x' }) }) } });
    await h(m, 'google:connect');
    eq(m.opened, [], bad);
  }
});
t('REQ-007 google:connect does not open the browser when sign-in is blocked (no encryption) and says why', async () => {
  const m = boot({ cfg: {}, auth: { beginConnect: () => ({ url: 'https://accounts.google.com/o/oauth2/v2/auth?error=blocked', blocked: true, done: Promise.resolve({ ok: false, code: 'NO_ENCRYPTION', error: 'Windows will not let Blobby store the sign-in safely.' }) }) } });
  const r = await h(m, 'google:connect');
  eq(m.opened, []);
  eq(r, { ok: false, error: 'Windows will not let Blobby store the sign-in safely.' });
});
t('REQ-007 google:connect does not open the browser with an empty URL (no client saved)', async () => {
  const m = boot({ cfg: {}, auth: { beginConnect: () => ({ url: '', done: Promise.resolve({ ok: false, code: 'NO_CLIENT', error: 'Paste your Google client ID first.' }) }) } });
  const r = await h(m, 'google:connect');
  eq(m.opened, []);
  eq(r, { ok: false, error: 'Paste your Google client ID first.' });
});
t('REQ-090 google:connect passes a cancelled or timed-out sign-in on as { ok:false, error } and opens nothing more', async () => {
  const m = boot({ cfg: {}, auth: { beginConnect: () => ({ url: SIGNIN, done: Promise.resolve({ ok: false, code: 'CANCELLED', error: 'Sign-in was cancelled.' }) }) } });
  eq(await h(m, 'google:connect'), { ok: false, error: 'Sign-in was cancelled.' });
  eq(m.calls.gmail, [], 'no profile call after a failed sign-in');
});

// ---------------- T-12: google:* replies and secret hygiene (REQ-089, REQ-093, REQ-060) ----------------
t('REQ-089 google:status connected: returns flag, client ID, address from the profile; nothing else', async () => {
  const m = boot({ cfg: {}, state: { hasClient: true, clientId: 'cid-1', connected: true, clientSecret: SECRET, refreshToken: TOKEN } });
  const r = await h(m, 'google:status');
  eq(r, { hasClient: true, clientId: 'cid-1', connected: true, address: 'gary@example.com' });
  const s = JSON.stringify(r);
  ok(!s.includes(SECRET) && !s.includes(TOKEN));
});
t('REQ-093 google:status not connected: address is null and Gmail is not called', async () => {
  const m = boot({ cfg: {}, state: { hasClient: true, clientId: 'cid-1', connected: false } });
  const r = await h(m, 'google:status');
  eq(r, { hasClient: true, clientId: 'cid-1', connected: false, address: null });
  eq(m.calls.gmail, []);
});
t('REQ-089 google:status with nothing saved', async () => {
  const r = await h(boot({ cfg: {} }), 'google:status');
  eq(r, { hasClient: false, clientId: '', connected: false, address: null });
});
t('REQ-093 google:status when the profile call fails: address null, error text, no secret', async () => {
  const m = boot({ cfg: {}, state: { hasClient: true, clientId: 'cid-1', connected: true }, gmail: { getProfile: async () => { throw new Error('Gmail said ' + SECRET); } } });
  const r = await h(m, 'google:status');
  eq(r.address, null); eq(r.connected, true);
  ok(typeof r.error === 'string' && r.error, 'error text missing');
  ok(!JSON.stringify(r).includes(SECRET), 'raw error text with secret passed on');
});
t('REQ-089 google:save-client stores through google-auth and replies with the client ID only', async () => {
  const m = boot({ cfg: {} });
  const r = await h(m, 'google:save-client', { clientId: 'cid-9', clientSecret: SECRET });
  eq(r, { ok: true, clientId: 'cid-9' });
  const call = m.calls.auth.find(c => Array.isArray(c) && c[0] === 'saveClient');
  eq(call[1], { clientId: 'cid-9', clientSecret: SECRET });
  ok(!JSON.stringify(r).includes(SECRET));
});
t('REQ-089 google:save-client does not put the secret in config.json or any file in the user data folder', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 't' } });
  await h(m, 'google:save-client', { clientId: 'cid-9', clientSecret: SECRET });
  await h(m, 'cfg:set', { url: SCRIPT, token: 't' });
  await h(m, 'engine:set', 'direct');
  for (const f of fs.readdirSync(m.ud)) {
    const p = path.join(m.ud, f);
    if (fs.statSync(p).isFile()) ok(!fs.readFileSync(p, 'utf8').includes(SECRET), f + ' holds the secret');
  }
});
t('REQ-089 google:save-client passes a failure on as { ok:false, error } and still leaks nothing', async () => {
  const m = boot({ cfg: {}, auth: { saveClient: async () => ({ ok: false, error: 'Windows will not let Blobby store it.', clientSecret: SECRET }) } });
  const r = await h(m, 'google:save-client', { clientId: 'cid', clientSecret: SECRET });
  eq(r, { ok: false, error: 'Windows will not let Blobby store it.' });
});
t('REQ-089 google:save-client with bad input from the renderer does not throw and does not save', async () => {
  const m = boot({ cfg: {} });
  for (const bad of [undefined, null, 'x', 5, {}, { clientId: 5, clientSecret: {} }, { clientId: '', clientSecret: 'x' }]) {
    const r = await h(m, 'google:save-client', bad);
    ok(r && r.ok === false && typeof r.error === 'string', JSON.stringify(bad) + ' -> ' + JSON.stringify(r));
  }
  ok(!m.calls.auth.some(c => Array.isArray(c) && c[0] === 'saveClient' && (typeof c[1].clientId !== 'string' || !c[1].clientId)), 'saveClient called with bad input');
});
t('REQ-093 google:disconnect: default keeps the client ID and secret (forget false)', async () => {
  const m = boot({ cfg: {} });
  for (const arg of [undefined, {}, { forget: false }, { forget: 'yes' }, { forget: 1 }, null]) {
    m.calls.auth.length = 0;
    const r = await h(m, 'google:disconnect', arg);
    eq(r, { ok: true, revoked: true });
    const c = m.calls.auth.find(x => Array.isArray(x) && x[0] === 'disconnect');
    eq(c[1].forget, false, JSON.stringify(arg));
  }
});
t('REQ-093 google:disconnect with forget true passes it on; a failed revoke still replies ok', async () => {
  const m = boot({ cfg: {}, auth: { disconnect: async (o) => ({ ok: true, revoked: false, got: o }) } });
  const r = await h(m, 'google:disconnect', { forget: true });
  eq(r, { ok: true, revoked: false });
});
t('REQ-060 no google:* reply and no engine reply contains the secret or a token (hostile stubs)', async () => {
  const m = boot({ cfg: { url: SCRIPT, token: 't' }, state: { hasClient: true, clientId: 'cid', connected: true, clientSecret: SECRET, refreshToken: TOKEN, accessToken: TOKEN },
    auth: { disconnect: async () => ({ ok: true, revoked: true, refreshToken: TOKEN, clientSecret: SECRET }) } });
  const outs = [
    await h(m, 'google:status'), await h(m, 'google:save-client', { clientId: 'c', clientSecret: SECRET }),
    await h(m, 'google:connect'), await h(m, 'google:disconnect', { forget: true }), await h(m, 'engine:get'), await h(m, 'engine:set', 'direct'),
  ];
  const s = JSON.stringify(outs);
  ok(!s.includes(SECRET) && !s.includes(TOKEN), 'secret or token in a reply: ' + s);
});
t('REQ-060 nothing is logged with the secret or a token while the google:* handlers run', async () => {
  const logs = []; const real = {};
  for (const k of ['log', 'error', 'warn', 'info', 'debug']) { real[k] = console[k]; console[k] = (...a) => logs.push(a.map(String).join(' ')); }
  try {
    const m = boot({ cfg: {}, state: { hasClient: true, clientId: 'cid', connected: true },
      auth: { beginConnect: () => ({ url: SIGNIN, done: Promise.resolve({ ok: false, code: 'X', error: 'failed ' + SECRET }) }), disconnect: async () => { throw new Error(TOKEN + SECRET); } },
      gmail: { getProfile: async () => { throw new Error(SECRET); } } });
    await h(m, 'google:save-client', { clientId: 'c', clientSecret: SECRET });
    await h(m, 'google:status'); await h(m, 'google:connect');
    try { await h(m, 'google:disconnect', { forget: true }); } catch (e) { /* a rejected handler is allowed */ }
    await m.callApi('status');
  } finally { for (const k in real) console[k] = real[k]; }
  ok(!logs.some(l => l.includes(SECRET) || l.includes(TOKEN)), 'secret logged: ' + logs.join(' | '));
});
t('REQ-060 main.js source: no console call mentions a secret, token or client secret', () => {
  const lines = mainSrc.split('\n').filter(l => /console\./.test(l));
  ok(!lines.some(l => /secret|token|refresh|credential/i.test(l)), lines.join(' | '));
});
t('REQ-100 main.js names no host outside script.google.com, oauth2.googleapis.com, gmail.googleapis.com, accounts.google.com, mail.google.com', () => {
  const hosts = [...mainSrc.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map(x => x[1].toLowerCase());
  const allowed = ['script.google.com', 'oauth2.googleapis.com', 'gmail.googleapis.com', 'accounts.google.com', 'mail.google.com', 'www.googleapis.com'];
  const bad = hosts.filter(x => !allowed.includes(x));
  ok(bad.length === 0, 'unexpected hosts: ' + bad.join(', '));
});

// ---------------- T-13: preload bridge (REQ-082) ----------------
function loadPreload() {
  const exposed = {}; const calls = [];
  const electron = {
    contextBridge: { exposeInMainWorld: (n, o) => { exposed[n] = o; } },
    ipcRenderer: { send: () => {}, on: () => {}, invoke: (...a) => { calls.push(a); return Promise.resolve('r'); } },
  };
  const req = id => (id === 'electron' ? electron : require(id));
  new Function('require', fs.readFileSync(path.join(APP, 'preload.js'), 'utf8'))(req);
  return { api: exposed.blobby, calls };
}
t('REQ-082 preload apiLevel is 4 and equals API_LEVEL in ui-update.js', () => {
  const { api } = loadPreload();
  eq(api.apiLevel, 4);
  eq(require(path.join(APP, 'ui-update.js')).API_LEVEL, 4);
});
t('REQ-087/089/093 preload bridges each of the six channels with the right argument', async () => {
  const { api, calls } = loadPreload();
  const cases = [
    ['engineGet', [], ['engine:get']],
    ['engineSet', ['direct'], ['engine:set', 'direct']],
    ['googleStatus', [], ['google:status']],
    ['googleSaveClient', [{ clientId: 'a', clientSecret: 'b' }], ['google:save-client', { clientId: 'a', clientSecret: 'b' }]],
    ['googleConnect', [], ['google:connect']],
    ['googleDisconnect', [{ forget: true }], ['google:disconnect', { forget: true }]],
  ];
  for (const [fnName, args, want] of cases) {
    ok(typeof api[fnName] === 'function', fnName + ' missing');
    calls.length = 0;
    await api[fnName](...args);
    eq(calls[0], want, fnName);
  }
});
t('REQ-007 preload offers no bridge that opens a sign-in URL or reads a secret (googleConnect takes no URL)', async () => {
  const { api, calls } = loadPreload();
  const keys = Object.keys(api);
  ok(!keys.some(k => /signin|openSign|openGoogle|secret|token/i.test(k)), keys.join(','));
  await api.googleConnect('https://evil.example/');
  eq(calls[0], ['google:connect'], 'renderer argument forwarded to google:connect');
});
t('REQ-082 preload keeps every existing bridge call', () => {
  const { api } = loadPreload();
  for (const k of ['cmd', 'onMood', 'onView', 'getCfg', 'setCfg', 'toggle', 'closePanel', 'ignore', 'moveBy', 'openMail', 'minimize', 'quit', 'onUpdateReady', 'restartToUpdate', 'getVersions', 'checkUiNow']) {
    ok(typeof api[k] === 'function', k + ' missing');
  }
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); }
    catch (e) { fail++; console.log('FAIL ' + name + ' -> ' + e.message); }
  }
  console.log(tests.length + ' tests, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
