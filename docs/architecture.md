# Blobby architecture

Describes what is built today. Updated at build time, in the same PR as the code.

## Parts

| Part | Where | Job |
|---|---|---|
| Sorter | `apps-script/Code.gs` | Runs in the owner's Google account. Classifies inbox threads by plain rules, labels and archives them, logs every move. No AI. |
| Desktop app | `desktop-app/` (Electron) | Shows Blobby and the side sheet. Calls the sorter over HTTPS. |
| UI updater | `desktop-app/ui-update.js` | Fetches, checks and caches the published UI files. Picks the folder to load (verified cache, else built-in). No Electron import. |
| Script check | `desktop-app/script-version.js` | `isScriptOutdated(reply, expected)`. Pure. |
| Manifest builder | `scripts/make-ui-manifest.js` | Builds a version folder: the four UI files plus `ui-manifest.json` (SHA-256 per file). |
| Publish workflow | `.github/workflows/publish-ui.yml` | On a push to `main` that touches a UI file, `Code.gs` or the manifest script: runs all tests, then publishes to `ui-published`. No installer, no Release. |
| `ui-published` branch | GitHub | Immutable `<uiVersion>/` folders (UI files and `ui-manifest.json`) plus `latest.json` pointing to the newest. Created by the first publish. |
| Tests | `test/` | `test-rules.js` loads `Code.gs` with stubbed Google globals. Other tests cover the UI updater, manifest, script version and `main.js` rules. |
| CI | `.github/workflows/` | `test.yml` runs the tests on every PR and on main. `release.yml` builds the Windows installer and publishes a GitHub Release. |

## How they talk

The desktop app calls the sorter's web app URL with `?action=<name>&token=<secret>`.
Actions: `status`, `preview` (read only), `sort`, `undo`, `changes` (read only).
The reply is JSON and carries `scriptVersion` (REQ-062). The URL and secret are held in the app's local settings and are
never stored in this repo.

UI updates (main process only, HTTPS to `raw.githubusercontent.com`):
1. Read `ui-published/latest.json` for the `uiVersion`.
2. Read `<uiVersion>/ui-manifest.json`: `uiVersion`, `apiLevel`, `expectedScriptVersion`, SHA-256 per file.
3. If the manifest `apiLevel` is above the app's built-in level, stop (REQ-059). The built-in `preload.js` reports its level (now 3).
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

## Desktop app

- `main.js` (main process): two frameless always-on-top windows (Blobby, side sheet), config file in the user data folder, API calls (only the five known actions, only `script.google.com` over HTTPS), opens only Gmail links in the browser, auto-update through GitHub Releases in the installed app (check at start and every 4 hours, REQ-050; "Restart to update" through IPC `app:restart-update`, REQ-061).
- UI source: `index.html`, `renderer.js`, `panel.html`, `panel.js` load from the newest verified cache folder, else from the built-in copy (REQ-056, REQ-057). The UI check runs at start and every 4 hours. A new UI is applied only when Blobby is idle and the side sheet is closed, otherwise at next start. The cache is cleared when the app version changes.
- `preload.js`: the narrow bridge between windows and main. Built-in only. Reports `apiLevel` (3) and offers `onUpdateReady`, `restartToUpdate`, `getVersions` and `checkUiNow`.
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
- UI file changes go live on merge to `main` (publish to `ui-published`), with no new installer. App code (`main.js`, `preload.js`) needs a tagged release.
- Changes to `Code.gs` still go live only after a manual new Apps Script deployment version. `SCRIPT_VERSION` in `Code.gs` is bumped when behaviour changes.
- The repo must stay public so the app can read `ui-published`.
- A hash from the same branch gives integrity, not authenticity. Keep 2-step login on GitHub.
- Secrets never enter the repo.
