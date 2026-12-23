// Fetch, verify and install updated UI files. No Electron import (testable in Node).
// See plans/self-updating-ui/tech-spec.md.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const UI_FILES = ['index.html', 'renderer.js', 'panel.html', 'panel.js'];
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'";
const API_LEVEL = 5; // must equal apiLevel in preload.js
const SIZE_CAP = 1048576;
const BASE = 'https://raw.githubusercontent.com/Odenson/bobbly/ui-published/';
const HOST = 'raw.githubusercontent.com';

const validUiVersion = s => typeof s === 'string' && /^[0-9a-f]{7,40}$/.test(s);
const validFileName = n => typeof n === 'string' && UI_FILES.includes(n);
function validUrl(u) {
  try { const p = new URL(u); return p.protocol === 'https:' && p.hostname === HOST; }
  catch (e) { return false; }
}
const withinSizeCap = buf => !!buf && buf.length <= SIZE_CAP;
const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');
const verifyFile = (buf, hex) => typeof hex === 'string' && sha256(buf) === hex;

function checkCsp(html) {
  const metas = (html.match(/<meta\b[^>]*http-equiv\s*=\s*["']?Content-Security-Policy["']?[^>]*>/gi) || []);
  if (metas.length !== 1) return { ok: false, reason: 'expected exactly one CSP meta tag' };
  const c = metas[0].match(/\bcontent\s*=\s*"([^"]*)"/i);
  if (!c || c[1] !== CSP) return { ok: false, reason: 'CSP differs from the built-in policy' };
  for (const s of (html.match(/<script\b[^>]*>/gi) || []))
    if (!/\bsrc\s*=/i.test(s)) return { ok: false, reason: 'inline script' };
  if (/<(base|iframe|object|embed)\b/i.test(html)) return { ok: false, reason: 'forbidden element' };
  if (/https?:\/\//i.test(html)) return { ok: false, reason: 'external URL' };
  return { ok: true };
}

function validManifest(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return false;
  if (!validUiVersion(m.uiVersion)) return false;
  if (!Number.isInteger(m.apiLevel) || !Number.isInteger(m.expectedScriptVersion)) return false;
  const f = m.files;
  if (!f || typeof f !== 'object' || Array.isArray(f)) return false;
  const keys = Object.keys(f);
  if (keys.length !== UI_FILES.length || !UI_FILES.every(n => keys.includes(n))) return false;
  return UI_FILES.every(n => typeof f[n] === 'string' && /^[0-9a-f]{64}$/.test(f[n]));
}

// Check one file buffer against the manifest. Returns a reason string or null.
function fileProblem(name, buf, hash) {
  if (!withinSizeCap(buf)) return 'size';
  if (!verifyFile(buf, hash)) return 'hash';
  if (name.endsWith('.html') && !checkCsp(buf.toString('utf8')).ok) return 'csp';
  return null;
}

// Returns the manifest if the folder is complete and verified, else null.
function verifyDir(dir, ver) {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'ui-manifest.json'), 'utf8'));
    if (!validManifest(m) || m.apiLevel > API_LEVEL) return null;
    if (ver && m.uiVersion !== ver) return null;
    for (const n of UI_FILES) if (fileProblem(n, fs.readFileSync(path.join(dir, n)), m.files[n])) return null;
    return m;
  } catch (e) { return null; }
}

function cacheFolders(userDataDir) {
  const root = path.join(userDataDir, 'ui');
  let names;
  try { names = fs.readdirSync(root); } catch (e) { return []; }
  return names.filter(validUiVersion).map(n => {
    const dir = path.join(root, n);
    try { const st = fs.statSync(dir); return st.isDirectory() ? { name: n, dir, t: st.mtimeMs } : null; }
    catch (e) { return null; }
  }).filter(Boolean).sort((a, b) => b.t - a.t || (a.name < b.name ? 1 : -1));
}

function pickUiDir({ userDataDir, builtinDir }) {
  for (const c of cacheFolders(userDataDir)) {
    const m = verifyDir(c.dir, c.name);
    if (m) return { dir: c.dir, manifest: m, source: 'cache' };
  }
  return { dir: builtinDir, manifest: null, source: 'builtin' };
}

// Clear cached UI folders when the app version changes (a stale cache must not shadow newer built-in files).
function clearCacheOnAppChange({ userDataDir, appVersion }) {
  const root = path.join(userDataDir, 'ui');
  const f = path.join(root, '.appver');
  let prev = null;
  try { prev = fs.readFileSync(f, 'utf8'); } catch (e) {}
  if (prev === String(appVersion)) return false;
  try {
    fs.mkdirSync(root, { recursive: true });
    for (const n of fs.readdirSync(root)) fs.rmSync(path.join(root, n), { recursive: true, force: true });
    fs.writeFileSync(f, String(appVersion));
  } catch (e) { return false; }
  return true;
}

async function defaultFetch(url, netFetch = require('./net').netFetch) {
  if (!validUrl(url)) throw new Error('blocked url');
  const res = await netFetch(url, { signal: AbortSignal.timeout(10000), redirect: 'error' });
  if (res.status !== 200) { const e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
  const chunks = []; let n = 0;
  for await (const c of res.body) {
    n += c.length;
    if (n > SIZE_CAP + 1) throw new Error('too large'); // one byte over is enough to be rejected as size
    chunks.push(Buffer.from(c));
  }
  return Buffer.concat(chunks);
}

class Fail extends Error { constructor(reason, cause) { super(reason); this.reason = reason; this.cause = cause; } }

async function attempt(fetchFn, userDataDir) {
  const get = async url => {
    if (!validUrl(url)) throw new Fail('fetch');
    try { return await fetchFn(url); } catch (e) { throw new Fail('fetch', e); }
  };
  const json = buf => { try { return JSON.parse(buf.toString('utf8')); } catch (e) { throw new Fail('manifest'); } };

  const latest = json(await get(BASE + 'latest.json'));
  const ver = latest && latest.uiVersion;
  if (!validUiVersion(ver)) throw new Fail('manifest');
  const root = path.join(userDataDir, 'ui');
  const target = path.join(root, ver);
  if (verifyDir(target, ver)) return { ok: true, changed: false, uiVersion: ver };

  const m = json(await get(BASE + ver + '/ui-manifest.json'));
  if (!validManifest(m) || m.uiVersion !== ver) throw new Fail('manifest');
  if (m.apiLevel > API_LEVEL) throw new Fail('api-level');

  const bufs = {};
  for (const n of UI_FILES) {
    const b = await get(BASE + ver + '/' + n);
    const p = fileProblem(n, b, m.files[n]);
    if (p) throw new Fail(p);
    bufs[n] = b;
  }

  const tmp = path.join(root, '.tmp-' + ver);
  try {
    fs.mkdirSync(root, { recursive: true });
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp);
    for (const n of UI_FILES) fs.writeFileSync(path.join(tmp, n), bufs[n]);
    fs.writeFileSync(path.join(tmp, 'ui-manifest.json'), JSON.stringify(m));
    fs.rmSync(target, { recursive: true, force: true }); // only an unverified leftover
    fs.renameSync(tmp, target);
  } catch (e) {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e2) {}
    throw new Fail('write', e);
  }
  // Keep the new folder and the newest other good one.
  let kept = 0;
  for (const c of cacheFolders(userDataDir)) {
    if (c.name === ver) continue;
    if (kept === 0 && verifyDir(c.dir, c.name)) { kept++; continue; }
    try { fs.rmSync(c.dir, { recursive: true, force: true }); } catch (e) {}
  }
  return { ok: true, changed: true, uiVersion: ver };
}

async function checkAndInstall({ netFetch, fetchFn = (u) => defaultFetch(u, netFetch), userDataDir, sleep, retryMs = 30000 }) {
  sleep = sleep || (ms => new Promise(r => setTimeout(r, ms)));
  let err;
  for (let i = 0; i < 2; i++) {
    try { return await attempt(fetchFn, userDataDir); }
    catch (e) {
      if (!(e instanceof Fail)) e = new Fail('write', e);
      err = e;
      if (e.reason === 'api-level' || e.reason === 'write' || i === 1) break;
      await sleep(retryMs);
    }
  }
  const plainNet = err.reason === 'fetch' && !(err.cause && Number.isInteger(err.cause.status));
  const silent = plainNet && pickUiDir({ userDataDir, builtinDir: null }).source === 'cache';
  return { ok: false, changed: false, reason: err.reason, silent };
}

module.exports = {
  UI_FILES, CSP, API_LEVEL, SIZE_CAP, BASE,
  validUiVersion, validFileName, validUrl, withinSizeCap, verifyFile,
  checkCsp, validManifest, checkAndInstall, pickUiDir, clearCacheOnAppChange,
};
