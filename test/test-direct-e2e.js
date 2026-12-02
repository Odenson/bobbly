// Run: node test/test-direct-e2e.js
// T-16 (gmail-in-app): the direct engine end to end through main.js callApi with the REAL sorter, gmail-client
// and move-log; only electron, google-auth and the network (fetch) are stubbed.
// REQ-087 (direct engine works), REQ-094 (same reply fields), REQ-096/REQ-099 (preview writes nothing), REQ-088 (script engine untouched).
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

const hdr = (n, v) => ({ name: n, value: v });
const THREADS = {
  t1: [hdr('From', 'Deals <promo@shop.example>'), hdr('Subject', 'Big sale'), hdr('List-Unsubscribe', '<mailto:u@shop.example>'), hdr('Date', 'Mon, 01 Jan 2024 10:00:00 +0000')],
  t2: [hdr('From', 'Friend <friend@example.com>'), hdr('Subject', 'Lunch?'), hdr('Date', 'Mon, 01 Jan 2024 11:00:00 +0000')],
};

function boot(cfg) {
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'blobby-e2e-'));
  if (cfg) fs.writeFileSync(path.join(ud, 'config.json'), JSON.stringify(cfg));
  const noop = () => {};
  const sess = { webRequest: { onBeforeRequest: noop }, setPermissionRequestHandler: noop };
  const win = () => ({ isDestroyed: () => false, isVisible: () => false, webContents: { send: noop, on: noop, once: noop, setWindowOpenHandler: noop }, setAlwaysOnTop: noop, loadFile: noop, on: noop, once: noop, show: noop, hide: noop, setBounds: noop, getBounds: () => ({ x: 0, y: 0, width: 1, height: 1 }) });
  const electron = {
    app: { whenReady: () => ({ then: noop }), on: noop, quit: noop, getPath: () => ud, getVersion: () => '1.3.0', isPackaged: false },
    ipcMain: { on: noop, handle: noop }, BrowserWindow: function () { return win(); },
    screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 800 } }), getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 800 } }) },
    shell: { openExternal: noop }, session: { fromPartition: () => sess, defaultSession: sess }, safeStorage: { isEncryptionAvailable: () => true },
  };
  const authStub = {
    getState: () => ({ hasClient: true, connected: true, clientId: 'id' }),
    getAccessToken: async () => 'AT', saveClient: async () => ({ ok: true }), beginConnect: () => ({ blocked: true, done: Promise.resolve({ ok: false }) }),
    cancelConnect: noop, disconnect: async () => ({ ok: true, revoked: true }),
  };
  const real = Module.createRequire(path.join(APP, 'main.js'));
  const GA = real('./google-auth.js');
  const fakeRequire = (id) => {
    if (id === 'electron') return electron;
    if (/ui-update/.test(id)) return { checkAndInstall: async () => ({ ok: true, changed: false }), pickUiDir: () => ({ dir: APP, manifest: null, source: 'builtin' }), clearCacheOnAppChange: noop };
    if (/(^|\/)google-auth(\.js)?$/.test(id)) return Object.assign({}, GA, { createAuth: () => authStub });
    return real(id);
  };
  const api = new Function('require', '__dirname', '__filename', 'module', 'exports', mainSrc + '\n;return { callApi };')(fakeRequire, APP, path.join(APP, 'main.js'), { exports: {} }, {});
  return Object.assign(api, { ud });
}

function fakeNet() {
  const log = [];
  const f = async (url, init) => {
    const method = (init && init.method) || 'GET'; const u = String(url);
    log.push({ method, url: u });
    const reply = (obj) => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(obj) });
    const m = u.match(/\/threads\/([^/?]+)(\/modify)?(\?|$)/);
    if (/\/profile/.test(u)) return reply({ emailAddress: 'gary@example.com' });
    if (/\/labels/.test(u) && method === 'GET') return reply({ labels: [] });
    if (/\/threads\?/.test(u)) return reply(/in%3Ainbox|in:inbox/.test(decodeURIComponent(u)) ? { threads: [{ id: 't1' }, { id: 't2' }] } : { threads: [] });
    if (m && !m[2] && THREADS[m[1]]) return reply({ id: m[1], messages: [{ labelIds: ['INBOX'], payload: { headers: THREADS[m[1]] } }] });
    return reply({});
  };
  return { f, log };
}
async function withNet(net, fn) { const r = global.fetch; global.fetch = net.f; try { return await fn(); } finally { global.fetch = r; } }
const writes = (net) => net.log.filter((c) => c.method !== 'GET');

t('REQ-087, REQ-094: direct engine preview returns the fields the sheet reads and reaches Gmail only', async () => {
  const m = boot({ engine: 'direct' }), net = fakeNet();
  const r = await withNet(net, () => m.callApi('preview'));
  ok(!r.error, 'preview error: ' + JSON.stringify(r));
  ok(Array.isArray(r.items) && typeof r.scanned === 'number', 'reply shape: ' + JSON.stringify(r).slice(0, 200));
  ok(net.log.length > 0, 'no Gmail call made: the stub did not run');
  ok(net.log.every((c) => /^https:\/\/gmail\.googleapis\.com\//.test(c.url)), 'non-Gmail host: ' + JSON.stringify(net.log.map((c) => c.url)));
  ok(!net.log.some((c) => /script\.google\.com/.test(c.url)), 'script.google.com called');
});
t('REQ-096/099: direct engine preview makes no write call (no POST, PUT, PATCH, DELETE) and no label creation', async () => {
  const m = boot({ engine: 'direct' }), net = fakeNet();
  await withNet(net, () => m.callApi('preview'));
  eq(writes(net), [], 'write calls during preview');
  ok(!net.log.some((c) => /\/modify|\/trash|\/delete|batchModify/.test(c.url)), 'modify, trash or delete URL called');
});
t('REQ-096/099: preview leaves the move log empty (no file written, or an empty one)', async () => {
  const m = boot({ engine: 'direct' }), net = fakeNet();
  await withNet(net, () => m.callApi('preview'));
  const f = path.join(m.ud, 'move-log.jsonl');
  ok(!fs.existsSync(f) || fs.readFileSync(f, 'utf8').trim() === '', 'move log has content after preview');
});
t('REQ-096: preview twice in a row still makes no write call', async () => {
  const m = boot({ engine: 'direct' }), net = fakeNet();
  await withNet(net, async () => { await m.callApi('preview'); await m.callApi('preview'); });
  eq(writes(net), []);
});
t('REQ-087: status and changes on the direct engine make no write call either', async () => {
  const m = boot({ engine: 'direct' }), net = fakeNet();
  await withNet(net, async () => { await m.callApi('status'); await m.callApi('changes'); });
  eq(writes(net), []);
});
t('REQ-088: on the script engine preview goes to script.google.com only, never to Gmail', async () => {
  const m = boot({ url: 'https://script.google.com/macros/s/abc/exec', token: 'tok' }), urls = [];
  const f = async (u) => { urls.push(String(u)); return { text: async () => JSON.stringify({ scanned: 0, items: [], scriptVersion: 1 }) }; };
  await withNet({ f }, () => m.callApi('preview'));
  eq(urls.length, 1); ok(/^https:\/\/script\.google\.com\//.test(urls[0]), urls[0]);
});
t('REQ-087: with no engine setting the old behaviour holds: direct code is not reached', async () => {
  const m = boot({ url: 'https://script.google.com/macros/s/abc/exec', token: 'tok' }), net = fakeNet(); let scriptCalls = 0;
  const f = async (u, i) => { if (/script\.google\.com/.test(String(u))) { scriptCalls++; return { text: async () => '{"scanned":0}' }; } return net.f(u, i); };
  await withNet({ f }, () => m.callApi('preview'));
  eq(scriptCalls, 1); eq(net.log, []);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message); }
  }
  console.log(fail ? fail + ' of ' + tests.length + ' failed' : 'all ' + tests.length + ' passed');
  process.exit(fail ? 1 : 0);
})();
