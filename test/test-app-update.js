// Run: node test/test-app-update.js
// REQ-050 (4 h timer, check at start, restart), REQ-061 (Restart to update button),
// REQ-082 (preload apiLevel equals API_LEVEL in ui-update.js, both 4), REQ-085 (package version 1.3.0, above 1.2.0), REQ-065 (index.html CSP and inline checks).
// ACTIONS (REQ-006) is in test-main-ui.js; checkCsp on built-in pages is in test-ui-update.js.
// Electron cannot run here, so these are static source-level checks.
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'desktop-app');
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');

let fail = 0;
function t(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + ' -> ' + e.message); }
}
function ok(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function eq(a, b) { if (a !== b) throw new Error('got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); }

const main = read('main.js'), preload = read('preload.js');
const html = read('index.html'), renderer = read('renderer.js');
const U = require(path.join(APP, 'ui-update.js'));

// Body of setupAutoUpdate (up to the next top-level statement).
function updaterBody() {
  const i = main.indexOf('function setupAutoUpdate');
  ok(i >= 0, 'setupAutoUpdate not found');
  const rest = main.slice(i);
  const end = rest.search(/\n}\n/);
  return end >= 0 ? rest.slice(0, end) : rest;
}

// ---- main.js ----
t('REQ-050 update interval is 4 hours (not 6)', () => {
  const b = updaterBody();
  const m = b.match(/setInterval\([\s\S]*?,\s*([^)]+?)\s*\)\s*;/);
  ok(m, 'no setInterval in setupAutoUpdate');
  const v = m[1].split('*').map(s => Number(s.trim()));
  ok(v.every(n => !isNaN(n)), 'interval not a plain product: ' + m[1]);
  eq(v.reduce((a, c) => a * c, 1), 4 * 60 * 60 * 1000);
});
t('REQ-050 checks for updates at start as well as on the timer', () => {
  const b = updaterBody();
  const calls = b.match(/checkForUpdates\(/g) || [];
  ok(calls.length >= 2, 'expected a start check and a timer check');
  ok(b.indexOf('checkForUpdates(') < b.indexOf('setInterval'), 'start check must come before the timer');
});
t('REQ-050 install on quit stays as backup', () => {
  ok(/autoInstallOnAppQuit\s*=\s*true/.test(updaterBody()));
});
t('REQ-061 update-downloaded sends update-ready to the Blobby window', () => {
  const b = updaterBody();
  const i = b.indexOf("'update-downloaded'");
  ok(i >= 0, 'no update-downloaded handler');
  const h = b.slice(i, i + 400);
  ok(/win\.webContents\.send\(\s*['"]update-ready['"]/.test(h), 'update-ready not sent to win');
});
t('REQ-061 IPC app:restart-update exists and calls quitAndInstall', () => {
  const i = main.indexOf('app:restart-update');
  ok(i >= 0, 'no app:restart-update handler');
  ok(/ipcMain\.(on|handle)\(\s*['"]app:restart-update['"]/.test(main), 'not registered with ipcMain');
  ok(/quitAndInstall\(/.test(main.slice(i)), 'quitAndInstall not called');
});
t('REQ-061 restart only works when packaged (never in Start-Blobby.bat run)', () => {
  const m = main.match(/ipcMain\.(?:on|handle)\(\s*['"]app:restart-update['"][\s\S]*?quitAndInstall\(/);
  ok(m, 'handler with quitAndInstall not found');
  ok(/isPackaged/.test(m[0]) || /updater/i.test(m[0].replace(/quitAndInstall/, '')),
    'handler not guarded by app.isPackaged or an updater set only when packaged');
  // setupAutoUpdate must still bail out when not packaged.
  ok(/if\s*\(\s*!app\.isPackaged\s*\)\s*return/.test(updaterBody()), 'setupAutoUpdate not skipped when not packaged');
});
// ---- preload.js ----
t('REQ-061 preload exposes onUpdateReady listening to update-ready', () => {
  ok(/onUpdateReady\s*:/.test(preload), 'no onUpdateReady');
  ok(/ipcRenderer\.on\(\s*['"]update-ready['"]/.test(preload), 'does not listen to update-ready');
});
t('REQ-061 preload exposes restartToUpdate sending app:restart-update', () => {
  ok(/restartToUpdate\s*:/.test(preload), 'no restartToUpdate');
  ok(/ipcRenderer\.(send|invoke)\(\s*['"]app:restart-update['"]/.test(preload));
});
t('REQ-082 preload exposes apiLevel equal to API_LEVEL in ui-update.js', () => {
  const m = preload.match(/apiLevel\s*:\s*(\d+)/);
  ok(m, 'no numeric apiLevel in preload.js');
  eq(Number(m[1]), U.API_LEVEL);
  eq(Number(m[1]), 4); // REQ-082: level 4 (Gmail in app)
  eq(U.API_LEVEL, 4);
});
t('REQ-085 package.json version is 1.3.0, higher than 1.2.0 (lockfile agrees)', () => {
  const gt = (a, b) => { for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] > b[i]; } return false; };
  const parse = v => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v); ok(m, 'bad version ' + v); return m.slice(1).map(Number); };
  const pkg = JSON.parse(read('package.json'));
  ok(gt(parse(pkg.version), [1, 2, 0]), 'version ' + pkg.version + ' is not above 1.2.0');
  eq(pkg.version, '1.3.0');
  const lock = JSON.parse(read('package-lock.json'));
  eq(lock.version, pkg.version);
  if (lock.packages && lock.packages['']) eq(lock.packages[''].version, pkg.version);
});

// ---- index.html / renderer.js ----
t('REQ-061 index.html has a Restart to update button, hidden by default', () => {
  const m = html.match(/<button\b[^>]*>[^<]*Restart to update[^<]*<\/button>/i);
  ok(m, 'no "Restart to update" button');
  const tag = m[0];
  ok(/\bhidden\b|display\s*:\s*none/.test(tag) || /id="([^"]+)"/.test(tag), 'button not identifiable');
  const id = (tag.match(/id="([^"]+)"/) || [])[1];
  ok(id, 'button needs an id');
  const hiddenAttr = /\bhidden\b/.test(tag);
  const hiddenCss = new RegExp('#' + id + '\\s*\\{[^}]*display\\s*:\\s*none').test(html);
  ok(hiddenAttr || hiddenCss, 'button is not hidden by default');
});
t('REQ-061 renderer.js uses onUpdateReady to show and restartToUpdate on click', () => {
  ok(/window\.blobby\.onUpdateReady\(/.test(renderer), 'onUpdateReady not used');
  ok(/window\.blobby\.restartToUpdate\(/.test(renderer), 'restartToUpdate not used');
  ok(/Restart to update/i.test(html) && /getElementById|\$\(/.test(renderer));
});
t('REQ-065 index.html has no inline script and no inline event handlers', () => {
  const scripts = html.match(/<script\b[^>]*>/gi) || [];
  ok(scripts.length >= 1 && scripts.every(s => /\bsrc=/.test(s)), 'inline script found');
  ok(!/\son[a-z]+\s*=/i.test(html), 'inline event handler found');
});
t('REQ-065 index.html CSP meta tag is unchanged (built-in string)', () => {
  const tags = html.match(/<meta[^>]+Content-Security-Policy[^>]*>/gi) || [];
  eq(tags.length, 1);
  ok(tags[0].indexOf('content="' + U.CSP + '"') >= 0, 'CSP changed');
});

process.exit(fail ? 1 : 0);
