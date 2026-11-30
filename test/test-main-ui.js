// Run: node test/test-main-ui.js
// Static source checks of desktop-app/main.js (Electron cannot run here), plus a behavioural
// check of callApi (main.js is loaded with a stubbed electron module).
// REQ-056 (apply when idle), REQ-057/059 (bubble messages), REQ-060 (built-in preload/main/ACTIONS),
// REQ-063 (script-version warning), REQ-077..082/086 (ui:versions, ui:check-now), REQ-066 (UI windows blocked), REQ-050 (4 h timer), REQ-006.
// Both workflows (test.yml and publish-ui.yml) must run: node test/test-main-ui.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const APP = path.join(__dirname, '..', 'desktop-app');
const main = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');

let fail = 0;
const tests = [];
function t(name, fn) { tests.push([name, fn]); }
function ok(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); }
const count = (s, re) => (s.match(re) || []).length;

// Body of the function that starts at "function <name>" (to the first "\n}\n").
function fnBody(name) {
  const m = new RegExp('(async\\s+)?function\\s+' + name + '\\b').exec(main);
  ok(m, 'function ' + name + ' not found');
  const rest = main.slice(m.index);
  const end = rest.search(/\n}\n/);
  return end >= 0 ? rest.slice(0, end) : rest;
}
// Name of the function that contains the first call to `needle`.
function enclosingFn(needle) {
  const at = main.indexOf(needle);
  ok(at >= 0, needle + ' not found in main.js');
  const before = main.slice(0, at);
  const all = [...before.matchAll(/function\s+(\w+)\s*\(/g)];
  ok(all.length, 'no enclosing function for ' + needle);
  return all[all.length - 1][1];
}

// ---------- loading the UI (REQ-055/056/060) ----------
t('REQ-056 main.js uses pickUiDir and requires ui-update.js', () => {
  ok(/require\(\s*['"]\.\/ui-update(\.js)?['"]\s*\)/.test(main), 'ui-update not required');
  ok(/pickUiDir\(/.test(main), 'pickUiDir never called');
});
t('REQ-056 index.html and panel.html load from the picked dir, not a fixed path', () => {
  ok(!/loadFile\(\s*['"]index\.html['"]\s*\)/.test(main), "fixed loadFile('index.html') remains");
  ok(!/loadFile\(\s*['"]panel\.html['"]\s*\)/.test(main), "fixed loadFile('panel.html') remains");
  ok(/loadFile\(\s*path\.join\([^)]*['"]index\.html['"]\s*\)\s*\)/.test(main), 'index.html not loaded via path.join(dir, ...)');
  ok(/loadFile\(\s*path\.join\([^)]*['"]panel\.html['"]\s*\)\s*\)/.test(main), 'panel.html not loaded via path.join(dir, ...)');
  const m = main.match(/loadFile\(\s*path\.join\(([^,)]*),\s*['"]index\.html['"]/);
  ok(m && !/__dirname/.test(m[1]), 'index.html dir must come from pickUiDir, not __dirname: ' + (m && m[1]));
});
t('REQ-060 preload.js stays built-in (path.join(__dirname, "preload.js"))', () => {
  ok(/preload\s*:\s*path\.join\(\s*__dirname\s*,\s*['"]preload\.js['"]\s*\)/.test(main));
});
t('REQ-060 main.js never loads preload.js or main.js from the cache', () => {
  ok(!/path\.join\([^)]*['"]preload\.js['"]/.test(main.replace(/path\.join\(\s*__dirname\s*,\s*['"]preload\.js['"]\s*\)/g, '')), 'preload path built from another dir');
  ok(!/require\([^)]*(userData|uiDir|uiSource|\.dir)/.test(main), 'require() of a cache path');
});
t('REQ-055 clearCacheOnAppChange is called before pickUiDir, with userData and app version', () => {
  const a = main.search(/clearCacheOnAppChange\(/);
  ok(a >= 0, 'clearCacheOnAppChange never called');
  const b = main.search(/pickUiDir\(/);
  ok(a < b, 'clearCacheOnAppChange must come before the first pickUiDir call');
  const call = main.slice(a, a + 250);
  ok(/app\.getPath\(\s*['"]userData['"]\s*\)/.test(call) || /userDataDir/.test(call), 'userDataDir not passed');
  ok(/app\.getVersion\(\)/.test(call), 'appVersion must be app.getVersion()');
});

// ---------- background UI check (REQ-056, REQ-050) ----------
t('REQ-056 UI check runs at start and on the 4 h timer', () => {
  ok(/checkAndInstall\(/.test(main), 'checkAndInstall never called');
  const fn = enclosingFn('checkAndInstall(');
  const calls = count(main, new RegExp('\\b' + fn + '\\(', 'g'));
  ok(calls >= 3, 'expected definition + start call + timer call of ' + fn + ', found ' + calls);
  const timers = [...main.matchAll(/setInterval\(/g)].map(m => main.slice(m.index, m.index + 400));
  ok(timers.some(s => new RegExp('\\b' + fn + '\\(').test(s)), 'no setInterval runs ' + fn);
  ok(timers.every(s => /4\s*\*\s*60\s*\*\s*60\s*\*\s*1000/.test(s)), 'a timer is not 4 h');
});
t('REQ-056 no reload while busy or while the panel is open', () => {
  const i = main.indexOf('fresh look');
  ok(i >= 0, 'no "fresh look" message');
  const near = main.slice(Math.max(0, i - 900), i + 100);
  ok(/busy/.test(near), 'apply step does not look at busy');
  ok(/panel\.isVisible\(\)/.test(near), 'apply step does not look at panel.isVisible()');
  ok(/!\s*busy/.test(near) && /!\s*panel\.isVisible\(\)/.test(near), 'condition must require not busy and panel hidden');
});
t('REQ-056 a new UI reloads both windows (two loadFile calls beyond window creation)', () => {
  ok(count(main, /loadFile\(/g) >= 4, 'expected loadFile for both windows at creation and again on reload');
});

// ---------- bubble messages (REQ-057, REQ-059) ----------
t('REQ-056 message "I\'ve got a fresh look." when a new UI is applied', () => {
  ok(/I've got a fresh look\./.test(main) || /I\\'ve got a fresh look\./.test(main));
});
t('REQ-059 api-level failure shows an "app needs updating" message', () => {
  const i = main.indexOf("'api-level'");
  ok(i >= 0 || main.indexOf('"api-level"') >= 0, 'api-level reason not handled in main.js');
  ok(/app update|update the app|needs? (an )?(app )?updat/i.test(main), 'no app-needs-updating text');
});
t('REQ-057 other (non-silent) failures show a fallback message; silent ones do not', () => {
  ok(/\.silent\b/.test(main), 'result.silent is not looked at');
  ok(/using the one I have|built-in|couldn.t load/i.test(main), 'no UI fallback message text');
});

// ---------- network / navigation blocking (REQ-066) ----------
t('REQ-066 UI windows use the dedicated partition persist:blobby-ui', () => {
  ok(/partition\s*:\s*['"]persist:blobby-ui['"]/.test(main), 'partition not set in webPreferences');
  const wp = count(main, /webPreferences\s*:/g);
  const withPrefs = count(main, /webPreferences\s*:\s*prefs\b/g);
  ok(wp === 2 && withPrefs === 2 || count(main, /partition\s*:/g) >= 2, 'both windows must get the partition');
});
t('REQ-066 onBeforeRequest on that session cancels http, https, ws, wss', () => {
  ok(/session\.fromPartition\(\s*['"]persist:blobby-ui['"]\s*\)/.test(main) || /\.session\b/.test(main), 'UI session not obtained');
  const i = main.indexOf('onBeforeRequest');
  ok(i >= 0, 'no onBeforeRequest');
  const b = main.slice(i, i + 700);
  for (const p of ['http:', 'https:', 'ws:', 'wss:']) ok(b.includes(p), p + ' not blocked');
  ok(/cancel\s*:\s*true/.test(b), 'request not cancelled');
  ok(/file:|cancel\s*:\s*false|callback\(\s*\{\s*\}\s*\)/.test(b), 'other (file:) requests must be allowed');
});
t('REQ-066 default session (electron-updater) is not blocked', () => {
  ok(!/defaultSession[\s\S]{0,80}webRequest/.test(main), 'webRequest filter on defaultSession');
});
t('REQ-066 will-navigate is prevented on both windows', () => {
  const i = main.indexOf('will-navigate');
  ok(i >= 0, 'no will-navigate handler');
  ok(/preventDefault\(\)/.test(main.slice(i, i + 200)), 'navigation not prevented');
  ok(count(main, /will-navigate/g) >= 2 || /\[\s*win\s*,\s*panel\s*\]/.test(main), 'only one window covered');
});
t('REQ-066 setWindowOpenHandler denies new windows on both windows', () => {
  const i = main.indexOf('setWindowOpenHandler');
  ok(i >= 0, 'no setWindowOpenHandler');
  ok(/action\s*:\s*['"]deny['"]/.test(main.slice(i, i + 200)), 'not deny');
  ok(count(main, /setWindowOpenHandler/g) >= 2 || /\[\s*win\s*,\s*panel\s*\]/.test(main), 'only one window covered');
});
t('REQ-066 open:mail stays limited to Gmail URLs', () => {
  ok(/startsWith\(\s*['"]https:\/\/mail\.google\.com\/mail\/u\/['"]\s*\)/.test(main));
});

// ---------- script version (REQ-063) ----------
t('REQ-063 EXPECTED_SCRIPT_VERSION is 1 and a manifest expectedScriptVersion overrides it', () => {
  ok(/EXPECTED_SCRIPT_VERSION\s*=\s*1\b/.test(main), 'EXPECTED_SCRIPT_VERSION = 1 not found');
  ok(/expectedScriptVersion/.test(main), 'manifest expectedScriptVersion not used');
  ok(/typeof[^;\n]*expectedScriptVersion[^;\n]*['"]number['"]|Number\.isInteger\([^)]*expectedScriptVersion|isFinite\([^)]*expectedScriptVersion/.test(main),
    'override should apply only when expectedScriptVersion is a number');
});
t('REQ-063 main.js requires script-version.js and calls isScriptOutdated inside callApi', () => {
  ok(/require\(\s*['"]\.\/script-version(\.js)?['"]\s*\)/.test(main));
  ok(/isScriptOutdated\(/.test(fnBody('callApi')), 'isScriptOutdated not used in callApi');
});
t('REQ-063 isScriptOutdated runs after the JSON parse, not in the network-error path', () => {
  const b = fnBody('callApi');
  const parse = b.indexOf('JSON.parse');
  const chk = b.indexOf('isScriptOutdated(');
  ok(parse >= 0 && chk > parse, 'check must come after JSON.parse');
  const lastCatch = b.lastIndexOf('catch (err)');
  ok(lastCatch < 0 || chk < lastCatch, 'check placed inside the outer network catch');
});
t('REQ-063 status is called once at start (config present)', () => {
  const outside = main.replace(fnBody('callApi'), '');
  ok(/callApi\(\s*['"]status['"]\s*\)/.test(outside), "no callApi('status') at start");
});
t('REQ-006/060 ACTIONS is still the five fixed actions', () => {
  ok(/const ACTIONS = \['status', 'preview', 'sort', 'undo', 'changes'\];/.test(main));
});
t('REQ-007 the secret is only used in callApi to script.google.com', () => {
  ok(/hostname !== 'script\.google\.com'/.test(main));
  ok(count(main, /cfg\.token|\.token\b/g) <= 6, 'token referenced in many places');
});

// ---------- behaviour: callApi with a stubbed electron ----------
function loadMain(cfg) {
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'blobby-main-'));
  fs.writeFileSync(path.join(ud, 'config.json'), JSON.stringify(cfg));
  const noop = () => {};
  const winStub = () => ({ isDestroyed: () => false, isVisible: () => false, webContents: { send: noop, on: noop, once: noop, setWindowOpenHandler: noop }, setAlwaysOnTop: noop, loadFile: noop, on: noop, once: noop });
  const sess = { webRequest: { onBeforeRequest: noop }, setPermissionRequestHandler: noop };
  const electron = {
    app: { whenReady: () => ({ then: noop }), on: noop, quit: noop, getPath: () => ud, getVersion: () => '1.1.0', isPackaged: false },
    ipcMain: { on: noop, handle: noop },
    BrowserWindow: function () { return winStub(); },
    screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 800 } }) },
    shell: { openExternal: noop },
    session: { fromPartition: () => sess, defaultSession: sess },
    safeStorage: { isEncryptionAvailable: () => true, encryptString: s => Buffer.from(String(s)), decryptString: b => String(b) },
  };
  const req = Module.createRequire(path.join(APP, 'main.js'));
  const fakeRequire = id => (id === 'electron' ? electron : req(id));
  const src = main + '\n;return { callApi, setMood(f) { mood = f; } };';
  return new Function('require', '__dirname', '__filename', 'module', 'exports', src)(fakeRequire, APP, path.join(APP, 'main.js'), { exports: {} }, {});
}
const CFG = { url: 'https://script.google.com/macros/s/abc/exec', token: 'secret' };
async function withFetch(impl, fn) {
  const real = global.fetch; global.fetch = impl;
  try { return await fn(); } finally { global.fetch = real; }
}
const jsonReply = obj => async () => ({ text: async () => JSON.stringify(obj) });
function harness() {
  const m = loadMain(CFG); const msgs = [];
  m.setMood((mood, msg) => msgs.push(String(msg)));
  const warns = () => msgs.filter(s => /out of date|RELEASING|redeploy/i.test(s));
  return { api: m.callApi, warns };
}

t('REQ-063 behaviour: reply with no scriptVersion warns once per session, reply unchanged', async () => {
  const h = harness();
  await withFetch(jsonReply({ scanned: 3 }), async () => {
    const r1 = await h.api('status'); const r2 = await h.api('status');
    eq(r1, { scanned: 3 }); eq(r2, { scanned: 3 });
  });
  eq(h.warns().length, 1, 'warning count');
  ok(/RELEASING/.test(h.warns()[0]), 'message should point to RELEASING');
});
t('REQ-063 behaviour: scriptVersion lower than expected warns', async () => {
  const h = harness();
  await withFetch(jsonReply({ scriptVersion: 0, scanned: 1 }), () => h.api('status'));
  eq(h.warns().length, 1);
});
t('REQ-063 behaviour: scriptVersion equal to expected does not warn', async () => {
  const h = harness();
  await withFetch(jsonReply({ scriptVersion: 1, scanned: 1 }), async () => { await h.api('status'); await h.api('preview'); });
  eq(h.warns().length, 0);
});
t('REQ-063 behaviour: error reply with a current scriptVersion does not warn', async () => {
  const h = harness();
  await withFetch(jsonReply({ error: 'Wrong token', scriptVersion: 1 }), () => h.api('status'));
  eq(h.warns().length, 0);
});
t('REQ-063 behaviour: network failure (no reply) is not "outdated" and does not use up the one warning', async () => {
  const h = harness();
  const r = await withFetch(async () => { throw new Error('offline'); }, () => h.api('status'));
  ok(r && /Could not reach Google/.test(r.error), 'network error text changed');
  eq(h.warns().length, 0, 'false warning on network failure');
  await withFetch(jsonReply({ scanned: 1 }), () => h.api('status'));
  eq(h.warns().length, 1, 'later real outdated reply must still warn');
});
t('REQ-063 behaviour: non-JSON reply does not warn', async () => {
  const h = harness();
  const r = await withFetch(async () => ({ text: async () => '<html>login</html>' }), () => h.api('status'));
  ok(/did not return data/.test(r.error));
  eq(h.warns().length, 0);
});
t('REQ-063 behaviour: warning never blocks the action', async () => {
  const h = harness();
  const r = await withFetch(jsonReply({ scanned: 5, wouldMove: 2 }), () => h.api('preview'));
  eq(r, { scanned: 5, wouldMove: 2 });
});
t('REQ-006 behaviour: unknown action is refused without a network call', async () => {
  const h = harness(); let called = 0;
  const r = await withFetch(async () => { called++; return { text: async () => '{}' }; }, () => h.api('delete'));
  eq(r, { error: 'Unknown action' }); eq(called, 0);
});

// ---------- behaviour: ui:versions and ui:check-now (REQ-077..082, REQ-086) ----------
function loadIpc(opts) {
  opts = opts || {};
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'blobby-ipc-'));
  fs.writeFileSync(path.join(ud, 'config.json'), JSON.stringify(CFG));
  const noop = () => {};
  const handlers = {}, wins = [];
  const mk = () => {
    const w = { visible: false, loads: 0, hide: [], isDestroyed: () => false, isVisible: () => w.visible,
      webContents: { send: noop, on: noop, once: noop, setWindowOpenHandler: noop },
      setAlwaysOnTop: noop, loadFile() { w.loads++; }, on(ev, f) { if (ev === 'hide') w.hide.push(f); }, once: noop, show: noop, hideWin: noop, setBounds: noop, getBounds: () => ({ x: 0, y: 0, width: 1, height: 1 }) };
    wins.push(w); return w;
  };
  const sess = { webRequest: { onBeforeRequest: noop }, setPermissionRequestHandler: noop };
  const electron = {
    app: { whenReady: () => ({ then: noop }), on: noop, quit: noop, getPath: () => ud, getVersion: () => '1.3.0', isPackaged: false },
    ipcMain: { on: noop, handle: (n, f) => { handlers[n] = f; } },
    BrowserWindow: function () { return mk(); },
    screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 800 } }), getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 800 } }) },
    shell: { openExternal: noop },
    session: { fromPartition: () => sess, defaultSession: sess },
    safeStorage: { isEncryptionAvailable: () => true, encryptString: s => Buffer.from(String(s)), decryptString: b => String(b) },
  };
  const calls = [];
  const uiStub = {
    checkAndInstall: (a) => { calls.push(a); return opts.check ? opts.check(a) : Promise.resolve({ ok: true, changed: false }); },
    pickUiDir: () => ({ dir: APP, manifest: { uiVersion: 'abcdef0123' }, source: 'cache' }),
    clearCacheOnAppChange: noop,
  };
  const req = Module.createRequire(path.join(APP, 'main.js'));
  const fakeRequire = id => (id === 'electron' ? electron : /ui-update/.test(id) ? uiStub : req(id));
  const src = main + '\n;return { createWindows, setSource(s) { uiSource = s; }, setPending(v) { pendingUi = v; }, pending: () => pendingUi };';
  const api = new Function('require', '__dirname', '__filename', 'module', 'exports', src)(fakeRequire, APP, path.join(APP, 'main.js'), { exports: {} }, {});
  api.createWindows();
  return Object.assign(api, { handlers, calls, panel: wins[1], win: wins[0] });
}
const deferred = () => { let res; const p = new Promise(r => { res = r; }); return { p, res }; };

t('REQ-077 ui:versions is registered and returns app version, 7-char look code and source (cache)', async () => {
  const m = loadIpc();
  ok(typeof m.handlers['ui:versions'] === 'function', 'ui:versions handler missing');
  m.setSource({ dir: APP, manifest: { uiVersion: 'abcdef0123456' }, source: 'cache' });
  eq(await m.handlers['ui:versions'](), { app: '1.3.0', ui: 'abcdef0', source: 'cache' });
});
t('REQ-077 ui:versions with a null manifest (built in) gives ui null and does not throw', async () => {
  const m = loadIpc();
  ok(typeof m.handlers['ui:versions'] === 'function', 'ui:versions handler missing');
  m.setSource({ dir: APP, manifest: null, source: 'builtin' });
  eq(await m.handlers['ui:versions'](), { app: '1.3.0', ui: null, source: 'builtin' });
});
t('REQ-086 ui:versions returns no secret, url or config', async () => {
  const m = loadIpc();
  ok(typeof m.handlers['ui:versions'] === 'function', 'ui:versions handler missing');
  const r = await m.handlers['ui:versions']();
  eq(Object.keys(r).sort(), ['app', 'source', 'ui']);
  const s = JSON.stringify(r);
  ok(!s.includes(CFG.token) && !s.includes('script.google.com') && !/token|secret/i.test(s), 'secret or url leaked');
});
t('REQ-077/086 preload exposes getVersions and checkUiNow via ipcRenderer.invoke, no arguments passed on', () => {
  const pre = fs.readFileSync(path.join(APP, 'preload.js'), 'utf8');
  ok(/getVersions\s*:\s*\(\s*\)\s*=>\s*ipcRenderer\.invoke\(\s*['"]ui:versions['"]\s*\)/.test(pre), 'getVersions missing');
  ok(/checkUiNow\s*:\s*\(\s*\)\s*=>\s*ipcRenderer\.invoke\(\s*['"]ui:check-now['"]\s*\)/.test(pre), 'checkUiNow missing');
});

async function checkNow(m) { ok(typeof m.handlers['ui:check-now'] === 'function', 'ui:check-now handler missing'); return m.handlers['ui:check-now'](); }

t('REQ-079 ui:check-now: nothing new gives status latest and pendingUi stays false', async () => {
  const m = loadIpc({ check: async () => ({ ok: true, changed: false }) });
  m.calls.length = 0;
  eq(await checkNow(m), { status: 'latest' });
  eq(m.pending(), false);
});
t('REQ-078/080 ui:check-now: new look gives ready, sets pendingUi, uses the existing checkAndInstall once', async () => {
  const m = loadIpc({ check: async () => ({ ok: true, changed: true }) });
  m.calls.length = 0;
  eq(await checkNow(m), { status: 'ready' });
  eq(m.pending(), true);
  eq(m.calls.length, 1);
  ok(typeof m.calls[0].userDataDir === 'string' && m.calls[0].userDataDir, 'userDataDir not passed');
});
t('REQ-078 ui:check-now passes a short retryMs so the button does not wait 30 s', async () => {
  const m = loadIpc();
  m.calls.length = 0;
  await checkNow(m);
  const r = m.calls[0].retryMs;
  ok(Number.isFinite(r) && r > 0 && r <= 5000, 'retryMs should be a small positive number, got ' + r);
});
t('REQ-080 ui:check-now never applies the look while the sheet is open; applies on hide', async () => {
  const m = loadIpc({ check: async () => ({ ok: true, changed: true }) });
  m.panel.visible = true;
  const before = m.win.loads + m.panel.loads;
  await checkNow(m);
  eq(m.win.loads + m.panel.loads, before, 'windows reloaded inside the handler');
  eq(m.pending(), true);
  ok(m.panel.hide.length >= 1, 'panel hide handler not registered');
  m.panel.visible = false;
  m.panel.hide.forEach(f => f());
  eq(m.win.loads + m.panel.loads, before + 2, 'both windows should reload on hide');
  eq(m.pending(), false);
});
t('REQ-080 ui:check-now does not reload even when the panel is hidden (apply is left to the hide event)', async () => {
  const m = loadIpc({ check: async () => ({ ok: true, changed: true }) });
  m.panel.visible = false;
  const before = m.win.loads + m.panel.loads;
  await checkNow(m);
  eq(m.win.loads + m.panel.loads, before);
});
t('REQ-079 ui:check-now: look already fetched but not yet applied (changed false, pendingUi true) gives ready', async () => {
  const m = loadIpc({ check: async () => ({ ok: true, changed: false }) });
  m.setPending(true);
  eq(await checkNow(m), { status: 'ready' });
  eq(m.pending(), true);
});
t('REQ-079 ui:check-now: api-level failure gives needs-app-update', async () => {
  const m = loadIpc({ check: async () => ({ ok: false, reason: 'api-level' }) });
  eq(await checkNow(m), { status: 'needs-app-update' });
  eq(m.pending(), false);
});
t('REQ-079 ui:check-now: other failures (fetch, hash, silent or not) give failed, never throw', async () => {
  for (const r of [{ ok: false, reason: 'fetch' }, { ok: false, reason: 'hash', silent: true }, { ok: false }]) {
    const m = loadIpc({ check: async () => r });
    eq(await checkNow(m), { status: 'failed' });
    eq(m.pending(), false);
  }
});
t('REQ-079 ui:check-now: a thrown error gives failed', async () => {
  const m = loadIpc({ check: async () => { throw new Error('boom'); } });
  eq(await checkNow(m), { status: 'failed' });
});
t('REQ-081 ui:check-now: a second press during a run returns busy and starts no second download', async () => {
  const d = deferred();
  const m = loadIpc({ check: () => d.p });
  m.calls.length = 0;
  const first = checkNow(m);
  const second = await checkNow(m);
  eq(second, { status: 'busy' });
  eq(m.calls.length, 1, 'checkAndInstall started twice');
  d.res({ ok: true, changed: false });
  eq(await first, { status: 'latest' });
});
t('REQ-081 ui:check-now: busy flag is cleared after success, after failure and after a throw', async () => {
  const seq = [() => Promise.reject(new Error('x')), () => Promise.resolve({ ok: false, reason: 'fetch' }), () => Promise.resolve({ ok: true, changed: false })];
  let i = 0;
  const m = loadIpc({ check: () => seq[i++]() });
  eq(await checkNow(m), { status: 'failed' });
  eq(await checkNow(m), { status: 'failed' });
  eq(await checkNow(m), { status: 'latest' });
});
t('REQ-086 ui:check-now takes no input, returns only status, and logs nothing with the secret', async () => {
  const logs = [];
  const real = {}; for (const k of ['log', 'error', 'warn', 'info']) { real[k] = console[k]; console[k] = (...a) => logs.push(a.map(String).join(' ')); }
  try {
    for (const r of [{ ok: true, changed: true }, { ok: false, reason: 'fetch' }, { ok: false, reason: 'api-level' }]) {
      const m = loadIpc({ check: async () => r });
      const out = await checkNow(m);
      eq(Object.keys(out), ['status']);
      ok(!JSON.stringify(out).includes(CFG.token));
    }
  } finally { for (const k in real) console[k] = real[k]; }
  ok(!logs.some(l => l.includes(CFG.token) || l.includes('script.google.com')), 'secret or url logged');
});
t('REQ-078 manual check adds no second download path: main.js calls checkAndInstall from ui:check-now', () => {
  const i = main.indexOf("'ui:check-now'");
  ok(i >= 0, 'ui:check-now not in main.js');
  ok(/checkAndInstall\(/.test(main.slice(i, i + 900)), 'checkAndInstall not called by the handler');
  ok(!/tryApplyUi\(\)/.test(main.slice(i, i + 900).split(/\nipcMain\./)[0]), 'handler must not call tryApplyUi');
});

// ---------- T-14: version 1.3.0, build.files covers every local require (REQ-085, REQ-105) ----------
const PKG = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8'));
const NEW_MODULES = ['google-auth.js', 'gmail-client.js', 'classify.js', 'sorter.js', 'move-log.js'];
const localRequires = (file) => {
  const src = fs.readFileSync(path.join(APP, file), 'utf8');
  return [...src.matchAll(/require\(\s*['"](\.\/[^'"]+)['"]\s*\)/g)].map(m => { const n = m[1].replace(/^\.\//, ''); return /\.\w+$/.test(n) ? n : n + '.js'; });
};
// Local requires of main.js and of the modules it loads (one level deep) that are missing from `files`.
function unlisted(files) {
  const first = localRequires('main.js');
  const all = new Set(first);
  first.forEach(f => { if (fs.existsSync(path.join(APP, f))) localRequires(f).forEach(x => all.add(x)); });
  return [...all].filter(f => !files.includes(f));
}
t('REQ-085 package.json version is 1.3.0', () => { eq(PKG.version, '1.3.0'); });
t('REQ-105 build.files lists every new module and still lists the old files', () => {
  const files = PKG.build.files;
  for (const f of NEW_MODULES.concat(['main.js', 'preload.js', 'ui-update.js', 'script-version.js', 'index.html', 'renderer.js', 'panel.html', 'panel.js', 'package.json'])) {
    ok(files.includes(f), f + ' not in build.files');
  }
  for (const f of NEW_MODULES) ok(fs.existsSync(path.join(APP, f)), f + ' missing on disk');
});
t('REQ-105 every local require() in main.js, and in the modules it loads, is in build.files', () => {
  const missing = unlisted(PKG.build.files);
  ok(missing.length === 0, 'not in build.files: ' + missing.join(', '));
});
t('REQ-105 main.js loads the engine modules (so the check above has something to check)', () => {
  const r = localRequires('main.js');
  for (const f of ['google-auth.js', 'gmail-client.js', 'sorter.js', 'move-log.js']) ok(r.includes(f), f + ' is not required by main.js');
  ok(localRequires('sorter.js').includes('classify.js'), 'sorter.js should load classify.js');
});
t('REQ-105 the check fails when a module is removed from build.files', () => {
  for (const f of NEW_MODULES) {
    const without = PKG.build.files.filter(x => x !== f);
    ok(unlisted(without).includes(f), f + ': removing it from build.files is not detected');
  }
});
t('REQ-105 every new module loads under plain node without electron and without network', () => {
  const real = global.fetch; let called = 0; global.fetch = () => { called++; throw new Error('network on require'); };
  try { NEW_MODULES.forEach(f => require(path.join(APP, f))); } finally { global.fetch = real; }
  eq(called, 0);
});
t('REQ-105 no new npm dependency', () => {
  eq(Object.keys(PKG.dependencies).sort(), ['electron-updater']);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); }
    catch (e) { fail++; console.log('FAIL ' + name + ' -> ' + e.message); }
  }
  console.log(tests.length + ' tests, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
