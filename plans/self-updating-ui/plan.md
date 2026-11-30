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
- A new workflow, `publish-ui.yml`, runs on every push to `main` that touches `desktop-app/{index.html,renderer.js,panel.html,panel.js}`, `apps-script/Code.gs` or `scripts/make-ui-manifest.js` (Code.gs because `expectedScriptVersion` is read from it). Per owner answer C1, it publishes automatically on merge, with no approval step. It runs the tests, then adds a new folder `<uiVersion>/` (`uiVersion` = commit short id) to the branch `ui-published` holding the four files and `ui-manifest.json` (SHA-256 of each, `apiLevel`, `expectedScriptVersion`), and updates a tiny pointer file `latest.json` (`{ "uiVersion": "..." }`). Folders are never rewritten, so a version's files and manifest cannot be out of step; old folders give an easy rollback. Merging is the whole "release"; nothing is built.
- On the PC, a new `desktop-app/ui-update.js` reads `latest.json` from `https://raw.githubusercontent.com/Odenson/bobbly/ui-published/`, then fetches `<uiVersion>/ui-manifest.json` and each listed file from that same immutable folder, checks every SHA-256, and only then moves them into `userData/ui/<uiVersion>/`. A stale cached pointer only means an older, still valid version. If a fetch or hash check fails, it retries once quietly after about 30 s (new folders can lag on the CDN); only a second failure shows the bubble message. Windows load from the cache folder when a verified copy exists, otherwise from the built-in files.
- `preload.js` and `main.js` always stay built-in. Downloaded UI can only call the existing `window.blobby` bridge, so it cannot reach more than the five actions, and the secret never leaves the PC.
- **CSP is enforced by the app, not trusted from the downloaded HTML.** (a) `ui-update.js` rejects a UI whose `index.html` or `panel.html` does not contain exactly one CSP meta tag equal to the built-in string (`default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'`), or that has inline scripts, `<base>`, `<iframe>`, `<object>`, `<embed>` or any `http(s):` URL. (b) `main.js` adds defence in depth: a `session.webRequest.onBeforeRequest` filter cancels every `http:`, `https:`, `ws:` and `wss:` request made by the Blobby and sheet windows (only the main process talks to the network), and `will-navigate` and `setWindowOpenHandler` deny all navigation and new windows. The CSP is the built-in string even though the file comes from the cache.
- `apiLevel`: the app has a built-in number. If the manifest needs a higher one (the UI uses a bridge feature this app lacks), the app skips the download, uses what it has, and tells Gary to update the app.

**Rejected:** a moving "ui-latest" GitHub Release (could confuse electron-updater's "latest release" lookup); loading UI live from `raw` with no check (no integrity); Apps Script hosting (owner said GitHub).

**App update button.** Keep electron-updater. Check at start and every 4 hours. When downloaded, main sends an `update-ready` event; the UI shows a "Restart to update" button; clicking calls `autoUpdater.quitAndInstall()`. Install on quit stays as the backup.

**Code.gs version.** Add `var SCRIPT_VERSION = 1;` and include `scriptVersion` in every `doGet` reply (including error replies after a good token). Main keeps `EXPECTED_SCRIPT_VERSION` (overridable by the manifest value). Blobby calls `status` at start and checks the field on every reply. If it is missing or lower, the bubble says the script is out of date and points to the RELEASING steps. Warn once per session; never block work.

## 5. Changes by area
- `desktop-app/ui-update.js` (new): `fetchLatest`, `fetchManifest`, `verifyFile`, `checkCsp`, `installUi`, `pickUiDir`. Pure helpers exported so Node tests can run them. Rules: https and `raw.githubusercontent.com` only; `uiVersion` must match `^[0-9a-f]{7,40}$`; file names must match the fixed list of four (no paths); size cap (e.g. 1 MB each); 10 s timeout; one quiet retry; write to a temp folder then rename; keep the last good version; delete older ones; CSP check as in section 4.
- `desktop-app/main.js`: load UI from `pickUiDir()`; background check at start and with the update timer; when a new verified UI is ready and the panel is hidden and not busy, reload both windows and say "I've got a fresh look." On any failure after the quiet retry (missing, bad hash, bad manifest, bad CSP), use built-in UI and send a bubble message (Q3). A plain "no network" at start is quiet if a verified copy exists. Add the `onBeforeRequest` filter, `will-navigate` and `setWindowOpenHandler` rules. Update timer 4 h; `update-ready` event; `app:restart-update` IPC; script-version check in `callApi` and a start-up `status` call.
- `desktop-app/preload.js`: add `onUpdateReady(f)` and `restartToUpdate()`. Bump built-in `apiLevel` to 2.
- `desktop-app/index.html`, `renderer.js`: show a "Restart to update" button near Blobby when `update-ready` arrives.
- `desktop-app/package.json`: add `ui-update.js` to `build.files`.
- `scripts/make-ui-manifest.js` (new): builds the manifest (used by the workflow; testable). Manifest `expectedScriptVersion` read from `Code.gs`.
- `.github/workflows/publish-ui.yml` (new): described above, with the path filter from section 4; `permissions: contents: write`; appends to `ui-published` (no force-push).
- `apps-script/Code.gs`: `SCRIPT_VERSION`, added to replies. Bump it whenever Code.gs behaviour changes.
- `docs/RELEASING.md`: explain the two paths (UI change = merge; app change = tagged release), the new button, and the version warning; keep the Code.gs redeploy steps.
- `test/`: new tests (below); `test.yml` runs them.

## 6. Requirements
- R1. A merge to `main` that changes a UI file, `Code.gs` or `make-ui-manifest.js` automatically publishes a new immutable `<uiVersion>/` folder (four UI files plus a manifest with SHA-256 hashes) and updates `latest.json` on the `ui-published` branch, without building an installer.
- R2. Blobby reads `latest.json` at start and every few hours, fetches that version's manifest and files from the same folder, and uses them only if every hash matches. A failed fetch or hash check is retried once quietly before any message (R4).
- R3. A verified UI is loaded in place of the built-in UI on the next start, or immediately when Blobby is idle with the panel closed.
- R4. If the downloaded UI is missing, fails the hash check, or the manifest is invalid, Blobby uses the built-in UI and shows a message in his bubble.
- R5. The downloader accepts only the four known file names, https from `raw.githubusercontent.com`, and files under the size cap; anything else is rejected as in R4.
- R6. If the manifest needs a higher `apiLevel` than the app has, the new UI is not used and Blobby says the app needs updating.
- R7. Downloaded UI cannot do more than the existing bridge: `preload.js`, `main.js` and the five-action `ACTIONS` list stay built-in and unchanged in meaning; the secret is never sent anywhere except Google. (Keeps REQ-006, REQ-007, REQ-008 true.)
- R7a. The app enforces the CSP itself: a downloaded UI whose HTML lacks exactly the built-in CSP meta tag, or has inline scripts, `<base>`, frames, embeds or `http(s):` URLs, is rejected as in R4; and the UI windows cannot make `http(s)`/`ws(s)` requests or navigate or open windows.
- R8. The installed app checks for an update at every start and at least every 4 hours. (Changes REQ-050: 6 h becomes 4 h.)
- R9. When an update has downloaded, a "Restart to update" button appears; clicking it closes Blobby and installs. Not installed apps (Start-Blobby.bat) skip this.
- R10. `Code.gs` replies include `scriptVersion`.
- R11. If a reply has no `scriptVersion` or a lower one than expected, Blobby tells Gary once per session that the script is out of date; work is not blocked.
- R12. No new mail action exists: still label and archive only, never delete. (REQ-001, REQ-006 unchanged.)
- R13. `docs/RELEASING.md` describes the UI-merge path, the restart button and the version warning, including that bumping `SCRIPT_VERSION` makes every PC warn until the new Code.gs is redeployed.

## 7. Risks and safety
- **Mail:** nothing in this plan touches mail logic. Only a version field is added to Code.gs replies.
- **Remote code:** the UI is code fetched from the internet. Mitigations: pinned host, name allow-list, hashes, built-in preload as the only bridge, CSP unchanged. Limit: the hash comes from the same repo, so it guards against corruption and partial files, not against a hijacked repo or branch. Gary should keep GitHub 2-step login on and review PRs. **Accepted risk (owner, C1):** UI goes live automatically on merge to `main`; the app's built-in main process, five actions and CSP stay fixed. The CSP is enforced by the app (R7a), not by the downloaded file.
- **Bad UI published:** a broken UI would reach every PC. Mitigation: tests run before publish; fall-back to built-in only covers load failures, not bad design. To roll back, revert the commit on `main` (republishes). Optional: Blobby could fall back if the UI reports a script error at load.
- **Releases/auto-update:** installer flow is unchanged; no new GitHub Release is created, so electron-updater's "latest" is unaffected. The `ui-published` branch is appended to by the workflow only (small text files, one folder per publish).
- **Update restart:** `quitAndInstall` only runs on Gary's click. Do not reload windows while `busy` (a sort is running).
- **Order of rollout:** the first app with this feature must be installed by hand-free auto-update (a normal release, v1.1.0). Older apps ignore the UI branch, so nothing breaks.
- Repo must stay public (raw fetch with no token). Assumed true since auto-update already works without a token.

## 8. Testing
- Existing `node test/test-rules.js` still passes (R12).
- New `test/test-ui-update.js` (Node, no Electron): good manifest accepted (R2); tampered file rejected (R2, R4); path-like name, wrong host, bad `uiVersion`, oversize file rejected (R5); HTML with a loosened or missing CSP, inline script, frame or `http(s):` URL rejected (R7a); one failed fetch then success shows no message (R2); higher `apiLevel` rejected (R6); previous good version kept after a failed update (R4).
- New `test/test-manifest.js`: manifest hashes match files; includes `expectedScriptVersion` equal to `SCRIPT_VERSION` in Code.gs (R1, R10, R11); the workflow path filter contains `apps-script/Code.gs` and `scripts/make-ui-manifest.js` (R1).
- Script-version check logic in a small pure function, tested for missing, lower, equal (R11).
- Manual (owner), after release v1.1.0 is installed:
  1. Merge a tiny UI change (e.g. a bubble text). Within a few hours or on restart, Blobby shows it with no new install (R1-R3).
  2. Turn off the internet, restart: Blobby still opens (R4).
  3. With an older Code.gs deployed, a warning appears in the bubble; after redeploy it stops (R11).
  4. Release v1.1.1 with Blobby open: the "Restart to update" button appears; click it and the new version runs (R8, R9).
  5. Read RELEASING.md for the new steps (R13).
  6. Developer check of R7a: with a test UI copy whose CSP is loosened, Blobby uses the built-in UI and shows the message.
- Not testable here: the real Electron update flow (manual only), as today.

## 9. Core document changes
- `docs/requirements.md`: change REQ-050 (check every 4 h, not 6; add "Restart to update" button); add new REQ-053 onward for R1-R6, R9-R11 (UI from `ui-published` with hash check and built-in fallback; apiLevel; script version warning); note under REQ-006/007 that downloaded UI cannot widen the bridge (R7). Add a REQ for the UI publish workflow gated by tests (like REQ-051/052). IDs not reused.
- `docs/ui-design.md`: add the "Restart to update" button to the Blobby window section; add the new bubble messages (fresh look, UI fallback, app needs updating, script out of date) under Messages.
- `docs/architecture.md`: add `ui-update.js`, `scripts/make-ui-manifest.js`, `publish-ui.yml` and the `ui-published` branch to Parts; describe the manifest, `apiLevel`, built-in preload/main, and `scriptVersion` in "How they talk"; update the Desktop app section (UI loaded from cache or built-in) and the Constraints (UI changes go live on merge; Code.gs still manual).
- `docs/test-traceability.md`: map each new REQ to the new tests (`test-ui-update.js`, `test-manifest.js`, script-version check).

## 10. Open assumptions
- UI changes go live automatically on merge to `main` (confirmed by owner, C1).
- Repo is public; branch name `ui-published`.
- "Every few hours" = 4 h. UI checks use the same timer.
- Version numbers: `SCRIPT_VERSION` starts at 1; a Code.gs without the field counts as 0.
- The release that adds this must be a normal installer release (suggest v1.1.0) and needs the new Code.gs deployed once.
- Optional suggestion (not required): a "Check for updates now" item in settings.

## 11. Changes from review 1
- Gap 1 (CSP not enforced): closed by R7a and section 4. The app rejects UI HTML whose CSP differs from the built-in string, and `main.js` blocks network requests, navigation and new windows from the UI windows. Tests and a manual check added in section 8.
- Gap 2 (live on merge, needs owner): owner answered in C1 that UI goes live automatically on merge to `main`. Kept; the accepted risk is recorded in section 7 and section 10.
- Gap 3 (path filter, cache skew): the filter now includes `apps-script/Code.gs` and `scripts/make-ui-manifest.js` (R1). Files and manifest are fetched from one immutable `<uiVersion>/` folder named by `latest.json`, with one quiet retry before any message (R2). The branch is appended to, not force-pushed.
- Note on the older Code.gs warning: added to R13 (RELEASING.md). Rollout order note: unchanged and agreed.
- Section 9 doc changes still apply; also add the CSP rule (R7a) as a new REQ in `docs/requirements.md` and the CSP/network-block rule to `docs/architecture.md`.
