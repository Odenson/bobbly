# Test traceability

Which tests cover which requirements, and how. The testing lead keeps this current
at build time. A requirement with no test must say why.

Test names refer to cases in `test/test-rules.js` by sender and subject. "CI" means a workflow in `.github/workflows/`.

| Requirement | Covered by | How |
|---|---|---|
| REQ-001 | none (gap) | Code review only. No Gmail stub yet. |
| REQ-002, 003 | none (gap) | Need a Gmail stub for `sort_`, `undo_` on Apps Script. Direct engine: REQ-097, 098. |
| REQ-004 | `test-sorter.js`; `test-direct-e2e.js` | Direct engine: `preview` and `status` make zero modify or create calls, also with labels missing (note says they will be created), and write no log line. Apps Script `preview_`: gap (no stub). |
| REQ-005 | `test-code-gs.js` | `doGet` run in a vm: default, missing and wrong secret each refuse and run nothing; correct secret runs the action; error replies never hold the real secret. Messages: REQ-084. |
| REQ-006 | `test-main-ui.js`; `test-main-gmail.js`; `test-gmail-client.js` | Script engine: `ACTIONS` is the five fixed actions; unknown action refused with no network call (also on the direct engine); https and `script.google.com` pinned (source check plus `callApi` with a stubbed electron). Direct engine: main and new modules name only the allowed Google hosts (REQ-100). Downloaded UI cannot change the lists: `main.js` is built-in (REQ-060). |
| REQ-007 | `test-main-ui.js`; `test-main-gmail.js`; `test-panel-settings.js` | Secret used only in `callApi`, host pinned (source check). Open-link rule: only Gmail mail links, plus the one sign-in URL built by `google:connect` (skipped when `blocked`, empty or off prefix); preload and panel offer no way to pass a URL. Rest is code review. |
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
| REQ-030, 032, 034 to 036, 038, 039 | none (gap) | UI is checked by hand. |
| REQ-033 | `test-panel-unread.js` | Preview side sheet filters by category chip and by the "Unread N" chip (see REQ-107); other chips list and count as before. Rest of the sheet is checked by hand. |
| REQ-037 | `test-main-gmail.js` | Settings opens on first start only with no link and no Google client or connection; not when either exists. |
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
| REQ-060 | `test-main-ui.js`; `test-main-gmail.js`; `test-google-auth.js`; `test-panel-settings.js` | Source checks: preload path is built-in, no cache path loaded or required, `ACTIONS` fixed. Google client secret and tokens: no `google:*` reply, `cfg:set` write, log line or error text holds them; panel never fills the secret box. Secret goes only to Google (REQ-007 row). |
| REQ-061 | `test-app-update.js` | Source checks: `update-downloaded` sends `update-ready`; IPC `app:restart-update` calls `quitAndInstall` only when packaged; preload bridge; button hidden by default. Click and restart: manual step 4. `test-orbit.js`: `#upd` has no `show-orbit` rule, is not hidden by focus or blur, stays hidden until update-ready. Visible with the other buttons hidden: manual only (T-05). |
| REQ-062 | `test-code-gs.js`; `test-manifest.js` | Every `doGet` reply has `scriptVersion`, including errors; manifest `expectedScriptVersion` equals `SCRIPT_VERSION`. |
| REQ-063 | `test-script-version.js`; `test-main-ui.js` | `isScriptOutdated` cases. `callApi` run: warns once, never blocks, no false warning on network or non-JSON failure. Manual step 3. |
| REQ-064 | none (manual) | Docs only. Read `docs/RELEASING.md` for the UI-merge path, Restart button, script-version warning, apiLevel 4 release order and direct-engine release path (manual step 5). |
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
| REQ-082 | `test-app-update.js`; `test-ui-update.js` | Preload `apiLevel` equals `API_LEVEL` and both are 4. `test-manifest.js` CLI takes `apiLevel` from `API_LEVEL`. Level-3 app rejects level-4 look: REQ-059. |
| REQ-083 | `test-panel-settings.js` | No `getVersions`, no `checkUiNow`, or neither: that part is hidden; Save still saves link and secret. |
| REQ-084 | `test-code-gs.js` | Cases (a) default secret (wins even with a token), (b) no or empty token, (c) wrong token: three different messages, nothing runs, `scriptVersion` present on each reply (now 2 after the REQ-106 bump; the old "not changed" sentence is gone). Live redeploy: owner step. |
| REQ-085 | `test-app-update.js` | `package.json` version is 1.3.0, above 1.2.0; lockfile agrees. |
| REQ-086 | `test-main-ui.js` | `ui:versions` and `ui:check-now` return only the listed fields, take no input, log no secret or link; preload passes no arguments. |
| REQ-087 | `test-main-gmail.js`; `test-panel-settings.js`; `test-direct-e2e.js` | `engine:get` defaults to script (old, missing or unknown value); `engine:set` persists across restart, keeps other keys, refuses other values; `cfg:set` keeps `engine`. Panel: engine choice, default, saves only on change. E2E: direct engine works with no link. |
| REQ-088 | `test-main-gmail.js`; `test-direct-e2e.js`; `test-panel-settings.js` | Script engine: `callApi` uses fetch, sorter never touched, same replies, version warning still shown; startup `status` runs only for this engine; direct engine shows no warning. |
| REQ-089 | `test-google-auth.js`; `test-main-gmail.js`; `test-panel-settings.js` | Client ID and secret saved encrypted; status returns the ID, never the secret or a token; unchanged ID with empty secret keeps the saved secret. Panel: boxes, secret box never filled, saved secret not wiped on Save or Connect. |
| REQ-090 | `test-google-auth.js`; `test-main-gmail.js` | Loopback `127.0.0.1` random port, PKCE S256, `state` check, one matching request then close, 5 min timeout, cancel and mismatch cases. Main opens the sign-in URL only from `google:connect`. Real browser sign-in: owner check (T-21). |
| REQ-091 | `test-google-auth.js`; `test-main-gmail.js` | Scope constant is `gmail.modify`; only that scope string appears in source and in the sign-in URL. |
| REQ-092 | `test-google-auth.js` | Refresh token stored only through `safeStorage`; no plain-text fallback; `NO_ENCRYPTION` message when unavailable; access token never written. Real key store: owner check (T-21). |
| REQ-093 | `test-google-auth.js`; `test-main-gmail.js`; `test-panel-settings.js` | Revoke call, token deleted even if revoke fails, forget or keep client. Main: "Connected as" address in status. Panel: connected and not-connected text, Disconnect and Forget. |
| REQ-094 | `test-sorter.js`; `test-direct-e2e.js` | Each of the five actions returns the `Code.gs` fields, and each preview item has exactly `id`, `label`, `from`, `subject`, `rule`, `unread` (REQ-106); end to end through `callApi` with the real sorter, client and log (network stubbed). |
| REQ-095 | `test-classify.js` | `classify.js` against `Code.gs` on about 50k generated fixtures: same decision and rule; fails on drift. |
| REQ-096 | `test-gmail-client.js`; `test-sorter.js`; `test-direct-e2e.js` | Client exposes only the seven listed calls; `modifyThread` accepts only `ai-*` add with `INBOX` remove (or reverse) for learned label IDs; `createLabel` only the four names; source scan for trash, delete, spam, send, draft and unsubscribe paths, with positive and negative cases. |
| REQ-097 | `test-move-log.js`; `test-sorter.js` | Each move appended before the next thread; one failure counted and the run continues; log write failure stops the run; truncated last line repaired. |
| REQ-098 | `test-move-log.js`; `test-sorter.js` | Undo restores the latest run not yet undone, appends an undo line, ignores Apps Script runs; partial undo kept undoable. |
| REQ-099 | `test-move-log.js`; `test-sorter.js`; `test-direct-e2e.js` | Latest 200 moves, newest first, undone marked, sender stripped of `<...>`. |
| REQ-100 | `test-gmail-client.js`; `test-main-gmail.js` | Source scan of the new modules and of `main.js` flags any host outside the allowed list (positive and negative cases); client refuses a non-Gmail `baseUrl`; auth fetch host checked. |
| REQ-101 | `test-google-auth.js`; `test-sorter.js` | `describeError` gives plain text with a next step for each of not connected, cancelled or timed out, revoked, offline, quota; unknown errors get generic text with no token or URL. Sorter returns it as `{ error }` and stops on stop codes. |
| REQ-102 | `test-main-gmail.js` | On the script engine, startup and every IPC except Connect make no Gmail call and fetch no token, even when connected. Direct parts are built lazily (no network or file read on creation). |
| REQ-103 | `test-panel-settings.js` | Any of the six bridge calls missing: new controls not drawn, link and secret still save. |
| REQ-104 | none (manual) | Docs only. Read `docs/SETUP.md` Part 1b; check no client ID, secret or token is in the repo (manual step 5). |
| REQ-105 | `test-main-ui.js` | `build.files` lists every new module and the old files; every local `require` in `main.js` and its modules is listed; check fails if a module is removed. |
| REQ-106 | `test-code-gs.js`; `test-sorter.js`; `test-main-ui.js` | `Code.gs` `scan_`/`summarise_`: unread thread true, read false, missing field (older data) false, keep items too, counts, `wouldMove` and `samples` unchanged. Direct engine: `UNREAD` on any message gives true, boolean on every item, same Gmail calls and one `getThread` per thread (no extra request), sort still moves unread threads. `SCRIPT_VERSION` and `EXPECTED_SCRIPT_VERSION` are 2. Real `isUnread()` on Apps Script: manual check (owner redeploys). |
| REQ-107 | `test-panel-unread.js` | Chip "Unread N" after the category chips, counts every category incl. keep, lists exactly unread items, unread item still under its own chip and To move, other counts, title, `wouldMove` and "Sort these N" unchanged, missing `unread` counts 0, no `innerHTML`. Seeing the chip in the app: manual check (owner). |
| REQ-108 | `test-panel-unread.js` | Log has no Unread chip; opening it after Unread was picked shows the full log; log category chips still filter. |

Gaps are known and accepted until a ticket closes them.
