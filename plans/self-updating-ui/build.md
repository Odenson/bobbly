# Self-updating app and UI — build notes
Plan: plans/self-updating-ui/

## Groups
Docs tickets (T-01, T-02, T-03, T-16, T-17) are done in step 8 (requirements manager, tech designer/developer, testing lead). Owner tickets T-19 and T-20 are not built.

| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-04, T-05 | Script version: Code.gs reply field and the pure check function | done |
| G2 | T-06, T-07, T-18 | Manifest builder, publish workflow and the workflows' test lists | done |
| G3 | T-08, T-09, T-15 | `ui-update.js`: validation, fetch, install, packaging | done |
| G4 | T-10, T-11 | App update: 4 h timer, restart IPC, Restart button | done |
| G5 | T-12, T-13, T-14 | `main.js` integration: load verified UI, blocking, script-version warning | done |

Order note: G3 is built before G2, because the manifest tests need `API_LEVEL` from `ui-update.js` and the test lists include `test-ui-update.js`.

Review note: the G4 dev lead review is combined with G5's, since both groups edit `main.js`.

Branch note: this session may only push to `claude/project-thread-olxukw`, so it is used instead of `build/self-updating-ui`.

## Approaches and considerations

### 2026-11-30 Design check of tech-spec.md (reviewer)
- Sound and fits the architecture. Main-process only network, built-in preload/main, immutable folders, CSP enforced by the app, dedicated session partition (keeps electron-updater unblocked), and review-1 gaps (CSP, Code.gs filter, CDN lag retry) are all covered. Not over-built.
- Mismatch to fix: REQ-057 says silence only for plain no-network when a verified copy exists. Spec makes every `fetch` failure silent, with or without a cache (section 3 `silent`, section 5 edge cases, section 7 tests). It also covers HTTP 404/500, which could hide a broken publish. Either make `silent` = network error AND a verified cache exists, or log the wider rule as a deviation and update REQ-057 wording.
- Small gap: `pickUiDir` should also skip a cache whose manifest `apiLevel` exceeds the app's `API_LEVEL` (cheap safety if `.appver` clearing is missed).
- Note for later: a bump of `API_LEVEL` or `preload.js` alone does not republish (not in the path filter). Fine while apiLevel is only read at publish time, but a UI that needs a new bridge method must change a UI file in the same merge.
- Spec's wrong-token reply also carries `scriptVersion` (REQ-062 only needs it after a valid secret). Harmless; already stated as a spec choice.

### 2026-11-30 G1 (T-04, T-05) built
- `Code.gs`: `var SCRIPT_VERSION = 1;` with bump comment above `CONFIG`; one line `res.scriptVersion = SCRIPT_VERSION;` before the reply in `doGet`, so all paths (wrong token, success, caught error) carry it. No mail logic touched.
- `desktop-app/script-version.js`: `isScriptOutdated`. Deviation from spec wording: a missing `scriptVersion` counts as 0 (per ticket and test: `({}, 0)` is not outdated), so it is outdated only when expected > 0. A present non-number is outdated.
- Tests pass: test-rules, test-script-version, test-code-gs.
- Follow-up: `package.json` `build.files` must include `script-version.js` (G3, T-15).

### 2026-11-30 G1 code sanity review (reviewer)
- Matches T-04, T-05, REQ-062, REQ-063. Every `doGet` path sets `scriptVersion` before the reply; no mail logic touched; no safety break or secret added.
- Deviation (missing counts as 0): accepted. It follows the ticket and plan ("missing counts as 0"). It differs from the spec wording only when expected is 0, which never happens (built-in is 1). Update the spec line to match the ticket. Also, `test-script-version.js` has no case for `({}, 0)` as the ticket's test note implies; optional to add.
- Later (G5): `callApi` must treat error replies from a network failure (no JSON, so no reply object) as "not checked", not as outdated, or Gary gets a false warning.

### 2026-11-30 G3 (T-08, T-09, T-15) built
- `desktop-app/ui-update.js` follows the spec interfaces. `package.json` `build.files` now lists `ui-update.js` and `script-version.js`.
- `silent` = plain network error (no numeric `.status` on the cause) AND `pickUiDir` finds a verified cache. Default `fetchFn` sets `.status` on non-200.
- Retry once after `retryMs` for every failure except `api-level` and `write`. The spec says fetch or hash only; manifest, csp and size are retried too (harmless, covers a half-published folder).
- Already-installed verified version: returns `changed: false` after only `latest.json` (no manifest fetch).
- Prune keeps the new folder and the newest other verified one. Folders are ordered by mtime.
- `.appver` clearing: added as exported `clearCacheOnAppChange({ userDataDir, appVersion })` (not in the spec's export list, no test yet). G5 must call it in `main.js` before `pickUiDir`, with `app.getVersion()`. It deletes everything under `userData/ui` when the version differs. Risk: it is untested until a test is added.
- `pickUiDir` also requires the folder name to equal the manifest `uiVersion`.
- Tests pass: test-ui-update (57), test-rules, test-script-version, test-code-gs.

### 2026-11-30 G3 code sanity review (reviewer)
- Matches T-08, T-09, T-15 and the spec. Security holds: host and https pin on every fetch (and `redirect: 'error'`), `uiVersion` regex and file allow-list so no traversal, size cap while streaming, SHA-256 and `checkCsp` before any write, temp folder then rename, no `eval`/`require`/exec of downloaded content. `package.json` lists both new files and the four UI files.
- Deviations accepted: wider retry (harmless, covers half-published folder); `clearCacheOnAppChange` (the behaviour is in spec section 5, only the export is new); folder name must equal manifest `uiVersion` (stricter, fine).
- Gap: spec section 7 lists a test "cache cleared when app version changes". It does not exist, and the function runs `rmSync` on `userData/ui`. Add the test (also: same version keeps cache) before G5 is done. Add the export to the spec in the as-built check.
- Minor: an oversize stream in `defaultFetch` surfaces as reason `fetch` (not `size`), so it is retried and is not silent only if HTTP; with a cache a too-large file could be silent. Harmless, note for the as-built spec.
- Later: G5 must call `clearCacheOnAppChange` before `pickUiDir`, and pass `userDataDir` from `app.getPath('userData')` only.

### 2026-11-30 G2 (T-06, T-07, T-18) built
- `scripts/make-ui-manifest.js`: exports `makeManifest`; CLI refuses an existing out folder, builds the manifest first (so a missing file leaves nothing behind), then copies the four files and writes `ui-manifest.json`. `apiLevel` comes from `require('desktop-app/ui-update.js').API_LEVEL`.
- `publish-ui.yml`: tests (all five files, including `test-code-gs.js`, which the spec's list of four omits) run before any build or publish step. Version = `git rev-parse --short=10 HEAD`. Push is plain, with up to 3 `pull --rebase` retries. Existing folders are never rewritten; a rebuilt version folder is skipped if it already exists on the branch.
- `test.yml` now runs all five tests. Deviation: spec section 7 lists four tests; five are run because `test-code-gs.js` exists and the test checks for it.
- Risk: the workflow is untested on GitHub. Check the first run creates `ui-published` and that the branch is not protected against the Actions push. Orphan-branch path: `git rm -rf .` clears the tree before the first commit.
- Tests pass: all five test files.

### 2026-11-30 G2 code sanity review (reviewer)
- Matches T-06, T-07, T-18 and the spec. Trigger is `push` to `main` only, so a push to `ui-published` cannot re-trigger it (and `GITHUB_TOKEN` pushes do not start workflows anyway). Path filter is correct. Tests run before any build or publish step. No force push. `contents: write` is the only permission. Orphan first run is sound (`$RUNNER_TEMP` is outside the workspace; `git rm -rf .` empties the index). Re-run of the same commit is harmless (empty commit skipped, push up to date). Manifest script is sound and builds nothing if a file is missing.
- Deviation (five tests, not four): accepted, logged above.
- Minor risk: if `git pull --rebase` hits a `latest.json` conflict, bash `-e` ends the step and leaves a rebase half done. The concurrency group makes this rare. A safer retry is `git rebase --abort || true; git fetch; git reset --hard origin/ui-published`, then redo copy and commit.
- Later: re-running an old workflow run would point `latest.json` back at an older folder (a rollback by accident). Note in RELEASING.md. Confirm on the first real run that `ui-published` is created and not protected. Concurrency with `cancel-in-progress: false` still drops older pending runs; the newest run publishes everything, so this is fine.

### 2026-11-30 G4 (T-10, T-11) built
- `main.js`: 4 h interval; `update-downloaded` sets `updateDownloaded`/`updateVersion`, sends `update-ready`, new mood text per spec. IPC `app:restart-update` is registered at top level and ignored unless packaged, an updater exists and an update has downloaded. `did-finish-load` on `win` re-sends the flag so the button survives a reload (spec section on Restart button).
- `preload.js`: `onUpdateReady`, `restartToUpdate`, `apiLevel: 2` (equals `API_LEVEL`; it was already 2 from G3).
- `index.html`/`renderer.js`: hidden `#upd` button (`hidden` attribute, CSS in existing style block), wired with `$('upd')`. CSP meta and script tag unchanged.
- Workflows: `test-app-update.js` added to `test.yml` and `publish-ui.yml` (before build/publish).
- Follow-up for G5: if the Blobby window is reloaded from a new UI dir, the existing `did-finish-load` listener (bound to `win.webContents`) keeps working; keep `sendUpdateReady` when restructuring. The listener is added only when packaged.

### 2026-11-30 G5 (T-12, T-13, T-14) built
- `main.js`: UI loads from `pickUiDir` (after `clearCacheOnAppChange`); `preload.js`/`main.js` stay built-in. `checkUiUpdate()` runs at start and on the 4 h timer (inside the packaged updater interval; a separate 4 h timer when unpackaged, so `setupAutoUpdate` keeps its early return that test-app-update needs).
- New UI applies via `tryApplyUi()` only when `pendingUi && !busy && !panel.isVisible()`. It re-checks on the panel `hide` event. Both windows reload, `lastView` clears, then "I've got a fresh look." G4's `did-finish-load` listener stays valid (same window objects).
- `mood()` queues one message (`pendingMood`) until `win` finishes loading; the first-run prompt stays `once` on the panel.
- T-13: `persist:blobby-ui` partition in `prefs`; `onBeforeRequest` cancels http/https/ws/wss; permission requests denied on that session; will-navigate prevented and window open denied on both windows. Default session untouched.
- T-14: `EXPECTED_SCRIPT_VERSION = 1`, overridden by the verified manifest's integer `expectedScriptVersion` (re-evaluated after each `pickUi`). Check sits after JSON.parse in `callApi`; one warning per session; `status` call at start when config exists.
- Deviation: the spec also re-checks pending UI "when `work()` ends". Not done: the panel is open then (result view), so it could never apply. The panel `hide` event covers it.
- Deviation: failure bubble is shown once per failure reason, not per `uiVersion` (the check does not return the version on failure).
- RISK, test bug (not edited): `test-main-ui.js` "UI check runs at start and on the 4 h timer" counts calls with `count(main, new RegExp(...))`, a non-global regex, so `count` can never exceed 1. It cannot pass for any `main.js`. Dev lead or test author must fix (add the `g` flag). The code has the definition, the start call and two timer calls. All other tests in all seven files pass (main-ui: 30 of 31).
- Both workflows now run `test-main-ui.js`.

### 2026-11-30 G4 + G5 code sanity review (reviewer)
- Matches T-10 to T-14 and the spec. `ACTIONS` is still the five entries; `callApi` still pins https and `script.google.com`; the secret is read and sent only in `callApi`. Preload exposes a fixed bridge (two new methods, `apiLevel` 2) and is always built-in. UI windows share the `persist:blobby-ui` partition, which blocks http/https/ws/wss and denies permissions. Both windows block `will-navigate` and window open. electron-updater uses the default session, so it is not blocked.
- Reload logic is sound: `tryApplyUi` needs `pendingUi && !busy && !panel.isVisible()`. The panel stays visible between `undo` and its follow-up `log`, and after an error, so no reload happens in that gap. Reload clears `lastView`. First-run prompt is `once`, so a reload does not repeat it.
- `update-ready` survives reloads: the `did-finish-load` listener sits on the same `win.webContents` and re-sends the flag.
- Script warning: runs only after a successful JSON parse, once per session. Network errors and non-JSON replies skip it. `isScriptOutdated(null)` cannot throw. Start-up `status` runs only with url and token, so a fresh install with no config starts clean.
- Deviations (accepted, already logged): no re-check at the end of `work()`; failure bubble once per reason, not per `uiVersion`.
- Minor, for later: (a) if `electron-updater` fails to load in a packaged app, `setupAutoUpdate` returns early and the UI check has no 4 h timer (start check still runs). (b) `update-downloaded` calls `win.webContents.send` without an `isDestroyed` guard. (c) `pendingMood` holds one message, so the start-up script warning can be replaced by a later bubble; the warning is then not repeated this session. (d) A pending UI applies only on the next panel hide or next start. (e) `cfg:get` returns the secret to the settings panel (existing behaviour); a downloaded UI could read it but cannot reach the network (REQ-066). (f) `will-redirect` is not blocked; the request filter still stops any network load. (g) Tests not run in this review (no shell).

### 2026-11-30 As-built check of tech-spec.md (reviewer)
- Spot-checked `ui-update.js`, `script-version.js`, `make-ui-manifest.js`, `main.js`, `preload.js`, `publish-ui.yml`, `test.yml`, `Code.gs`, `package.json`, `index.html`, `renderer.js` against the spec and REQ-050, 053 to 066.
- Names, constants (`CSP`, `API_LEVEL` 2, `SIZE_CAP`, `BASE`, 4 h, 30 s, 10 s timeout), return shapes, reasons, retry rules, silent rule, prune rule, IPC names, bubble texts, workflow trigger, paths, permissions, concurrency, retry loop and the seven-test lists all match. No mismatch found.
- Not re-run: the tests. Not read: docs (`RELEASING.md`, `ui-design.md`, `architecture.md`) and the test files themselves.
- The earlier `count` regex bug in `test-main-ui.js` is fixed (calls now use the `g` flag).
