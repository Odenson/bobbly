# Settings tab upgrades (B-007 + B-008) — technical spec
Status: as built (2026-11-30)
Plan: plans/settings-upgrades/plan.md · Requirements: REQ-005, REQ-064, REQ-075 to REQ-086 (requirements-changes.md) · Tickets: T-01 to T-17

## Overview

Settings gets a Show checkbox for the secret, two version lines, and a "Check for a new look now" button. `Code.gs` gives three different token error messages. The app gets two small IPC calls and apiLevel 3. No mail action changes. The strict check `p.token !== CONFIG.SECRET` stays. (`Code.gs` has no `ACTIONS` allow-list; actions are an if/else chain with `status_` as default, and it is untouched.)

## Design

| File | Change | Ships via |
|---|---|---|
| `desktop-app/panel.js` (`showSettings`) | Show checkbox, version lines, check button, status line, feature detection | Publish UI |
| `desktop-app/panel.html` | Small styles for the checkbox row, version lines, status text. CSP and scripts unchanged. | Publish UI |
| `desktop-app/preload.js` | Add `getVersions`, `checkUiNow`. `apiLevel: 3`. | Installer |
| `desktop-app/main.js` | Add `ipcMain.handle('ui:versions')` and `ipcMain.handle('ui:check-now')`. `checkUiUpdate` now uses the same `checkingNow` flag. | Installer |
| `desktop-app/ui-update.js` | `API_LEVEL = 3`. Nothing else. | Installer |
| `desktop-app/package.json` (+ lockfile `version`) | `version` 1.2.0 (REQ-085) | Installer |
| `apps-script/Code.gs` `doGet` | Three messages. `SCRIPT_VERSION` stays 1. | Manual redeploy |

No new files. No new download path: the manual check calls the existing `checkAndInstall`.

## Interfaces

### preload.js (added to `window.blobby`)
- `getVersions: () => ipcRenderer.invoke('ui:versions')`
- `checkUiNow: () => ipcRenderer.invoke('ui:check-now')`
- `apiLevel: 3` (comment: must equal `API_LEVEL` in ui-update.js)

### `ui:versions` (main.js)
Input: none. Output: `{ app: string, ui: string|null, source: 'builtin'|'cache' }`.
- `app` = `app.getVersion()`.
- `ui` = `uiSource.manifest.uiVersion.slice(0, 7)`; `null` when `uiSource.manifest` is null.
- `source` = `uiSource.source`.
- Returns nothing else. No config, no URL, no secret. Never throws on a null manifest.

### `ui:check-now` (main.js)
Input: none. Output: `{ status }` where status is `latest | ready | needs-app-update | failed | busy`.
Module flag `checkingNow = false`, shared with the scheduled `checkUiUpdate` (start and every 4 h). The scheduled run returns at once if the flag is set; otherwise it sets the flag and clears it in `finally`. So a manual and a scheduled check never download into the cache folder together. While a scheduled run is going, the button gets `busy`. A hung scheduled run holds `busy` until its fetch timeouts end. The scheduled path is otherwise unchanged (it still calls `tryApplyUi` when `changed`, and shows its bubbles).
1. If `checkingNow`: return `{ status: 'busy' }`. Start nothing.
2. Set `checkingNow = true`. In `try`: `r = await checkAndInstall({ userDataDir: app.getPath('userData'), retryMs: 2000 })`. In `finally`: `checkingNow = false`.
3. Map:
   - `r.ok && r.changed` -> `pendingUi = true`, return `ready`.
   - `r.ok && !r.changed` -> `ready` if `pendingUi` already true, else `latest`.
   - `!r.ok && r.reason === 'api-level'` -> `needs-app-update`.
   - any other failure, or a thrown error -> `failed`.
4. Never call `tryApplyUi()` here and never reload a window. The existing `panel.on('hide', tryApplyUi)` applies the look when the sheet closes (REQ-080). `tryApplyUi` still waits while `busy`.
5. The manual check does not set `apiLevelShown` or `failShownFor`, and does not call `mood`. The result goes only to Settings.

`retryMs: 2000` keeps the button from waiting 30 s. Worst case is two fetch rounds plus 2 s.

### Code.gs `doGet`
Replace the single branch at line ~338 with, in this order:
1. `CONFIG.SECRET === 'CHANGE-ME-to-a-long-random-phrase'` -> error "The secret in Code.gs has not been set yet. Change CONFIG.SECRET in Code.gs, redeploy, then paste the same secret in Blobby settings."
2. else `p.token` undefined or empty -> "Blobby sent no secret. Open settings and paste the secret."
3. else `p.token !== CONFIG.SECRET` -> "The secret in Blobby settings does not match the one in Code.gs. Use Show to compare them."
4. else the existing locked path.
Every error reply still gets `scriptVersion` the same way as today (check how the existing code adds it after the branch; keep it). Case 1 wins even if a token is sent, so a default secret never grants access.

## Data

No new stored data. `config.json` stays `{ url, token }`. `ui-manifest.json` gets `apiLevel: 3` automatically, because `scripts/make-ui-manifest.js` reads `API_LEVEL`.

## Behaviour

### Settings (panel.js `showSettings(v)`)
- Secret box `#tok` is built as `type: 'password'` on every call. The Show checkbox is built unchecked. Its `onchange` sets `tok.type = box.checked ? 'text' : 'password'` (REQ-075, REQ-076). Use `el(...)` handlers as today; no inline script.
- Version lines, only if `typeof window.blobby.getVersions === 'function'`: call it, then show "Blobby <app>" and "Look <ui> (built in|downloaded)". If `ui` is null or source is `builtin`: "Look (built in)" with no code. Source `cache`: "(downloaded)". If the call throws, hide the lines (REQ-077, REQ-083).
- Button, only if `typeof window.blobby.checkUiNow === 'function'`: "Check for a new look now" with a status line under it. On click: disable the button, status "Checking...", await `checkUiNow()` in `try/catch`, re-enable, then show:
  - `latest` -> "You're on the latest look"
  - `ready` -> "New look ready. It switches when you close this sheet"
  - `needs-app-update` -> "I need an app update first"
  - `failed` or a thrown error -> "I couldn't check for a new look. Check your internet and try again."
  - `busy` -> "A check is already running. Try again soon." and the button is enabled again (owner answer in questions-and-answers.md).
  - Any unknown status shows the failure text.
- Typed URL and secret stay in the input boxes during the check, because Settings is not re-rendered (REQ-080). Save is unchanged and works when either function is missing (REQ-083).
- The Show state and status text are not stored. Reopening Settings rebuilds everything.

### Applying the look
`ready` sets `pendingUi`. When the sheet hides (Save, Esc, Blobby click), `tryApplyUi` runs `pickUi`, reloads both windows, and says "I've got a fresh look." If Blobby is busy, it applies later on the next hide or next start, as today.

### Old apps (REQ-082)
A level-2 app sees a level-3 manifest, stops with `api-level`, and says once "There's a newer look, but I need an app update first." It keeps its old look. `panel.js` feature detection is a second net for any app that somehow loads the look without the functions.

### Edge cases
- Button pressed twice: the panel disables the button while the call runs, so a second click does nothing. If main is busy (second window call or a scheduled run), `ui:check-now` returns `busy` and the panel shows the busy text.
- Version lines load async; if Settings is reopened fast they may render into the old node (harmless).
- Check finds the look already cached and not yet applied: `changed:false` with `pendingUi` true -> `ready`.
- Offline: `checkAndInstall` fails with `fetch` -> `failed`. Blobby keeps working.
- Built-in app (Start-Blobby.bat, unpackaged): works the same; `source` is `builtin` until a look is cached.
- A bad or tampered download is rejected by `checkAndInstall` -> `failed`.

## Safety

- No mail action changes. Nothing here moves, labels or deletes mail.
- Neither new IPC call returns or logs the secret or URL (REQ-086). `ui:check-now` takes no input from the panel, so a downloaded UI cannot steer it.
- All download checks (hash, size cap, CSP, https host, folder rules) are reused by calling `checkAndInstall`. The network block on UI windows is untouched; the download runs in main.js.
- Show reveals the secret only on screen, and resets on every open. `config.json` storage is unchanged.
- `main.js` and `preload.js` stay built-in and are never downloaded (REQ-060).

## Tests

Existing suites run in CI and Publish UI. New suite `test/test-panel-settings.js` is added to `test.yml` and `publish-ui.yml` after `test-orbit.js`. Changes and additions:
- `test/test-manifest.js`: REQ-053 calls `makeManifest(d, 'abc1234', 3)` and asserts `apiLevel` 3 (the earlier mismatch with argument 2 was fixed).
- `test/test-panel-settings.js` (new; `panel.js` run in a vm with a fake DOM and a stubbed `window.blobby`): REQ-075 Show checkbox masks and unmasks, keeps the value, works without the new functions; REQ-076 reopen gives masked, unticked; REQ-077 version lines (downloaded code, built in, source `builtin` hides code, throw hides lines); REQ-078/081 button, one call, "Checking...", disabled, second click ignored; REQ-079 each status text (`latest`, `ready`, `needs-app-update`, `failed`, `busy`, thrown error), button re-enabled, new result replaces old; REQ-080 typed link and secret stay, no re-render; REQ-083 missing `getVersions`, missing `checkUiNow`, neither, and Save still works. This replaces the planned panel.js string checks.
- Original plan list (kept for the rest):
- `test/test-manifest.js`: `eq(m.apiLevel, 3)`.
- `test/test-ui-update.js`: helper default `apiLevel` 3; the "higher apiLevel" cases (~lines 232, 319) use 4.
- `test/test-app-update.js`: equality test relabelled REQ-082; asserts preload `apiLevel` equals `API_LEVEL` and is `>= 3`.
- `test/test-main-ui.js` (stubbed electron; capture `ipcMain.handle` registrations, stub `checkAndInstall`):
  - `ui:versions`: cache case (7-char `ui`, source `cache`); null-manifest case (`ui` null, `builtin`); no secret key or value in the result (REQ-077, REQ-086).
  - `ui:check-now`: `latest`; `ready` sets `pendingUi`; no reload while the panel is visible, reload on hide; `changed:false` with `pendingUi` true gives `ready`; `api-level` gives `needs-app-update`; failure and thrown error give `failed`; a second call during a run returns `busy` and `checkAndInstall` is called once; flag cleared after failure; `retryMs` passed and small; `tryApplyUi` not called inside the handler (REQ-078 to REQ-081, REQ-086).
- `test/test-code-gs.js`: placeholder secret, empty token, and wrong token give three different messages, each with `scriptVersion` and no action run; correct secret still works; `SCRIPT_VERSION` still 1 (REQ-005, REQ-084).
- `test/test-main-ui.js` also checks `busy` while a run is in progress, flag cleared after success, failure and throw, and that `ui:check-now` returns only `status` (REQ-081, REQ-086). No test targets the scheduled run sharing the flag; it is covered by reading the code.
- Manual (Gary), plan section 8 steps 1 to 7: real Electron, real Google, the redeployed `Code.gs`. The panel behaviour is automated in `test-panel-settings.js`.

## Deploy

1. Merge to `main`. Publish UI publishes a level-3 look at once. Old apps say once that they need an app update and keep the old look.
2. Tag the installer release promptly (version 1.2.0). Installed apps update; the cache clears on the app version change and the level-3 look is fetched.
3. Redeploy `Code.gs` by hand (new version of the existing deployment, same secret). Until then the old single message shows.
4. Rollback: revert the commit on `main` (`docs/RELEASING.md`). Do not re-run an old Publish UI run.
5. Docs: requirements.md, ui-design.md, architecture.md ("now 2" becomes 3; add the two IPC calls), RELEASING.md, test-traceability.md (tickets T-01 to T-05, T-13).

## Limits

- Look code is shown as 7 characters; the manifest value has 10.
- The manual check can take up to about 45 s on a bad network (two fetch rounds plus 2 s). The button shows "Checking..." meanwhile.
- No app (installer) update check from Settings.
- Wording fixes in `Code.gs` reach Gary only after he redeploys.
- The equality test uses the label REQ-082. Version 1.2.0 (package.json and lockfile top level and `packages['']`) is a default the owner may change.
- A hung scheduled check can hold the button as `busy` until its fetch timeouts end.
- Docs (T-01 to T-05, T-13) were still pending when this was written.
