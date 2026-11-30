# Plan: Self-updating app and UI (B-001, self-updating-ui)

## 1. Goal
Gary should not have to rebuild or reinstall Blobby for every change. Blobby's look (the UI files) is fetched from this GitHub repo and checked against a fingerprint, so a UI tweak goes live after a merge with no installer release. The installed app checks for updates at every start and every few hours, and shows a "Restart to update" button when one is ready. Code.gs stays a manual redeploy, but it reports its version and Blobby warns Gary when the script is older than the app expects.

## 2. Out of scope
- Serving the UI from Apps Script (owner chose GitHub).
- Automating the Code.gs deploy (separate later item).
- New features, other operating systems, code signing.
- The Node.js 20 workflow warning (B-006).
- Changing the five fixed actions or how the secret is stored.

## 3. Current state
- `desktop-app/main.js`: loads `index.html` and `panel.html` from the install with `loadFile`. `setupAutoUpdate()` uses electron-updater: checks at start and every 6 h, downloads, installs on quit, only says "ready, installs when you close me". `ACTIONS` is the five-action allow-list. `callApi` returns the script's JSON.
- `desktop-app/preload.js`: the only bridge from UI to main (`window.blobby`).
- UI files: `index.html`, `renderer.js` (Blobby and orbit buttons), `panel.html`, `panel.js` (side sheet). CSP is `default-src 'self'`.
- `desktop-app/package.json`: `build.files` lists packaged files; publishes to GitHub Releases (`Odenson/bobbly`).
- `.github/workflows/release.yml`: builds the installer on a `v*` tag or manual run. `test.yml`: runs `node test/test-rules.js`.
- `apps-script/Code.gs`: `doGet` returns JSON; no version field. `docs/RELEASING.md` describes the manual Code.gs redeploy.
- Core docs exist: `docs/requirements.md` (REQ-001 to REQ-052), `docs/ui-design.md`, `docs/architecture.md`, `docs/test-traceability.md`. Relevant today: REQ-006/007 (app safety), REQ-050 (auto-update at start and every 6 h, installs on close), REQ-051/052 (tests gate releases and PRs).

## 4. Approach
**UI from GitHub, pinned by fingerprint.**
- A new workflow, `publish-ui.yml`, runs on every push to `main` that touches the four UI files. It runs the tests, then writes a `ui-manifest.json` (file names, SHA-256 of each, `uiVersion` = commit short id, `apiLevel`, `expectedScriptVersion`) and force-pushes the four files plus the manifest to an orphan branch `ui-published`. Merging a UI change is the whole "release"; nothing is built.
- On the PC, a new `desktop-app/ui-update.js` fetches `https://raw.githubusercontent.com/Odenson/bobbly/ui-published/ui-manifest.json`, downloads each listed file, checks every SHA-256, and only then moves them into `userData/ui/<uiVersion>/`. Windows load from that folder when a verified copy exists, otherwise from the built-in files.
- `preload.js` and `main.js` always stay built-in. Downloaded UI can only call the existing `window.blobby` bridge, so it cannot reach more than the five actions, and the secret never leaves the PC.
- `apiLevel`: the app has a built-in number. If the manifest needs a higher one (the UI uses a bridge feature this app lacks), the app skips the download, uses what it has, and tells Gary to update the app.

**Rejected:** a moving "ui-latest" GitHub Release (could confuse electron-updater's "latest release" lookup); loading UI live from `raw` with no check (no integrity); Apps Script hosting (owner said GitHub).

**App update button.** Keep electron-updater. Check at start and every 4 hours. When downloaded, main sends an `update-ready` event; the UI shows a "Restart to update" button; clicking calls `autoUpdater.quitAndInstall()`. Install on quit stays as the backup.

**Code.gs version.** Add `var SCRIPT_VERSION = 1;` and include `scriptVersion` in every `doGet` reply (including error replies after a good token). Main keeps `EXPECTED_SCRIPT_VERSION` (overridable by the manifest value). Blobby calls `status` at start and checks the field on every reply. If it is missing or lower, the bubble says the script is out of date and points to the RELEASING steps. Warn once per session; never block work.

## 5. Changes by area
- `desktop-app/ui-update.js` (new): `fetchManifest`, `verifyFile`, `installUi`, `pickUiDir`. Pure helpers exported so Node tests can run them. Rules: https and `raw.githubusercontent.com` only; file names must match the fixed list of four (no paths); size cap (e.g. 1 MB each); 10 s timeout; write to a temp folder then rename; keep the last good version; delete older ones.
- `desktop-app/main.js`: load UI from `pickUiDir()`; background check at start and with the update timer; when a new verified UI is ready and the panel is hidden and not busy, reload both windows and say "I've got a fresh look." On any failure (missing, bad hash, bad manifest, unreachable after a previous failure to verify), use built-in UI and send a bubble message (Q3). A plain "no network" at start is quiet if a verified copy exists. Update timer 4 h; `update-ready` event; `app:restart-update` IPC; script-version check in `callApi` and a start-up `status` call.
- `desktop-app/preload.js`: add `onUpdateReady(f)` and `restartToUpdate()`. Bump built-in `apiLevel` to 2.
- `desktop-app/index.html`, `renderer.js`: show a "Restart to update" button near Blobby when `update-ready` arrives.
- `desktop-app/package.json`: add `ui-update.js` to `build.files`.
- `scripts/make-ui-manifest.js` (new): builds the manifest (used by the workflow; testable). Manifest `expectedScriptVersion` read from `Code.gs`.
- `.github/workflows/publish-ui.yml` (new): described above; `permissions: contents: write`.
- `apps-script/Code.gs`: `SCRIPT_VERSION`, added to replies. Bump it whenever Code.gs behaviour changes.
- `docs/RELEASING.md`: explain the two paths (UI change = merge; app change = tagged release), the new button, and the version warning; keep the Code.gs redeploy steps.
- `test/`: new tests (below); `test.yml` runs them.

## 6. Requirements
- R1. A merge to `main` that changes a UI file publishes the four UI files and a manifest with SHA-256 hashes to the `ui-published` branch, without building an installer.
- R2. Blobby fetches the manifest at start and every few hours, downloads listed files, and uses them only if every hash matches.
- R3. A verified UI is loaded in place of the built-in UI on the next start, or immediately when Blobby is idle with the panel closed.
- R4. If the downloaded UI is missing, fails the hash check, or the manifest is invalid, Blobby uses the built-in UI and shows a message in his bubble.
- R5. The downloader accepts only the four known file names, https from `raw.githubusercontent.com`, and files under the size cap; anything else is rejected as in R4.
- R6. If the manifest needs a higher `apiLevel` than the app has, the new UI is not used and Blobby says the app needs updating.
- R7. Downloaded UI cannot do more than the existing bridge: `preload.js`, `main.js` and the five-action `ACTIONS` list stay built-in and unchanged in meaning; the secret is never sent anywhere except Google. (Keeps REQ-006, REQ-007, REQ-008 true.)
- R8. The installed app checks for an update at every start and at least every 4 hours. (Changes REQ-050: 6 h becomes 4 h.)
- R9. When an update has downloaded, a "Restart to update" button appears; clicking it closes Blobby and installs. Not installed apps (Start-Blobby.bat) skip this.
- R10. `Code.gs` replies include `scriptVersion`.
- R11. If a reply has no `scriptVersion` or a lower one than expected, Blobby tells Gary once per session that the script is out of date; work is not blocked.
- R12. No new mail action exists: still label and archive only, never delete. (REQ-001, REQ-006 unchanged.)
- R13. `docs/RELEASING.md` describes the UI-merge path, the restart button and the version warning.

## 7. Risks and safety
- **Mail:** nothing in this plan touches mail logic. Only a version field is added to Code.gs replies.
- **Remote code:** the UI is code fetched from the internet. Mitigations: pinned host, name allow-list, hashes, built-in preload as the only bridge, CSP unchanged. Limit: the hash comes from the same repo, so it guards against corruption and partial files, not against a hijacked repo or branch. Gary should keep GitHub 2-step login on and review PRs. Flagged as an accepted risk.
- **Bad UI published:** a broken UI would reach every PC. Mitigation: tests run before publish; fall-back to built-in only covers load failures, not bad design. To roll back, revert the commit on `main` (republishes). Optional: Blobby could fall back if the UI reports a script error at load.
- **Releases/auto-update:** installer flow is unchanged; no new GitHub Release is created, so electron-updater's "latest" is unaffected. The `ui-published` branch gets force-pushed by the workflow only.
- **Update restart:** `quitAndInstall` only runs on Gary's click. Do not reload windows while `busy` (a sort is running).
- **Order of rollout:** the first app with this feature must be installed by hand-free auto-update (a normal release, v1.1.0). Older apps ignore the UI branch, so nothing breaks.
- Repo must stay public (raw fetch with no token). Assumed true since auto-update already works without a token.

## 8. Testing
- Existing `node test/test-rules.js` still passes (R12).
- New `test/test-ui-update.js` (Node, no Electron): good manifest accepted (R2); tampered file rejected (R2, R4); path-like name, wrong host, oversize file rejected (R5); higher `apiLevel` rejected (R6); previous good version kept after a failed update (R4).
- New `test/test-manifest.js`: manifest hashes match files; includes `expectedScriptVersion` equal to `SCRIPT_VERSION` in Code.gs (R1, R10, R11).
- Script-version check logic in a small pure function, tested for missing, lower, equal (R11).
- Manual (owner), after release v1.1.0 is installed:
  1. Merge a tiny UI change (e.g. a bubble text). Within a few hours or on restart, Blobby shows it with no new install (R1-R3).
  2. Turn off the internet, restart: Blobby still opens (R4).
  3. With an older Code.gs deployed, a warning appears in the bubble; after redeploy it stops (R11).
  4. Release v1.1.1 with Blobby open: the "Restart to update" button appears; click it and the new version runs (R8, R9).
  5. Read RELEASING.md for the new steps (R13).
- Not testable here: the real Electron update flow (manual only), as today.

## 9. Core document changes
- `docs/requirements.md`: change REQ-050 (check every 4 h, not 6; add "Restart to update" button); add new REQ-053 onward for R1-R6, R9-R11 (UI from `ui-published` with hash check and built-in fallback; apiLevel; script version warning); note under REQ-006/007 that downloaded UI cannot widen the bridge (R7). Add a REQ for the UI publish workflow gated by tests (like REQ-051/052). IDs not reused.
- `docs/ui-design.md`: add the "Restart to update" button to the Blobby window section; add the new bubble messages (fresh look, UI fallback, app needs updating, script out of date) under Messages.
- `docs/architecture.md`: add `ui-update.js`, `scripts/make-ui-manifest.js`, `publish-ui.yml` and the `ui-published` branch to Parts; describe the manifest, `apiLevel`, built-in preload/main, and `scriptVersion` in "How they talk"; update the Desktop app section (UI loaded from cache or built-in) and the Constraints (UI changes go live on merge; Code.gs still manual).
- `docs/test-traceability.md`: map each new REQ to the new tests (`test-ui-update.js`, `test-manifest.js`, script-version check).

## 10. Open assumptions
- UI changes go live on merge to `main` (no extra approval step); owner said "no rebuild".
- Repo is public; branch name `ui-published`.
- "Every few hours" = 4 h. UI checks use the same timer.
- Version numbers: `SCRIPT_VERSION` starts at 1; a Code.gs without the field counts as 0.
- The release that adds this must be a normal installer release (suggest v1.1.0) and needs the new Code.gs deployed once.
- Optional suggestion (not required): a "Check for updates now" item in settings.
