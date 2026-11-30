# Test traceability

Which tests cover which requirements, and how. The testing lead keeps this current
at build time. A requirement with no test must say why.

Test names refer to cases in `test/test-rules.js` by sender and subject. "CI" means a workflow in `.github/workflows/`.

| Requirement | Covered by | How |
|---|---|---|
| REQ-001 | none (gap) | Code review only. No Gmail stub yet. |
| REQ-002, 003, 004 | none (gap) | Need a Gmail stub for `sort_`, `undo_`, `preview_`. |
| REQ-005 | `test-code-gs.js` | `doGet` run in a vm: default, missing and wrong secret each refuse and run nothing; correct secret runs the action; error replies never hold the real secret. Messages: REQ-084. |
| REQ-006 | `test-main-ui.js` (ACTIONS is the five fixed actions; unknown action refused with no network call; https and `script.google.com` pinned) | Source check plus `callApi` run with a stubbed electron. Downloaded UI cannot change the list: `main.js` is built-in (REQ-060). |
| REQ-007 | `test-main-ui.js` (secret used only in `callApi`, host pinned) | Source check only. Rest is code review. |
| REQ-008 | none | Checked by review; secret is a placeholder in `Code.gs`. |
| REQ-010 | `Boss sbs.com.au` starred | `classify` returns keep. |
| REQ-011 | `Bob … replied` | `classify` returns keep. |
| REQ-012 | iiNet invoice, AGL bill, CBA, Google security, Dan Murphys code, PayPal, CEX, NT gov, Whittlesea council, Friend | `classify` returns keep. |
| REQ-013 | AGL promo, AGL overdue | junk, keep. |
| REQ-014 | Booking message, Genius deals, unclear | keep, junk, review. |
| REQ-015 | Medibank rewards promo, T&Cs update, unclear with promo tab | junk, keep, review. |
| REQ-016 | Amazon shipped, Amazon deals, Amazon Music | orders, junk, junk. |
| REQ-017 | Temu orders, AusPost | orders. |
| REQ-018 | SSAA, Medium, Google Alerts, World Vision stories and account | subs, review. |
| REQ-019 | Temu, Woolworths, Uber, LinkedIn, SBS, Dan's News, PayPal news, Gemini | junk. |
| REQ-020 | unknown shop with promo; Medibank with promo | junk, review. |
| REQ-021 | News bulk; Bob personal; Calendar agenda | review, keep, review. |
| REQ-022 | all `t()` cases print the rule | Output shows rule; not asserted. |
| REQ-023 | none (gap) | `scan_` not tested. |
| REQ-030, 032 to 039 | none (gap) | UI is checked by hand. |
| REQ-031 | `test-orbit.js` | All four buttons exist with their commands; clicking one runs its command. Visibility rules: REQ-067 to 071. |
| REQ-050 | `test-app-update.js` | Source checks: 4 h interval, start check before the timer, install on quit kept, skipped when not packaged. `test-main-ui.js` checks the UI timers are 4 h. Real update flow: manual step 4. |
| REQ-051 | CI `release.yml` | `build` needs `test-rules`. |
| REQ-052 | CI `test.yml` | Runs `node test/test-rules.js`. |
| REQ-053 | `test-manifest.js` | `makeManifest` hashes, `apiLevel`, `expectedScriptVersion`; CLI makes a new folder and refuses an existing one; `publish-ui.yml` path filter, push to `main`, no force push, no installer. Manual step 1 for the live branch. |
| REQ-054 | `test-manifest.js` | `publish-ui.yml` runs every test file before the manifest and push steps. |
| REQ-055 | `test-ui-update.js`; `test-main-ui.js` | Install into `ui/<uiVersion>/`, same-folder fetch, tampered file rejected, `pickUiDir` fallbacks, cache cleared on app version change. `main.js` uses `pickUiDir` and clears first. 4 h timer is a source check. |
| REQ-056 | `test-main-ui.js` | Source checks: UI loads from the picked folder, applies only when not busy and panel hidden, reloads both windows. No Electron run; manual step 1. |
| REQ-057 | `test-ui-update.js`; `test-main-ui.js` | One quiet retry, no error if it works, silent only for plain network error with a verified copy, previous good version kept. `main.js` shows bubble text for non-silent failures. Manual step 2. |
| REQ-058 | `test-ui-update.js`; `test-app-update.js` | Validators for `uiVersion`, file name, URL host and scheme, size cap; bad `latest.json` and oversize file rejected. Preload `apiLevel` equals `API_LEVEL`. |
| REQ-059 | `test-ui-update.js`; `test-main-ui.js` | Higher `apiLevel` rejected with no download; equal accepted; cache with higher level skipped. `main.js` handles the `api-level` message. |
| REQ-060 | `test-main-ui.js` | Source checks: preload path is built-in, no cache path loaded or required, `ACTIONS` fixed. Secret goes only to Google (REQ-007 row). |
| REQ-061 | `test-app-update.js` | Source checks: `update-downloaded` sends `update-ready`; IPC `app:restart-update` calls `quitAndInstall` only when packaged; preload bridge; button hidden by default. Click and restart: manual step 4. `test-orbit.js`: `#upd` has no `show-orbit` rule, is not hidden by focus or blur, stays hidden until update-ready. Visible with the other buttons hidden: manual only (T-05). |
| REQ-062 | `test-code-gs.js`; `test-manifest.js` | Every `doGet` reply has `scriptVersion`, including errors; manifest `expectedScriptVersion` equals `SCRIPT_VERSION`. |
| REQ-063 | `test-script-version.js`; `test-main-ui.js` | `isScriptOutdated` cases. `callApi` run: warns once, never blocks, no false warning on network or non-JSON failure. Manual step 3. |
| REQ-064 | none (manual) | Docs only. Read `docs/RELEASING.md` for the UI-merge path, Restart button, script-version warning and apiLevel 3 release order (manual step 5). |
| REQ-065 | `test-ui-update.js`; `test-app-update.js` | `checkCsp` rejects missing, loosened or duplicate CSP, inline script, `<base>` and other banned tags; built-in pages pass; downloads and cached copies re-checked. `index.html` CSP equals the built-in string. Manual step 6. |
| REQ-066 | `test-main-ui.js` | Source checks: dedicated partition, `onBeforeRequest` cancels http, https, ws, wss, will-navigate and new windows denied on both windows, default session untouched. Not run in Electron. |
| REQ-067 | `test-orbit.js` | `.orb` is `opacity:0; visibility:hidden` by default; `show-orbit` absent after load even if the window reports focus; a mood message keeps the body class. Real launch: manual only (T-05). |
| REQ-068 | `test-orbit.js` | `body.show-orbit .orb` is visible; window `focus`, svg `mousedown` (also calls `window.focus()`) and `focusin` add the class. Real focus: manual only (T-05). |
| REQ-069 | `test-orbit.js` | `blur` removes the class. Click on the sheet, other app, desktop: manual only (T-05). |
| REQ-070 | `test-orbit.js` | `visibility:hidden` with delayed fade; `blur` and `mousemove` call `ignore(true)` over an old orb and when nothing is under the mouse; `blur` before any mouse move does nothing; `focus` over an orb calls `ignore(false)`. Tab order, hover and real click-through: manual only (T-05). |
| REQ-071 | `test-orbit.js` | Svg has `tabindex="0"` and `role="button"`; Enter and Space toggle, other keys and Enter on an orb do not; `focusin` on svg or an orb shows the buttons. Tab order: manual only (T-05). |
| REQ-072 | `test-orbit.js` | `blur` clears a button tip but keeps a normal message, including one that replaced a tip. |
| REQ-073 | `test-orbit.js` | Click without moving calls `toggle`, no `moveBy`; drag calls `moveBy`, no `toggle`. Drag also REQ-030 (manual). |
| REQ-074 | `test-orbit.js` | `.tiny` hidden by default and shown with `show-orbit`; hidden minimise/close do not catch clicks; they catch when shown and release on blur. Real painting is manual. |
| REQ-075 | `test-orbit.js` | Hover shows the buttons; a hidden button position is not a hover target; leaving starts a 700 ms grace timer that re-entry cancels; leaving the window starts it; focus keeps them shown; blur over Blobby keeps them until the pointer leaves. Real pointer events on Windows are manual only. |
| REQ-075 | `test-panel-settings.js` | Show checkbox exists; ticked gives text, unticked gives password; value kept; works without the new app calls. |
| REQ-076 | `test-panel-settings.js` | Reopening Settings after Show gives a masked, unticked box. |
| REQ-077 | `test-panel-settings.js`; `test-main-ui.js` | Panel: app line, "Look <code> (downloaded)", "Look (built in)" with no code, lines hidden if the call throws. Main: `ui:versions` returns app, 7-char look and source; null manifest means built in. |
| REQ-078 | `test-panel-settings.js`; `test-main-ui.js` | Panel: button exists, click calls `checkUiNow` once. Main: `ui:check-now` reuses `checkAndInstall` (same checks as REQ-055, 058, 065), short retry, no installer check. |
| REQ-079 | `test-panel-settings.js`; `test-main-ui.js` | Panel: text for latest, ready, needs-app-update, busy, failed and a throw; "Checking..." while running; button re-enabled; new result replaces old. Main: status mapping for each outcome. |
| REQ-080 | `test-panel-settings.js`; `test-main-ui.js` | Typed link and secret kept (no re-render). Main: manual check never applies or reloads while the sheet is open; applies on hide. |
| REQ-081 | `test-panel-settings.js`; `test-main-ui.js` | Panel: button disabled while running, second click starts nothing. Main: second call returns `busy` with no second download; flag cleared after success, failure and throw. |
| REQ-082 | `test-app-update.js` | Preload `apiLevel` equals `API_LEVEL` (3). Level-2 app rejects level-3 look: REQ-059. |
| REQ-083 | `test-panel-settings.js` | No `getVersions`, no `checkUiNow`, or neither: that part is hidden; Save still saves link and secret. |
| REQ-084 | `test-code-gs.js` | Cases (a) default secret (wins even with a token), (b) no or empty token, (c) wrong token: three different messages, nothing runs, `scriptVersion` present, `SCRIPT_VERSION` still 1. Live redeploy: owner step. |
| REQ-085 | `test-app-update.js` | `package.json` version above 1.1.0; lockfile agrees. |
| REQ-086 | `test-main-ui.js` | `ui:versions` and `ui:check-now` return only the listed fields, take no input, log no secret or link; preload passes no arguments. |

Gaps are known and accepted until a ticket closes them.
