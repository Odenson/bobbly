// Run: node test/test-ui-update.js
// REQ-055, 057, 058, 059, 065 and the T-15 packaging check.
// Tests desktop-app/ui-update.js (no Electron) with temp dirs and a fake fetch.
// Assumption: a fake fetch signals an HTTP error by rejecting with an Error that has
// a numeric `status`; a plain network error is an Error with no `status`.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const APP = path.join(__dirname, '..', 'desktop-app');
let fail = 0;
const tests = [];
function t(name, fn) { tests.push([name, fn]); }
function ok(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function eq(a, b, m) { if (a !== b) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); }
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

let U;
try { U = require(path.join(APP, 'ui-update.js')); }
catch (e) { console.log('FAIL load desktop-app/ui-update.js -> ' + e.message); U = null; }

const CSP_STR = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'";
const meta = '<meta http-equiv="Content-Security-Policy" content="' + CSP_STR + '">';
const page = (js, extra) => '<!doctype html><html><head>' + meta + (extra || '') + '</head><body><script src="' + js + '"></script></body></html>';
const GOOD = {
  'index.html': page('renderer.js'),
  'renderer.js': 'console.log(1);',
  'panel.html': page('panel.js'),
  'panel.js': 'console.log(2);',
};
const NAMES = ['index.html', 'renderer.js', 'panel.html', 'panel.js'];

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'blobby-ui-')); }
function manifestFor(files, ver, over) {
  const f = {};
  for (const n of NAMES) f[n] = sha(Buffer.from(files[n]));
  return Object.assign({ uiVersion: ver, apiLevel: 3, expectedScriptVersion: 1, files: f }, over || {});
}
const BASE = 'https://raw.githubusercontent.com/Odenson/bobbly/ui-published/';
// A fake "server": returns a fetchFn and records calls.
function server(ver, files, opts) {
  opts = opts || {};
  const m = opts.manifest || manifestFor(files, ver, opts.manifestOver);
  const map = {};
  map[BASE + 'latest.json'] = Buffer.from(JSON.stringify({ uiVersion: ver }));
  map[BASE + ver + '/ui-manifest.json'] = Buffer.from(JSON.stringify(m));
  for (const n of NAMES) map[BASE + ver + '/' + n] = Buffer.from(files[n]);
  const s = { calls: [], failFirst: opts.failFirst || 0, always: opts.always || null };
  s.fetchFn = async (url) => {
    s.calls.push(url);
    if (s.always) throw s.always();
    if (s.failFirst > 0) { s.failFirst--; throw new Error('network down'); }
    if (!map[url]) { const e = new Error('HTTP 404'); e.status = 404; throw e; }
    return map[url];
  };
  s.map = map;
  return s;
}
const sleep = async () => {};
const netErr = () => new Error('getaddrinfo ENOTFOUND');
const httpErr = () => { const e = new Error('HTTP 500'); e.status = 500; return e; };
const V1 = 'abc1234', V2 = 'def5678';
function seedCache(userData, ver, files, over) {
  const d = path.join(userData, 'ui', ver);
  fs.mkdirSync(d, { recursive: true });
  for (const n of NAMES) fs.writeFileSync(path.join(d, n), files[n]);
  fs.writeFileSync(path.join(d, 'ui-manifest.json'), JSON.stringify(manifestFor(files, ver, over)));
  return d;
}
const run = (userData, srv) => U.checkAndInstall({ fetchFn: srv.fetchFn, userDataDir: userData, sleep });

// ---- packaging (T-15) ----
t('REQ-055 package.json build.files lists ui-update.js and script-version.js and the four UI files', () => {
  const p = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8'));
  const f = p.build.files;
  for (const n of ['ui-update.js', 'script-version.js'].concat(NAMES, ['main.js', 'preload.js'])) ok(f.includes(n), 'missing ' + n);
});

// ---- constants ----
t('REQ-065 CSP constant equals built-in string', () => eq(U.CSP, CSP_STR));
t('REQ-055 UI_FILES, SIZE_CAP, API_LEVEL, BASE exported', () => {
  eq(JSON.stringify(U.UI_FILES), JSON.stringify(NAMES));
  eq(U.SIZE_CAP, 1048576);
  eq(U.API_LEVEL, 5); // REQ-082
  eq(U.BASE, BASE);
});

// ---- REQ-058 validators ----
t('REQ-058 validUiVersion accepts 7-40 lowercase hex', () => {
  ok(U.validUiVersion('abc1234')); ok(U.validUiVersion('a'.repeat(40)));
});
t('REQ-058 validUiVersion rejects bad values', () => {
  for (const v of ['abc123', 'a'.repeat(41), 'ABC1234', 'abc123g', '../abc1234', 'abc1234/', '', null, undefined, 1234567])
    ok(!U.validUiVersion(v), 'accepted ' + v);
});
t('REQ-058 validFileName accepts only the four names', () => { for (const n of NAMES) ok(U.validFileName(n)); });
t('REQ-058 validFileName rejects path-like and unknown names', () => {
  for (const n of ['../index.html', 'a/index.html', 'index.html/', '..\\index.html', 'main.js', 'preload.js', 'INDEX.HTML', '', 'ui-manifest.json', '..'])
    ok(!U.validFileName(n), 'accepted ' + n);
});
t('REQ-058 validUrl accepts https raw.githubusercontent.com', () => ok(U.validUrl(BASE + 'latest.json')));
t('REQ-058 validUrl rejects wrong host, scheme, lookalikes', () => {
  for (const u of ['https://evil.com/x', 'http://raw.githubusercontent.com/x', 'https://raw.githubusercontent.com.evil.com/x',
    'https://evil.com/raw.githubusercontent.com/x', 'https://github.com/x', 'ftp://raw.githubusercontent.com/x', 'file:///etc/passwd', 'not a url', ''])
    ok(!U.validUrl(u), 'accepted ' + u);
});
t('REQ-058 withinSizeCap: 1 MB ok, 1 MB + 1 rejected', () => {
  ok(U.withinSizeCap(Buffer.alloc(1048576)));
  ok(!U.withinSizeCap(Buffer.alloc(1048577)));
});
t('REQ-055 verifyFile accepts matching hash, rejects tampered', () => {
  const b = Buffer.from('hello');
  ok(U.verifyFile(b, sha(b)));
  ok(!U.verifyFile(Buffer.from('hellO'), sha(b)));
  ok(!U.verifyFile(b, 'x'));
});

// ---- REQ-065 checkCsp ----
const bad = (name, html) => t('REQ-065 checkCsp rejects ' + name, () => {
  const r = U.checkCsp(html); eq(r.ok, false); ok(r.reason, 'reason expected');
});
t('REQ-065 checkCsp accepts a good page', () => eq(U.checkCsp(GOOD['index.html']).ok, true));
t('REQ-065 current built-in index.html passes checkCsp', () => {
  const r = U.checkCsp(fs.readFileSync(path.join(APP, 'index.html'), 'utf8')); eq(r.ok, true, r.reason);
});
t('REQ-065 current built-in panel.html passes checkCsp', () => {
  const r = U.checkCsp(fs.readFileSync(path.join(APP, 'panel.html'), 'utf8')); eq(r.ok, true, r.reason);
});
bad('missing CSP', '<html><head></head><body><script src="a.js"></script></body></html>');
bad('loosened CSP (unsafe-inline script)', page('a.js').replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"));
bad('loosened CSP (default-src *)', page('a.js').replace("default-src 'self'", 'default-src *'));
bad('duplicate CSP', '<html><head>' + meta + meta + '</head><body></body></html>');
bad('inline script', page('a.js', '<script>alert(1)</script>'));
bad('<base>', page('a.js', '<base href="x/">'));
bad('<iframe>', page('a.js', '<iframe src="x.html"></iframe>'));
bad('<object>', page('a.js', '<object data="x"></object>'));
bad('<embed>', page('a.js', '<embed src="x">'));
bad('http URL', page('a.js', '<img src="http://evil.com/a.png">'));
bad('https URL', page('a.js', '<a href="https://evil.com/">x</a>'));
bad('HTTPS URL in upper case', page('a.js', '<a href="HTTPS://evil.com/">x</a>'));

// ---- validManifest ----
t('REQ-055 validManifest accepts a good manifest', () => ok(U.validManifest(manifestFor(GOOD, V1))));
t('REQ-055 validManifest rejects bad shapes', () => {
  const g = () => manifestFor(GOOD, V1);
  const cases = [null, 'x', {}, Object.assign(g(), { uiVersion: 'zz' }), Object.assign(g(), { apiLevel: 'two' }),
    Object.assign(g(), { apiLevel: 1.5 }), Object.assign(g(), { expectedScriptVersion: undefined })];
  let m = g(); delete m.files['panel.js']; cases.push(m);
  m = g(); m.files['evil.js'] = 'a'.repeat(64); cases.push(m);
  m = g(); m.files['panel.js'] = 'nothex'; cases.push(m);
  m = g(); m.files['../x'] = 'a'.repeat(64); cases.push(m);
  cases.forEach((c, i) => ok(!U.validManifest(c), 'case ' + i + ' accepted'));
});

// ---- checkAndInstall ----
t('REQ-055 good manifest and files are installed into ui/<uiVersion>/', async () => {
  const ud = tmp(); const s = server(V1, GOOD);
  const r = await run(ud, s);
  eq(r.ok, true, r.reason); eq(r.changed, true); eq(r.uiVersion, V1);
  const d = path.join(ud, 'ui', V1);
  for (const n of NAMES) eq(fs.readFileSync(path.join(d, n), 'utf8'), GOOD[n]);
  ok(fs.existsSync(path.join(d, 'ui-manifest.json')), 'manifest saved');
  ok(!fs.readdirSync(path.join(ud, 'ui')).some(x => x.startsWith('.tmp-')), 'temp folder left');
});
t('REQ-055 files are fetched from the same <uiVersion>/ folder as the manifest', async () => {
  const ud = tmp(); const s = server(V1, GOOD); await run(ud, s);
  for (const n of NAMES) ok(s.calls.includes(BASE + V1 + '/' + n), 'not fetched ' + n);
  ok(s.calls.every(u => U.validUrl(u)), 'invalid url fetched');
});
t('REQ-055 already-installed verified version: ok, not changed, files not refetched', async () => {
  const ud = tmp(); seedCache(ud, V1, GOOD); const s = server(V1, GOOD);
  const r = await run(ud, s);
  eq(r.ok, true); eq(r.changed, false);
  ok(!s.calls.some(u => u.endsWith('renderer.js')), 'refetched files');
});
t('REQ-055 tampered file is rejected and nothing is installed', async () => {
  const ud = tmp(); const s = server(V1, GOOD);
  s.map[BASE + V1 + '/renderer.js'] = Buffer.from('evil();');
  const r = await run(ud, s);
  eq(r.ok, false); eq(r.reason, 'hash'); eq(r.silent, false);
  ok(!fs.existsSync(path.join(ud, 'ui', V1)), 'installed anyway');
});
t('REQ-057 hash failure is retried once (two attempts at the manifest)', async () => {
  const ud = tmp(); const s = server(V1, GOOD);
  s.map[BASE + V1 + '/renderer.js'] = Buffer.from('evil();');
  await run(ud, s);
  eq(s.calls.filter(u => u.endsWith('ui-manifest.json')).length, 2);
});
t('REQ-057 retry delay goes through the injected sleep', async () => {
  const ud = tmp(); const s = server(V1, GOOD, { failFirst: 1 }); let slept = 0;
  const r = await U.checkAndInstall({ fetchFn: s.fetchFn, userDataDir: ud, sleep: async () => { slept++; } });
  eq(r.ok, true); eq(slept, 1);
});
t('REQ-057 one failed fetch then success: ok, no error', async () => {
  const ud = tmp(); const s = server(V1, GOOD, { failFirst: 1 });
  const r = await run(ud, s);
  eq(r.ok, true, r.reason); eq(r.changed, true);
  ok(fs.existsSync(path.join(ud, 'ui', V1, 'index.html')));
});
t('REQ-057 two failures with no cache: error, not silent', async () => {
  const ud = tmp(); const s = server(V1, GOOD, { always: netErr });
  const r = await run(ud, s);
  eq(r.ok, false); eq(r.reason, 'fetch'); eq(r.silent, false);
});
t('REQ-057 plain network error with a verified cache: silent', async () => {
  const ud = tmp(); seedCache(ud, V1, GOOD); const s = server(V2, GOOD, { always: netErr });
  const r = await run(ud, s);
  eq(r.ok, false); eq(r.reason, 'fetch'); eq(r.silent, true);
});
t('REQ-057 HTTP error with a verified cache: not silent', async () => {
  const ud = tmp(); seedCache(ud, V1, GOOD); const s = server(V2, GOOD, { always: httpErr });
  const r = await run(ud, s);
  eq(r.ok, false); eq(r.silent, false);
});
t('REQ-057 404 for the new folder (CDN lag) with a cache: not silent after retry', async () => {
  const ud = tmp(); seedCache(ud, V1, GOOD); const s = server(V2, GOOD);
  delete s.map[BASE + V2 + '/ui-manifest.json'];
  const r = await run(ud, s);
  eq(r.ok, false); eq(r.silent, false);
});
t('REQ-057 failed update keeps the previous good version and its files', async () => {
  const ud = tmp(); seedCache(ud, V1, GOOD);
  const s = server(V2, GOOD); s.map[BASE + V2 + '/panel.js'] = Buffer.from('evil');
  const r = await run(ud, s);
  eq(r.ok, false);
  eq(fs.readFileSync(path.join(ud, 'ui', V1, 'panel.js'), 'utf8'), GOOD['panel.js']);
  ok(!fs.existsSync(path.join(ud, 'ui', V2)), 'bad version installed');
  eq(U.pickUiDir({ userDataDir: ud, builtinDir: APP }).dir, path.join(ud, 'ui', V1));
});
t('REQ-059 higher apiLevel: reason api-level, nothing installed, no retry', async () => {
  const ud = tmp(); const s = server(V1, GOOD, { manifestOver: { apiLevel: 6 } }); let slept = 0;
  const r = await U.checkAndInstall({ fetchFn: s.fetchFn, userDataDir: ud, sleep: async () => { slept++; } });
  eq(r.ok, false); eq(r.reason, 'api-level'); eq(slept, 0);
  eq(s.calls.filter(u => u.endsWith('ui-manifest.json')).length, 1);
  ok(!s.calls.some(u => u.endsWith('renderer.js')), 'downloaded files for a too-new UI');
  ok(!fs.existsSync(path.join(ud, 'ui', V1)), 'installed');
});
t('REQ-059 equal apiLevel is accepted', async () => {
  const ud = tmp(); const r = await run(ud, server(V1, GOOD, { manifestOver: { apiLevel: U.API_LEVEL } }));
  eq(r.ok, true, r.reason);
});
t('REQ-058 bad uiVersion in latest.json is rejected, no folder made', async () => {
  const ud = tmp(); const s = server(V1, GOOD);
  s.map[BASE + 'latest.json'] = Buffer.from(JSON.stringify({ uiVersion: '../../etc' }));
  const r = await run(ud, s);
  eq(r.ok, false); eq(r.silent, false);
  ok(!fs.existsSync(path.join(ud, 'etc')));
  ok(!s.calls.some(u => u.includes('..')), 'fetched traversal url');
});
t('REQ-058 invalid manifest is rejected', async () => {
  const ud = tmp(); const m = manifestFor(GOOD, V1); m.files['evil.js'] = 'a'.repeat(64);
  const r = await run(ud, server(V1, GOOD, { manifest: m }));
  eq(r.ok, false); eq(r.reason, 'manifest');
});
t('REQ-058 manifest naming a different uiVersion than latest.json is rejected', async () => {
  const ud = tmp(); const r = await run(ud, server(V1, GOOD, { manifestOver: { uiVersion: V2 } }));
  eq(r.ok, false); ok(!fs.existsSync(path.join(ud, 'ui', V2)));
});
t('REQ-058 oversize file is rejected (size)', async () => {
  const ud = tmp(); const files = Object.assign({}, GOOD, { 'renderer.js': 'x'.repeat(1048577) });
  const r = await run(ud, server(V1, files));
  eq(r.ok, false); eq(r.reason, 'size'); ok(!fs.existsSync(path.join(ud, 'ui', V1)));
});
t('REQ-065 downloaded HTML with loosened CSP is rejected (csp), even with a matching hash', async () => {
  const ud = tmp();
  const files = Object.assign({}, GOOD, { 'index.html': page('renderer.js').replace("script-src 'self'", "script-src *") });
  const r = await run(ud, server(V1, files));
  eq(r.ok, false); eq(r.reason, 'csp'); ok(!fs.existsSync(path.join(ud, 'ui', V1)));
});
t('REQ-065 downloaded HTML with inline script is rejected (csp)', async () => {
  const ud = tmp();
  const files = Object.assign({}, GOOD, { 'panel.html': page('panel.js', '<script>x()</script>') });
  const r = await run(ud, server(V1, files));
  eq(r.ok, false); eq(r.reason, 'csp');
});
t('REQ-057 only the last good and the new version are kept after an install', async () => {
  const ud = tmp(); const V0 = '0123456';
  seedCache(ud, V0, GOOD); seedCache(ud, V1, GOOD);
  const files2 = Object.assign({}, GOOD, { 'renderer.js': 'console.log(3);' });
  const r = await run(ud, server(V2, files2));
  eq(r.ok, true, r.reason);
  const left = fs.readdirSync(path.join(ud, 'ui')).filter(x => !x.startsWith('.')).sort();
  eq(left.includes(V2), true); eq(left.includes(V0), false); ok(left.length <= 2, 'kept ' + left);
});

// ---- pickUiDir ----
t('REQ-055 pickUiDir with no cache returns built-in', () => {
  const r = U.pickUiDir({ userDataDir: tmp(), builtinDir: APP });
  eq(r.dir, APP); eq(r.source, 'builtin'); eq(r.manifest, null);
});
t('REQ-055 pickUiDir returns the newest verified cache', () => {
  const ud = tmp(); seedCache(ud, V1, GOOD);
  const d2 = seedCache(ud, V2, GOOD);
  const old = new Date(Date.now() - 86400000); fs.utimesSync(path.join(ud, 'ui', V1), old, old);
  fs.utimesSync(path.join(ud, 'ui', V1, 'ui-manifest.json'), old, old);
  const r = U.pickUiDir({ userDataDir: ud, builtinDir: APP });
  eq(r.source, 'cache'); eq(r.dir, d2); eq(r.manifest.uiVersion, V2);
});
t('REQ-055 pickUiDir falls back when a cached file is tampered', () => {
  const ud = tmp(); const d = seedCache(ud, V1, GOOD);
  fs.writeFileSync(path.join(d, 'renderer.js'), 'evil();');
  eq(U.pickUiDir({ userDataDir: ud, builtinDir: APP }).source, 'builtin');
});
t('REQ-065 pickUiDir re-checks CSP: cached HTML with loosened CSP is skipped', () => {
  const ud = tmp(); const files = Object.assign({}, GOOD, { 'index.html': page('renderer.js').replace("script-src 'self'", "script-src *") });
  seedCache(ud, V1, files); // hashes match, CSP does not
  eq(U.pickUiDir({ userDataDir: ud, builtinDir: APP }).source, 'builtin');
});
t('REQ-055 pickUiDir falls back when a cached file is missing', () => {
  const ud = tmp(); const d = seedCache(ud, V1, GOOD); fs.unlinkSync(path.join(d, 'panel.js'));
  eq(U.pickUiDir({ userDataDir: ud, builtinDir: APP }).source, 'builtin');
});
t('REQ-055 pickUiDir falls back when the cache manifest is corrupt', () => {
  const ud = tmp(); const d = seedCache(ud, V1, GOOD); fs.writeFileSync(path.join(d, 'ui-manifest.json'), '{nope');
  eq(U.pickUiDir({ userDataDir: ud, builtinDir: APP }).source, 'builtin');
});
t('REQ-059 pickUiDir skips a cache whose apiLevel is higher than the app', () => {
  const ud = tmp(); seedCache(ud, V1, GOOD, { apiLevel: 6 });
  eq(U.pickUiDir({ userDataDir: ud, builtinDir: APP }).source, 'builtin');
});
t('REQ-055 pickUiDir uses an older good cache when the newest is bad', () => {
  const ud = tmp(); const d1 = seedCache(ud, V1, GOOD); const d2 = seedCache(ud, V2, GOOD);
  const old = new Date(Date.now() - 86400000);
  fs.utimesSync(d1, old, old); fs.utimesSync(path.join(d1, 'ui-manifest.json'), old, old);
  fs.writeFileSync(path.join(d2, 'panel.js'), 'evil();');
  eq(U.pickUiDir({ userDataDir: ud, builtinDir: APP }).dir, d1);
});

// ---- clearCacheOnAppChange (REQ-055: stale cache must not shadow a newer built-in UI) ----
t('REQ-055 clearCacheOnAppChange is exported', () => {
  eq(typeof U.clearCacheOnAppChange, 'function');
});
t('REQ-055 clearCacheOnAppChange: changed app version wipes userData/ui and writes .appver', () => {
  const ud = tmp(); seedCache(ud, V1, GOOD); seedCache(ud, V2, GOOD);
  fs.writeFileSync(path.join(ud, 'ui', '.appver'), '1.0.0');
  U.clearCacheOnAppChange({ userDataDir: ud, appVersion: '1.1.0' });
  const left = fs.readdirSync(path.join(ud, 'ui')).filter(n => n !== '.appver');
  eq(left.length, 0, 'cache folders left: ' + left.join(','));
  eq(fs.readFileSync(path.join(ud, 'ui', '.appver'), 'utf8'), '1.1.0');
  eq(U.pickUiDir({ userDataDir: ud, builtinDir: APP }).source, 'builtin');
});
t('REQ-055 clearCacheOnAppChange: same app version keeps the cache', () => {
  const ud = tmp(); const d = seedCache(ud, V1, GOOD);
  fs.writeFileSync(path.join(ud, 'ui', '.appver'), '1.1.0');
  U.clearCacheOnAppChange({ userDataDir: ud, appVersion: '1.1.0' });
  ok(fs.existsSync(path.join(d, 'index.html')), 'cache folder was removed');
  eq(fs.readFileSync(path.join(ud, 'ui', '.appver'), 'utf8'), '1.1.0');
  eq(U.pickUiDir({ userDataDir: ud, builtinDir: APP }).source, 'cache');
});
t('REQ-055 clearCacheOnAppChange: first run (no .appver, no ui folder) writes the marker and does not throw', () => {
  const ud = tmp();
  U.clearCacheOnAppChange({ userDataDir: ud, appVersion: '1.1.0' });
  eq(fs.readFileSync(path.join(ud, 'ui', '.appver'), 'utf8'), '1.1.0');
});
t('REQ-055 clearCacheOnAppChange: touches only userData/ui (config.json survives)', () => {
  const ud = tmp(); seedCache(ud, V1, GOOD);
  fs.writeFileSync(path.join(ud, 'config.json'), '{"url":"u","token":"t"}');
  fs.writeFileSync(path.join(ud, 'ui', '.appver'), '1.0.0');
  U.clearCacheOnAppChange({ userDataDir: ud, appVersion: '2.0.0' });
  eq(fs.readFileSync(path.join(ud, 'config.json'), 'utf8'), '{"url":"u","token":"t"}');
});
t('REQ-055 clearCacheOnAppChange: a cache installed after the wipe survives the next start of the same version', () => {
  const ud = tmp();
  U.clearCacheOnAppChange({ userDataDir: ud, appVersion: '1.1.0' });
  const d = seedCache(ud, V1, GOOD);
  U.clearCacheOnAppChange({ userDataDir: ud, appVersion: '1.1.0' });
  ok(fs.existsSync(path.join(d, 'index.html')), 'cache removed on same-version start');
});

t('REQ-055 look check uses the injected Electron net.fetch, not Node fetch', async () => {
  const urls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('Node fetch must not be used'); };
  try {
    const nf = async (u) => { urls.push(u); return { status: 404, body: (async function* () {})() }; };
    const r = await U.checkAndInstall({ netFetch: nf, userDataDir: tmp(), sleep: async () => {}, retryMs: 0 });
    ok(urls.length > 0 && urls[0].startsWith(BASE), 'injected fetch not called with the ui-published address');
    ok(!/Node fetch/.test(JSON.stringify(r)), 'Node fetch was used');
  } finally { globalThis.fetch = orig; }
});

(async () => {
  for (const [name, fn] of tests) {
    if (!U && !name.includes('package.json')) { fail++; console.log('FAIL ' + name + ' -> ui-update.js missing'); continue; }
    try { await fn(); console.log('ok   ' + name); }
    catch (e) { fail++; console.log('FAIL ' + name + ' -> ' + e.message); }
  }
  console.log(tests.length + ' tests, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
