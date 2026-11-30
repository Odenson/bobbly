// Run: node test/test-manifest.js
// REQ-053 (manifest, publish paths), REQ-054 (tests gate publish), REQ-062 (expectedScriptVersion from Code.gs).
// Also checks test.yml and publish-ui.yml run every test file (T-18).
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts', 'make-ui-manifest.js');
const CODE_GS = path.join(ROOT, 'apps-script', 'Code.gs');
const WF = path.join(ROOT, '.github', 'workflows');
const UI_FILES = ['index.html', 'renderer.js', 'panel.html', 'panel.js'];
const TESTS = ['test-rules.js', 'test-ui-update.js', 'test-manifest.js', 'test-script-version.js', 'test-code-gs.js', 'test-app-update.js'];

let fail = 0;
function t(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + ' -> ' + e.message); }
}
function eq(a, b) { if (a !== b) throw new Error('got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); }
function ok(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function sha(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'mani-')); }
function read(p) { return fs.readFileSync(p, 'utf8'); }

function makeUiDir() {
  const d = tmp();
  UI_FILES.forEach((n, i) => fs.writeFileSync(path.join(d, n), 'content of ' + n + ' #' + i + '\n'));
  return d;
}

let makeManifest = null;
let loadErr = null;
try { makeManifest = require(SCRIPT).makeManifest; } catch (e) { loadErr = e; }
function needFn() {
  if (typeof makeManifest !== 'function') {
    throw new Error('scripts/make-ui-manifest.js does not export makeManifest' + (loadErr ? ' (' + loadErr.message + ')' : ''));
  }
}

// ---- makeManifest ----
t('REQ-053 makeManifest returns uiVersion, apiLevel, expectedScriptVersion, files', () => {
  needFn();
  const d = makeUiDir();
  const m = makeManifest(d, 'abc1234', 2);
  eq(m.uiVersion, 'abc1234');
  eq(m.apiLevel, 2);
  eq(typeof m.expectedScriptVersion, 'number');
  eq(JSON.stringify(Object.keys(m.files).sort()), JSON.stringify(UI_FILES.slice().sort()));
});
t('REQ-053 makeManifest hashes match the file contents (sha256 hex)', () => {
  needFn();
  const d = makeUiDir();
  const m = makeManifest(d, 'abc1234', 2);
  UI_FILES.forEach(n => eq(m.files[n], sha(fs.readFileSync(path.join(d, n)))));
});
t('REQ-053 hash changes when a file changes', () => {
  needFn();
  const d = makeUiDir();
  const before = makeManifest(d, 'abc1234', 2).files['panel.js'];
  fs.writeFileSync(path.join(d, 'panel.js'), 'changed');
  const after = makeManifest(d, 'abc1234', 2).files['panel.js'];
  ok(before !== after, 'hash did not change');
});
t('REQ-053 makeManifest ignores extra files in the folder', () => {
  needFn();
  const d = makeUiDir();
  fs.writeFileSync(path.join(d, 'main.js'), 'x');
  eq(Object.keys(makeManifest(d, 'abc1234', 2).files).length, 4);
});
t('REQ-062 expectedScriptVersion equals SCRIPT_VERSION in Code.gs', () => {
  needFn();
  const mt = read(CODE_GS).match(/var\s+SCRIPT_VERSION\s*=\s*(\d+)\s*;/);
  ok(mt, 'SCRIPT_VERSION not found in Code.gs');
  eq(makeManifest(makeUiDir(), 'abc1234', 2).expectedScriptVersion, Number(mt[1]));
});
t('REQ-053 missing UI file throws', () => {
  needFn();
  UI_FILES.forEach(n => {
    const d = makeUiDir();
    fs.unlinkSync(path.join(d, n));
    let threw = false;
    try { makeManifest(d, 'abc1234', 2); } catch (e) { threw = true; }
    ok(threw, 'no throw when ' + n + ' missing');
  });
});

// ---- CLI ----
function cli(out, ver) {
  return cp.spawnSync('node', [SCRIPT, out, ver], { cwd: ROOT, encoding: 'utf8' });
}
t('REQ-053 CLI script exists', () => ok(fs.existsSync(SCRIPT), 'scripts/make-ui-manifest.js missing'));
t('REQ-053 CLI writes four UI files and ui-manifest.json into a new folder', () => {
  ok(fs.existsSync(SCRIPT), 'script missing');
  const out = path.join(tmp(), 'abc1234');
  const r = cli(out, 'abc1234');
  eq(r.status, 0);
  UI_FILES.forEach(n => {
    ok(fs.existsSync(path.join(out, n)), n + ' not copied');
    eq(sha(fs.readFileSync(path.join(out, n))), sha(fs.readFileSync(path.join(ROOT, 'desktop-app', n))));
  });
  const m = JSON.parse(read(path.join(out, 'ui-manifest.json')));
  eq(m.uiVersion, 'abc1234');
  UI_FILES.forEach(n => eq(m.files[n], sha(fs.readFileSync(path.join(out, n)))));
});
t('REQ-053 CLI refuses an existing output folder and leaves it unchanged', () => {
  ok(fs.existsSync(SCRIPT), 'script missing');
  const out = tmp();
  fs.writeFileSync(path.join(out, 'keep.txt'), 'old');
  const r = cli(out, 'abc1234');
  ok(r.status !== 0, 'exit code was 0');
  ok(!/Cannot find module/.test(r.stderr || ''), 'failed for the wrong reason: ' + r.stderr);
  eq(fs.readdirSync(out).join(','), 'keep.txt');
  eq(read(path.join(out, 'keep.txt')), 'old');
});

// ---- workflows ----
function wf(name) {
  const p = path.join(WF, name);
  if (!fs.existsSync(p)) throw new Error(name + ' missing');
  return read(p);
}
function pathFilter(src) {
  const mt = src.match(/^\s*paths:\s*\n((?:\s*-\s*.+\n?)+)/m);
  if (!mt) throw new Error('no paths: list in publish-ui.yml');
  return mt[1].split('\n').map(s => s.replace(/^\s*-\s*/, '').replace(/^['"]|['"]\s*$/g, '').trim()).filter(Boolean);
}
t('REQ-053 publish-ui.yml path filter has the four UI files, Code.gs and the manifest script', () => {
  const p = pathFilter(wf('publish-ui.yml'));
  ['desktop-app/index.html', 'desktop-app/renderer.js', 'desktop-app/panel.html', 'desktop-app/panel.js',
    'apps-script/Code.gs', 'scripts/make-ui-manifest.js'].forEach(f => ok(p.indexOf(f) >= 0, 'missing ' + f));
});
t('REQ-053 publish-ui.yml triggers on push to main and has contents: write', () => {
  const s = wf('publish-ui.yml');
  ok(/push:/.test(s) && /branches:\s*\[\s*main\s*\]|branches:\s*\n\s*-\s*main/.test(s), 'not on push to main');
  ok(/contents:\s*write/.test(s), 'no contents: write');
});
t('REQ-053 publish-ui.yml does not force push or build an installer', () => {
  const s = wf('publish-ui.yml');
  ok(!/--force|push\s+-f|--force-with-lease/.test(s), 'force push found');
  ok(!/electron-builder|Build-Installer|action-gh-release/.test(s), 'installer or release step found');
});
t('REQ-054 publish-ui.yml runs every test file before the publish step', () => {
  const s = wf('publish-ui.yml');
  const push = s.search(/git push/);
  ok(push >= 0, 'no git push step');
  TESTS.forEach(f => {
    const i = s.indexOf('test/' + f);
    ok(i >= 0, f + ' not run');
    ok(i < push, f + ' runs after the publish push');
  });
});
t('REQ-054 publish-ui.yml tests run before the manifest script and ui-published checkout', () => {
  const s = wf('publish-ui.yml');
  const last = Math.max.apply(null, TESTS.map(f => s.indexOf('test/' + f)));
  const mk = s.indexOf('make-ui-manifest.js', s.indexOf('steps:'));
  ok(last >= 0 && mk > last, 'manifest script runs before tests finish');
  const pub = s.indexOf('ui-published', s.indexOf('steps:'));
  ok(pub > last, 'ui-published used before tests finish');
});
t('REQ-054 test.yml runs every test file', () => {
  const s = wf('test.yml');
  TESTS.forEach(f => ok(s.indexOf('test/' + f) >= 0, f + ' not run in test.yml'));
});
t('REQ-054 every test file in test/ is run by test.yml and publish-ui.yml', () => {
  const files = fs.readdirSync(__dirname).filter(f => /^test-.*\.js$/.test(f));
  ok(files.length >= TESTS.length, 'fewer test files than expected');
  ['test.yml', 'publish-ui.yml'].forEach(w => {
    const s = wf(w);
    files.forEach(f => ok(s.indexOf('test/' + f) >= 0, f + ' not run in ' + w));
  });
});

process.exit(fail ? 1 : 0);
