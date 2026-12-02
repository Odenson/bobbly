# Blobby requirements

What Blobby does today, as testable statements. Written from the current code and tests.
Changed only by `/build-feature`, in the same PR as the code. Planned changes live in
`plans/<slug>/requirements-changes.md`. IDs are never reused.

## Safety

- REQ-001: Sorting only adds a label and removes the thread from the Inbox. It never deletes, marks spam, unsubscribes or sends.
- REQ-002: Every move is logged (run, time, thread, from, subject, label, rule) so it can be undone.
- REQ-003: Undo puts the latest not-yet-undone run back in the Inbox and removes the label.
- REQ-004: Preview changes nothing. On the direct engine it makes no Gmail write call (no label change, no label create).
- REQ-005: Every sorter call needs the secret. A wrong or missing secret, or the unchanged default secret, returns an error and does nothing. Each of the three cases returns a different plain message (see REQ-084).
- REQ-006: On the Apps Script engine the app only sends the five known actions, and only to a `script.google.com` HTTPS address. On the direct engine the main process calls only `oauth2.googleapis.com` and `gmail.googleapis.com` (the sign-in page `accounts.google.com` is only opened in the browser). Downloaded UI files cannot add actions or change these lists.
- REQ-007: The app opens only Gmail mail links in the browser, plus the one Google sign-in URL that the main process builds during Connect (and only if it starts with `https://accounts.google.com/o/oauth2/v2/auth?`).
- REQ-008: The web app link and secret are never stored in the repo.

## Sorting rules

- REQ-010: Starred threads stay in the Inbox.
- REQ-011: Threads the owner has replied to, drafted, or sent to the same person in the last year stay in the Inbox.
- REQ-012: Mail from protected senders, government domains, and mail whose subject is a receipt, invoice, bill, security alert, password or code stays in the Inbox.
- REQ-013: AGL account mail stays; AGL promotional mail goes to junk.
- REQ-014: Booking.com stay mail stays, promos go to junk, unclear mail goes to review.
- REQ-015: Medibank account mail stays, promos go to junk, unclear mail goes to review.
- REQ-016: Amazon order, shipping and delivery mail goes to orders; other Amazon mail goes to junk.
- REQ-017: Mail from known order senders goes to orders.
- REQ-018: Mail from known subscription senders goes to subscriptions. World Vision goes to subscriptions unless the subject is about the account, then review.
- REQ-019: Mail from known junk senders goes to junk.
- REQ-020: Mail in the Gmail Promotions tab goes to junk, except from senders that need a person's judgement.
- REQ-021: Other bulk mail (has an unsubscribe header or bulk precedence) goes to review. Other personal mail stays.
- REQ-022: Each decision records which rule matched.
- REQ-023: One run looks at up to 100 Inbox threads and skips threads already carrying one of the four labels.

## Desktop app

- REQ-030: Blobby sits bottom right, always on top, and can be dragged.
- REQ-031: Round buttons give Preview, Sort and Review; a gear opens Settings. They are shown only as described in REQ-067 to REQ-071.
- REQ-032: Sort first shows the preview. Nothing moves until the owner presses "Sort these N".
- REQ-033: The preview lists each thread with label, from, subject and rule, filterable by label and by an "Unread" chip (see REQ-107).
- REQ-034: Clicking a row opens that email in Gmail.
- REQ-035: After a sort, the owner can undo the batch, after a second confirming press.
- REQ-036: The log shows the latest 200 moves, newest first, with undone moves struck through.
- REQ-037: With neither a saved link nor a Google client or connection, the app opens Settings on first start.
- REQ-038: Errors appear in Blobby's bubble and the sheet, in plain words.
- REQ-039: Blobby shows moods for idle, working, done and error.

## Release

- REQ-050: The installed app checks GitHub Releases at start and every 4 hours, downloads quietly, and installs when next closed or when the owner presses "Restart to update".
- REQ-051: A release builds the Windows installer only after the rule tests pass.
- REQ-052: Rule tests run on every pull request and on main.

## UI updates

- REQ-053: A merge to `main` that changes one of the four UI files (`index.html`, `renderer.js`, `panel.html`, `panel.js`), `apps-script/Code.gs` or `scripts/make-ui-manifest.js` automatically adds a new folder `<uiVersion>/` to the `ui-published` branch and updates `latest.json` to name it. The folder holds the four UI files and `ui-manifest.json` (SHA-256 of each file, `apiLevel`, `expectedScriptVersion`). Existing folders are never rewritten. No installer is built.
- REQ-054: The UI publish step runs only after all the test files (including the rule tests) pass.
- REQ-055: The app reads `latest.json` at start and every 4 hours, then fetches that version's manifest and files from the same `<uiVersion>/` folder, and uses them only if every SHA-256 matches.
- REQ-056: A verified downloaded UI replaces the built-in UI on the next start, or at once when Blobby is idle (no sort running) and the panel is closed. If the panel is open, it is applied when the panel next closes.
- REQ-057: If a fetch or check fails, the app retries once quietly (after about 30 s) and shows no message if the retry succeeds. If the retry also fails, or the downloaded UI is missing or the manifest is invalid, the app uses the built-in UI (or the last verified copy) and shows a message in Blobby's bubble, once per failure reason per session. A plain network error with a verified copy present shows no message. An HTTP error (such as 404), or a network error with no verified copy, does show the message.
- REQ-058: The UI downloader accepts only the four known file names (no paths), a `uiVersion` of 7 to 40 lowercase hex characters, only https from `raw.githubusercontent.com` (no redirects), and only files up to 1 MiB; anything else is rejected as in REQ-057.
- REQ-059: If the manifest's `apiLevel` is higher than the app's built-in level, the new UI is not used (and is not retried) and Blobby says, once per session, that the app needs updating.
- REQ-060: `preload.js`, `main.js` and the action list always come from the installed app, never from downloaded files. The secret is sent only to Google. The Google client secret and tokens are never returned by any IPC reply, written to a log, or present in any UI file.
- REQ-061: When an app update has downloaded, a "Restart to update" button appears near Blobby, whether or not the Blobby window has focus. Pressing it closes Blobby and installs the update. The button never appears, and a press does nothing, in a non-installed run (Start-Blobby.bat).
- REQ-062: Every `Code.gs` reply, including error replies, includes `scriptVersion`.
- REQ-063: If a valid reply from the script has no `scriptVersion`, or one lower than the app expects, Blobby tells the owner once per session that the script is out of date. Work is not blocked. Network errors and non-JSON replies give no warning.
- REQ-064: `docs/RELEASING.md` describes the UI-merge path, the "Restart to update" button and the script-version warning, including that bumping `SCRIPT_VERSION` makes every PC warn until the new Code.gs is redeployed. It also describes the apiLevel 4 release order (merge, tag the installer promptly; old apps keep the old look and say they need an app update) and the direct-engine release path.
- REQ-065: The app rejects a downloaded UI (as in REQ-057) unless `index.html` and `panel.html` each contain exactly one CSP meta tag equal to the built-in policy, and contain no inline scripts, `<base>`, `<iframe>`, `<object>`, `<embed>` or `http://` / `https://` URLs.
- REQ-066: The Blobby and sheet windows cannot make `http`, `https`, `ws` or `wss` requests, cannot navigate away, and cannot open new windows. Only the main process talks to the network.
- REQ-067: At launch the four orbit buttons are not visible (even if the window starts focused). Afterwards they are visible only as described in REQ-068, REQ-069 and REQ-075.
- REQ-068: When the Blobby window has focus, or the owner clicks Blobby, the four orbit buttons are visible.
- REQ-069: When the Blobby window loses focus (click on the side sheet, another app or the desktop), the orbit buttons hide, including while the side sheet is open, unless the pointer is over Blobby or a button (REQ-075).
- REQ-070: Hidden orbit buttons cannot be reached by Tab, cannot take focus, cannot be clicked, and show no hover. Clicks over their old positions pass through to the desktop, including right after they hide with no mouse move.
- REQ-071: Blobby can be reached by Tab, and Enter or Space on Blobby toggles the side sheet like a click. Focusing Blobby shows the orbit buttons, and they are then tabbable in order.
- REQ-072: Hovering a visible orbit button shows its tip in Blobby's bubble. When the buttons hide, no button tip stays in the bubble.
- REQ-073: Clicking Blobby without dragging toggles the side sheet; dragging moves him.
- REQ-074: The minimise and close buttons follow the same show and hide rule as the orbit buttons (REQ-067 to REQ-070, REQ-075): hidden at launch, visible when they would show for the orbit buttons, and clicks over them pass through while hidden.
- REQ-075: Hovering Blobby or one of the visible buttons also shows the orbit buttons and minimise and close, without a click or focus. When the pointer leaves Blobby and the buttons, or leaves the window, they hide after a short grace delay (about 0.7 s) so the pointer can cross the gaps, unless the window has focus. A hidden button position is not a hover target.

## Settings tab

- REQ-075: Settings has a "Show" checkbox next to the secret box. Ticked, the secret shows as text; unticked, it shows as dots.
- REQ-076: Every time Settings opens, the secret box is masked and "Show" is unticked, even if it was shown the last time.
- REQ-077: Settings shows "Blobby <app version>" and a look line: "Look <first 7 characters of the look version> (downloaded)" when a downloaded look is running, or "Look (built in)" when the built-in look is running.
- REQ-078: Settings has a "Check for a new look now" button. It fetches a newer look at once using the same download, hash, size, CSP, https-host and folder checks as the scheduled check (REQ-055, REQ-058, REQ-065). It does not check for installer updates.
- REQ-079: After the button runs, Settings shows one of: "You're on the latest look", "New look ready. It switches when you close this sheet", "I need an app update first", "A check is already running. Try again soon.", or the failure message "I couldn't check for a new look. Check your internet and try again." While it runs, the button is disabled and shows "Checking...".
- REQ-080: A look found by the button is not applied while the side sheet is open. It is applied when the sheet closes (REQ-056). Text typed in Settings (link and secret) is not lost by a check.
- REQ-081: Scheduled and manual look checks share one in-progress flag, so two checks never run at once. While a check is running, pressing the button (again, or during a scheduled check) starts no second check or download. The press shows "A check is already running. Try again soon." and the button is enabled again.
- REQ-082: `apiLevel` in `preload.js` and `API_LEVEL` in `ui-update.js` are both 4 and equal. A level-3 app does not load a level-4 look (REQ-059).
- REQ-083: If the app does not offer `getVersions` or `checkUiNow`, Settings hides the version lines and the button respectively, and still saves the link and secret normally.
- REQ-084: `Code.gs` replies with a different message for each case: (a) the default secret is still in Code.gs, (b) no token was sent, (c) a token was sent but does not match. The default-secret case (a) wins even if a token is sent. The replies still include `scriptVersion` (REQ-062). The version is raised to 2 by REQ-106.
- REQ-085: The `package.json` version is higher than 1.2.0 (now 1.3.0), so the installer release updates installed apps.
- REQ-086: The version and manual-check calls never return the secret or the link, and never log them. Only the app version, the look version (first 7 characters) and its source, or a check status, are returned.

## Gmail directly (second engine)

- REQ-087: Settings offers an engine choice: Apps Script or Gmail directly. The default is Apps Script (any other or missing saved value reads as Apps Script). The choice is saved in `config.json` and is still set after restart. Saving the link and secret does not reset it.
- REQ-088: With the Apps Script engine, behaviour is unchanged: link, secret, the five actions and the script-version warning work as before, and the startup `status` call runs only for this engine.
- REQ-089: Settings has boxes for the Google client ID and client secret. Saving stores them encrypted. Settings shows the client ID back but never the client secret or a token. Pressing Save or Connect with the saved client ID and an empty secret box keeps the saved secret. Saving a different client ID drops the old sign-in.
- REQ-090: "Connect Gmail" opens the Google sign-in page in the normal browser using desktop OAuth: loopback listener on 127.0.0.1 on a random port (49152 to 65534), PKCE (S256) and a `state` check. The listener accepts one matching request, then closes, and times out after about 5 minutes. If the random port is taken, Connect fails with a "try again" message.
- REQ-091: Only the `gmail.modify` scope is requested.
- REQ-092: The refresh token is stored only encrypted with Electron `safeStorage` in the user data folder. If encryption is not available, nothing is stored, the sign-in page is not opened, and Blobby says why in plain words. Access tokens are never written to disk.
- REQ-093: When connected, Settings shows "Connected as <address>". "Disconnect" calls Google's revoke endpoint, deletes the stored token and shows "Not connected". The client ID and secret are kept unless the owner ticks "forget" in the same step, which clears them too. If revoke fails, the local token is still removed.
- REQ-094: On the direct engine, `status`, `preview`, `sort`, `undo` and `changes` return the same fields the side sheet reads today (`account`, `scanned`, `counts`, `samples`, `items` (each with `unread`, see REQ-106), `wouldMove`, `moved`, `runId`, `restored`, `note`, label counts), so the sheet shows them unchanged.
- REQ-095: For the same input, the direct engine's `classify.js` gives the same decision and rule as `Code.gs`. A parity test fails if they differ.
- REQ-096: The Gmail client offers only: list threads, get thread (metadata), modify labels (add one of the four `ai-*` labels and remove `INBOX`; undo the reverse), list labels, get label, create label (only the four `ai-*` names), get profile. It has no trash, delete, spam, send, draft-send or unsubscribe call. A test scans the module source for those endpoints.
- REQ-097: Every direct move is appended to the local move log before the next thread is processed. If one thread fails, the run continues, the failure is counted and reported, and the successful moves stay logged and undoable. If the run cannot continue (sign-in revoked or missing, consent needed, no internet, quota) or the log cannot be written, the run stops with a plain error that says how many moved and that Undo puts them back.
- REQ-098: Direct undo restores the latest run not yet undone (removes the `ai-*` label, adds `INBOX`) and records it as undone by appending to the log. It does not touch runs made through Apps Script.
- REQ-099: Direct `changes` returns the latest 200 moves from the local log, newest first, with undone moves marked.
- REQ-100: Main-process network calls from the new modules go only to `script.google.com`, `oauth2.googleapis.com` and `gmail.googleapis.com`. A test fails if another host appears in them (the test also allows `accounts.google.com`, `mail.google.com` and the `www.googleapis.com` scope string, which are never fetched).
- REQ-101: Direct-engine errors come back as plain text with a next step for: not connected, sign-in cancelled or timed out, token revoked or expired (reconnect), no internet, Google quota or rate limit (retry later). Unknown errors give a generic text with no token or URL in it.
- REQ-102: Gmail access never starts until the owner presses Connect, and never runs while the engine is Apps Script, except sign-in state checks.
- REQ-103: If the app lacks the new Google bridge calls, Settings hides the new controls and still saves the link and secret.
- REQ-104: `docs/SETUP.md` has a step-by-step Google Cloud setup ("Part 1b"). No client ID, client secret, token or Google project detail is in the repo.
- REQ-105: Every new module is listed in `package.json` `build.files`. A test (`test-main-ui.js`) checks that each local `require` in `main.js`, and in the modules it loads, is in `build.files`.
- REQ-106: Every preview item, from both `Code.gs` (`scan_`/`summarise_`) and the direct engine (`sorter.js`), carries a boolean `unread`. It is true when the thread has at least one unread message (Apps Script: `isUnread()`; direct: `UNREAD` label on any message), otherwise false. An item from an older script with no `unread` is treated as false. It adds no Gmail request and does not change the scan size (REQ-023).
- REQ-107: The preview side sheet shows an "Unread N" chip after the category chips. N is the number of scanned items with `unread` true, in every category including "Staying in inbox". Picking it lists exactly those items. Other chips and "To move" list and count as before, and an unread item still appears under its own category. Counts in the title, `wouldMove` and the "Sort these N" button do not change.
- REQ-108: The "What I sorted" log has no Unread chip. Opening it after the Unread chip was picked in the preview shows the full log (filter reset to "all"), not an empty list.
