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
- Three round buttons orbit him: Preview (eye), Sort (sparkles), Review what I sorted (clipboard). A small gear opens Settings. Hovering a button shows what it does.
- Minimise and close buttons appear on hover.
- Drag Blobby to move him. A click without moving opens or closes the side sheet.
- Clicks pass through the transparent area.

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
