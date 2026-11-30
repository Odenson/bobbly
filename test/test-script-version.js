// Run: node test/test-script-version.js
// REQ-063: isScriptOutdated. (Code.gs scriptVersion, REQ-062, is in test-code-gs.js)
const path = require('path');
let fail = 0;
function t(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + ' -> ' + e.message); }
}
function eq(a, b) { if (a !== b) throw new Error('got ' + a + ', expected ' + b); }

let isScriptOutdated;
try { isScriptOutdated = require(path.join(__dirname, '..', 'desktop-app', 'script-version.js')).isScriptOutdated; }
catch (e) { console.log('FAIL load desktop-app/script-version.js -> ' + e.message); process.exit(1); }

t('REQ-063 missing scriptVersion is outdated', () => eq(isScriptOutdated({ ok: true }, 1), true));
t('REQ-063 missing counts as 0 (expected 0 is not outdated)', () => eq(isScriptOutdated({}, 0), false));
t('REQ-063 lower version is outdated', () => eq(isScriptOutdated({ scriptVersion: 1 }, 2), true));
t('REQ-063 equal version is not outdated', () => eq(isScriptOutdated({ scriptVersion: 2 }, 2), false));
t('REQ-063 higher version is not outdated', () => eq(isScriptOutdated({ scriptVersion: 3 }, 2), false));
t('REQ-063 non-number scriptVersion is outdated', () => eq(isScriptOutdated({ scriptVersion: '2' }, 1), true));
t('REQ-063 error reply without version is outdated', () => eq(isScriptOutdated({ error: 'x' }, 1), true));
process.exit(fail ? 1 : 0);
