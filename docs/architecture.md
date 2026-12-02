# Blobby architecture

Describes what is built today. Updated at build time, in the same PR as the code.

## Parts

| Part | Where | Job |
|---|---|---|
| Sorter | `apps-script/Code.gs` | Runs in the owner's Google account. Classifies inbox threads by plain rules, labels and archives them, logs every move. No AI. |
| Desktop app | `desktop-app/` (Electron 45) | Shows Blobby and the side sheet. Sorts through one of two engines: the Apps Script sorter over HTTPS, or Gmail directly. |
| Direct engine | `desktop-app/google-auth.js`, `gmail-client.js`, `classify.js`, `move-log.js`, `sorter.js` | Main-process modules (CommonJS, no extra npm package). Sort Gmail with the Gmail REST API and no Apps Script. Default off. |
| UI updater | `desktop-app/ui-update.js` | Fetches, checks and caches the published UI files. Picks the folder to load (verified cache, else built-in). No Electron import. |
| Script check | `desktop-app/script-version.js` | `isScriptOutdated(reply, expected)`. Pure. |
| Manifest builder | `scripts/make-ui-manifest.js` | Builds a version folder: the four UI files plus `ui-manifest.json` (SHA-256 per file). |
| Publish workflow | `.github/workflows/publish-ui.yml` | On a push to `main` that touches a UI file, `Code.gs` or the manifest script: runs all tests, then publishes to `ui-published`. No installer, no Release. |
| `ui-published` branch | GitHub | Immutable `<uiVersion>/` folders (UI files and `ui-manifest.json`) plus `latest.json` pointing to the newest. Created by the first publish. |
| Tests | `test/` | `test-rules.js` loads `Code.gs` with stubbed Google globals. Other tests cover the UI updater, manifest, script version and `main.js` rules. `scripts/make-test-report.js` runs them all and writes a feature test report (`.md` and `.html`) into the plan folder. |
| CI | `.github/workflows/` | `test.yml` runs the tests on every PR and on main. `release.yml` builds the Windows installer and publishes a GitHub Release. |

## How they talk

Engine `script` (default): the desktop app calls the sorter's web app URL with `?action=<name>&token=<secret>`.
Actions: `status`, `preview` (read only), `sort`, `undo`, `changes` (read only).
The reply is JSON and carries `scriptVersion` (REQ-062). The URL and secret are held in the app's local settings and are
never stored in this repo.

Engine `direct`: `callApi(action)` in `main.js` hands the same five action names to `sorter.js`, which returns the same reply shape (no `scriptVersion`). Preview items have the same shape on both engines: `{ id, from, subject, label, rule, unread }`. `unread` is a boolean: true if any message in the thread is unread (script version 2). An old script omits it, and it counts as false. The side sheet and `toPanel` views do not change. See "Direct engine" below.

UI updates (main process only, HTTPS to `raw.githubusercontent.com`):
1. Read `ui-published/latest.json` for the `uiVersion`.
2. Read `<uiVersion>/ui-manifest.json`: `uiVersion`, `apiLevel`, `expectedScriptVersion`, SHA-256 per file.
3. If the manifest `apiLevel` is above the app's built-in level, stop (REQ-059). The built-in `preload.js` reports its level (now 4).
4. Fetch the four files. Check host, file name, 1 MB size cap, hash and CSP, then install atomically into `userData/ui/<uiVersion>/` (REQ-055, REQ-058).

`main.js` and `preload.js` are always built-in and are never downloaded (REQ-060). A failed fetch is retried once after about 30 s (about 2 s for the manual check from Settings).
The app compares `expectedScriptVersion` (manifest, else built-in value) with the `scriptVersion` in each reply and warns once per session if the script is older (REQ-063).

## Sorter (`Code.gs`)

- `classify(info)` is a pure function. Input: from, subject, replied, starred, promo, bulk. Output: `keep`, `junk`, `subs`, `orders` or `review`, plus the rule that matched.
- Rule order: protection first (starred, replied, protected senders, government, receipt/bill/security subjects), then special senders (Booking.com, Medibank, Amazon), then order, subscription and junk sender lists, then the Gmail Promotions tab, then unrecognised bulk mail to review. Anything else stays in the Inbox.
- `scan_` reads up to `MAX_THREADS` (100) inbox threads that carry none of the four labels.
- `sort_` adds a label and archives. It never deletes, marks spam, unsubscribes or sends.
- Each move is appended to a Google Sheet ("Blobby move log"). `undo_` reverses the latest run that is not yet undone.
- Every call needs the secret. A script lock serialises calls. A wrong secret gets one of three messages, checked in this order: the secret in `Code.gs` is still the placeholder (even if a token was sent, so the placeholder never grants access); Blobby sent no secret; the secret does not match. Replies never echo the secret or token (REQ-005, REQ-084).

## Direct engine (Gmail inside Blobby)

The setting `engine` in `config.json` is `script` (default) or `direct`. Any other value reads as `script`. Updating the app never changes the engine. Choosing one starts no network call. `cfg:set` merges into `config.json`, so `engine` survives saving the link and secret.

Modules (all main process, none requires `electron` at top level; Electron parts are passed in by `main.js`; requiring one makes no network call):

| Module | Job |
|---|---|
| `google-auth.js` | Sign-in with a loopback listener on `127.0.0.1` (random port) and PKCE (S256), with a random `state` check. One-shot listener, 5 minute timeout. Stores client ID, client secret and refresh token. Refreshes access tokens (memory only). Revokes on disconnect. Maps errors to plain text. Knows nothing about mail. |
| `gmail-client.js` | Fixed set of Gmail REST calls: list threads, get thread (metadata only), modify labels, list labels, get label (unread counts), create label, get profile. Retries 429 and 5xx with backoff, about 5 calls at a time. |
| `classify.js` | Copy of `classify()` and the rule lists from `Code.gs`. A parity test runs both on the same inputs and fails on any difference. |
| `move-log.js` | Append-only JSON-lines log, `userData/move-log.jsonl`. |
| `sorter.js` | `status`, `preview`, `sort`, `undo`, `changes`, with the `Code.gs` reply shapes. One lock stops two writes at once. |

Flow: renderer `cmd` -> `main.js` -> `callApi(action)` -> `sorter[action]()` -> `gmail-client` -> `google-auth.getAccessToken()` -> Google. `callApi` checks the action list first. On `direct` it skips the link and secret check and the script-version warning, and any error becomes plain text. The startup `status` call runs only on `script`. Nothing in the direct engine calls `script.google.com`, and nothing in the script engine calls Gmail.

Rules are the same as `Code.gs`: up to 100 inbox threads without an `ai-*` label; replied-to set from sent mail of the last 365 days (up to 300 threads), kept in memory for 6 hours; promotions from `in:inbox category:promotions`; starred and draft from message labels. `unread` is true when any message in the thread has the `UNREAD` label; no extra Gmail call. Preview makes no write call (missing labels are reported, not created).

### Credentials
- The client ID, client secret and refresh token live in one file, `userData/google-credentials.bin`, encrypted with Electron `safeStorage` (DPAPI on Windows, tied to the Windows user). If `safeStorage` is unavailable, nothing is saved; there is no plain-text fallback.
- The access token is kept in memory only. No secret or token is returned by IPC, logged, put in an error text, or present in `panel.*`, `index.html` or `renderer.js`. `config.json` holds no Google credentials.
- Only scope: `gmail.modify`.
- Disconnect calls Google's revoke endpoint, then always deletes the local refresh token. "Forget" also deletes the client ID and secret.
- The sign-in page opens in the browser, from a URL `main.js` built itself during `google:connect` (it must start with the Google sign-in address). `open:mail` still opens only Gmail links, and the renderer can never supply a URL to open.

### IPC
`engine:get`, `engine:set`, `google:status` (connected flag, address, client ID; the address needs one profile call and only when connected), `google:save-client`, `google:connect`, `google:disconnect` (with a "forget" flag). `preload.js` exposes `engineGet`, `engineSet`, `googleStatus`, `googleSaveClient`, `googleConnect`, `googleDisconnect`. Its `apiLevel` is 4, and `API_LEVEL` in `ui-update.js` is 4. A look at level 4 needs app 1.3.0 or newer.

### Local move log
Each move is one line: run, time, thread, from, subject, label, rule. Undo adds an undo line and never edits the file. The log is written right after each move, before the next. A run stays open until an undo line exists, so Undo can be pressed again after a partial failure. The two engines keep separate logs: Undo on the direct engine only touches runs in `move-log.jsonl`, never Apps Script runs, and the reverse.

### Safety
- Mail changes are label changes only: add one of the four `ai-*` labels and remove `INBOX`, or the reverse for undo. `modifyThread` checks this before any request.
- `gmail-client.js` has no trash, delete, spam, send, draft or unsubscribe call. `gmail.modify` technically allows more, so safety rests on the code and its tests. A source-scan test over the five modules fails on those endpoints and on any host other than the allow-list.
- Main-process network allow-list: `script.google.com`, `oauth2.googleapis.com`, `gmail.googleapis.com`. `accounts.google.com` is only opened in the browser. `www.googleapis.com` appears only as the scope string. Each module checks the host before it fetches.
- The sign-in listener binds to `127.0.0.1`, accepts one request with a matching `state`, then closes.
- A Google app left "in production, unverified" shows a one-time warning and is capped at 100 users. See `docs/SETUP.md` Part 1b.

## Desktop app

- `main.js` (main process): two frameless always-on-top windows (Blobby, side sheet), config file in the user data folder, API calls (only the five known actions; `script.google.com` for the script engine, the direct engine's own hosts for `direct`; all over HTTPS), opens only Gmail links in the browser, auto-update through GitHub Releases in the installed app (check at start and every 4 hours, REQ-050; "Restart to update" through IPC `app:restart-update`, REQ-061).
- UI source: `index.html`, `renderer.js`, `panel.html`, `panel.js` load from the newest verified cache folder, else from the built-in copy (REQ-056, REQ-057). The UI check runs at start and every 4 hours. A new UI is applied only when Blobby is idle and the side sheet is closed, otherwise at next start. The cache is cleared when the app version changes.
- `preload.js`: the narrow bridge between windows and main. Built-in only. Reports `apiLevel` (4) and offers `onUpdateReady`, `restartToUpdate`, `getVersions`, `checkUiNow` and the six engine and Google calls above.
- IPC `ui:versions` (no input): returns `{ app, ui, source }`. `app` is the app version, `ui` the first 7 characters of the active look's `uiVersion` (null for the built-in look), `source` is `builtin` or `cache`. No URL or secret (REQ-086).
- IPC `ui:check-now` (no input): runs the normal `checkAndInstall` with a 2 s retry and returns `{ status }`: `latest`, `ready`, `needs-app-update`, `failed` or `busy`. One `checkingNow` flag is shared with the scheduled check, so two checks never run at once (the second gets `busy`). It never reloads a window: a new look sets `pendingUi` and is applied by the existing sheet-hide step (REQ-080). It does not touch the once-per-session bubble messages.
- `renderer.js` + `index.html`: Blobby, mood animations, round action buttons (shown on focus), hidden "Restart to update" button.
- `panel.js` + `panel.html`: side sheet views (preview, sorted, log, settings, working, error).

### UI window safety (REQ-065, REQ-066)

- Downloaded HTML must carry exactly one CSP meta tag equal to `default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'`, and no inline script, `<base>`, `<iframe>`, `<object>`, `<embed>` or `http(s)` URL. Otherwise it is rejected.
- Both UI windows use the session partition `persist:blobby-ui`. It cancels all `http:`, `https:`, `ws:` and `wss:` requests and denies permission requests. The default session (used by the auto-updater) is not touched, and main-process fetches are not affected.
- Both windows block `will-navigate` and deny new windows. Only `open:mail` opens a browser, for Gmail links.
- The action list stays the five known actions, so a downloaded UI cannot add one (REQ-006).

## Constraints

- Windows 11 target. No AI, no running cost.
- UI file changes go live on merge to `main` (publish to `ui-published`), with no new installer. App code (`main.js`, `preload.js` and the direct engine modules) needs a tagged release. Release order for apiLevel 4: merge, then tag the installer promptly (see `docs/RELEASING.md`). Version 1.3.0 carries the direct engine and the Electron 45 upgrade.
- New app modules must be listed in `build.files` in `package.json`; a test checks every local `require` in `main.js` is listed.
- `safeStorage` calls used today are the synchronous ones. They are deprecated in Electron 45 and removed in 46, so move to the async ones before upgrading to 46.
- Changes to `Code.gs` still go live only after a manual new Apps Script deployment version. `SCRIPT_VERSION` in `Code.gs` is bumped when behaviour changes.
- The repo must stay public so the app can read `ui-published`.
- A hash from the same branch gives integrity, not authenticity. Keep 2-step login on GitHub.
- Secrets never enter the repo.
