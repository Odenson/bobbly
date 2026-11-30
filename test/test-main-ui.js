// Run: node test/test-main-ui.js
// Static source checks of desktop-app/main.js (Electron cannot run here), plus a behavioural
// check of callApi (main.js is loaded with a stubbed electron module).
// REQ-056 (apply when idle), REQ-057/059 (bubble messages), REQ-060 (built-in preload/main/ACTIONS),
// REQ-063 (script-version warning), REQ-066 (UI windows blocked), REQ-050 (4 h timer), REQ-006.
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

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); }
    catch (e) { fail++; console.log('FAIL ' + name + ' -> ' + e.message); }
  }
  console.log(tests.length + ' tests, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
