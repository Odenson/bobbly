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
- The four round buttons are hidden at launch and whenever the window lacks focus. They show when Blobby is clicked, focused or tabbed to, and hide when focus leaves, including while the side sheet is open, so pressing a button hides them at once (REQ-067 to REQ-069). Hidden buttons cannot be tabbed to, clicked or hovered, and clicks over them pass through (REQ-070).
- Blobby can be reached by Tab. Enter or Space toggles the side sheet like a click (REQ-071, REQ-073).
- Minimise and close buttons show and hide together with the round buttons (REQ-074).
- Drag Blobby to move him. A click without moving opens or closes the side sheet.
- Clicks pass through the transparent area.
- A "Restart to update" button sits near Blobby. It is hidden until an app update has downloaded, then shown, whether or not the window has focus (REQ-061). Pressing it restarts Blobby and installs the update. It never shows in a copy started with `Start-Blobby.bat`.

## Side sheet

A 700px-wide sheet beside Blobby (on the left, or the right if no room). Header with title and close button, optional filter chips, a table, and a footer.

| View | Content |
|---|---|
| Preview | Chips: To move, Junk, Subscriptions, Orders, To review, Staying in inbox, each with a count. Table: label, from, subject, why. Footer button "Sort these N". |
| Sorted | Table of what moved. Footer "Undo this batch" (two presses to confirm). |
| Log | Latest 200 moves, newest first, chips by label, time column. Struck-through rows were put back. "Undo last batch". |
| Settings | Web app link and secret. Shown first on a fresh install. |
| Working / Error | Spinner message, or the error text. |

Label colours: junk red, subscriptions blue, orders green, to review yellow, staying grey.

## Messages

Blobby speaks in the first person ("I'd sort 12 of 40. Nothing has moved."). Errors say what to do next.

Update messages (bubble):

| When | Mood | Text | REQ |
|---|---|---|---|
| New UI applied (only while idle: not working, side sheet closed) | happy | "I've got a fresh look." | REQ-055, REQ-056 |
| App update downloaded | happy | "Version X is ready. Press Restart to update, or it installs when you close me." | REQ-050, REQ-061 |
| Downloaded UI failed a check or could not load; built-in UI in use. Once per session. Not shown for a plain no-network start with a verified copy. | oops | "I couldn't load my new look, so I'm using the one I have." | REQ-057 |
| New UI needs a newer app (`apiLevel` too high). Once per session. | idle | "There's a newer look, but I need an app update first." | REQ-059 |
| Google script older than expected. Once per session. Action still runs. | oops | "My Google script is out of date. Redeploy it as in RELEASING.md." | REQ-063 |
