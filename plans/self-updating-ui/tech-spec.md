# Tech spec: Self-updating app and UI (B-001, self-updating-ui)

Status: design

## 1. Overview
Three changes, no new mail behaviour:
1. UI files (`index.html`, `renderer.js`, `panel.html`, `panel.js`) are published from `main` to the `ui-published` branch, fetched by the app, hash-checked, cached in `userData/ui/<uiVersion>/`, and loaded in place of the built-in copy.
2. The app update check runs every 4 h, and a "Restart to update" button appears when an update has downloaded.
3. `Code.gs` replies carry `scriptVersion`; Blobby warns once per session when the script is older than expected.

Requirements: REQ-050, 006 (changed); REQ-053 to REQ-066 (new). See `requirements-changes.md`.

## 2. Design

### Components touched
| Component | Change |
|---|---|
| `.github/workflows/publish-ui.yml` (new) | Tests, then publishes a `<uiVersion>/` folder and `latest.json` to `ui-published`. |
| `scripts/make-ui-manifest.js` (new) | `makeManifest` plus a CLI that writes a version folder. |
| `desktop-app/ui-update.js` (new) | Validation, fetch, install, pick directory. No Electron import (testable in Node). |
| `desktop-app/script-version.js` (new) | `isScriptOutdated`. Pure. |
| `desktop-app/main.js` | Load UI from `pickUiDir()`, background check, request/navigation blocking, update button IPC, script-version warning, 4 h timer. |
| `desktop-app/preload.js` | `onUpdateReady`, `restartToUpdate`; `apiLevel` 2. |
| `desktop-app/index.html`, `renderer.js` | Hidden "Restart to update" button. |
| `desktop-app/package.json` | Add `ui-update.js`, `script-version.js` to `build.files`. |
| `apps-script/Code.gs` | `SCRIPT_VERSION`, in every `doGet` reply. |
| `.github/workflows/test.yml` | Run all four test files. |
| Docs | `requirements.md`, `ui-design.md`, `architecture.md`, `RELEASING.md`, `test-traceability.md`. |

### Data flow (UI update)
1. Start, then every 4 h: `main.js` calls `checkUiUpdate()`.
2. `fetchLatest` gets `.../ui-published/latest.json` -> `{ "uiVersion": "<hex>" }`.
3. If `userData/ui/<uiVersion>/` already exists and is verified, stop.
4. `fetchManifest` gets `<uiVersion>/ui-manifest.json`.
5. If `manifest.apiLevel` > built-in level: stop with reason `api-level`.
6. Fetch each of the four files from the same folder. Check size cap, SHA-256, and (HTML files) `checkCsp`.
7. Write into a temp folder, write `ui-manifest.json` into it, rename to `userData/ui/<uiVersion>/`. Delete all other folders except the previous good one (keep newest two total: new and last good). If the install fails, nothing changes.
8. Result goes to main. If idle (not `busy`, panel hidden): reload both windows from the new dir and say "I've got a fresh look." Else apply on next start.

Fetch or hash failure at steps 2 to 6: wait about 30 s, run the whole flow once more. Only a second failure is reported.

### CSP enforcement (REQ-065, REQ-066)
- Built-in constant `CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'"`, exported from `ui-update.js`. `index.html` and `panel.html` already contain exactly this in one meta tag.
- `checkCsp(html)` is applied to downloaded HTML (step 6).
- Both UI windows use a dedicated session partition `persist:blobby-ui` (add `partition` to `prefs`). On that session `webRequest.onBeforeRequest` cancels any URL whose protocol is `http:`, `https:`, `ws:` or `wss:`. The dedicated partition matters: electron-updater uses the default session, and must not be blocked. Main-process `fetch` (Node) is not affected by the filter.
- On both windows: `webContents.on('will-navigate', e => e.preventDefault())` and `setWindowOpenHandler(() => ({ action: 'deny' }))`.
- `open:mail` stays the only way to open a browser, limited to Gmail URLs.

## 3. Interfaces

### `desktop-app/ui-update.js`
Exports:
- `UI_FILES = ['index.html','renderer.js','panel.html','panel.js']`, `CSP`, `API_LEVEL = 2` (must equal preload's), `SIZE_CAP = 1048576`, `BASE = 'https://raw.githubusercontent.com/Odenson/bobbly/ui-published/'`.
- `validUiVersion(s)`: `^[0-9a-f]{7,40}$`.
- `validFileName(n)`: true only for one of `UI_FILES` (no `/`, `\`, `..`).
- `validUrl(u)`: parses; `https:` and host `raw.githubusercontent.com` only.
- `withinSizeCap(buf)`: length <= `SIZE_CAP`.
- `verifyFile(buf, sha256hex)`: true if SHA-256 (lowercase hex) matches.
- `checkCsp(html)` -> `{ ok, reason }`. Fails if not exactly one `<meta http-equiv="Content-Security-Policy">` whose `content` equals `CSP`; or any `<script>` without `src`; or `<base`, `<iframe`, `<object`, `<embed`; or `https?:` anywhere in the file (case-insensitive). The pattern is `/https?:\/\//i`, so `http-equiv` does not match.
- `validManifest(m)`: object; `validUiVersion(m.uiVersion)`; integer `apiLevel`; integer `expectedScriptVersion`; `files` has exactly the four names, each a 64-hex string.
- `async checkAndInstall({ fetchFn, userDataDir, sleep, retryMs = 30000 })` -> `{ ok, changed, uiVersion, reason, silent }`.
  - `reason` values: `fetch`, `hash`, `manifest`, `csp`, `size`, `api-level`, `write`.
  - `silent: true` only when the failure is a plain network error (no HTTP response, reason `fetch`) AND a verified cached copy exists (REQ-057). HTTP errors (404, 500 and so on) and a network error with no cache are not silent and show the fallback bubble.
  - `api-level` is never retried.
- `fetchFn(url)` -> `Promise<Buffer>`; default uses global `fetch` with `AbortSignal.timeout(10000)`, rejects on non-200, rejects if the URL fails `validUrl`, and stops reading past `SIZE_CAP`. Injected in tests.
- `pickUiDir({ userDataDir, builtinDir })` -> `{ dir, manifest|null, source: 'cache'|'builtin' }`. Chooses the newest cache folder whose `ui-manifest.json` is valid and whose manifest `apiLevel` is not higher than `API_LEVEL` (such a cache is skipped) and whose files all re-verify (hash and CSP) at pick time; otherwise `builtinDir`.

### `desktop-app/script-version.js`
`isScriptOutdated(reply, expected)`: true when `reply.scriptVersion` is missing, not a number, or `< expected`. Equal or higher: false.

### `scripts/make-ui-manifest.js`
- `makeManifest(dir, uiVersion, apiLevel)` -> `{ uiVersion, apiLevel, expectedScriptVersion, files: { name: sha256 } }`. Throws if a UI file is missing. `expectedScriptVersion` is parsed from `var SCRIPT_VERSION = N;` in `apps-script/Code.gs` (throws if absent).
- CLI: `node scripts/make-ui-manifest.js <outDir> <uiVersion>`: copies the four files from `desktop-app/` into `<outDir>`, writes `ui-manifest.json`. Refuses if `<outDir>` already exists (immutability). `apiLevel` is read from the `API_LEVEL` constant of `desktop-app/ui-update.js`.

### Preload bridge (new)
- `onUpdateReady(f)`: `ipcRenderer.on('update-ready', (_e, d) => f(d))`.
- `restartToUpdate()`: `ipcRenderer.send('app:restart-update')`.
- Existing methods unchanged. No new action.

### IPC / events in `main.js`
- `update-ready` (main to Blobby window), payload `{ version }`.
- `app:restart-update` (renderer to main): calls `autoUpdater.quitAndInstall()` only if an update has downloaded (flag `updateDownloaded`) and the app is packaged. Otherwise ignored.

### Code.gs
`var SCRIPT_VERSION = 1;` near `CONFIG`, with comment "bump when behaviour changes". In `doGet`, after `res` is built (all paths: wrong token, success, caught error), set `res.scriptVersion = SCRIPT_VERSION` before `JSON.stringify`. Spec choice: the wrong-token reply also carries it; this is harmless (a number only) and keeps one code path. Requirement text only demands it after a valid secret.

## 4. Data
`ui-published` branch layout:
```
latest.json                  {"uiVersion":"<hex>"}
<uiVersion>/index.html ... panel.js
<uiVersion>/ui-manifest.json
```
`ui-manifest.json`:
```
{ "uiVersion":"abc1234", "apiLevel":2, "expectedScriptVersion":1,
  "files": { "index.html":"<sha256>", "renderer.js":"...", "panel.html":"...", "panel.js":"..." } }
```
Local cache: `userData/ui/<uiVersion>/` holds the four files and `ui-manifest.json`. Temp folder: `userData/ui/.tmp-<uiVersion>`; removed at start and on failure.
No new settings. The secret and `config.json` are untouched.

## 5. Behaviour

### Publish workflow `publish-ui.yml`
- Trigger: `push` to `main`, paths: the four `desktop-app/` UI files, `apps-script/Code.gs`, `scripts/make-ui-manifest.js`.
- `permissions: contents: write`. Concurrency group `publish-ui`, no cancel.
- Steps: checkout (full history); setup-node 20; run `test-rules.js`, `test-ui-update.js`, `test-manifest.js`, `test-script-version.js`; `uiVersion=$(git rev-parse --short=10 HEAD)`; build the folder in a temp dir with the CLI; fetch/create `ui-published` (orphan if absent); copy the folder in, write `latest.json`; commit and plain `git push` (no force). If the push is rejected (race), `git pull --rebase` and retry up to 3 times. Test failure stops the job before any publish step (REQ-054).
- Never edits an existing folder. No release, no installer.
- Rollback: revert the commit on `main`; the revert republishes a new folder.

### Start-up and background
- At `app.whenReady`: `createWindows()` uses `pickUiDir()`; stores `uiSource.manifest`. Then `setupAutoUpdate()` and `checkUiUpdate()` run (not awaited).
- Timer: one 4 h `setInterval` runs both `autoUpdater.checkForUpdates()` and `checkUiUpdate()`. Unpackaged runs (Start-Blobby.bat): app updater skipped as today; UI check still runs (UI cache works unpackaged too).
- `checkUiUpdate()` result handling:
  - `ok && changed`: if `!busy && !panel.isVisible()`: reload both windows from the new dir, clear `lastView`, mood `happy` "I've got a fresh look." Else set `pendingUi` and apply it at the next idle moment: re-checked when `work()` ends and when the panel hides; otherwise next start.
  - `ok && !changed`: nothing.
  - `reason === 'api-level'`: mood `idle` "There's a newer look, but I need an app update first." Once per session.
  - other failure with `silent`: nothing.
  - other failure: mood `oops` "I couldn't load my new look, so I'm using the one I have." Once per session per `uiVersion`.
  Exact wording is fixed in `docs/ui-design.md`.
- Messages sent before a window finishes loading are queued: `mood()` keeps `pendingMood` until `did-finish-load` of `win`.
- First-run settings prompt still fires only once (`once('did-finish-load')`); a reload does not repeat it.

### Loading
`win.loadFile(path.join(dir, 'index.html'))` and `panel.loadFile(path.join(dir, 'panel.html'))`. `preload` path stays `path.join(__dirname,'preload.js')`.

### Restart button
- `index.html`: `<button id="upd" class="upd" hidden>Restart to update</button>` placed near Blobby (styles in the existing `<style>`; no inline script or handler).
- `renderer.js`: `window.blobby.onUpdateReady(() => $('upd').hidden = false)`; click calls `window.blobby.restartToUpdate()`.
- `main.js`: on `update-downloaded` set `updateDownloaded = true`, `updateVersion`, send `update-ready`, and keep the existing mood message (text changes to "Version X is ready. Press Restart to update, or it installs when you close me."). After any UI reload or `did-finish-load` the flag is re-sent so the button survives a UI swap.
- `autoInstallOnAppQuit` stays true.
- Never shown or sent when not packaged.

### Script-version warning
- `main.js`: `EXPECTED_SCRIPT_VERSION = 1`; effective value = `uiSource.manifest.expectedScriptVersion` when a verified cache is in use and that value is a number, else the built-in. Updated after a new UI installs.
- `callApi` wraps its parse result: after a successful JSON parse (including replies with `error`), call `isScriptOutdated(r, expected)`; on true and `!scriptWarned`, set `scriptWarned = true` and mood `oops` with: "My Google script is out of date. Redeploy it as in RELEASING.md." The reply is returned unchanged. Non-JSON or network errors do not trigger it.
- Start-up `status`: after the first window load, if config has `url` and `token`, call `callApi('status')` once and discard the result. A `busy` guard is not needed (read only). On a fresh install with no config nothing is called.
- Because the message is sent right at start, it is sent via the queued `mood()`.

### Edge cases
- No network with a verified cache: silent (REQ-057). No network and no cache: built-in UI, fallback bubble after the retry. HTTP errors, bad hash, CSP, size or manifest errors: fallback bubble after the retry.
- Cache folder tampered or corrupted on disk: `pickUiDir` re-verifies, falls back to built-in (or older good folder).
- `latest.json` names a folder that does not exist yet (CDN lag): fetch error, quiet retry after 30 s.
- Older app reading a newer manifest `apiLevel`: skips, says the app needs updating.
- Newer built-in files than the cache (app update after UI update): the cache may be older than the built-in UI. Rule: compare nothing; the app uses cache if present. To avoid a stale cache shadowing newer built-in files, the cache is cleared on first start after an app version change (store `app.getVersion()` in `userData/ui/.appver`; if different, delete cached folders, then fetch fresh). Needed because `apiLevel` alone cannot tell.
- Two windows reload at different times: both are reloaded together in one function.

## 6. Safety
- Mail: no change to `classify`, `sort_`, or the action list. Test `test-rules.js` must still pass. `ACTIONS` stays five entries.
- Bridge: downloaded UI can call only `window.blobby` as built-in `preload.js` defines. `main.js` and `preload.js` are never read from the cache.
- Integrity: host pin, name allow-list, version regex, size cap, SHA-256, CSP rule, atomic rename. Limit: hash and files come from one branch, so a hijacked repo or branch is not caught (accepted, C1). Keep 2-step login on GitHub and review PRs.
- Path safety: file names are only from the fixed list, joined to a folder built from a regex-checked `uiVersion`, so no traversal.
- Network: UI windows cannot reach the network (REQ-066). The secret leaves the PC only in `callApi` to `script.google.com`.
- No loss of working app: a failed or partial install never replaces the cache; built-in is always present.
- Restart: `quitAndInstall` only on the click, and only when an update has downloaded.
- Bad but valid UI reaches all PCs. Tests gate publish; rollback by revert.

## 7. Tests
Run in CI by `test.yml` (PRs and main) and `publish-ui.yml` before publishing: `test-rules.js`, `test-ui-update.js`, `test-manifest.js`, `test-script-version.js`. Plain Node, same style as `test-rules.js` (no Electron).

`test/test-ui-update.js` (temp dirs, injected `fetchFn` and `sleep`):
- Good manifest and files installed (REQ-055).
- Tampered file rejected, built-in/cache unchanged (REQ-055, 057).
- Path-like name, wrong host, bad `uiVersion`, oversize file rejected (REQ-058).
- HTML with missing, loosened or duplicate CSP; inline script; `<base>`, `<iframe>`, `<object>`, `<embed>`; `http(s)://` URL rejected; good HTML accepted (REQ-065).
- Current `desktop-app/index.html` and `panel.html` pass `checkCsp`.
- First fetch fails, retry succeeds: `ok`, no error (REQ-057). Two failures: error, not silent (silent only for a plain network error with a verified cache). HTTP error with a cache: not silent.
- Higher `apiLevel`: reason `api-level`, nothing installed, no retry (REQ-059).
- Failed update keeps previous good folder (REQ-057).
- No network with a cache: `silent: true`. No network without a cache: not silent.
- `pickUiDir`: newest valid cache; tampered cache falls back; cache with higher `apiLevel` skipped; empty falls to built-in.
- Cache cleared when app version changes.

`test/test-manifest.js`: hashes match files; `expectedScriptVersion` equals `SCRIPT_VERSION` in `Code.gs`; missing file throws; CLI refuses an existing output folder; `publish-ui.yml` path filter contains `apps-script/Code.gs` and `scripts/make-ui-manifest.js`; the workflow lists the four tests before the publish step; `Code.gs` `doGet` source sets `scriptVersion` (REQ-053, 054, 062).

`test/test-script-version.js`: missing, lower, equal, higher (REQ-063).

Code-read only (no Electron here): REQ-056, 060, 061, 064, 066. Manual (owner, after v1.1.0), as in plan section 8, steps 1 to 6.

## 8. Deploy
1. Merge code. `test.yml` and the first `publish-ui.yml` run pass. (The first publish creates `ui-published`; confirm the branch is public and not protected against the Actions push.)
2. Owner pastes the new `Code.gs` and redeploys (T-19). Harmless before the app update.
3. Tag `v1.1.0`; `release.yml` builds the installer; installed apps self-update. Older apps ignore `ui-published`.
4. Later UI-only changes: merge only. App changes: tag a release.
5. Bumping `SCRIPT_VERSION`: every PC warns until Code.gs is redeployed (documented in `RELEASING.md`, REQ-064).
Repo must stay public.

## 9. Limits
- Hash gives integrity, not authenticity (same repo).
- No signature, no code signing, Windows only.
- No "check now" button.
- UI reload loses the open side sheet (only done when the panel is closed).
- Bad design in a valid UI is not detected; only load failures fall back.
- Size cap 1 MB per file; no retry beyond one.
- Raw CDN caching can delay a new version by minutes; the immutable folder plus one retry covers this.

## 10. Notes for the builder
- `checkCsp` must not treat `http-equiv` as a URL: match `/https?:\/\//i`.
- Check `desktop-app/package.json` `build.files`: `ui-update.js` and `script-version.js` are required in the installed app; `scripts/` is not packaged.
- `scripts/make-ui-manifest.js` reads `API_LEVEL` from `ui-update.js` by `require` (it has no Electron import), so both sides agree; a test asserts `preload.js` contains the same number as `API_LEVEL`.
