# Blobby UI design

Describes what is built today ("Orbit" design). Updated at build time, in the same PR as the code.

## Principles

- Small and friendly: Blobby is a character, not a dashboard.
- Nothing changes without a preview the owner has seen.
- Every list row opens the email in Gmail.
- Plain words, no jargon.

## Blobby window

- 300×300 frameless, transparent, always on top, bottom right of the screen.
- Blobby is a green blob with moods: idle, thinking (fast bob), happy (hops), oops (squashed).
- A speech bubble above him shows short messages.
- Three round buttons orbit him: Preview (eye), Sort (sparkles), Review what I sorted (clipboard). A small gear opens Settings. Hovering a button shows what it does (REQ-031, REQ-072).
- The four round buttons are hidden at launch. They show when Blobby is hovered, clicked, focused or tabbed to (REQ-067 to REQ-069, REQ-075). They hide when the window loses focus and the pointer is not over Blobby or a button, and about 0.7 s after the pointer leaves them, so it can cross the gaps. Pressing a button opens the side sheet, which takes focus: the buttons stay while the pointer is still over them and hide once it moves away. Hidden buttons cannot be tabbed to, clicked or hovered, and clicks over them pass through (REQ-070).
- Blobby can be reached by Tab. Enter or Space toggles the side sheet like a click (REQ-071, REQ-073).
- Minimise and close buttons show and hide together with the round buttons (REQ-074).
- Drag Blobby to move him. A click without moving opens or closes the side sheet.
- Clicks pass through the transparent area.
- A "Restart to update" button sits near Blobby. It is hidden until an app update has downloaded, then shown, whether or not the window has focus (REQ-061). Pressing it restarts Blobby and installs the update. It never shows in a copy started with `Start-Blobby.bat`.

## Side sheet

A 700px-wide sheet beside Blobby (on the left, or the right if no room). Header with title and close button, optional filter chips, a table, and a footer.

| View | Content |
|---|---|
| Preview | Chips: To move, Junk, Subscriptions, Orders, To review, Staying in inbox, each with a count. After them, an "Unread N" chip lists the unread emails among the first 100 scanned (any category, also shown under their own chip). It is a view only: the title, counts and "Sort these N" do not change. It is not shown in "What I sorted" or the Log. Table: label, from, subject, why. Footer button "Sort these N". On the direct Gmail engine (app 1.5.0 and newer) the label tag is a button: press it to pick another standard label, "Leave in inbox", or "Other" and type your own label name (up to 40 characters; Gmail's own names such as Inbox or Spam are refused). Changed rows show a pencil mark, counts and chips follow (typed labels group under "Your labels"), and "Sort these N" sends the choices; a typed label is created in Gmail if missing. Choices last only until the next preview, and are not available on the Apps Script engine. |
| Sorted | Table of what moved. Footer "Undo this batch" (two presses to confirm). |
| Log | Latest 200 moves, newest first, chips by label, time column. Struck-through rows were put back. "Undo last batch". |
| Settings | Web app link and secret, and (app 1.3.0 and newer) the Gmail controls below. Settings is shown first on a fresh install only when there is no saved link and no Google connection. The secret box hides its text; a **Show** checkbox (unchecked on every open) reveals it on screen only (REQ-075, REQ-076). Under the form: "Blobby <app version>" and "Look <code> (built in or downloaded)", where the code is 7 characters and omitted for the built-in look (REQ-077). Button "Check for a new look now" with a status line under it (REQ-078 to REQ-081, see below). The version lines and the button appear only if the app offers them (older app code hides them, REQ-083). Typed link and secret stay in the boxes during a check. |
| Working / Error | Spinner message, or the error text. |

### Settings: Gmail directly (REQ-087, REQ-089, REQ-093, REQ-103)

Shown only when the app offers all six new bridge calls (apiLevel 4). Older app code hides these controls and the link and secret still save as before. The old link and secret boxes stay.

| Control | Behaviour |
|---|---|
| Engine choice | Two options: "Apps Script" (default) and "Gmail directly". Saved with Save. |
| Client ID box | Shows the saved client ID. |
| Client secret box | Hidden text. Never filled back; placeholder "saved (type to replace)" when one is saved. Leaving it empty keeps the saved secret. |
| Connect Gmail | Opens the Google sign-in in the browser. Needs a client ID. The typed secret stays in the box until sign-in works. |
| Status line | "Connected as <address>" or "Not connected". |
| Disconnect | Revokes Google access and removes the sign-in from this PC. Tick "Forget the client ID and secret too" (off by default) to remove those as well. |
| Help text | The two engines keep separate logs. Undo works only on runs made by the engine that is on. |

The side sheet views, bubble messages and buttons are the same on both engines.

Plain-text errors from the direct engine (each says what to do next):

| When | Text |
|---|---|
| Not connected | "Blobby is not connected to Gmail yet. Open settings and press Connect Gmail." |
| No client ID | "Paste your Google client ID in settings first, then press Connect Gmail." |
| Sign-in cancelled | "Sign-in was cancelled. Press Connect Gmail to try again." |
| Sign-in too slow | "Sign-in took too long and was closed. Press Connect Gmail to try again." |
| Sign-in did not match | "That sign-in did not match this request, so I ignored it. Press Connect Gmail to try again." |
| Access removed or expired | "Google no longer accepts Blobby's sign-in. Open settings and press Connect Gmail again." |
| New permission needed | "Blobby needs your OK for something new. Open settings and press Connect Gmail." |
| No internet | "I could not reach Google. Check the internet and try again." |
| Too many requests | "Google says I am asking too often. Wait a few minutes and try again." |
| Cannot store sign-in | "Windows will not let Blobby store the sign-in safely on this PC, so I did not save it." |
| Other | "Google returned an error (<status>). Try again; if it keeps happening, check Settings." |

Some moves can fail on their own: the reply says how many ("Moved 7. 2 could not be moved and were left in the Inbox."), and Undo still covers what moved. The error texts never show a token, secret or web address.

Label colours: junk red, subscriptions blue, orders green, to review yellow, staying grey.

## Messages

Blobby speaks in the first person ("I'd sort 12 of 40. Nothing has moved."). Errors say what to do next.

Settings check status (shown in the sheet, not the bubble):

| Result | Text |
|---|---|
| Running | "Checking..." (button disabled) |
| Already newest | "You're on the latest look" |
| New look downloaded | "New look ready. It switches when you close this sheet" |
| Needs a newer app | "I need an app update first" |
| Another check is running | "A check is already running. Try again soon." (button enabled) |
| Failed or error | "I couldn't check for a new look. Check your internet and try again." |

A new look applies when the sheet closes, if Blobby is idle; otherwise at the next close or start. The manual check never says anything in the bubble.

Update messages (bubble):

| When | Mood | Text | REQ |
|---|---|---|---|
| New UI applied (only while idle: not working, side sheet closed) | happy | "I've got a fresh look." | REQ-055, REQ-056 |
| App update downloaded | happy | "Version X is ready. Press Restart to update, or it installs when you close me." | REQ-050, REQ-061 |
| Downloaded UI failed a check or could not load; built-in UI in use. Once per session. Not shown for a plain no-network start with a verified copy. | oops | "I couldn't load my new look, so I'm using the one I have." | REQ-057 |
| New UI needs a newer app (`apiLevel` too high). Once per session. | idle | "There's a newer look, but I need an app update first." | REQ-059 |
| Google script older than expected. Once per session. Action still runs. Not shown on the direct engine. | oops | "My Google script is out of date. Redeploy it as in RELEASING.md." | REQ-063 |
