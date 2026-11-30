# Blobby requirements

What Blobby does today, as testable statements. Written from the current code and tests.
Changed only by `/build-feature`, in the same PR as the code. Planned changes live in
`plans/<slug>/requirements-changes.md`. IDs are never reused.

## Safety

- REQ-001: Sorting only adds a label and removes the thread from the Inbox. It never deletes, marks spam, unsubscribes or sends.
- REQ-002: Every move is logged (run, time, thread, from, subject, label, rule) so it can be undone.
- REQ-003: Undo puts the latest not-yet-undone run back in the Inbox and removes the label.
- REQ-004: Preview changes nothing.
- REQ-005: Every sorter call needs the secret. A wrong or missing secret, or the unchanged default secret, returns an error and does nothing. Each of the three cases returns a different plain message (see REQ-084).
- REQ-006: The app only sends the five known actions, and only to a `script.google.com` HTTPS address. Downloaded UI files cannot add actions or change this list.
- REQ-007: The app opens only Gmail links in the browser.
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
- REQ-033: The preview lists each thread with label, from, subject and rule, filterable by label.
- REQ-034: Clicking a row opens that email in Gmail.
- REQ-035: After a sort, the owner can undo the batch, after a second confirming press.
- REQ-036: The log shows the latest 200 moves, newest first, with undone moves struck through.
- REQ-037: With no saved link, the app opens Settings on first start.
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
- REQ-060: `preload.js`, `main.js` and the action list always come from the installed app, never from downloaded files. The secret is sent only to Google.
- REQ-061: When an app update has downloaded, a "Restart to update" button appears near Blobby, whether or not the Blobby window has focus. Pressing it closes Blobby and installs the update. The button never appears, and a press does nothing, in a non-installed run (Start-Blobby.bat).
- REQ-062: Every `Code.gs` reply, including error replies, includes `scriptVersion`.
- REQ-063: If a valid reply from the script has no `scriptVersion`, or one lower than the app expects, Blobby tells the owner once per session that the script is out of date. Work is not blocked. Network errors and non-JSON replies give no warning.
- REQ-064: `docs/RELEASING.md` describes the UI-merge path, the "Restart to update" button and the script-version warning, including that bumping `SCRIPT_VERSION` makes every PC warn until the new Code.gs is redeployed. It also describes the apiLevel 3 release order (merge, tag the installer promptly; old apps keep the old look and say they need an app update).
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
- REQ-082: `apiLevel` in `preload.js` and `API_LEVEL` in `ui-update.js` are both 3 and equal. A level-2 app does not load a level-3 look (REQ-059).
- REQ-083: If the app does not offer `getVersions` or `checkUiNow`, Settings hides the version lines and the button respectively, and still saves the link and secret normally.
- REQ-084: `Code.gs` replies with a different message for each case: (a) the default secret is still in Code.gs, (b) no token was sent, (c) a token was sent but does not match. The default-secret case (a) wins even if a token is sent. The replies still include `scriptVersion` (REQ-062). `SCRIPT_VERSION` is not changed.
- REQ-085: The `package.json` version is higher than 1.1.0 (now 1.2.0), so the installer release updates installed apps.
- REQ-086: The version and manual-check calls never return the secret or the link, and never log them. Only the app version, the look version (first 7 characters) and its source, or a check status, are returned.
