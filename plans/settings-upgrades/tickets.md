# Settings tab upgrades (B-007 + B-008) — tickets
Plan: plans/settings-upgrades/plan.md
Requirement changes: plans/settings-upgrades/requirements-changes.md

Note for all tickets: the plan calls the apiLevel equality test "REQ-058". Its correct label is REQ-082. Never log or return the secret (REQ-086).

## Coverage
| Requirement | Tickets |
|---|---|
| REQ-005 | T-01, T-11 |
| REQ-064 | T-02, T-13 |
| REQ-075 | T-03, T-04, T-09, T-17 |
| REQ-076 | T-03, T-04, T-09, T-17 |
| REQ-077 | T-03, T-04, T-07, T-10, T-17 |
| REQ-078 | T-03, T-04, T-05, T-08, T-10, T-17 |
| REQ-079 | T-03, T-04, T-10, T-17 |
| REQ-080 | T-03, T-05, T-08, T-17 |
| REQ-081 | T-03, T-05, T-08 |
| REQ-082 | T-03, T-05, T-06, T-15 |
| REQ-083 | T-03, T-10, T-17 |
| REQ-084 | T-03, T-11, T-16 |
| REQ-085 | T-03, T-12, T-15 |
| REQ-086 | T-03, T-05, T-07, T-08 |

## Tickets

### T-01 — Apply REQ-005 change to requirements.md
- **Status:** ☐ todo
- **Depends on:** none
- **Covers:** REQ-005
- **Files:** docs/requirements.md
- **Do:** Replace the REQ-005 wording with: "Every sorter call needs the secret. A wrong or missing secret, or the unchanged default secret, returns an error and does nothing. Each of the three cases returns a different plain message (see REQ-084)." Keep the ID and table format.
- **Done when:** REQ-005 reads as above; no other row changed.

### T-02 — Apply REQ-064 change to requirements.md
- **Status:** ☐ todo
- **Depends on:** none
- **Covers:** REQ-064
- **Files:** docs/requirements.md
- **Do:** Extend REQ-064 to end with: "It also describes the apiLevel 3 release order (merge, tag the installer promptly; old apps keep the old look and say they need an app update)."
- **Done when:** REQ-064 has the added sentence. (RELEASING.md itself is T-13.)

### T-03 — Add REQ-075 to REQ-086 to requirements.md
- **Status:** ☐ todo
- **Depends on:** T-01, T-02
- **Covers:** REQ-075, REQ-076, REQ-077, REQ-078, REQ-079, REQ-080, REQ-081, REQ-082, REQ-083, REQ-084, REQ-085, REQ-086
- **Files:** docs/requirements.md
- **Do:** Add the twelve new rows with the exact wording from plans/settings-upgrades/requirements-changes.md. Follow the file's existing layout and put them in the Settings/UI-update sections where they fit. Check REQ-059 still reads correctly (no edit needed).
- **Done when:** all twelve IDs exist once each in docs/requirements.md; wording matches the changes file.

### T-04 — Update ui-design.md Settings tab
- **Status:** ☐ todo
- **Depends on:** T-03
- **Covers:** REQ-075, REQ-076, REQ-077, REQ-078, REQ-079
- **Files:** docs/ui-design.md
- **Do:** In the Settings tab layout add: "Show" checkbox beside the secret box (masked on every open); a line "Blobby <version>"; a line "Look <7 chars> (built in | downloaded)"; a "Check for a new look now" button with a status text line under it. List the four status messages.
- **Done when:** the Settings section describes all of these and cites the REQ IDs.

### T-05 — Update architecture.md
- **Status:** ☐ todo
- **Depends on:** T-03
- **Covers:** REQ-078, REQ-080, REQ-081, REQ-082, REQ-086
- **Files:** docs/architecture.md
- **Do:** Document IPC `ui:versions` (returns `{app, ui, source}`, no secret) and `ui:check-now` (runs `checkAndInstall` with a short retry, returns `latest | ready | needs-app-update | failed`, sets `pendingUi`, applies on panel hide, in-progress guard). Note preload `apiLevel` 3 = `API_LEVEL` 3.
- **Done when:** the three items appear in the IPC and preload sections.

### T-06 — Raise apiLevel to 3 and fix tests
- **Status:** in build
- **Depends on:** T-03
- **Covers:** REQ-082
- **Files:** desktop-app/preload.js, desktop-app/ui-update.js, test/test-manifest.js, test/test-ui-update.js, test/test-app-update.js
- **Do:** Set `apiLevel: 3` in preload.js and `API_LEVEL = 3` in ui-update.js (nothing else in ui-update.js). In test-manifest.js change `eq(m.apiLevel, 2)` to 3. In test-ui-update.js: helper default `apiLevel: 2` becomes 3; "higher apiLevel" cases use 4 (lines ~232 and ~319). In test-app-update.js rename the equality test label to REQ-082, update the header comment, and assert the value is `>= 3` and equal to `API_LEVEL`.
- **Done when:** all test files in test/ pass; the equality test is labelled REQ-082.

### T-07 — main.js: ui:versions handler and preload getVersions
- **Status:** in build
- **Depends on:** T-06
- **Covers:** REQ-077, REQ-086
- **Files:** desktop-app/main.js, desktop-app/preload.js, test/test-main-ui.js
- **Do:** Add `ipcMain.handle('ui:versions')` returning `{ app: app.getVersion(), ui, source }`. `ui` is the first 7 chars of `uiSource.manifest.uiVersion`, or `null` when `manifest` is null (built in). `source` is `'builtin'` or `'cache'`. Handle a null manifest without throwing. Return nothing else (no secret, no config). Expose `getVersions` in preload.js via `ipcRenderer.invoke`. Add tests in the test-main-ui.js style: cache case, built-in (null manifest) case, result has no secret key or value.
- **Done when:** new tests pass; existing tests pass.

### T-08 — main.js: ui:check-now handler and preload checkUiNow
- **Status:** in build
- **Depends on:** T-07
- **Covers:** REQ-078, REQ-080, REQ-081, REQ-086
- **Files:** desktop-app/main.js, desktop-app/preload.js, test/test-main-ui.js
- **Do:** Add `ipcMain.handle('ui:check-now')`. Call the existing `checkAndInstall` (no second download path) with a short `retryMs` (for example 2000) so the button does not wait 30 s. Map the result: `ok && changed` gives `ready` and sets `pendingUi = true`; `ok && !changed` gives `ready` if `pendingUi` is already true, else `latest`; `reason === 'api-level'` gives `needs-app-update`; other failures give `failed`. Never apply the look here; the existing `panel.on('hide', tryApplyUi)` does it. Keep an in-progress flag (cleared in `finally`); a second call while running returns `{ status: 'busy' }` and starts nothing. Do not log the secret. Expose `checkUiNow` in preload.js. Tests: latest; ready sets `pendingUi`; no apply while panel visible, apply on hide; `pendingUi` already true with `changed:false` gives `ready`; api-level; failure; double call starts one download; flag cleared after failure; short `retryMs` is passed.
- **Done when:** new tests pass; all existing tests pass.

### T-09 — panel.js: Show checkbox
- **Status:** in build
- **Depends on:** T-03
- **Covers:** REQ-075, REQ-076
- **Files:** desktop-app/panel.js, test/ (string check in an existing suite, or a manual note if no suited suite)
- **Do:** In `showSettings(v)` add a "Show" checkbox next to the secret box that toggles its `type` between `password` and `text`. The box is built as `password` and unchecked on every call. Use no inline script or handler attributes (CSP). Add a string check on panel.js if the existing tests allow; otherwise leave it to T-17.
- **Done when:** Show reveals and hides the secret; reopening Settings shows dots; tests pass.

### T-10 — panel.js: versions, check button, feature detection
- **Status:** in build
- **Depends on:** T-08, T-09
- **Covers:** REQ-077, REQ-078, REQ-079, REQ-083
- **Files:** desktop-app/panel.js, desktop-app/panel.html, test/ (string checks if possible)
- **Do:** In `showSettings`, only if `typeof window.blobby.getVersions === 'function'`, show "Blobby <app>" and "Look <ui> (built in | downloaded)". When `ui` is null or source is built in, show "Look (built in)" with no code. Only if `typeof window.blobby.checkUiNow === 'function'`, add a "Check for a new look now" button and a status line. While running show "Checking..." and disable the button. Map results to: "You're on the latest look", "New look ready. It switches when you close this sheet", "I need an app update first", or a plain failure message; for `busy` keep "Checking...". Catch thrown errors and show the failure message. If either function is missing, hide the related element; save must still work. Add small styles to panel.html for the checkbox row and status text (no CSP change, no inline script).
- **Done when:** with both functions present all lines and the button show; with them removed Settings shows neither and still saves; every result string shows; typed text survives a check.

### T-11 — Code.gs: three token messages
- **Status:** in build
- **Depends on:** T-03
- **Covers:** REQ-005, REQ-084
- **Files:** apps-script/Code.gs, test/test-code-gs.js
- **Do:** Near line 338 replace the single message with: (a) placeholder secret still in Code.gs: "The secret in Code.gs has not been set yet. Change CONFIG.SECRET in Code.gs, redeploy, then paste the same secret in Blobby settings."; (b) no token sent: "Blobby sent no secret. Open settings and paste the secret."; (c) token sent but different: "The secret in Blobby settings does not match the one in Code.gs. Use Show to compare them." Keep the access check `p.token !== CONFIG.SECRET` and the `ACTIONS` allow-list. Replies still include `scriptVersion`. Do not change `SCRIPT_VERSION`. Tests: three cases give three different messages; each does nothing and carries `scriptVersion`; the correct secret still works.
- **Done when:** test-code-gs.js and test-script-version.js pass.

### T-12 — Bump package version
- **Status:** in build
- **Depends on:** T-08
- **Covers:** REQ-085
- **Files:** desktop-app/package.json (and its lockfile version field if present)
- **Do:** Set `version` to 1.2.0 (owner may choose another number above 1.1.0).
- **Done when:** version is greater than 1.1.0.

### T-13 — RELEASING.md and traceability
- **Status:** ☐ todo
- **Depends on:** T-06, T-08, T-11
- **Covers:** REQ-064, REQ-075, REQ-076, REQ-077, REQ-078, REQ-079, REQ-080, REQ-081, REQ-082, REQ-083, REQ-084, REQ-085, REQ-086
- **Files:** docs/RELEASING.md, docs/test-traceability.md
- **Do:** In RELEASING.md add the apiLevel 3 release order: merge, tag the installer promptly, then install; old apps keep the old look and say once they need an app update; Code.gs wording needs a manual redeploy; rollback is reverting on `main`. In test-traceability.md map the new and changed tests to their REQ IDs (REQ-082 for the equality test). List REQ-075, 076, 083 as manual if no automated check exists.
- **Done when:** every new REQ ID appears in test-traceability.md.

### T-14 — Full test run
- **Status:** ☐ todo
- **Depends on:** T-10, T-11, T-12, T-13
- **Covers:** REQ-082, REQ-084, REQ-085
- **Files:** none
- **Do:** Run every suite in test/ the way CI does. Fix any failures that come from this work.
- **Done when:** all suites pass.

### T-15 — Owner: merge and release the installer
- **Status:** ☐ todo
- **Depends on:** T-14
- **Covers:** REQ-082, REQ-085
- **Owner action:** yes
- **Files:** none
- **Do:** Merge to `main` (Publish UI publishes a level-3 look; old apps say once that they need an app update). Tag and run the installer release promptly. Install it on Gary's PC.
- **Done when:** the installed app shows the new version (1.2.0) and the new look.

### T-16 — Owner: redeploy Code.gs
- **Status:** ☐ todo
- **Depends on:** T-14
- **Covers:** REQ-084
- **Owner action:** yes
- **Files:** none
- **Do:** Copy the new Code.gs into the Apps Script project and deploy a new version of the existing deployment. Keep the same secret.
- **Done when:** a wrong secret in Blobby now shows the "does not match" message.

### T-17 — Owner: manual checks
- **Status:** ☐ todo
- **Depends on:** T-15, T-16
- **Covers:** REQ-075, REQ-076, REQ-077, REQ-078, REQ-079, REQ-080, REQ-082, REQ-083, REQ-084
- **Owner action:** yes
- **Files:** none
- **Do:** Follow plan section 8 manual steps: (1) Show works, dots again on reopen; (2) version lines; (3) "You're on the latest look"; (4) after a new look is published, "New look ready", then it switches when the sheet closes and Settings shows the new code; (5) Wi-Fi off gives a plain failure and Blobby still works; (6) wrong secret shows the "does not match" message; (7) an old-installer PC does not load the new look.
- **Done when:** all seven steps behave as written.
