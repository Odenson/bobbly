# Sort Gmail inside Blobby (B-009) — tickets
Plan: plans/gmail-in-app/plan.md
Requirement changes: plans/gmail-in-app/requirements-changes.md (REQ IDs below come from it; R-numbers are the plan's)

Notes for every ticket:
- `package.json` is at `desktop-app/package.json`.
- All new modules are CommonJS, main-process, no new npm dependency.
- Add each new test file to `.github/workflows/test.yml` in the ticket that creates it.
- Never put a client ID, client secret or token in the repo, a log line or an IPC reply.
- Do not change any sorting rule or `Code.gs` behaviour.

## Coverage
| Requirement | Tickets |
|---|---|
| REQ-004 (R11) | T-07, T-16, T-17 |
| REQ-006 (R16) | T-05, T-11, T-17 |
| REQ-007 (R23) | T-12, T-16, T-17 |
| REQ-037 | T-12, T-16, T-17 |
| REQ-060 (R3) | T-03, T-12, T-16, T-17 |
| REQ-064 | T-17, T-20 |
| REQ-082 (R19) | T-13, T-16, T-17, T-21 |
| REQ-085 (R22) | T-14, T-17, T-21 |
| REQ-087 (R1) | T-11, T-15, T-16, T-17, T-22, T-23 |
| REQ-088 (R2) | T-11, T-16, T-17 |
| REQ-089 (R3) | T-03, T-12, T-15, T-16, T-17, T-22 |
| REQ-090 (R4) | T-02, T-03, T-17, T-22 |
| REQ-091 (R5) | T-02, T-03, T-17 |
| REQ-092 (R6) | T-02, T-03, T-17 |
| REQ-093 (R7) | T-04, T-12, T-15, T-17, T-22, T-23 |
| REQ-094 (R8) | T-08, T-09, T-10, T-17 |
| REQ-095 (R9) | T-01, T-17 |
| REQ-096 (R10) | T-05, T-17 |
| REQ-097 (R13) | T-07, T-08, T-17, T-23 |
| REQ-098 (R14) | T-09, T-17, T-23 |
| REQ-099 (R15) | T-06, T-10, T-17, T-23 |
| REQ-100 (R16) | T-05, T-11, T-17 |
| REQ-101 (R17) | T-04, T-08, T-10, T-17 |
| REQ-102 (R18) | T-11, T-12, T-17 |
| REQ-103 (R20) | T-15, T-16, T-17 |
| REQ-104 (R21) | T-17, T-19, T-22 |
| REQ-105 (R22) | T-14, T-17 |
| R12 (REQ-023, unchanged) | T-01, T-07 |
| Core doc requirements.md (all changes) | T-17 |
| Core docs ui-design.md, architecture.md | T-18 |
| docs/RELEASING.md | T-20 |
| Owner steps (manual checks) | T-21, T-22, T-23 |

Every requirement is covered. None left uncovered.

## Tickets

### T-01 — classify.js and parity test
- **Status:** ✅ done
- **Depends on:** none
- **Covers:** REQ-095, R12 (REQ-023)
- **Files:** `desktop-app/classify.js` (new), `test/test-classify.js` (new), `.github/workflows/test.yml`
- **Do:** Port `classify()` and the rule lists from `apps-script/Code.gs` into `classify.js` as a CommonJS module. Keep logic and rule text identical. Copy the cases from `test/test-rules.js` into `test-classify.js`, run against `classify.js`. Add a parity run: load `Code.gs` the way `test-rules.js` does (stubbed Google globals), feed the same fixtures to both, fail on any difference in decision or rule. Include protection rules first, and replied-to, starred, draft, promotions and bulk inputs.
- **Done when:** `node test/test-classify.js` passes; editing one rule in `classify.js` makes the parity test fail; existing `test-rules.js` still passes.

### T-02 — google-auth.js: sign-in with PKCE
- **Status:** ✅ done
- **Depends on:** none
- **Covers:** REQ-090, REQ-091, REQ-092
- **Files:** `desktop-app/google-auth.js` (new)
- **Do:** Build the generic module. Functions: start sign-in (random 127.0.0.1 port, PKCE S256 verifier and challenge, random `state`, build the `accounts.google.com` URL, one-shot listener that accepts one request with matching `state` then closes, rejects mismatch, times out after about 5 minutes, token exchange at `oauth2.googleapis.com`). Store client ID, client secret and refresh token in one file in the user data folder, encrypted with `safeStorage`; if `safeStorage` is unavailable, refuse to save and return a plain-words reason (no plain-text fallback). Keep the granted scope list with the token. `getAccessToken(scopes)` refreshes on demand, keeps access tokens in memory only, and signals "consent needed" if a scope is missing. Request only `https://www.googleapis.com/auth/gmail.modify` from the mail side. Make the token and revoke endpoint base URLs and the `safeStorage` object injectable for tests. Nothing here knows about mail.
- **Done when:** Module loads with plain `node -e "require('./desktop-app/google-auth.js')"` (Electron parts injected, not required at top level); no network call happens on require.

### T-03 — google-auth tests (sign-in and storage)
- **Status:** ✅ done
- **Depends on:** T-02
- **Covers:** REQ-089, REQ-090, REQ-091, REQ-092, REQ-060
- **Files:** `test/test-google-auth.js` (new), `.github/workflows/test.yml`
- **Do:** Test against a fake local HTTP server for token endpoints. Cases: PKCE challenge matches verifier; `state` mismatch rejected; listener accepts one request then closes; timeout (shortened by injection); refresh works; only `gmail.modify` scope in the URL; `safeStorage` stub missing or unavailable means nothing is written and a reason is returned; stored file contains no plain-text secret or token; access token never written to disk; no client secret or token in any returned object or log line.
- **Done when:** `node test/test-google-auth.js` passes and is listed in `test.yml`.

### T-04 — google-auth: revoke, disconnect, error wording
- **Status:** ✅ done
- **Depends on:** T-03
- **Covers:** REQ-093, REQ-101
- **Files:** `desktop-app/google-auth.js`, `test/test-google-auth.js`
- **Do:** Add `disconnect({ forget })`: call the revoke endpoint, always delete the local refresh token even if revoke fails, keep or clear client ID and secret per `forget`. Add status (connected or not; address supplied by caller). Add plain-text error mapping with a next step for: not connected, sign-in cancelled or timed out, token revoked or expired (reconnect), no internet. Extend tests: revoke success, revoke failure still removes token, keep vs forget of client ID/secret, each error message.
- **Done when:** Extended `test-google-auth.js` passes.

### T-05 — gmail-client.js and tests
- **Status:** ✅ done
- **Depends on:** T-02
- **Covers:** REQ-096, REQ-100, REQ-006
- **Files:** `desktop-app/gmail-client.js` (new), `test/test-gmail-client.js` (new), `.github/workflows/test.yml`
- **Do:** Thin `fetch` wrapper to `gmail.googleapis.com` with exactly: list threads (`q`, max), get thread (format=metadata with From, Subject, To, Cc, List-Unsubscribe, Precedence), modify labels (add one of the four `ai-*` label IDs, remove `INBOX`; reverse for undo; reject any other label), list labels, get label (`getLabel(id)`, read only, for unread counts in `status`), create label, get profile. Concurrency about 5, retry with backoff on 429/5xx. Base URL injectable for tests. No trash, delete, spam, send, draft-send or unsubscribe call. Tests with a fake Gmail server: request shapes, retry on 429, modify rejects other labels. Source scan test: sources of the new modules (`google-auth.js`, `gmail-client.js`, `sorter.js`, `move-log.js`, `classify.js`; skip files not yet present) contain no forbidden endpoint strings (`/trash`, `/untrash`, delete, `batchDelete`, spam, send, unsubscribe, `/drafts`, `/messages`) and no hosts other than `script.google.com`, `accounts.google.com`, `oauth2.googleapis.com`, `gmail.googleapis.com`, plus `www.googleapis.com` as the scope string only. The scan checks request path strings, not the bare word `messages`: `getThread` reads `thread.messages` from the reply. The header name `List-Unsubscribe` is allowed.
- **Done when:** `node test/test-gmail-client.js` passes; adding a `/trash` call or another host to a module makes the scan fail.

### T-06 — move-log.js and tests
- **Status:** ✅ done
- **Depends on:** none
- **Covers:** REQ-099
- **Files:** `desktop-app/move-log.js` (new), `test/test-move-log.js` (new), `.github/workflows/test.yml`
- **Do:** JSON-lines file in the user data folder (path injectable). Append one line per move (run, time, thread, from, subject, label, rule). Undo appends undo lines (run id, time) and never edits or rewrites the file. Functions: append move, append undo, latest run not yet undone, latest 200 moves newest first with `undone` marked. Tolerate a truncated last line.
- **Done when:** `node test/test-move-log.js` passes: append-only (file bytes only grow), undo lines, 200 limit, newest first, undone marking.

### T-07 — sorter.js: status and preview
- **Status:** ✅ done
- **Depends on:** T-01, T-05, T-06
- **Covers:** REQ-004, REQ-097 (setup), R12
- **Files:** `desktop-app/sorter.js` (new), `test/test-sorter.js` (new), `.github/workflows/test.yml`
- **Do:** Build `status` and `preview` with the same reply shapes as `Code.gs` (read `Code.gs` for exact field names). Look at up to 100 Inbox threads with none of the four `ai-*` labels (`threads.list` with `q`). Replied-to set from `in:sent newer_than:365d` (up to 300), cached in memory 6 hours. Promotions from `in:inbox category:promotions`. Starred and draft from message labels. Preview must make no write call, including no label create (if labels are missing, report them as would-create). Tests with a fake client: preview issues zero modify/create calls; replies carry the expected fields; limit of 100 and label filter.
- **Done when:** `node test/test-sorter.js` passes, including a recorder test asserting zero write calls in preview.

### T-08 — sorter.js: sort with per-move logging
- **Status:** ✅ done
- **Depends on:** T-07
- **Covers:** REQ-094, REQ-097, REQ-101
- **Files:** `desktop-app/sorter.js`, `test/test-sorter.js`
- **Do:** Add `sort`. Create missing `ai-*` labels first. For each thread: modify labels (add `ai-*`, remove `INBOX`), then append to the move log before starting the next thread. If one thread fails, count it, continue, and report the failure count in the reply (`note`). Reply fields: `moved`, `runId`, counts, `note`. Map Google quota/rate and network errors to plain messages (T-04 wording plus "retry later" for quota).
- **Done when:** Tests pass: log line exists before the next modify call; a failing thread does not stop the run; failed count reported; successful moves are in the log.

### T-09 — sorter.js: undo
- **Status:** ✅ done
- **Depends on:** T-08
- **Covers:** REQ-094, REQ-098
- **Files:** `desktop-app/sorter.js`, `test/test-sorter.js`
- **Do:** Add `undo`: take the latest run not yet undone from the move log; for each thread remove the `ai-*` label and add `INBOX`; append the undo record; reply with `restored` and `runId`. Ignore anything not in the local log (Apps Script runs are untouched). Reply says plainly when there is nothing to undo.
- **Done when:** Tests pass: second undo takes the previous run; nothing-to-undo reply; Apps Script runs never touched; undo recorded by appending only.

### T-10 — sorter.js: changes and reply-shape check
- **Status:** ✅ done
- **Depends on:** T-09
- **Covers:** REQ-094, REQ-099, REQ-101
- **Files:** `desktop-app/sorter.js`, `test/test-sorter.js`
- **Do:** Add `changes`: latest 200 moves newest first from the move log, undone ones marked, in the same shape `Code.gs` returns (`items`). Add a test that every reply (`status`, `preview`, `sort`, `undo`, `changes`) has the field names the side sheet reads (check `renderer.js` / `index.html` for the fields). Add error tests: not connected, token revoked/expired, no internet, 429 quota each give plain text with a next step.
- **Done when:** `node test/test-sorter.js` passes in full.

### T-11 — main.js: engine switch and IPC
- **Status:** ✅ done
- **Depends on:** T-04, T-10
- **Covers:** REQ-087, REQ-088, REQ-102, REQ-006, REQ-100
- **Files:** `desktop-app/main.js`
- **Do:** Add `engine` (`script` or `direct`, default `script`) to `config.json`. `callApi(action)` uses `sorter.js` on `direct` and the existing fetch on `script`; same reply shape, same five action names. On `direct`: no script-version warning. The startup `status` call runs only for the script engine. No Gmail or token call at startup except sign-in state checks; no Gmail call while engine is `script`. Add IPC handlers `google:status`, `google:save-client`, `google:connect`, `google:disconnect`, `engine:get`, `engine:set`. Main-process network allow-list: `script.google.com`, `oauth2.googleapis.com`, `gmail.googleapis.com` (sign-in page only opened in the browser). Engine `script` must behave exactly as today.
- **Done when:** App starts with an old `config.json` and behaves as before (engine `script`); `engine:set` persists to `config.json`; handlers exist.

### T-12 — main.js: first start, open-link rule, secret hygiene
- **Status:** ✅ done
- **Depends on:** T-11
- **Covers:** REQ-007, REQ-037, REQ-060, REQ-089, REQ-093, REQ-102
- **Files:** `desktop-app/main.js`
- **Do:** `open:mail` keeps allowing only `https://mail.google.com/mail/u/` links; add one path that opens only the sign-in URL main built itself during `google:connect` (never a URL from the renderer). Open Settings on first start only when there is neither a saved link nor a Google connection. `google:save-client` stores via `google-auth.js` and returns only the client ID. `google:status` returns connected flag, address (via get profile, only when connected) and client ID, never the secret or a token. `google:disconnect` takes a "forget client ID/secret" flag (default keep). Ensure no log line prints credentials.
- **Done when:** Replies from all `google:*` handlers contain no secret or token (checked in T-16); a renderer-supplied URL cannot be opened.

### T-13 — apiLevel 4 in preload and ui-update
- **Status:** ✅ done
- **Depends on:** T-11
- **Covers:** REQ-082
- **Files:** `desktop-app/preload.js`, `desktop-app/ui-update.js`
- **Do:** Add bridge calls for the six IPC handlers (`googleStatus`, `googleSaveClient`, `googleConnect`, `googleDisconnect`, `engineGet`, `engineSet`). Set `apiLevel` to 4 in `preload.js` and `API_LEVEL` to 4 in `ui-update.js`. Update existing tests that assert 3 (`test-ui-update.js`, `test-main-ui.js`, others found by grep for `apiLevel` / `API_LEVEL`).
- **Done when:** Both values are 4 and equal; `test-ui-update.js` and `test-main-ui.js` pass.

### T-14 — version 1.3.0, build.files and require check
- **Status:** ✅ done
- **Depends on:** T-10, T-11
- **Covers:** REQ-085, REQ-105
- **Files:** `desktop-app/package.json`, `test/test-main-ui.js`
- **Do:** Set version to 1.3.0. Add `google-auth.js`, `gmail-client.js`, `classify.js`, `sorter.js`, `move-log.js` to `build.files`. Add a test that each local `require('./…')` in `main.js` (and in the modules it loads, one level deep) is listed in `build.files`. Update any test that asserts version 1.2.0.
- **Done when:** The test passes; removing one module from `build.files` makes it fail.

### T-15 — Settings UI (panel)
- **Status:** ✅ done
- **Depends on:** T-12, T-13
- **Covers:** REQ-087, REQ-089, REQ-093, REQ-103
- **Files:** `desktop-app/panel.html`, `desktop-app/panel.js` (and `index.html` / `renderer.js` only if needed)
- **Do:** Add to Settings: engine choice (Apps Script default, Gmail directly), client ID box (shows saved ID), client secret box (never filled back), "Connect Gmail", "Disconnect" (with a "forget these too" choice), "Connected as <address>" / "Not connected". Show the plain-text errors from main. Help text: the two engines keep separate logs and undo works only on the active engine's own runs. Hide all new controls if the bridge lacks the new calls, and still save link and secret as today (as REQ-083). Keep old link and secret boxes.
- **Done when:** With the new bridge the new controls work against stubs; with the old bridge they are hidden and link/secret saving still works.

### T-16 — UI and main tests
- **Status:** ✅ done
- **Depends on:** T-14, T-15
- **Covers:** REQ-004, REQ-007, REQ-037, REQ-060, REQ-082, REQ-087, REQ-088, REQ-089, REQ-103
- **Files:** `test/test-main-ui.js`, `test/test-panel-settings.js`
- **Do:** Extend: engine default `script` and persistence; engine `script` unchanged behaviour (five actions, script-version warning, startup status); hidden controls without the bridge while link/secret still save; no client secret or token in any `google:*` reply or UI file (scan `panel.*`, `index.html`, `renderer.js`); first-start rule; open-link rule; apiLevel 4 on both sides; direct engine preview makes no write call end to end through `callApi` with stubs.
- **Done when:** Both files pass and the whole suite (every file in `test.yml`) is green.

### T-17 — Core doc: docs/requirements.md (and traceability)
- **Status:** ✅ done
- **Depends on:** T-16
- **Covers:** REQ-004, REQ-006, REQ-007, REQ-037, REQ-060, REQ-064, REQ-082, REQ-085, REQ-087 to REQ-105
- **Files:** `docs/requirements.md`, `docs/test-traceability.md`
- **Do:** Apply every row of `plans/gmail-in-app/requirements-changes.md`: change REQ-004, 006, 007, 037, 060, 064, 082, 085 to the new wording; add REQ-087 to REQ-105 with the given wording. Do not touch the duplicate REQ-075 (flag only). Update `docs/test-traceability.md` with the new test files mapped to the new and changed REQs.
- **Done when:** Each ID matches the wording in requirements-changes.md; no old ID reused; traceability lists every new REQ.

### T-18 — Core docs: ui-design.md and architecture.md
- **Status:** ✅ done
- **Depends on:** T-16
- **Covers:** plan section 9 (core doc changes); REQ-087, REQ-093, REQ-101, REQ-082
- **Files:** `docs/ui-design.md`, `docs/architecture.md`
- **Do:** ui-design.md: new Settings section (engine choice, client ID and secret, Connect Gmail, Connected as, Disconnect with the forget choice, help text on separate logs) and the new plain-text error messages. architecture.md: new modules and layers, engine switch in `callApi`, token storage with `safeStorage`, network allow-list, local move log, apiLevel 4, release order.
- **Done when:** Both files describe the shipped behaviour; no secret or project detail included.

### T-19 — docs/SETUP.md Part 1b
- **Status:** ✅ done
- **Depends on:** T-15
- **Covers:** REQ-104
- **Files:** `docs/SETUP.md`
- **Do:** Add "Part 1b: connect Gmail directly": create a Google Cloud project, enable Gmail API, consent screen External, publish "In production", add the `gmail.modify` scope, create a Desktop app client, paste client ID and secret in Settings, press Connect Gmail, expect the "unverified app" warning once. Say to check the console for Google's current wording (it may add restricted-scope warnings). State plainly that `gmail.modify` technically allows trash and that safety rests on the app having no such call. Advise keeping 2-step login on; note Disconnect revokes access. No real IDs or project details.
- **Done when:** A reader can follow it end to end; grep finds no client ID, secret or token in the repo.

### T-20 — docs/RELEASING.md
- **Status:** ✅ done
- **Depends on:** T-13
- **Covers:** REQ-064
- **Files:** `docs/RELEASING.md`
- **Do:** Replace the apiLevel 3 release order with apiLevel 4: merge, tag the installer promptly (old level-3 apps keep the old look and say they need an app update). Add the direct-engine release path (new main-process code needs a tagged release; engine ships dormant, default Apps Script). Keep the UI-merge path, "Restart to update" and script-version warning text.
- **Done when:** Text matches the new REQ-064 wording.

### T-21 — Owner action: release the installer
- **Status:** ☐ todo
- **Depends on:** T-14, T-16, T-17, T-18, T-19, T-20, T-24
- **Covers:** REQ-082, REQ-085 (release)
- **Owner action:** yes
- **Files:** none
- **Do:** Owner merges the change, then tags and runs the release workflow right away (apiLevel 4 means old apps stop getting new looks until updated). 1.3.0 also carries the Electron upgrade (T-24). Installs 1.3.0 and checks the installer runs and Blobby starts.
- **Done when:** Installed app starts, reports 1.3.0 and loads the new Settings.

### T-22 — Owner action: Google setup and compare
- **Status:** ☐ todo
- **Depends on:** T-21
- **Covers:** REQ-087, REQ-089, REQ-090, REQ-093, REQ-104
- **Owner action:** yes
- **Files:** none
- **Do:** Follow SETUP.md Part 1b; paste ID and secret; press Connect Gmail; accept the one-time warning. Settings shows "Connected as ...". On the Apps Script engine press Preview and note the list; switch to Gmail directly, press Preview, compare. Nothing should have moved.
- **Done when:** Previews agree (or differences are reported back as bugs); nothing moved.

### T-23 — Owner action: real sort, undo, restart, disconnect
- **Status:** ☐ todo
- **Depends on:** T-22
- **Covers:** REQ-087, REQ-093, REQ-097, REQ-098, REQ-099
- **Owner action:** yes
- **Files:** none
- **Do:** On the direct engine sort a small batch, open the log, press Undo (twice to confirm) and check the mail is back in the Inbox. Restart Blobby; confirm engine choice and connection remain. Press Disconnect; confirm Google no longer lists the app under account permissions.
- **Done when:** All checks pass. Retiring Apps Script stays a separate later item.

### T-24 — Upgrade Electron and electron-builder to current supported versions
(Added at build, 2026-11-30, from the dependency check.)
- Electron `^33.2.0` reached end of support on 2025-04-28 (endoflife.date, checked 2026-11-30). Supported now: 43, 44, 45 (latest 45, 2026-10-20). The feature stores a Google refresh token, so a current Chromium matters.
- Upgrade `electron` to the latest stable major supported until at least 2027-04 (45) and `electron-builder` to its current version; update `package-lock.json`; keep Node 24.
- Run the whole test suite. Check `safeStorage`, `session`, `autoUpdater` and `shell` usage still match the new Electron API.
- Out of scope: any feature change.
- Owner check (in T-21): installer runs and Blobby starts.
