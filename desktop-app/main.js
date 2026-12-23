const { app, BrowserWindow, ipcMain, screen, session, shell, safeStorage } = require('electron');
const { netFetch } = require('./net'); // the single network path (see net.js)
const fs = require('fs');
const path = require('path');
const { checkAndInstall, pickUiDir, clearCacheOnAppChange } = require('./ui-update');
const { isScriptOutdated } = require('./script-version');
const { createAuth, GMAIL_MODIFY, describeError } = require('./google-auth');
const { createGmail } = require('./gmail-client');
const { createSorter } = require('./sorter');
const { createLog } = require('./move-log');

const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
function readCfg() { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch (e) { return {}; } }
function writeCfg(c) { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(c)); }
const engineOf = () => (readCfg().engine === 'direct' ? 'direct' : 'script');

// One auth, Gmail client, log and sorter for the whole app life (the sorter holds the replied-to cache and run lock).
// Built on first use; creating them makes no network call and reads no file.
let direct = null;
function getDirect() {
  if (direct) return direct;
  const auth = createAuth({ dir: app.getPath('userData'), safeStorage, fetch: netFetch });
  const gmail = createGmail({ fetch: netFetch, getToken: (o) => auth.getAccessToken([GMAIL_MODIFY], o && o.force ? { force: true } : undefined) });
  const log = createLog(path.join(app.getPath('userData'), 'move-log.jsonl'));
  direct = { auth, gmail, log, sorter: createSorter({ gmail, log }) };
  return direct;
}

const BW = 300, BH = 300, PW = 700;
let win, panel, busy = false, lastView = null;
// UI windows use their own session so the network block below never touches electron-updater.
const prefs = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, partition: 'persist:blobby-ui' };

// UI files come from a verified cache folder or the built-in folder. preload.js and main.js are always built-in.
let uiSource = { dir: __dirname, manifest: null, source: 'builtin' };
let pendingUi = false, winLoaded = false, pendingMood = null;
let scriptWarned = false, apiLevelShown = false, failShownFor = null;
const EXPECTED_SCRIPT_VERSION = 2; // overridden by a verified manifest's expectedScriptVersion
let expectedScriptVersion = EXPECTED_SCRIPT_VERSION;

function useExpectedVersion() {
  const m = uiSource.manifest;
  expectedScriptVersion = m && Number.isInteger(m.expectedScriptVersion) ? m.expectedScriptVersion : EXPECTED_SCRIPT_VERSION;
}
function initUi() {
  clearCacheOnAppChange({ userDataDir: app.getPath('userData'), appVersion: app.getVersion() });
  pickUi();
}
function pickUi() {
  uiSource = pickUiDir({ userDataDir: app.getPath('userData'), builtinDir: __dirname });
  useExpectedVersion();
}

// The UI windows may not reach the network, open windows or navigate away (REQ-066).
function lockWindow(w) {
  w.webContents.on('will-navigate', (e) => { e.preventDefault(); });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}
const lockWindows = () => [win, panel].forEach(lockWindow); // covers [win, panel]
function lockSession() {
  const ses = session.fromPartition('persist:blobby-ui');
  ses.webRequest.onBeforeRequest((details, cb) => {
    let blocked = true;
    try { blocked = ['http:', 'https:', 'ws:', 'wss:'].includes(new URL(details.url).protocol); } catch (e) {}
    if (blocked) return cb({ cancel: true });
    cb({ cancel: false });
  });
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
}

function createWindows() {
  lockSession();
  const wa = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    width: BW, height: BH, x: wa.x + wa.width - BW - 20, y: wa.y + wa.height - BH - 10,
    frame: false, transparent: true, resizable: false, alwaysOnTop: true, hasShadow: false, webPreferences: prefs
  });
  win.setAlwaysOnTop(true, 'floating');
  win.webContents.on('did-finish-load', () => {
    winLoaded = true;
    if (pendingMood) { const p = pendingMood; pendingMood = null; mood(p.mood, p.msg); }
  });
  win.loadFile(path.join(uiSource.dir, 'index.html'));
  panel = new BrowserWindow({
    width: PW, height: 600, show: false, frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, skipTaskbar: true, hasShadow: false, webPreferences: prefs
  });
  panel.setAlwaysOnTop(true, 'floating');
  panel.loadFile(path.join(uiSource.dir, 'panel.html'));
  panel.on('hide', tryApplyUi);
  lockWindows();
  panel.webContents.once('did-finish-load', () => {
    let google = false;
    try { const g = getDirect().auth.getState(); google = !!(g && (g.hasClient || g.connected)); } catch (e) { /* local read only */ }
    if (!readCfg().url && !google) {
      toPanel({ type: 'settings', cfg: {}, first: true });
      mood('idle', 'Hi Gary! Paste your web app link and secret to get started.');
    }
  });
}

function placePanel() {
  const b = win.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const h = Math.min(780, wa.height - 40);
  let x = b.x - PW - 6;
  if (x < wa.x) x = b.x + b.width + 6;
  panel.setBounds({ x, y: wa.y + Math.round((wa.height - h) / 2), width: PW, height: h });
}
function toPanel(v) { lastView = v; panel.webContents.send('view', v); placePanel(); panel.show(); }
function mood(m, msg) {
  if (!win || win.isDestroyed()) return;
  if (!winLoaded) { pendingMood = { mood: m, msg }; return; } // sent when the window has loaded
  win.webContents.send('mood', { mood: m, msg });
}

// Background UI check (start and every 4 h). A new verified UI is applied only when idle.
let checkingNow = false; // shared by the scheduled check and the Settings button so they never overlap
let currentCheck = null; // promise of the running check, so the Settings button can wait for it instead of failing
const CHECK_CAP_MS = 45000; // a check can never hold the flag longer than this
const withCap = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('check timed out')), CHECK_CAP_MS).unref())]);
async function checkUiUpdate() {
  if (checkingNow) return;
  checkingNow = true;
  let r;
  const run = withCap(checkAndInstall({ userDataDir: app.getPath('userData'), retryMs: 5000 }));
  currentCheck = run.catch(() => {});
  try { r = await run; } catch (e) { return; } finally { checkingNow = false; currentCheck = null; }
  if (r.ok) { if (r.changed) { pendingUi = true; tryApplyUi(); } return; }
  if (r.reason === 'api-level') {
    if (!apiLevelShown) { apiLevelShown = true; mood('idle', "There's a newer look, but I need an app update first."); }
  } else if (!r.silent && failShownFor !== r.reason) {
    failShownFor = r.reason;
    mood('oops', "I couldn't load my new look, so I'm using the one I have.");
  }
}
function tryApplyUi() {
  if (pendingUi && !busy && !panel.isVisible()) {
    pendingUi = false;
    pickUi();
    lastView = null; winLoaded = false;
    win.loadFile(path.join(uiSource.dir, 'index.html'));
    panel.loadFile(path.join(uiSource.dir, 'panel.html'));
    mood('happy', "I've got a fresh look.");
  }
}

// Only these actions are ever sent to the script. Nothing here can delete or send mail.
const ACTIONS = ['status', 'preview', 'sort', 'undo', 'changes'];
async function callApi(action, arg) {
  const cfg = readCfg();
  if (!ACTIONS.includes(action)) return { error: 'Unknown action' };
  if (engineOf() === 'direct') {
    try { return await getDirect().sorter[action](arg); } catch (e) { return { error: describeError(e) }; }
  }
  if (!cfg.url || !cfg.token) return { error: 'Open settings (the gear) and add the web app link and secret first.' };
  try {
    const u = new URL(cfg.url);
    if (u.protocol !== 'https:' || u.hostname !== 'script.google.com') return { error: 'The link must be a script.google.com web app link.' };
    u.searchParams.set('action', action);
    u.searchParams.set('token', cfg.token);
    const res = await netFetch(u.toString(), { signal: AbortSignal.timeout(300000) });
    const text = await res.text();
    let r;
    try { r = JSON.parse(text); } catch (e) { return { error: 'Google did not return data. Check the web app is deployed for "Anyone".' }; }
    // Only a real reply counts. The reply is returned unchanged; the warning never blocks the action.
    if (!scriptWarned && isScriptOutdated(r, expectedScriptVersion)) {
      scriptWarned = true;
      mood('oops', 'My Google script is out of date. Redeploy it as in RELEASING.md.');
    }
    return r;
  } catch (err) {
    const why = (err && err.cause && (err.cause.code || err.cause.message)) || (err && err.message) || err;
    return { error: 'Could not reach Google: ' + why };
  }
}

async function work(action, thinking, panelText, arg) {
  busy = true; mood('thinking', thinking); toPanel({ type: 'working', text: panelText });
  const r = await callApi(action, arg);
  busy = false;
  if (!r || r.error) { const m = (r && r.error) || 'Something went wrong.'; mood('oops', m); toPanel({ type: 'error', text: m }); return null; }
  return r;
}

async function cmd(name, arg) {
  if (busy) return;
  if (name === 'settings') { toPanel({ type: 'settings', cfg: readCfg() }); return; }
  if (name === 'preview' || name === 'sort') {
    const r = await work('preview', 'Having a look. Nothing will change.', 'Looking through your inbox...');
    if (!r) return;
    mood('idle', r.wouldMove ? `I'd sort ${r.wouldMove} of ${r.scanned}. Nothing has moved.` : 'Nothing to sort right now!');
    toPanel({ type: 'preview', data: r, intent: name, editable: engineOf() === 'direct' });
  } else if (name === 'sort-run') {
    const r = await work('sort', 'Sorting...', 'Sorting your emails...', arg && typeof arg === 'object' ? arg : undefined);
    if (!r) return;
    mood('happy', `Done! Sorted ${r.moved} emails.`);
    toPanel({ type: 'sorted', data: r });
  } else if (name === 'log') {
    const r = await work('changes', 'Fetching my notes...', 'Loading the move log...');
    if (!r) return;
    mood('idle', 'Here is what I have sorted.');
    toPanel({ type: 'log', data: r });
  } else if (name === 'undo') {
    const r = await work('undo', 'Putting them back...', 'Putting the last batch back...');
    if (!r) return;
    mood('idle', r.restored ? `Put ${r.restored} emails back in your inbox.` : (r.note || 'Nothing to undo.'));
    await cmd('log');
  }
}

ipcMain.on('cmd', (_e, name, arg) => { if (typeof name === 'string') cmd(name, arg); });
ipcMain.handle('cfg:get', () => readCfg());
ipcMain.handle('cfg:set', (_e, cfg) => {
  cfg = cfg || {};
  writeCfg(Object.assign({}, readCfg(), { url: String(cfg.url || '').trim(), token: String(cfg.token || '').trim() }));
  panel.hide(); mood('happy', 'Saved! Try the eye button.');
  return true;
});
// Engine choice and Google sign-in (REQ-087 to REQ-093). Replies never hold a secret or a token.
ipcMain.handle('engine:get', () => engineOf());
ipcMain.handle('engine:set', (_e, v) => {
  if (v !== 'script' && v !== 'direct') return false;
  writeCfg(Object.assign({}, readCfg(), { engine: v }));
  return true;
});
const SIGNIN_PREFIX = 'https://accounts.google.com/o/oauth2/v2/auth?';
// Opens only the sign-in URL that google-auth built during google:connect. Not an IPC channel.
function openSignIn(url) { if (typeof url === 'string' && url.startsWith(SIGNIN_PREFIX)) shell.openExternal(url); }
ipcMain.handle('google:status', async () => {
  const g = getDirect();
  const st = g.auth.getState() || {};
  const r = { hasClient: !!st.hasClient, clientId: String(st.clientId || ''), connected: !!st.connected, address: null };
  if (r.connected) {
    try { const p = await g.gmail.getProfile(); r.address = (p && p.emailAddress) || null; }
    catch (e) { r.error = 'I could not read the Gmail address. Check the internet, or press Connect Gmail again.'; }
  }
  return r;
});
ipcMain.handle('google:save-client', async (_e, a) => {
  const id = a && typeof a === 'object' && typeof a.clientId === 'string' ? a.clientId.trim() : '';
  const secret = a && typeof a === 'object' && (a.clientSecret === undefined || typeof a.clientSecret === 'string') ? String(a.clientSecret || '').trim() : null;
  if (!id || secret === null) return { ok: false, error: 'Paste your Google client ID (and the secret, if Google gave one) first.' };
  try {
    const r = await getDirect().auth.saveClient({ clientId: id, clientSecret: secret });
    return r && r.ok ? { ok: true, clientId: String(r.clientId || id) } : { ok: false, error: String((r && r.error) || 'I could not save that.') };
  } catch (e) { return { ok: false, error: 'I could not save that.' }; }
});
ipcMain.handle('google:connect', async () => {
  const g = getDirect();
  try {
    const c = g.auth.beginConnect();
    if (c && !c.blocked) openSignIn(c.url);
    const d = await c.done;
    if (!d || !d.ok) return { ok: false, error: String((d && d.error) || 'Sign-in did not finish. Press Connect Gmail to try again.') };
    let address = null;
    try { const p = await g.gmail.getProfile(); address = (p && p.emailAddress) || null; } catch (e) { /* connected; address shown later */ }
    return { ok: true, address };
  } catch (e) { return { ok: false, error: describeError(e) }; }
});
ipcMain.handle('google:disconnect', async (_e, a) => {
  try {
    const r = await getDirect().auth.disconnect({ forget: !!(a && a.forget === true) });
    return { ok: !!(r && r.ok), revoked: !!(r && r.revoked) };
  } catch (e) { return { ok: false, revoked: false }; }
});
// Settings: versions line (no secret, no config) and the manual look check (REQ-077 to REQ-081, REQ-086).
ipcMain.handle('ui:versions', () => {
  const m = uiSource.manifest;
  return { app: app.getVersion(), ui: m && typeof m.uiVersion === 'string' ? m.uiVersion.slice(0, 7) : null, source: uiSource.source };
});
ipcMain.handle('ui:check-now', async () => {
  if (checkingNow && currentCheck) await currentCheck; // wait for the background check, then run our own
  if (checkingNow) return { status: 'busy' };
  checkingNow = true;
  try {
    const r = await withCap(checkAndInstall({ userDataDir: app.getPath('userData'), retryMs: 2000 }));
    if (r.ok && r.changed) { pendingUi = true; return { status: 'ready' }; } // applied on panel hide
    if (r.ok) return { status: pendingUi ? 'ready' : 'latest' };
    return { status: r.reason === 'api-level' ? 'needs-app-update' : 'failed' };
  } catch (e) { return { status: 'failed' }; } finally { checkingNow = false; }
});
ipcMain.on('blobby:toggle', () => {
  if (panel.isVisible()) panel.hide();
  else if (lastView) { placePanel(); panel.show(); }
  else mood('happy', 'Hi Gary! Try the buttons around me.');
});
ipcMain.on('panel:close', () => panel.hide());
ipcMain.on('win:ignore', (_e, ignore) => { if (win) win.setIgnoreMouseEvents(!!ignore, { forward: true }); });
ipcMain.on('win:moveBy', (_e, dx, dy) => {
  if (!win) return;
  const b = win.getBounds();
  win.setBounds({ x: b.x + Math.round(dx), y: b.y + Math.round(dy), width: b.width, height: b.height });
  if (panel.isVisible()) placePanel();
});
// Opens one Gmail link in the normal browser. Nothing else can be opened.
ipcMain.on('open:mail', (_e, url) => {
  if (typeof url === 'string' && url.startsWith('https://mail.google.com/mail/u/')) shell.openExternal(url);
});
ipcMain.on('win:minimize', () => { win && win.minimize(); panel && panel.hide(); });
ipcMain.on('win:quit', () => app.quit());

// Auto-update: only in the installed app (not when started with Start-Blobby.bat).
// Looks at GitHub Releases, downloads quietly, and installs when Blobby is next closed.
let updater = null, updateDownloaded = false, updateVersion = '';
function sendUpdateReady() {
  if (updateDownloaded && win && !win.isDestroyed()) win.webContents.send('update-ready', { version: updateVersion });
}
// Restart button: only works in the installed app, and only once an update has downloaded.
ipcMain.on('app:restart-update', () => {
  if (!app.isPackaged || !updater || !updateDownloaded) return;
  updater.quitAndInstall();
});
function setupAutoUpdate() {
  if (!app.isPackaged) return;
  let autoUpdater;
  try { ({ autoUpdater } = require('electron-updater')); } catch (e) { return; }
  updater = autoUpdater;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (i) => mood('idle', `A new version (${i.version}) is downloading.`));
  autoUpdater.on('update-downloaded', (i) => {
    updateDownloaded = true; updateVersion = i.version;
    win.webContents.send('update-ready', { version: i.version });
    mood('happy', `Version ${i.version} is ready. Press Restart to update, or it installs when you close me.`);
  });
  win.webContents.on('did-finish-load', sendUpdateReady);
  autoUpdater.on('error', () => {});
  autoUpdater.checkForUpdates().catch(() => {});
  setInterval(() => { autoUpdater.checkForUpdates().catch(() => {}); checkUiUpdate(); }, 4 * 60 * 60 * 1000);
}

app.whenReady().then(() => {
  initUi(); createWindows(); setupAutoUpdate(); checkUiUpdate();
  if (!app.isPackaged) setInterval(() => checkUiUpdate(), 4 * 60 * 60 * 1000); // unpackaged: UI check only
  const c = readCfg();
  if (engineOf() === 'script' && c.url && c.token) callApi('status'); // sets the script-version warning early; result unused
});
app.on('window-all-closed', () => app.quit());
