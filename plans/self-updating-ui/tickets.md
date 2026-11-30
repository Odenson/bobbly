# Self-updating app and UI — tickets
Plan: plans/self-updating-ui/plan.md
Requirement changes: plans/self-updating-ui/requirements-changes.md (REQ IDs below come from it)

Constants used by several tickets:
- Built-in CSP string: `default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'`
- UI files: `index.html`, `renderer.js`, `panel.html`, `panel.js`
- Pointer URL: `https://raw.githubusercontent.com/Odenson/bobbly/ui-published/latest.json`

## Coverage
| Requirement | Tickets |
|---|---|
| R1 (REQ-053, 054) | T-01, T-06, T-07, T-16, T-17 |
| R2 (REQ-055, 057) | T-01, T-09, T-12, T-17, T-19 |
| R3 (REQ-056) | T-01, T-12, T-17, T-19 |
| R4 (REQ-057) | T-01, T-09, T-12, T-17, T-19 |
| R5 (REQ-058) | T-01, T-08, T-17 |
| R6 (REQ-059) | T-01, T-09, T-12, T-17 |
| R7 (REQ-060, REQ-006) | T-01, T-03, T-12, T-13 |
| R7a (REQ-065, 066) | T-01, T-03, T-08, T-13, T-17, T-19 |
| R8 (REQ-050) | T-01, T-10, T-19 |
| R9 (REQ-061) | T-01, T-02, T-10, T-11, T-19 |
| R10 (REQ-062) | T-01, T-04, T-06, T-17 |
| R11 (REQ-063) | T-01, T-05, T-14, T-17, T-18, T-19 |
| R12 | T-14, T-17 |
| R13 (REQ-064) | T-01, T-16, T-19 |

## Tickets

### T-01 — Apply requirement changes to docs/requirements.md
- **Status:** ☑ done
- **Depends on:** none
- **Covers:** R1-R11, R13 (all REQ changes)
- **Files:** docs/requirements.md
- **Do:** Apply every row of plans/self-updating-ui/requirements-changes.md. Change REQ-050 (4 hours, "Restart to update") and REQ-006 (downloaded UI cannot add actions) using the exact wording given. Add REQ-053 to REQ-066 in the file's existing format and order. Do not reuse or renumber IDs. Leave REQ-007 and REQ-008 unchanged.
- **Done when:** REQ-050, REQ-006 reworded; REQ-053 to REQ-066 present once each; no other REQ text altered.

### T-02 — Update docs/ui-design.md
- **Status:** ☑ done
- **Depends on:** T-01
- **Covers:** R9, R4, R6, R11
- **Files:** docs/ui-design.md
- **Do:** In the Blobby window section, add a "Restart to update" button shown near Blobby only when an update has downloaded (REQ-061). Under Messages, add four bubble messages: "I've got a fresh look." (new UI applied); UI fallback (downloaded UI failed, using built-in); app needs updating (apiLevel too high, REQ-059); script out of date (points to RELEASING steps, once per session, REQ-063). Cite REQ IDs.
- **Done when:** The button and four messages are in the doc with REQ references.

### T-03 — Update docs/architecture.md
- **Status:** ☑ done
- **Depends on:** T-01
- **Covers:** R7, R7a, R1, R10
- **Files:** docs/architecture.md
- **Do:** Add to Parts: `desktop-app/ui-update.js`, `scripts/make-ui-manifest.js`, `.github/workflows/publish-ui.yml`, branch `ui-published` (immutable `<uiVersion>/` folders plus `latest.json`). In "How they talk": manifest, `apiLevel`, built-in preload/main, `scriptVersion` in replies. Update the Desktop app section (UI from verified cache or built-in). Add the CSP enforcement and network/navigation block rule (REQ-065, REQ-066). Update Constraints: UI changes go live on merge; Code.gs still manual redeploy.
- **Done when:** All items above appear; REQ IDs cited.

### T-04 — Add SCRIPT_VERSION to Code.gs
- **Status:** ☑ done
- **Depends on:** none
- **Covers:** R10
- **Files:** apps-script/Code.gs
- **Do:** Add `var SCRIPT_VERSION = 1;` near the top. Include `scriptVersion: SCRIPT_VERSION` in every JSON reply from `doGet`, including error replies after a valid secret. Do not change any mail logic. Add a comment: bump when behaviour changes.
- **Done when:** Every return path after the secret check includes `scriptVersion`; `node test/test-rules.js` still passes; diff shows no mail-logic change.

### T-05 — Script-version check function and test
- **Status:** ☑ done
- **Depends on:** none
- **Covers:** R11
- **Files:** desktop-app/script-version.js (new, pure, no Electron), test/test-script-version.js (new)
- **Do:** Export `isScriptOutdated(reply, expected)`: true if `reply.scriptVersion` is missing or less than `expected` (missing counts as 0). Equal or higher is false. Write a Node test for missing, lower, equal, higher.
- **Done when:** `node test/test-script-version.js` passes all four cases.

### T-06 — Manifest builder and test
- **Status:** ☑ done
- **Depends on:** T-04
- **Covers:** R1, R10
- **Files:** scripts/make-ui-manifest.js (new), test/test-manifest.js (new)
- **Do:** Build `makeManifest(dir, uiVersion, apiLevel)` returning `{uiVersion, apiLevel, expectedScriptVersion, files:{name:sha256}}` for the four UI files; read `expectedScriptVersion` from `SCRIPT_VERSION` in apps-script/Code.gs. CLI: write `ui-manifest.json` into a given output folder together with copies of the four files. Test: hashes match the files; `expectedScriptVersion` equals `SCRIPT_VERSION` in Code.gs; missing file throws. (Workflow path-filter check is added in T-07.)
- **Done when:** `node test/test-manifest.js` passes.

### T-07 — Publish workflow publish-ui.yml
- **Status:** ☑ done
- **Depends on:** T-06
- **Covers:** R1
- **Files:** .github/workflows/publish-ui.yml (new), test/test-manifest.js
- **Do:** Trigger on push to `main` with paths `desktop-app/index.html`, `desktop-app/renderer.js`, `desktop-app/panel.html`, `desktop-app/panel.js`, `apps-script/Code.gs`, `scripts/make-ui-manifest.js`. `permissions: contents: write`. Steps: checkout; run all tests (`node test/test-rules.js` plus the new tests); `uiVersion` = commit short id; check out or create branch `ui-published`; add folder `<uiVersion>/` with four files and `ui-manifest.json` via the script; rewrite `latest.json` as `{"uiVersion":"..."}`; commit and push without force. Never modify existing folders. No installer build, no GitHub Release. Extend test-manifest.js to assert the workflow file contains both `apps-script/Code.gs` and `scripts/make-ui-manifest.js` in its path filter.
- **Done when:** Workflow YAML is valid; test-manifest.js passes including the path-filter check; tests run before the publish step.

### T-08 — ui-update.js: validation helpers and tests
- **Status:** ☑ done
- **Depends on:** none
- **Covers:** R5, R7a
- **Files:** desktop-app/ui-update.js (new), test/test-ui-update.js (new)
- **Do:** Export pure helpers: `validUiVersion` (`^[0-9a-f]{7,40}$`), `validFileName` (exactly one of the four names, no paths), `validUrl` (https, host `raw.githubusercontent.com` only), `withinSizeCap` (1 MB), `verifyFile(buf, sha256)`, `checkCsp(html)`. `checkCsp` requires exactly one CSP meta tag equal to the built-in string and rejects inline scripts (script tag without `src`), `<base>`, `<iframe>`, `<object>`, `<embed>` and any `http:`/`https:` URL. Tests: path-like name, wrong host, bad uiVersion, oversize file, tampered hash, missing/loosened/duplicate CSP, inline script, frame, http(s) URL all rejected; a good file accepted. Check the current index.html and panel.html pass `checkCsp` (adjust the helper or the HTML if the real CSP tag differs from the built-in string; do not loosen the string).
- **Done when:** `node test/test-ui-update.js` passes; current built-in html files pass `checkCsp`.

### T-09 — ui-update.js: fetch, install, pick directory
- **Status:** ☑ done
- **Depends on:** T-08
- **Covers:** R2, R4, R6
- **Files:** desktop-app/ui-update.js, test/test-ui-update.js
- **Do:** Add `fetchLatest`, `fetchManifest`, `installUi`, `pickUiDir`. Fetch function injectable for tests; 10 s timeout. Flow: read `latest.json`, then `<uiVersion>/ui-manifest.json` and each listed file from the same folder; verify every hash and CSP; write to a temp folder then rename to `userData/ui/<uiVersion>/`; keep last good, delete older. One quiet retry after about 30 s (delay injectable) on fetch or hash failure; return a result object `{ok, reason, silent}` so main decides the message. If manifest `apiLevel` > built-in level, skip download and return reason `api-level`. `pickUiDir` returns the newest verified cache folder or the built-in dir. Tests: good manifest accepted; one failed fetch then success gives no error; two failures give error; higher apiLevel rejected; previous good version kept after a failed update; no-network with a cache returns silent.
- **Done when:** `node test/test-ui-update.js` passes all cases listed.

### T-10 — App update: 4 h timer, restart IPC, preload bridge
- **Status:** ☑ done
- **Depends on:** none
- **Covers:** R8, R9
- **Files:** desktop-app/main.js, desktop-app/preload.js
- **Do:** In `setupAutoUpdate()` change the interval from 6 h to 4 h (check at start stays). On `update-downloaded` send `update-ready` to the Blobby window. Add IPC `app:restart-update` calling `autoUpdater.quitAndInstall()`. Do nothing when the app is not installed (Start-Blobby.bat path: skip the updater and the button). In preload add `onUpdateReady(f)` and `restartToUpdate()`, and bump built-in `apiLevel` to 2. Keep install-on-quit as backup. Do not touch `ACTIONS`.
- **Done when:** `node test/test-rules.js` passes; code read shows 4 h, the event, the IPC and the preload methods.

### T-11 — "Restart to update" button in the UI
- **Status:** ☑ done
- **Depends on:** T-10
- **Covers:** R9
- **Files:** desktop-app/index.html, desktop-app/renderer.js
- **Do:** Add a hidden "Restart to update" button near Blobby. `renderer.js` calls `window.blobby.onUpdateReady` to show it and `restartToUpdate()` on click. No inline script or inline handler; keep the CSP meta tag unchanged. Re-run `checkCsp` on the changed index.html.
- **Done when:** Button is hidden by default and shown on the event; `node test/test-ui-update.js` still passes (built-in HTML passes `checkCsp`).

### T-12 — main.js: load verified UI, background check, messages
- **Status:** ☑ done
- **Depends on:** T-09, T-10
- **Covers:** R2, R3, R4, R6, R7
- **Files:** desktop-app/main.js
- **Do:** Load `index.html` and `panel.html` from `pickUiDir()` instead of the fixed path; `preload.js` and `main.js` stay built-in. Run the UI check at start and on the same 4 h timer. When a new verified UI is ready and the panel is hidden and not `busy`, reload both windows and say "I've got a fresh look."; otherwise apply on next start. On a non-silent failure send a bubble message (UI fallback; or "app needs updating" for `api-level`). Quiet when there is no network and a verified copy exists. Keep the secret and `ACTIONS` untouched.
- **Done when:** `node test/test-rules.js` and `node test/test-ui-update.js` pass; code read confirms no reload while busy or panel open; bubble messages match docs/ui-design.md.

### T-13 — main.js: network, navigation and window blocking
- **Status:** ☑ done
- **Depends on:** none
- **Covers:** R7, R7a
- **Files:** desktop-app/main.js
- **Do:** For the Blobby and sheet windows' session add `session.webRequest.onBeforeRequest` that cancels `http:`, `https:`, `ws:`, `wss:` requests (main-process network calls are unaffected; allow `file:` and app resources). Add `will-navigate` handler that prevents navigation, and `setWindowOpenHandler` returning `{action:'deny'}`, on both windows.
- **Done when:** Code read shows all three rules on both windows; `node test/test-rules.js` passes; app still loads its UI (manual smoke by developer via `npm start` if possible).

### T-14 — main.js: script-version check
- **Status:** ☑ done
- **Depends on:** T-05, T-04
- **Covers:** R11, R12
- **Files:** desktop-app/main.js
- **Do:** Add `EXPECTED_SCRIPT_VERSION = 1`, overridden by the manifest's `expectedScriptVersion` when a verified UI is in use. In `callApi` run `isScriptOutdated(reply, expected)` on every reply; on true, send one bubble message per session (flag) pointing to the RELEASING steps. Call `status` once at start. Never block or fail the action. Add no new action.
- **Done when:** Message fires once per session in a read-through; `ACTIONS` still lists the five actions; `node test/test-rules.js` and `node test/test-script-version.js` pass.

### T-15 — Package ui-update.js and helpers
- **Status:** ☑ done
- **Depends on:** T-08, T-05
- **Covers:** R2
- **Files:** desktop-app/package.json
- **Do:** Add `ui-update.js` and `script-version.js` to `build.files`. Confirm the four UI files are still listed (built-in fallback).
- **Done when:** Both new files appear in `build.files`; JSON valid.

### T-16 — Update docs/RELEASING.md
- **Status:** ☑ done
- **Depends on:** T-07, T-10
- **Covers:** R13, R1
- **Files:** docs/RELEASING.md
- **Do:** Explain the two paths: UI change = merge to `main` (auto-publishes, rollback by reverting the commit); app change = tagged release. Describe the "Restart to update" button and the script-out-of-date warning. State that bumping `SCRIPT_VERSION` makes every PC warn until the new Code.gs is redeployed. Keep the Code.gs redeploy steps. Note the rollout order: v1.1.0 first, Code.gs deployed once.
- **Done when:** All points present; REQ-064 satisfied.

### T-17 — Update docs/test-traceability.md
- **Status:** ☑ done
- **Depends on:** T-06, T-09, T-05, T-01
- **Covers:** R1-R7a, R10, R11, R12
- **Files:** docs/test-traceability.md
- **Do:** Map REQ-053 to REQ-066 to tests: `test-manifest.js` (053, 062), `test-ui-update.js` (055, 057, 058, 059, 065), `test-script-version.js` (063), `test-rules.js` (006, R12), publish-ui.yml test gate (054). Mark REQ-056, 060, 061, 064, 066 as manual/code-read with the manual step number from the plan.
- **Done when:** Every new REQ appears with a test or a named manual check.

### T-18 — Run new tests in test.yml
- **Status:** ☑ done
- **Depends on:** T-05, T-06, T-09
- **Covers:** R11, R1, R2
- **Files:** .github/workflows/test.yml, .github/workflows/publish-ui.yml
- **Do:** Make test.yml run `test-rules.js`, `test-ui-update.js`, `test-manifest.js`, `test-script-version.js`. Make the same list run in publish-ui.yml before publishing.
- **Done when:** Both workflows list all four tests; running them locally all pass.

### T-19 — Owner: deploy new Code.gs
- **Status:** ☑ done (Gary, 2026-11-30)
- **Depends on:** T-04
- **Covers:** R10, R11
- **Owner action:** yes
- **Files:** none (Apps Script editor)
- **Do:** Gary pastes the new apps-script/Code.gs into the script and redeploys as in docs/RELEASING.md.
- **Done when:** A `status` call returns `scriptVersion: 1`.

### T-20 — Owner: release v1.1.0 and run manual checks
- **Status:** ◐ partly done: v1.1.0 released and installed by Gary (2026-11-30); manual check 1 confirmed (a merged UI change reached Blobby without an installer). Checks 2 to 6 not yet confirmed.
- **Depends on:** T-01 to T-19 (T-19 may run in parallel with the build tickets)
- **Covers:** R1-R4, R7a, R8, R9, R11, R13
- **Owner action:** yes
- **Files:** none
- **Do:** Merge the work, tag `v1.1.0` and run the release workflow. Install via auto-update. Then run the plan's manual checks 1 to 6: (1) merged UI tweak appears without install; (2) offline restart still opens; (3) older Code.gs shows the warning, redeploy stops it; (4) release v1.1.1 with Blobby open shows "Restart to update" and it works; (5) read RELEASING.md; (6) loosened-CSP test UI is rejected with a message.
- **Done when:** Owner confirms each check.
