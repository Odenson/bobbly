# Tech spec: Self-updating app and UI (B-001, self-updating-ui)

Status: as built (2026-11-30)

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
| `.github/workflows/publish-ui.yml` (new) | Runs all seven tests, then publishes a `<uiVersion>/` folder and `latest.json` to `ui-published`. |
| `scripts/make-ui-manifest.js` (new) | `makeManifest` plus a CLI that writes a version folder. |
| `desktop-app/ui-update.js` (new) | Validation, fetch, install, pick directory, cache clearing. No Electron import (testable in Node). |
| `desktop-app/script-version.js` (new) | `isScriptOutdated`. Pure. |
| `desktop-app/main.js` | Load UI from `pickUiDir()`, background check, request/navigation blocking, update button IPC, script-version warning, 4 h timers. |
| `desktop-app/preload.js` | `onUpdateReady`, `restartToUpdate`; `apiLevel` 2. |
| `desktop-app/index.html`, `renderer.js` | Hidden "Restart to update" button (`#upd`). |
| `desktop-app/package.json` | `ui-update.js`, `script-version.js` (and the four UI files) in `build.files`. |
| `apps-script/Code.gs` | `SCRIPT_VERSION`, in every `doGet` reply. |
| `.github/workflows/test.yml` | Runs all seven test files. |
| Docs | `requirements.md`, `ui-design.md`, `architecture.md`, `RELEASING.md`, `test-traceability.md`. |

### Data flow (UI update)
1. Start, then every 4 h: `main.js` calls `checkUiUpdate()`, which calls `checkAndInstall`.
2. Fetch `<BASE>latest.json` -> `{ "uiVersion": "<hex>" }`.
3. If `userData/ui/<uiVersion>/` already verifies: return `ok, changed:false` (the manifest is not fetched).
4. Fetch `<uiVersion>/ui-manifest.json`. It must be valid and name the same `uiVersion`.
5. If `manifest.apiLevel` > `API_LEVEL`: stop with reason `api-level`.
6. Fetch each of the four files from the same folder. Per file: size cap, SHA-256, and for `.html` files `checkCsp`.
7. Write into `userData/ui/.tmp-<uiVersion>`, add `ui-manifest.json`, remove any unverified leftover at the target, rename to `userData/ui/<uiVersion>/`. Then prune: keep the new folder and the newest other folder that verifies (order by folder mtime); delete the rest. On a write error the temp folder is removed and nothing else changes.
8. Result goes to `checkUiUpdate()`. If `changed`, `pendingUi` is set and `tryApplyUi()` runs (see Behaviour).

Retry: every failure except `api-level` and `write` is retried once after 30 s (the whole flow runs again). Only the second failure is reported. This covers fetch, hash, manifest, csp and size failures (wider than first designed; it also covers a half-published folder).

### CSP enforcement (REQ-065, REQ-066)
- `CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'"`, exported from `ui-update.js`. `index.html` and `panel.html` contain exactly this in one meta tag.
- `checkCsp(html)` runs on downloaded HTML (step 6) and again when `pickUiDir` re-verifies a cache folder.
- Both UI windows use the session partition `persist:blobby-ui` (in `prefs`). `lockSession()` sets `webRequest.onBeforeRequest` on that session: any URL with protocol `http:`, `https:`, `ws:` or `wss:` (or an unparsable URL) is cancelled; everything else (such as `file:`) passes. It also sets a permission handler that denies all permission requests. electron-updater uses the default session and is not blocked. Main-process `fetch` is not affected.
- `lockWindow` on both windows: `will-navigate` is prevented; `setWindowOpenHandler` returns `deny`.
- `open:mail` stays the only way to open a browser, limited to `https://mail.google.com/mail/u/`.

## 3. Interfaces

### `desktop-app/ui-update.js`
Exports:
- `UI_FILES = ['index.html','renderer.js','panel.html','panel.js']`, `CSP`, `API_LEVEL = 2` (equals preload's `apiLevel`), `SIZE_CAP = 1048576`, `BASE = 'https://raw.githubusercontent.com/Odenson/bobbly/ui-published/'`.
- `validUiVersion(s)`: `^[0-9a-f]{7,40}$`.
- `validFileName(n)`: true only for one of `UI_FILES`.
- `validUrl(u)`: `https:` and host `raw.githubusercontent.com` only.
- `withinSizeCap(buf)`: length <= `SIZE_CAP`.
- `verifyFile(buf, sha256hex)`: true if SHA-256 (lowercase hex) matches.
- `checkCsp(html)` -> `{ ok, reason }`. Fails if not exactly one CSP meta tag whose `content` equals `CSP`; or any `<script>` without `src`; or `<base`, `<iframe`, `<object`, `<embed`; or `/https?:\/\//i` anywhere (so `http-equiv` does not match).
- `validManifest(m)`: object; valid `uiVersion`; integer `apiLevel`; integer `expectedScriptVersion`; `files` has exactly the four names, each 64 lowercase hex.
- `async checkAndInstall({ fetchFn, userDataDir, sleep, retryMs = 30000 })` -> `{ ok, changed, uiVersion }` on success, or `{ ok:false, changed:false, reason, silent }`.
  - `reason`: `fetch`, `hash`, `manifest`, `csp`, `size`, `api-level`, `write`. An unexpected non-`Fail` error becomes `write`.
  - `silent` is true only when `reason` is `fetch`, the cause has no numeric HTTP `status` (a plain network error), and `pickUiDir` finds a verified cache (REQ-057). HTTP errors (404, 500) and a network error with no cache are not silent.
  - `api-level` and `write` are never retried.
- Default `fetchFn(url)`: refuses a URL that fails `validUrl`; uses global `fetch` with `AbortSignal.timeout(10000)` and `redirect: 'error'`; a non-200 rejects with an error carrying `.status`; it stops reading once the body passes `SIZE_CAP` and rejects with a plain error (so an oversize stream is reason `fetch`, not `size`; see Limits). `fetchFn` and `sleep` are injected in tests.
- `pickUiDir({ userDataDir, builtinDir })` -> `{ dir, manifest|null, source: 'cache'|'builtin' }`. Folders are those with a valid `uiVersion` name, newest mtime first. A folder is used only if its manifest is valid, its `uiVersion` equals the folder name, its `apiLevel` is not above `API_LEVEL`, and all four files re-verify (size, hash, CSP). Otherwise the next folder; else `builtinDir`.
- `clearCacheOnAppChange({ userDataDir, appVersion })` -> boolean. Reads `userData/ui/.appver`. If it equals `String(appVersion)`: returns false, nothing touched. Otherwise deletes everything under `userData/ui`, writes the new `.appver`, returns true (false if the work throws). Touches only `userData/ui`.

### `desktop-app/script-version.js`
`isScriptOutdated(reply, expected)`:
- `scriptVersion` missing (or null): counts as 0, so outdated when `expected > 0`.
- Present but not a number (or NaN): outdated.
- A number: outdated when `< expected`; equal or higher is not.
- A null or undefined `reply` does not throw (treated as missing).

### `scripts/make-ui-manifest.js`
- `makeManifest(dir, uiVersion, apiLevel)` -> `{ uiVersion, apiLevel, expectedScriptVersion, files: { name: sha256 } }`. Throws if a UI file is missing. `expectedScriptVersion` is parsed from `var SCRIPT_VERSION = N;` in `apps-script/Code.gs` (throws if absent). Exports `makeManifest`, `UI_FILES`.
- CLI: `node scripts/make-ui-manifest.js <outDir> <uiVersion>`. Refuses if `<outDir>` exists. Builds the manifest first (a missing file leaves nothing behind), then copies the four files from `desktop-app/` and writes `ui-manifest.json`. `apiLevel` is `require('desktop-app/ui-update.js').API_LEVEL`.

### Preload bridge (new)
- `onUpdateReady(f)`: `ipcRenderer.on('update-ready', (_e, d) => f(d))`.
- `restartToUpdate()`: `ipcRenderer.send('app:restart-update')`.
- `apiLevel: 2`. Existing methods unchanged. No new mail action.

### IPC / events in `main.js`
- `update-ready` (main to Blobby window), payload `{ version }`.
- `app:restart-update` (renderer to main, registered at top level): calls `updater.quitAndInstall()` only if `app.isPackaged`, an updater exists and `updateDownloaded` is true. Otherwise ignored.

### Code.gs
`var SCRIPT_VERSION = 1;` above `CONFIG` with a "bump when behaviour changes" comment. In `doGet`, one line `res.scriptVersion = SCRIPT_VERSION;` before the reply, so all paths carry it: wrong token, success, caught error. (REQ-062 only needs it after a valid secret; the wrong-token reply also has it, a number only.)

## 4. Data
`ui-published` branch layout:
```
latest.json                  {"uiVersion":"<hex>"}
<uiVersion>/index.html ... panel.js
<uiVersion>/ui-manifest.json
```
`ui-manifest.json`:
```
{ "uiVersion":"abc1234567", "apiLevel":2, "expectedScriptVersion":1,
  "files": { "index.html":"<sha256>", "renderer.js":"...", "panel.html":"...", "panel.js":"..." } }
```
Local cache `userData/ui/`: `<uiVersion>/` folders (four files plus `ui-manifest.json`), `.appver`, and a transient `.tmp-<uiVersion>`. No new settings. The secret and `config.json` are untouched.

## 5. Behaviour

### Publish workflow `publish-ui.yml`
- Trigger: `push` to `main` only, paths: the four `desktop-app/` UI files, `apps-script/Code.gs`, `scripts/make-ui-manifest.js`. A change to `preload.js` or `API_LEVEL` alone does not republish; a UI that needs a new bridge method must change a UI file in the same merge.
- `permissions: contents: write`. Concurrency group `publish-ui`, `cancel-in-progress: false` (older pending runs may be dropped; the newest publishes everything).
- Steps: checkout (full history); setup-node 20; run `test-rules.js`, `test-ui-update.js`, `test-manifest.js`, `test-script-version.js`, `test-code-gs.js`, `test-app-update.js`, `test-main-ui.js`; `UI_VERSION=$(git rev-parse --short=10 HEAD)`; build the folder in `$RUNNER_TEMP/ui-build/` with the CLI; check out `ui-published` (orphan with `git rm -rf .` if absent); copy the folder in only if it does not already exist; write `latest.json`; commit and plain `git push` (no force). On a rejected push: `git pull --rebase`, retry, up to 3 attempts. A test failure stops the job before any build or publish step (REQ-054).
- Never edits an existing folder. No release, no installer.
- Rollback: revert on `main`; the revert publishes a new folder. Re-running an old workflow run would point `latest.json` back at an older folder; do not do this by accident (note for `RELEASING.md`).

### Start-up and background
- `app.whenReady`: `initUi()` (calls `clearCacheOnAppChange` with `app.getPath('userData')` and `app.getVersion()`, then `pickUi()`), `createWindows()`, `setupAutoUpdate()`, `checkUiUpdate()` (not awaited). Then, if `config.json` has `url` and `token`, `callApi('status')` once and the result is discarded (sets the script-version warning early). A fresh install with no config calls nothing.
- Timers (separate, both 4 h):
  - Packaged: one `setInterval` inside `setupAutoUpdate` runs `autoUpdater.checkForUpdates()` and `checkUiUpdate()`.
  - Unpackaged (Start-Blobby.bat): `setupAutoUpdate` returns early (no app updater); a separate `setInterval` in `whenReady` runs `checkUiUpdate()` only.
  - If `electron-updater` fails to load in a packaged app, `setupAutoUpdate` returns early and no 4 h UI timer runs (the start check still does).
- `checkUiUpdate()` result handling:
  - `ok && changed`: `pendingUi = true`, call `tryApplyUi()`.
  - `ok && !changed`: nothing.
  - `reason === 'api-level'`: mood `idle` "There's a newer look, but I need an app update first." Once per session.
  - other failure with `silent`: nothing.
  - other failure: mood `oops` "I couldn't load my new look, so I'm using the one I have." Shown once per failure reason per session (not per `uiVersion`; the failure result has no version).
  - A thrown error from `checkAndInstall` is swallowed.
- `tryApplyUi()`: runs only if `pendingUi && !busy && !panel.isVisible()`. Then `pickUi()` (re-picks the dir, re-reads expected script version), `lastView = null`, `winLoaded = false`, reload both windows with `loadFile(path.join(uiSource.dir, ...))`, mood `happy` "I've got a fresh look." It is also called on the panel `hide` event. If not idle, the new UI waits for the next panel hide, or the next start. It is not re-checked when `work()` ends (the panel is open then, so it could never apply).
- `mood()` holds a single `pendingMood` until the `win` `did-finish-load` fires (`winLoaded`). A later message replaces an earlier queued one.
- The first-run settings prompt is bound with `once('did-finish-load')` on the panel; a reload does not repeat it.

### Loading
`win.loadFile(path.join(uiSource.dir, 'index.html'))` and the same for `panel.html`. `preload` is always `path.join(__dirname,'preload.js')`.

### Restart button
- `index.html`: `<button id="upd" class="upd" hidden>Restart to update</button>`, CSS in the existing style block, no inline script or handler.
- `renderer.js`: `window.blobby.onUpdateReady(...)` unhides it; click calls `window.blobby.restartToUpdate()`.
- `main.js`: on `update-downloaded` set `updateDownloaded`, `updateVersion`, send `update-ready`, and show mood `happy` "Version X is ready. Press Restart to update, or it installs when you close me." A `did-finish-load` listener on `win.webContents` re-sends `update-ready` (`sendUpdateReady`), so the button survives a UI reload. The listener is added only when packaged.
- `autoInstallOnAppQuit` stays true. Nothing is sent or shown when not packaged.

### Script-version warning
- `EXPECTED_SCRIPT_VERSION = 1` in `main.js`. `useExpectedVersion()` uses the verified manifest's `expectedScriptVersion` when it is an integer, else the built-in; it runs after every `pickUi()`.
- `callApi`: after `JSON.parse` succeeds (including replies with `error`), if `!scriptWarned && isScriptOutdated(r, expectedScriptVersion)`, set `scriptWarned` and send mood `oops` "My Google script is out of date. Redeploy it as in RELEASING.md." The reply is returned unchanged. Network errors and non-JSON replies never warn and do not use up the one warning.

### Edge cases
- No network with a verified cache: silent (REQ-057). No network and no cache: built-in UI, fallback bubble after the retry. HTTP errors, bad hash, CSP, size, manifest errors: fallback bubble after the retry.
- Cache tampered or corrupted on disk: `pickUiDir` re-verifies and falls back to an older good folder or the built-in.
- `latest.json` names a folder not yet on the CDN: HTTP 404, quiet retry after 30 s; if still missing, not silent.
- Cache with a higher `apiLevel` than the app: skipped by `pickUiDir`; the check reports `api-level`.
- App version change: `clearCacheOnAppChange` wipes `userData/ui` before the first `pickUiDir`, so a stale cache cannot shadow newer built-in files; a fresh check then refills it.
- Both windows reload together in `tryApplyUi`.

## 6. Safety
- Mail: no change to `classify`, `sort_`, or the action list. `ACTIONS` is still the five entries.
- Bridge: a downloaded UI can call only `window.blobby` as built-in `preload.js` defines. `main.js` and `preload.js` are never read from the cache.
- Integrity: host pin, `https` only, `redirect: 'error'`, name allow-list, version regex, size cap, SHA-256, CSP rule, temp folder then rename. Limit: hash and files come from one branch, so a hijacked repo or branch is not caught (accepted, C1). Keep 2-step login on GitHub and review PRs.
- Path safety: file names come only from the fixed list, joined to a folder from a regex-checked `uiVersion`. `clearCacheOnAppChange` gets `userDataDir` only from `app.getPath('userData')`.
- Network: UI windows cannot reach the network (REQ-066). The secret leaves the PC only in `callApi` to `script.google.com`.
- No loss of working app: a failed or partial install never replaces the cache; built-in is always present.
- Restart: `quitAndInstall` only on the click, only when packaged and an update has downloaded.
- Bad but valid UI reaches all PCs. Tests gate publish; rollback by revert.

## 7. Tests
Seven plain-Node test files in `test/`, run by `test.yml` (PRs and main) and by `publish-ui.yml` before any publish step. `test-manifest.js` asserts that every file in `test/` is run by both workflows. Electron cannot run in CI, so `main.js`, `preload.js`, `index.html` and `renderer.js` are covered by source-level checks, plus a behaviour check of `callApi` with a stubbed `electron` module.

| File | Covers |
|---|---|
| `test-rules.js` | Mail classification rules (unchanged; REQ-006 guard). |
| `test-ui-update.js` | `ui-update.js`: validators, `checkCsp` (and built-in `index.html`/`panel.html` pass), `validManifest`, install into `ui/<uiVersion>/`, tampered file, oversize, bad `uiVersion`, manifest mismatch, loosened CSP and inline script rejected, retry once via injected `sleep`, silent vs not silent (network with cache; HTTP error; 404 with cache), failed update keeps the last good folder, higher `apiLevel` (no retry) and equal accepted, prune to two folders, `pickUiDir` (newest valid, tampered, missing file, corrupt manifest, CSP re-check, higher `apiLevel` skipped, older good cache, built-in), `clearCacheOnAppChange` (version change wipes, same version keeps, first run, config survives, later install survives), `package.json` `build.files`. REQ-055, 057, 058, 059, 065. |
| `test-manifest.js` | `makeManifest` fields, hashes, missing file throws, `expectedScriptVersion` equals `Code.gs`; CLI writes the folder and refuses an existing one; `publish-ui.yml` path filter, trigger, `contents: write`, no force push, all tests before publish; every test file listed in both workflows. REQ-053, 054, 062. |
| `test-script-version.js` | `isScriptOutdated`: missing, lower, equal, higher, non-number. REQ-063. |
| `test-code-gs.js` | `Code.gs` loaded with stubbed Google globals: `SCRIPT_VERSION` is 1, bump comment, `scriptVersion` in all five actions, error and wrong-token replies, own fields kept. REQ-062. |
| `test-app-update.js` | Source checks: 4 h interval, start check, install on quit, `update-ready` sent, `app:restart-update` guarded by packaged and updater, preload methods, `apiLevel` equals `API_LEVEL`, hidden `#upd` button, renderer wiring, `index.html` has no inline script or handler and the CSP is unchanged. REQ-050, 058, 061, 065. |
| `test-main-ui.js` | `main.js` source checks: load from `pickUiDir`, `clearCacheOnAppChange` before it, preload stays built-in, UI check at start and on the 4 h timer, apply only when idle, bubble texts, partition, blocking of `http/https/ws/wss`, default session not filtered, will-navigate and window-open denied, `open:mail` limit, `ACTIONS`, script-version wiring. Behaviour of `callApi` (stubbed electron): warns once for missing or lower version, no warn when equal or on a current error reply, network error and non-JSON do not warn or use up the warning, reply unchanged, unknown action refused with no network call. REQ-006, 007, 050, 055 to 060, 063, 066. |

Not tested automatically (code-read and owner checks): the real window reload, the visible button, the bubble display, the real network block, and the first real `publish-ui.yml` run. The owner checks these after v1.1.0 (plan section 8, steps 1 to 6).

## 8. Deploy
1. Merge code. `test.yml` and the first `publish-ui.yml` run pass. The first publish creates `ui-published`; confirm the branch is public and not protected against the Actions push. The workflow is untested on GitHub until then.
2. Owner pastes the new `Code.gs` and redeploys (T-19). Harmless before the app update.
3. Tag `v1.1.0`; `release.yml` builds the installer; installed apps self-update. Older apps ignore `ui-published`.
4. Later UI-only changes: merge only. App changes: tag a release.
5. Bumping `SCRIPT_VERSION`: every PC warns until `Code.gs` is redeployed (`RELEASING.md`, REQ-064).
Repo must stay public.

## 9. Limits
- Hash gives integrity, not authenticity (same repo).
- No signature, no code signing, Windows only.
- No "check now" button.
- UI reload loses the open side sheet (only done when the panel is closed).
- Bad design in a valid UI is not detected; only load failures fall back.
- Size cap 1 MB per file. One retry only (30 s).
- Raw CDN caching can delay a new version by minutes; the immutable folder plus one retry covers this.
- An oversize stream in the default fetch is reason `fetch`, not `size`; with a cache it can be silent. An oversize file that arrives whole is reason `size`.
- Failure bubble is once per reason, not per `uiVersion`.
- A pending UI applies only on the next panel hide or the next start (not at the end of an action).
- `pendingMood` holds one message: a start-up script warning can be replaced by a later bubble and is not repeated this session.
- `update-downloaded` sends to `win` without an `isDestroyed` guard.
- `will-redirect` is not blocked; the request filter still stops any network load.
- `cfg:get` returns the secret to the settings panel (existing behaviour); a downloaded UI could read it but cannot reach the network (REQ-066).
- A stale `.tmp-<uiVersion>` folder from a crash is removed only when that same version is installed again, or on an app version change.
- Publish retry: if `git pull --rebase` hits a conflict, the step ends with a half-done rebase (rare, thanks to the concurrency group). Safer retry: `git rebase --abort`, fetch, reset to `origin/ui-published`, redo copy and commit.
