# Blobby architecture

Describes what is built today. Updated at build time, in the same PR as the code.

## Parts

| Part | Where | Job |
|---|---|---|
| Sorter | `apps-script/Code.gs` | Runs in the owner's Google account. Classifies inbox threads by plain rules, labels and archives them, logs every move. No AI. |
| Desktop app | `desktop-app/` (Electron) | Shows Blobby and the side sheet. Calls the sorter over HTTPS. |
| Rule tests | `test/test-rules.js` | Loads `Code.gs` with stubbed Google globals and checks `classify()`. |
| CI | `.github/workflows/` | `test.yml` runs the rule tests on every PR and on main. `release.yml` builds the Windows installer and publishes a GitHub Release. |

## How they talk

The desktop app calls the sorter's web app URL with `?action=<name>&token=<secret>`.
Actions: `status`, `preview` (read only), `sort`, `undo`, `changes` (read only).
The reply is JSON. The URL and secret are held in the app's local settings and are
never stored in this repo.

## Sorter (`Code.gs`)

- `classify(info)` is a pure function. Input: from, subject, replied, starred, promo, bulk. Output: `keep`, `junk`, `subs`, `orders` or `review`, plus the rule that matched.
- Rule order: protection first (starred, replied, protected senders, government, receipt/bill/security subjects), then special senders (Booking.com, Medibank, Amazon), then order, subscription and junk sender lists, then the Gmail Promotions tab, then unrecognised bulk mail to review. Anything else stays in the Inbox.
- `scan_` reads up to `MAX_THREADS` (100) inbox threads that carry none of the four labels.
- `sort_` adds a label and archives. It never deletes, marks spam, unsubscribes or sends.
- Each move is appended to a Google Sheet ("Blobby move log"). `undo_` reverses the latest run that is not yet undone.
- Every call needs the secret. A script lock serialises calls.

## Desktop app

- `main.js` (main process): two frameless always-on-top windows (Blobby, side sheet), config file in the user data folder, API calls (only the five known actions, only `script.google.com` over HTTPS), opens only Gmail links in the browser, auto-update through GitHub Releases in the installed app.
- `preload.js`: the narrow bridge between windows and main.
- `renderer.js` + `index.html`: Blobby, mood animations, round action buttons.
- `panel.js` + `panel.html`: side sheet views (preview, sorted, log, settings, working, error).

## Constraints

- Windows 11 target. No AI, no running cost.
- Changes to `Code.gs` go live only after a new Apps Script deployment version.
- Secrets never enter the repo.
