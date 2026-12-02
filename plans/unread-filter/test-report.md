# Test report: unread-filter

Generated 2026-12-02 by scripts/make-test-report.js from a real run.

Verdict: READY
Files: 18. Named checks: 439. Failing files: none.

## Requirements built or changed

| Requirement | Change | Covered | Tests |
|---|---|---|---|
| REQ-033 | change | yes | test-panel-unread.js |
| REQ-084 | change | yes | test-code-gs.js |
| REQ-094 | change | yes | test-direct-e2e.js |
| REQ-106 | add | yes | test-code-gs.js, test-main-ui.js |
| REQ-107 | add | yes | test-panel-unread.js |
| REQ-108 | add | yes | test-panel-unread.js |

## Test files

| File | Result | Checks | Summary |
|---|---|---|---|
| test-app-update.js | pass | 14 | - |
| test-classify.js | pass | - | all passed (106 checks, 49776 parity fixtures) |
| test-code-gs.js | pass | 27 | - |
| test-direct-e2e.js | pass | 7 | all 7 passed |
| test-gmail-client.js | pass | - | all passed (72 checks) |
| test-google-auth.js | pass | - | ok: 131 checks |
| test-main-gmail.js | pass | 58 | 58 tests, 0 failed |
| test-main-ui.js | pass | 54 | 54 tests, 0 failed |
| test-manifest.js | pass | 15 | - |
| test-move-log.js | pass | - | all passed (33 checks) |
| test-orbit.js | pass | 40 | all 40 passed |
| test-panel-settings.js | pass | 79 | all 79 passed |
| test-panel-unread.js | pass | 19 | all 19 passed |
| test-report.js | pass | 13 | all passed |
| test-rules.js | pass | 43 | all passed |
| test-script-version.js | pass | 7 | - |
| test-sorter.js | pass | - | passed all 296 checks |
| test-ui-update.js | pass | 63 | 63 tests, 0 failed |

## Failures

None.

## Every named check

### test-app-update.js

- pass: REQ-050 update interval is 4 hours (not 6)
- pass: REQ-050 checks for updates at start as well as on the timer
- pass: REQ-050 install on quit stays as backup
- pass: REQ-061 update-downloaded sends update-ready to the Blobby window
- pass: REQ-061 IPC app:restart-update exists and calls quitAndInstall
- pass: REQ-061 restart only works when packaged (never in Start-Blobby.bat run)
- pass: REQ-061 preload exposes onUpdateReady listening to update-ready
- pass: REQ-061 preload exposes restartToUpdate sending app:restart-update
- pass: REQ-082 preload exposes apiLevel equal to API_LEVEL in ui-update.js
- pass: REQ-085 package.json version is 1.3.0, higher than 1.2.0 (lockfile agrees)
- pass: REQ-061 index.html has a Restart to update button, hidden by default
- pass: REQ-061 renderer.js uses onUpdateReady to show and restartToUpdate on click
- pass: REQ-065 index.html has no inline script and no inline event handlers
- pass: REQ-065 index.html CSP meta tag is unchanged (built-in string)

### test-code-gs.js

- pass: REQ-062 SCRIPT_VERSION is a positive integer (value 2)
- pass: REQ-062 source has bump comment near SCRIPT_VERSION
- pass: REQ-062 status reply has scriptVersion
- pass: REQ-062 preview reply has scriptVersion
- pass: REQ-062 sort reply has scriptVersion
- pass: REQ-062 undo reply has scriptVersion
- pass: REQ-062 changes reply has scriptVersion
- pass: REQ-062 error reply after valid secret has scriptVersion
- pass: REQ-062 wrong-token reply has scriptVersion (spec choice)
- pass: REQ-062 reply keeps its own fields
- pass: REQ-084 (a) placeholder secret + token sent -> "not been set yet" message, nothing runs
- pass: REQ-084 (a) placeholder secret + the placeholder itself as token still refused
- pass: REQ-084 (a) placeholder secret + no token -> still message (a)
- pass: REQ-084 (b) no token -> "sent no secret" message, nothing runs
- pass: REQ-084 (b) empty token counts as no token
- pass: REQ-084 (c) wrong token -> "does not match" message, nothing runs
- pass: REQ-084 the three messages differ
- pass: REQ-084 old single message is gone
- pass: REQ-084 each error reply has scriptVersion 2
- pass: REQ-005 error replies never contain the real secret
- pass: REQ-005 correct secret still works and runs the action
- pass: REQ-084 / REQ-106 SCRIPT_VERSION is the integer 2 (raised by REQ-106)
- pass: REQ-106 scan_ row: unread thread gives unread true, read thread gives false
- pass: REQ-106 preview items carry a boolean unread (true and false)
- pass: REQ-106 summarise_: row with no unread gives false (older data)
- pass: REQ-106 summarise_: unread keep item is true too
- pass: REQ-106 unread does not change counts, wouldMove or samples

### test-direct-e2e.js

- pass: REQ-087, REQ-094: direct engine preview returns the fields the sheet reads and reaches Gmail only
- pass: REQ-096/099: direct engine preview makes no write call (no POST, PUT, PATCH, DELETE) and no label creation
- pass: REQ-096/099: preview leaves the move log empty (no file written, or an empty one)
- pass: REQ-096: preview twice in a row still makes no write call
- pass: REQ-087: status and changes on the direct engine make no write call either
- pass: REQ-088: on the script engine preview goes to script.google.com only, never to Gmail
- pass: REQ-087: with no engine setting the old behaviour holds: direct code is not reached

### test-main-gmail.js

- pass: REQ-087 engine:get is "script" for an old config.json without engine
- pass: REQ-087 engine:get is "script" with no config file, and for an unknown stored value
- pass: REQ-087 engine:set "direct" returns true, persists in config.json and keeps link and secret
- pass: REQ-087 engine:set persists across a restart (new instance reads the same file)
- pass: REQ-087 engine:set can go back to "script"
- pass: REQ-087 engine:set with anything else returns false and changes nothing
- pass: REQ-087 cfg:set keeps engine (and other keys) while updating link and secret
- pass: REQ-087 cfg:set on a config with no engine does not invent one that switches the engine
- pass: REQ-060 cfg:set does not write any Google secret from the renderer into config.json
- pass: REQ-088 script engine: callApi uses fetch to the script link, sorter never touched, reply unchanged
- pass: REQ-088 script engine: still needs link and secret, same message
- pass: REQ-088 script engine: the script-version warning still shows (reply has no scriptVersion)
- pass: REQ-006/088 an unknown action is refused on both engines, no fetch, no sorter call
- pass: REQ-087 direct engine: each of the five actions goes to the sorter, no fetch, reply unchanged
- pass: REQ-087 direct engine: no link or secret needed
- pass: REQ-088 direct engine: no script-version warning
- pass: REQ-087 direct engine: a throwing sorter becomes { error } with plain text, never a throw
- pass: REQ-087 engine:set takes effect at once for callApi (no restart)
- pass: REQ-087 one sorter for the whole app life (replied-to cache and run mutex live in it)
- pass: REQ-087 wiring: log file is move-log.jsonl in the user data folder; auth gets dir and safeStorage
- pass: REQ-087 the sort button on the direct engine shows the preview view and errors show as error view
- pass: REQ-088 startup: script engine with link and secret makes the one status call
- pass: REQ-088/102 startup: direct engine makes no status call, no fetch, no sorter, no Gmail, no token call
- pass: REQ-102 startup on the script engine: no Gmail call and no token even when connected
- pass: REQ-102 no Gmail call while the engine is script, whatever the IPC does except Connect
- pass: REQ-091 main passes getToken: first call asks for gmail.modify, a forced call passes { force: true } on
- pass: REQ-091 gmail-client asks getToken({ force: true }) on its 401 retry, and not on the first try
- pass: REQ-037 first start: no link and no Google client or connection opens Settings (first: true)
- pass: REQ-037 first start: no config file at all also opens Settings
- pass: REQ-037 first start: a saved link keeps Settings closed
- pass: REQ-037 first start: a saved Google client ID (not connected) keeps Settings closed
- pass: REQ-037 first start: a Google connection keeps Settings closed
- pass: REQ-037 first start: the Google check is a local state read (no connect, no token, no Gmail)
- pass: REQ-007 open:mail still opens a Gmail mail link
- pass: REQ-007 open:mail refuses other links, including a sign-in URL sent by the renderer
- pass: REQ-007 google:connect opens exactly the URL main got from beginConnect, before sign-in finishes
- pass: REQ-007 google:connect ignores any argument from the renderer
- pass: REQ-007 google:connect never opens a URL that is not the Google sign-in page
- pass: REQ-007 google:connect does not open the browser when sign-in is blocked (no encryption) and says why
- pass: REQ-007 google:connect does not open the browser with an empty URL (no client saved)
- pass: REQ-090 google:connect passes a cancelled or timed-out sign-in on as { ok:false, error } and opens nothing more
- pass: REQ-089 google:status connected: returns flag, client ID, address from the profile; nothing else
- pass: REQ-093 google:status not connected: address is null and Gmail is not called
- pass: REQ-089 google:status with nothing saved
- pass: REQ-093 google:status when the profile call fails: address null, error text, no secret
- pass: REQ-089 google:save-client stores through google-auth and replies with the client ID only
- pass: REQ-089 google:save-client does not put the secret in config.json or any file in the user data folder
- pass: REQ-089 google:save-client passes a failure on as { ok:false, error } and still leaks nothing
- pass: REQ-089 google:save-client with bad input from the renderer does not throw and does not save
- pass: REQ-093 google:disconnect: default keeps the client ID and secret (forget false)
- pass: REQ-093 google:disconnect with forget true passes it on; a failed revoke still replies ok
- pass: REQ-060 no google:* reply and no engine reply contains the secret or a token (hostile stubs)
- pass: REQ-060 nothing is logged with the secret or a token while the google:* handlers run
- pass: REQ-060 main.js source: no console call mentions a secret, token or client secret
- pass: REQ-100 main.js names no host outside script.google.com, oauth2.googleapis.com, gmail.googleapis.com, accounts.google.com, mail.google.com
- pass: REQ-087/089/093 preload bridges each of the six channels with the right argument
- pass: REQ-007 preload offers no bridge that opens a sign-in URL or reads a secret (googleConnect takes no URL)
- pass: REQ-082 preload keeps every existing bridge call

### test-main-ui.js

- pass: REQ-056 main.js uses pickUiDir and requires ui-update.js
- pass: REQ-056 index.html and panel.html load from the picked dir, not a fixed path
- pass: REQ-060 preload.js stays built-in (path.join(__dirname, "preload.js"))
- pass: REQ-060 main.js never loads preload.js or main.js from the cache
- pass: REQ-055 clearCacheOnAppChange is called before pickUiDir, with userData and app version
- pass: REQ-056 UI check runs at start and on the 4 h timer
- pass: REQ-056 no reload while busy or while the panel is open
- pass: REQ-056 a new UI reloads both windows (two loadFile calls beyond window creation)
- pass: REQ-056 message "I've got a fresh look." when a new UI is applied
- pass: REQ-059 api-level failure shows an "app needs updating" message
- pass: REQ-057 other (non-silent) failures show a fallback message; silent ones do not
- pass: REQ-066 UI windows use the dedicated partition persist:blobby-ui
- pass: REQ-066 onBeforeRequest on that session cancels http, https, ws, wss
- pass: REQ-066 default session (electron-updater) is not blocked
- pass: REQ-066 will-navigate is prevented on both windows
- pass: REQ-066 setWindowOpenHandler denies new windows on both windows
- pass: REQ-066 open:mail stays limited to Gmail URLs
- pass: REQ-063 EXPECTED_SCRIPT_VERSION is 2 (REQ-106 bump) and a manifest expectedScriptVersion overrides it
- pass: REQ-063 main.js requires script-version.js and calls isScriptOutdated inside callApi
- pass: REQ-063 isScriptOutdated runs after the JSON parse, not in the network-error path
- pass: REQ-063 status is called once at start (config present)
- pass: REQ-006/060 ACTIONS is still the five fixed actions
- pass: REQ-007 the secret is only used in callApi to script.google.com
- pass: REQ-063 behaviour: reply with no scriptVersion warns once per session, reply unchanged
- pass: REQ-063 behaviour: scriptVersion lower than expected warns
- pass: REQ-063 behaviour: scriptVersion equal to expected does not warn
- pass: REQ-063 behaviour: error reply with a current scriptVersion does not warn
- pass: REQ-063 behaviour: network failure (no reply) is not "outdated" and does not use up the one warning
- pass: REQ-063 behaviour: non-JSON reply does not warn
- pass: REQ-063 behaviour: warning never blocks the action
- pass: REQ-006 behaviour: unknown action is refused without a network call
- pass: REQ-077 ui:versions is registered and returns app version, 7-char look code and source (cache)
- pass: REQ-077 ui:versions with a null manifest (built in) gives ui null and does not throw
- pass: REQ-086 ui:versions returns no secret, url or config
- pass: REQ-077/086 preload exposes getVersions and checkUiNow via ipcRenderer.invoke, no arguments passed on
- pass: REQ-079 ui:check-now: nothing new gives status latest and pendingUi stays false
- pass: REQ-078/080 ui:check-now: new look gives ready, sets pendingUi, uses the existing checkAndInstall once
- pass: REQ-078 ui:check-now passes a short retryMs so the button does not wait 30 s
- pass: REQ-080 ui:check-now never applies the look while the sheet is open; applies on hide
- pass: REQ-080 ui:check-now does not reload even when the panel is hidden (apply is left to the hide event)
- pass: REQ-079 ui:check-now: look already fetched but not yet applied (changed false, pendingUi true) gives ready
- pass: REQ-079 ui:check-now: api-level failure gives needs-app-update
- pass: REQ-079 ui:check-now: other failures (fetch, hash, silent or not) give failed, never throw
- pass: REQ-079 ui:check-now: a thrown error gives failed
- pass: REQ-081 ui:check-now: a second press during a run returns busy and starts no second download
- pass: REQ-081 ui:check-now: busy flag is cleared after success, after failure and after a throw
- pass: REQ-086 ui:check-now takes no input, returns only status, and logs nothing with the secret
- pass: REQ-078 manual check adds no second download path: main.js calls checkAndInstall from ui:check-now
- pass: REQ-105 build.files lists every new module and still lists the old files
- pass: REQ-105 every local require() in main.js, and in the modules it loads, is in build.files
- pass: REQ-105 main.js loads the engine modules (so the check above has something to check)
- pass: REQ-105 the check fails when a module is removed from build.files
- pass: REQ-105 every new module loads under plain node without electron and without network
- pass: REQ-105 no new npm dependency

### test-manifest.js

- pass: REQ-053 makeManifest returns uiVersion, apiLevel, expectedScriptVersion, files
- pass: REQ-053 makeManifest hashes match the file contents (sha256 hex)
- pass: REQ-053 hash changes when a file changes
- pass: REQ-053 makeManifest ignores extra files in the folder
- pass: REQ-062 expectedScriptVersion equals SCRIPT_VERSION in Code.gs
- pass: REQ-053 missing UI file throws
- pass: REQ-053 CLI script exists
- pass: REQ-053 CLI writes four UI files and ui-manifest.json into a new folder
- pass: REQ-053 CLI refuses an existing output folder and leaves it unchanged
- pass: REQ-053 publish-ui.yml path filter has the four UI files, Code.gs and the manifest script
- pass: REQ-053 publish-ui.yml triggers on push to main and has contents: write
- pass: REQ-053 publish-ui.yml does not force push or build an installer
- pass: REQ-054 publish-ui.yml runs every test file before the publish step
- pass: REQ-054 publish-ui.yml tests run before the manifest script and ui-published checkout
- pass: REQ-054 every test file in test/ is run by test.yml and publish-ui.yml

### test-orbit.js

- pass: REQ-067: .orb is hidden by default (opacity 0, visibility hidden)
- pass: REQ-068: body.show-orbit .orb is visible
- pass: REQ-070: hidden fade delays visibility, shown state does not
- pass: REQ-071: Blobby svg is keyboard focusable with role=button
- pass: REQ-061: #upd is not tied to the show-orbit class
- pass: REQ-031: all four orbit buttons still exist with their commands
- pass: REQ-067: class absent after load even when the window reports focus
- pass: REQ-068: window focus shows the buttons
- pass: REQ-068: svg mousedown shows buttons and calls window.focus()
- pass: REQ-068/071: focusin on the svg shows the buttons
- pass: REQ-071: focusin on an orb shows the buttons
- pass: REQ-069: blur hides the buttons
- pass: REQ-067: a mood message keeps the body class (not on #stage)
- pass: REQ-072: blur clears a button tip from the bubble
- pass: REQ-072: blur keeps a normal message
- pass: REQ-072: a message after a tip is not cleared by blur
- pass: REQ-070: blur with nothing under the mouse calls ignore(true)
- pass: REQ-070: when the buttons hide with nothing under the pointer, ignore(true) is called (fade window)
- pass: REQ-070: mousemove over a hidden orb does not catch clicks
- pass: REQ-074: .tiny is hidden by default and shown under body.show-orbit
- pass: REQ-074: mousemove over hidden minimise/close does not catch clicks
- pass: REQ-074: minimise/close catch clicks when shown, and release them once the buttons hide
- pass: REQ-075: hovering Blobby (no focus, no click) shows the buttons
- pass: REQ-075: hovering a hidden button position does not show the buttons
- pass: REQ-075: leaving Blobby hides the buttons after a short grace delay
- pass: REQ-075: re-entering Blobby or a button within the grace delay keeps them shown
- pass: REQ-075: the pointer leaving the window starts the grace delay
- pass: REQ-075: focus keeps the buttons shown after the pointer leaves; blur then hides them
- pass: REQ-069/075: blur while the pointer is over Blobby keeps the buttons until the pointer leaves
- pass: REQ-070: focus with the mouse over an orb calls ignore(false)
- pass: REQ-070: blur before any mouse move does not throw or call ignore
- pass: REQ-073: click without moving calls toggle, not moveBy
- pass: REQ-073: dragging calls moveBy, not toggle
- pass: REQ-071: Enter on the svg toggles the sheet
- pass: REQ-071: Space on the svg toggles the sheet
- pass: REQ-071: other keys on the svg do not toggle
- pass: REQ-071: Enter on an orb does not toggle the sheet
- pass: REQ-061: #upd is never hidden by blur or focus
- pass: REQ-061: #upd stays hidden until an update is ready, regardless of focus
- pass: REQ-031: clicking an orb still runs its command

### test-panel-settings.js

- pass: REQ-075: Settings has a Show checkbox; secret starts masked
- pass: REQ-075: ticking Show makes the secret text; unticking masks it again
- pass: REQ-075: Show keeps the secret value
- pass: REQ-076: reopening Settings after Show gives a masked, unticked box
- pass: REQ-075: Show works even when getVersions and checkUiNow are missing
- pass: REQ-077: shows Blobby app version and downloaded look code
- pass: REQ-077: built-in look shows "Look (built in)" with no code
- pass: REQ-077: source builtin hides any code even if ui is set
- pass: REQ-077/083: if getVersions throws, version lines are hidden and Settings still shows
- pass: REQ-078: Settings has a "Check for a new look now" button with a status line
- pass: REQ-078/081: click calls checkUiNow once, shows Checking... and disables the button
- pass: REQ-079: status latest shows "You're on the latest look" and re-enables the button
- pass: REQ-079: status ready shows "New look ready. It switches when you close this sheet" and re-enables the button
- pass: REQ-079: status needs-app-update shows "I need an app update first" and re-enables the button
- pass: REQ-079: status failed shows a plain failure message and re-enables the button
- pass: REQ-079: a thrown error shows the failure message and re-enables the button
- pass: REQ-079/081: status busy shows "A check is already running. Try again soon." and re-enables the button
- pass: REQ-079: a new result replaces the old status text
- pass: REQ-080: typed link and secret stay in the boxes during and after a check
- pass: REQ-083: no getVersions -> no version lines; button still there
- pass: REQ-083: no checkUiNow -> no check button or status; version lines still there
- pass: REQ-083: neither function -> plain Settings that still saves link and secret
- pass: REQ-083: Save still works with both functions present
- pass: REQ-087: Settings shows an engine choice: Apps Script and Gmail directly
- pass: REQ-087: default engine is Apps Script (script radio on, direct off)
- pass: REQ-087: a saved direct engine shows Gmail directly selected
- pass: REQ-087: opening Settings does not change the engine
- pass: REQ-087: choosing Gmail directly then Save sends engineSet("direct") and nothing else
- pass: REQ-087: choosing Apps Script again sends engineSet("script") last
- pass: REQ-087: leaving the engine alone and pressing Save sends no wrong engine
- pass: REQ-087/088: old link and secret boxes are kept next to the new controls and Save still sends them
- pass: REQ-089: Settings has a client ID box and a client secret box (secret masked)
- pass: REQ-089: the saved client ID is shown back
- pass: REQ-089: the client secret box is empty and says "saved" when a client is stored
- pass: REQ-089: no placeholder "saved" and an empty box when nothing is stored
- pass: REQ-089/060: a secret or token in a status reply is never shown or put in a box
- pass: REQ-089: the client secret has a Show checkbox that unmasks and masks it
- pass: REQ-075/089: the old Show box still controls only the link secret
- pass: REQ-089: Save with a typed client ID and secret calls googleSaveClient with both
- pass: REQ-089: Save with no client ID typed does not call googleSaveClient
- pass: REQ-089: Save with the saved client ID and an empty secret box does not call googleSaveClient
- pass: REQ-089: Connect with the saved client ID and an empty secret box does not call googleSaveClient
- pass: REQ-089: Save with the saved client ID and a typed secret still calls googleSaveClient
- pass: REQ-089: Save with a changed client ID and an empty secret still calls googleSaveClient
- pass: REQ-089: after a good save the client secret box is emptied (never kept in the page)
- pass: REQ-089: a save error from main is shown in plain words and the typed ID stays
- pass: REQ-093: not connected shows "Not connected", a Connect Gmail button and no active Disconnect
- pass: REQ-093: connected shows "Connected as <address>" and an active Disconnect
- pass: REQ-093: connected but address unknown still says connected, never "undefined" or "null"
- pass: REQ-093: Connect Gmail calls googleConnect once, disables itself while waiting, then shows Connected as
- pass: REQ-093: Connect Gmail with a typed client ID saves it first, then connects
- pass: REQ-093: a failed Connect shows main's plain error, stays "Not connected" and re-enables the button
- pass: REQ-093: a Connect that throws shows a plain message and re-enables the button
- pass: REQ-093: Disconnect has a "forget" choice that is OFF by default
- pass: REQ-093: Disconnect with the default keeps the client ID and secret (forget false), then shows Not connected
- pass: REQ-093: Disconnect with "forget" ticked sends forget true and clears the client ID box
- pass: REQ-093: a failed revoke (ok true, revoked false) still shows Not connected
- pass: REQ-093: googleStatus carrying an error shows that plain text and still shows Connected
- pass: REQ-087: help text says the two engines keep separate logs and undo works only on the active engine's own runs
- pass: REQ-103: bridge without engineGet hides every new control; link and secret still save
- pass: REQ-103: bridge without engineSet hides every new control; link and secret still save
- pass: REQ-103: bridge without googleStatus hides every new control; link and secret still save
- pass: REQ-103: bridge without googleSaveClient hides every new control; link and secret still save
- pass: REQ-103: bridge without googleConnect hides every new control; link and secret still save
- pass: REQ-103: bridge without googleDisconnect hides every new control; link and secret still save
- pass: REQ-103: an old bridge (no Google calls, no version calls) shows plain Settings that saves
- pass: REQ-103: with the bridge, no Google call is made while Settings is closed
- pass: REQ-103/083: googleStatus failing leaves Settings usable (link and secret save, new boxes still there)
- pass: REQ-103/083: engineGet failing falls back to Apps Script selected
- pass: REQ-080/093: typed link, secret, client ID and client secret survive Connect, a slow status reply and a Connect error
- pass: REQ-080/093: typed text survives Disconnect and an engine pick
- pass: REQ-060/007: no UI file holds a client ID, client secret or token value
- pass: REQ-060: the UI never stores the client secret or a token (no localStorage, sessionStorage, cookie, console)
- pass: REQ-007/065: panel.js makes no network call and cannot open the sign-in page itself
- pass: REQ-065: panel.js builds the page with no innerHTML, eval or Function
- pass: REQ-065: panel.js names no web host except the Gmail mail link and the script placeholder
- pass: REQ-065: panel.html keeps the exact built-in CSP, one meta tag, no inline script or handler
- pass: REQ-065: the real panel.html and index.html pass the downloaded-UI CSP check
- pass: REQ-065: new Settings controls add no inline style attribute that needs more than the allowed style-src

### test-panel-unread.js

- pass: REQ-107 preview shows "Unread N" chip counting every category incl. keep
- pass: REQ-107 Unread chip comes after the category chips
- pass: REQ-107, REQ-033 picking Unread lists exactly the unread items (keep included)
- pass: REQ-107 an unread item still appears under its own category chip and To move
- pass: REQ-107 other chip counts are unchanged by unread
- pass: REQ-107 items with no unread field count 0; chip still shows
- pass: REQ-107 missing items gives "Unread 0" and does not throw
- pass: REQ-107 Unread shows rows with their own label tags
- pass: REQ-107 title and "Sort these N" are unchanged and stay on moving items
- pass: REQ-107 title for intent sort and Sort button remain based on moving
- pass: REQ-107 Sort button still runs sort-run after picking Unread
- pass: REQ-107 no unread among moving items: Unread still lists unread keep items, no Sort change
- pass: REQ-107 Unread label does not leak into label tags (NAMES unchanged)
- pass: REQ-108 log has no Unread chip
- pass: REQ-108 log after Unread was picked in preview shows the full log (filter reset to all)
- pass: REQ-108 log after Unread then sorted view then log is also full
- pass: REQ-108 log category chips still filter the log
- pass: REQ-107 reopening preview after the log starts at To move
- pass: REQ-107 panel.js still builds chips without innerHTML

### test-report.js

- pass: REPORT parseOutput reads ok and FAIL lines with their REQ ids
- pass: REPORT parseOutput keeps the last summary line
- pass: REPORT parseChanges reads add, change and delete rows
- pass: REPORT verdict READY when all pass and every requirement is covered
- pass: REPORT verdict READY WITH GAPS when a requirement has no passing test
- pass: REPORT deleted requirements are n/a, not gaps
- pass: REPORT verdict NOT READY when a file fails
- pass: REPORT a failing check does not count as coverage
- pass: REPORT markdown has verdict, requirement table and failures
- pass: REPORT html is escaped, self-contained and has no script or external link
- pass: REPORT html opens failing files
- pass: REPORT html has dark mode and a phone-width viewport
- pass: REPORT script only writes test-report.md and test-report.html inside the plan folder

### test-rules.js

- pass: Temu <x@temuemail.com> | AU$17.91 pending -> junk (3-9 junk sender) expected junk
- pass: Woolworths <a@woolworths.com.au> | Hundreds of ways to save this week -> junk (3-9 junk sender) expected junk
- pass: Uber <a@uber.com> | 50% off your next 5 trips -> junk (3-9 junk sender) expected junk
- pass: Uber <a@uber.com> | Your Saturday trip receipt -> keep (0 receipt, bill, code or security subject) expected keep
- pass: Medibank <a@marketing.medibank.com.au> | want to earn double Live Better Rewards points? -> junk (8a Medibank promo) expected junk
- pass: Medibank <a@marketing.medibank.com.au> | We're updating our Live Better Rewards T&Cs -> keep (0b Medibank account mail) expected keep
- pass: LinkedIn <a@linkedin.com> | Avinash wants to join your network -> junk (3-9 junk sender) expected junk
- pass: SSAA <a@ssaa.org.au> | Newsletter -> subs (1-5 subscription) expected subs
- pass: Medium <a@medium.com> | Daily Digest -> subs (1-5 subscription) expected subs
- pass: SBS <a@sbs.com.au> | Sport -> junk (3-9 junk sender) expected junk
- pass: Amazon <a@amazon.com.au> | Your order has shipped -> orders (6 Amazon order) expected orders
- pass: Amazon <a@amazon.com.au> | Deals you will love -> junk (6a Amazon non-order) expected junk
- pass: Amazon Music <a@amazonmusic.com> | New releases -> junk (3-9 junk sender) expected junk
- pass: Temu <orders@order.temu.com> | Your parcel is on the way -> orders (6 order sender) expected orders
- pass: AusPost <a@notifications.auspost.com.au> | Parcel update -> orders (6 order sender) expected orders
- pass: iiNet <a@iinet.net.au> | Your tax invoice -> keep (0 protected sender) expected keep
- pass: AGL <a@agl.com.au> | Your bill is ready -> keep (0 protected sender) expected keep
- pass: AGL <a@members.agl.com.au> | Switch to AGL mobile -> junk (9 AGL promo) expected junk
- pass: AGL <a@members.agl.com.au> | Your account is overdue -> keep (0 AGL account mail) expected keep
- pass: CBA <a@cba.com.au> | Alert -> keep (0 protected sender) expected keep
- pass: Google <a@accounts.google.com> | Security alert -> keep (0 protected sender) expected keep
- pass: Dan <a@dansnews.com.au> | Weekend deals -> junk (3-9 junk sender) expected junk
- pass: Dan <a@verify.danmurphys.com.au> | Your delivery code -> keep (0 protected sender) expected keep
- pass: PayPal <service@paypal.com.au> | Account notice -> keep (0 protected sender) expected keep
- pass: PayPal <a@news.paypal.com> | Send money fast -> junk (3-9 junk sender) expected junk
- pass: CEX <a@cex.io> | Weekly update -> keep (0 protected sender) expected keep
- pass: NT <a@nt.gov.au> | Permit -> keep (0 government) expected keep
- pass: Council <a@whittlesea.vic.gov.au> | Rates -> keep (0 protected sender) expected keep
- pass: Booking <a@booking.com> | You have a message from TocToc Suites -> keep (0a Booking.com stay mail) expected keep
- pass: Booking <a@booking.com> | Genius deals just for you -> junk (8b Booking.com promo) expected junk
- pass: Booking <a@booking.com> | Something odd -> review (11 Booking.com unclear) expected review
- pass: Gemini <google-gemini-noreply@google.com> | Gemini update -> junk (3-9 junk sender) expected junk
- pass: Calendar <calendar-notification@google.com> | Agenda for today -> review (11 daily agenda) expected review
- pass: Alerts <googlealerts-noreply@google.com> | Google Alert -> subs (1-5 subscription) expected subs
- pass: WV <a@worldvision.com.au> | Stories of hope -> subs (World Vision) expected subs
- pass: WV <a@worldvision.com.au> | Your sponsorship account -> review (11 World Vision account) expected review
- pass: Random <a@unknown-shop.com> | Big sale -> junk (10 Promotions tab) expected junk
- pass: Medibank <a@medibank.com.au> | Something -> review (11 Medibank unclear) expected review
- pass: Friend <friend@example.com> | Dinner? -> keep (0 protected sender) expected keep
- pass: Bob <bob@example.com> | Hi Gary -> keep (0 you have replied to this person or thread) expected keep
- pass: Bob <bob@example.com> | Hi Gary -> keep (personal mail, not matched) expected keep
- pass: News <n@unknown-news.com> | Weekly -> review (11 unrecognised bulk mail) expected review
- pass: Boss <a@sbs.com.au> | x -> keep (0 starred) expected keep

### test-script-version.js

- pass: REQ-063 missing scriptVersion is outdated
- pass: REQ-063 missing counts as 0 (expected 0 is not outdated)
- pass: REQ-063 lower version is outdated
- pass: REQ-063 equal version is not outdated
- pass: REQ-063 higher version is not outdated
- pass: REQ-063 non-number scriptVersion is outdated
- pass: REQ-063 error reply without version is outdated

### test-ui-update.js

- pass: REQ-055 package.json build.files lists ui-update.js and script-version.js and the four UI files
- pass: REQ-065 CSP constant equals built-in string
- pass: REQ-055 UI_FILES, SIZE_CAP, API_LEVEL, BASE exported
- pass: REQ-058 validUiVersion accepts 7-40 lowercase hex
- pass: REQ-058 validUiVersion rejects bad values
- pass: REQ-058 validFileName accepts only the four names
- pass: REQ-058 validFileName rejects path-like and unknown names
- pass: REQ-058 validUrl accepts https raw.githubusercontent.com
- pass: REQ-058 validUrl rejects wrong host, scheme, lookalikes
- pass: REQ-058 withinSizeCap: 1 MB ok, 1 MB + 1 rejected
- pass: REQ-055 verifyFile accepts matching hash, rejects tampered
- pass: REQ-065 checkCsp accepts a good page
- pass: REQ-065 current built-in index.html passes checkCsp
- pass: REQ-065 current built-in panel.html passes checkCsp
- pass: REQ-065 checkCsp rejects missing CSP
- pass: REQ-065 checkCsp rejects loosened CSP (unsafe-inline script)
- pass: REQ-065 checkCsp rejects loosened CSP (default-src *)
- pass: REQ-065 checkCsp rejects duplicate CSP
- pass: REQ-065 checkCsp rejects inline script
- pass: REQ-065 checkCsp rejects <base>
- pass: REQ-065 checkCsp rejects <iframe>
- pass: REQ-065 checkCsp rejects <object>
- pass: REQ-065 checkCsp rejects <embed>
- pass: REQ-065 checkCsp rejects http URL
- pass: REQ-065 checkCsp rejects https URL
- pass: REQ-065 checkCsp rejects HTTPS URL in upper case
- pass: REQ-055 validManifest accepts a good manifest
- pass: REQ-055 validManifest rejects bad shapes
- pass: REQ-055 good manifest and files are installed into ui/<uiVersion>/
- pass: REQ-055 files are fetched from the same <uiVersion>/ folder as the manifest
- pass: REQ-055 already-installed verified version: ok, not changed, files not refetched
- pass: REQ-055 tampered file is rejected and nothing is installed
- pass: REQ-057 hash failure is retried once (two attempts at the manifest)
- pass: REQ-057 retry delay goes through the injected sleep
- pass: REQ-057 one failed fetch then success: ok, no error
- pass: REQ-057 two failures with no cache: error, not silent
- pass: REQ-057 plain network error with a verified cache: silent
- pass: REQ-057 HTTP error with a verified cache: not silent
- pass: REQ-057 404 for the new folder (CDN lag) with a cache: not silent after retry
- pass: REQ-057 failed update keeps the previous good version and its files
- pass: REQ-059 higher apiLevel: reason api-level, nothing installed, no retry
- pass: REQ-059 equal apiLevel is accepted
- pass: REQ-058 bad uiVersion in latest.json is rejected, no folder made
- pass: REQ-058 invalid manifest is rejected
- pass: REQ-058 manifest naming a different uiVersion than latest.json is rejected
- pass: REQ-058 oversize file is rejected (size)
- pass: REQ-065 downloaded HTML with loosened CSP is rejected (csp), even with a matching hash
- pass: REQ-065 downloaded HTML with inline script is rejected (csp)
- pass: REQ-057 only the last good and the new version are kept after an install
- pass: REQ-055 pickUiDir with no cache returns built-in
- pass: REQ-055 pickUiDir returns the newest verified cache
- pass: REQ-055 pickUiDir falls back when a cached file is tampered
- pass: REQ-065 pickUiDir re-checks CSP: cached HTML with loosened CSP is skipped
- pass: REQ-055 pickUiDir falls back when a cached file is missing
- pass: REQ-055 pickUiDir falls back when the cache manifest is corrupt
- pass: REQ-059 pickUiDir skips a cache whose apiLevel is higher than the app
- pass: REQ-055 pickUiDir uses an older good cache when the newest is bad
- pass: REQ-055 clearCacheOnAppChange is exported
- pass: REQ-055 clearCacheOnAppChange: changed app version wipes userData/ui and writes .appver
- pass: REQ-055 clearCacheOnAppChange: same app version keeps the cache
- pass: REQ-055 clearCacheOnAppChange: first run (no .appver, no ui folder) writes the marker and does not throw
- pass: REQ-055 clearCacheOnAppChange: touches only userData/ui (config.json survives)
- pass: REQ-055 clearCacheOnAppChange: a cache installed after the wipe survives the next start of the same version
