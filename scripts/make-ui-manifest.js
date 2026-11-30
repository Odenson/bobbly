// Builds a UI version folder for the ui-published branch.
// CLI: node scripts/make-ui-manifest.js <outDir> <uiVersion>
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const UI_FILES = ['index.html', 'renderer.js', 'panel.html', 'panel.js'];

function scriptVersion() {
  const src = fs.readFileSync(path.join(ROOT, 'apps-script', 'Code.gs'), 'utf8');
  const m = src.match(/var\s+SCRIPT_VERSION\s*=\s*(\d+)\s*;/);
  if (!m) throw new Error('SCRIPT_VERSION not found in Code.gs');
  return Number(m[1]);
}

function makeManifest(dir, uiVersion, apiLevel) {
  const files = {};
  UI_FILES.forEach(n => {
    const buf = fs.readFileSync(path.join(dir, n)); // throws if missing
    files[n] = crypto.createHash('sha256').update(buf).digest('hex');
  });
  return { uiVersion, apiLevel, expectedScriptVersion: scriptVersion(), files };
}

function main(outDir, uiVersion) {
  if (!outDir || !uiVersion) throw new Error('usage: make-ui-manifest.js <outDir> <uiVersion>');
  if (fs.existsSync(outDir)) throw new Error('output folder already exists: ' + outDir);
  const srcDir = path.join(ROOT, 'desktop-app');
  const apiLevel = require(path.join(srcDir, 'ui-update.js')).API_LEVEL;
  const manifest = makeManifest(srcDir, uiVersion, apiLevel); // checks all files first
  fs.mkdirSync(outDir, { recursive: true });
  UI_FILES.forEach(n => fs.copyFileSync(path.join(srcDir, n), path.join(outDir, n)));
  fs.writeFileSync(path.join(outDir, 'ui-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}

if (require.main === module) {
  try { main(process.argv[2], process.argv[3]); }
  catch (e) { console.error(e.message); process.exit(1); }
}

module.exports = { makeManifest, UI_FILES };
