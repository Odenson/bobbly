# Hide the bubbles around Blobby — technical specification
Status: as built (2026-11-30) · Plan: plans/hide-orbit-bubbles/ · Requirements: REQ-031, REQ-061, REQ-067 to REQ-073

## Overview
The four round buttons (`.orb`: Preview, Sort, Review, Settings) are hidden at launch and whenever the Blobby window lacks focus. They show when Blobby is clicked, focused or tabbed to, and hide on blur. "Restart to update" (`#upd`) and the hover-only `.tiny` buttons are unchanged. UI files only: `index.html` and `renderer.js`. No change to `main.js`, `preload.js`, `Code.gs`, or the IPC list. The UI `apiLevel` stays at 2.

## Design
- State is one class, `show-orbit`, on `document.body`. Not on `#stage`: `onMood` sets `stage.className = d.mood` and would wipe it. `onMood` is not touched.
- CSS does the hiding. Hidden `.orb` has `opacity:0; visibility:hidden`. `visibility:hidden` removes the button from Tab order, focus, hit-testing and hover in one rule (REQ-070). A 0.2 s fade on hide: `transition: transform .12s, opacity .2s, visibility 0s .2s`. Shown state has `visibility 0s` (no delay), so the button is usable at once.
- All triggers are standard web events in the renderer. No IPC. Hidden at launch: `document.hasFocus()` is never read on load.
- Click-through is the subtle part. Because of the fade delay, an `.orb` still counts as visible for about 0.2 s after hide, so `elementFromPoint` would still return it. The click-through check therefore treats an `.orb` as "not catchable" whenever `body` lacks `show-orbit`, regardless of paint state. This is immediate, needs no timer, and is testable in a fake DOM.

## Interfaces
`index.html`
- `.orb`: add `opacity:0;visibility:hidden`; transition as above. Keep the `:hover` and `:focus-visible` rules.
- `body.show-orbit .orb{opacity:1;visibility:visible;transition:transform .12s,opacity .2s,visibility 0s}`.
- `<svg viewBox="0 0 200 200" aria-label="Blobby">`: add `tabindex="0" role="button"`.
- CSS `svg:focus{outline:none}` and `svg:focus-visible{outline:3px solid #1d2233;border-radius:12px}` so a mouse click on Blobby shows no ring but keyboard focus does.
- `#upd`, `.tiny`, CSP meta: untouched. No inline script (CSP rule, REQ-065).

`renderer.js` (existing `blobby.ignore`, `blobby.toggle`, `blobby.moveBy` only)
- `setOrbit(on)`: `document.body.classList.toggle('show-orbit', on)`. When turning off, if `tipShown` is true, remove `on` from `#say` and set `tipShown = false`. Then call `syncIgnore()`.
- `tipShown` flag: set true in the `.orb` `mouseenter` handler (which calls `toast(tip, 0)`), set false in `onMood` when it shows a message, and false in `mouseleave`. A normal message is never cleared by a blur (REQ-072).
- `lastX, lastY`: set by the existing `mousemove` handler (client coordinates). Null until the first move.
- `catches(t)`: returns false for `documentElement`, `body`, `#stage`, `#say`, null, and any element with class `orb` while `body` lacks `show-orbit`. Else true. Replaces the inline test in the existing `mousemove` handler.
- `updateIgnore(t)`: `over = catches(t)`. If `over !== ignoring`: set `ignoring = over` and call `blobby.ignore(!over)`. The `mousemove` handler calls it with `e.target`.
- `syncIgnore()`: if `lastX` is null, return. Else `updateIgnore(document.elementFromPoint(lastX, lastY))`. It runs in `setOrbit` both ways, so a stationary mouse over an old button position gets click-through on hide, and catches clicks again on show.
- Wiring:
  - `window` `focus`: `setOrbit(true)`. `window` `blur`: `setOrbit(false)`.
  - SVG `mousedown` (added to the existing handler, drag logic unchanged): `setOrbit(true); window.focus()`. The `window.focus()` makes sure a later click on the side sheet fires `blur`.
  - `focusin` on the SVG or on each `.orb` (listeners on those elements, not on `window`): `setOrbit(true)`.
  - SVG `keydown`, `Enter` or ` `: `preventDefault()`, `blobby.toggle()`. Only when the SVG is the target.
  - Click without moving still calls `blobby.toggle()` (REQ-073); a move calls `blobby.moveBy`.

## Data
None. No settings, storage, labels or log columns.

## Behaviour
- Launch: buttons hidden, even if the window has focus. They show on the first click on Blobby, a later `focus` event, or Tab to Blobby.
- Click away (another app, desktop, the side sheet): `blur` hides them (REQ-069).
- Pressing a button opens or updates the side sheet, which takes focus, so the buttons hide at once. Intended (Q2).
- Opening the sheet by clicking Blobby: mousedown shows the buttons, then `toggle()` shows the sheet, which takes focus, so the buttons hide again. They are visible only for an instant. Clicking Blobby while the sheet is open closes it, `win` keeps focus, and the buttons stay. Blobby with no earlier result shows the greeting instead of a sheet, and the buttons stay.
- Tab: first Tab stop is Blobby (shows buttons via `focusin`), then Preview, Sort, Review, Settings in DOM order. Shift+Tab or Tab out of the last button leaves them shown while the window has focus.
- Hidden buttons: not tabbable, not focusable, no hover, no click-through block (REQ-070). Tooltips work on visible buttons and no button tip is left after hide (REQ-072).
- Mood changes do not change visibility (class is on `body`).
- `#upd` is outside the class rule and its `hidden` attribute is never set by focus code (REQ-061).
- A mouse click on Blobby gives the SVG focus without a ring (`:focus-visible`).

## Safety
- Touches no mail, send, delete, spam, unsubscribe or release code. No secret.
- No new IPC and no new `blobby` API, so a UI-only publish through `ui-published` is valid (REQ-059, REQ-060). If `main.js` turns out to be needed, stop and flag it.
- Window type unchanged (frameless, transparent, always on top). If the OS never gives it focus on click, the SVG mousedown still shows the buttons.
- The UI file must still pass the CSP and no-inline-script checks in `ui-update.js`.

## Tests
- `test/test-orbit.js` (plain Node, `vm`, hand-rolled fake DOM; 6 static and 24 behaviour cases). Covers REQ-031, REQ-061 and REQ-067 to REQ-073, and the `show-orbit` styles in `index.html`. Fake DOM needs `classList` on elements (including `contains`), because `catches` reads it. Added to `test.yml` and `publish-ui.yml`.
- Extra cases beyond the plan: with the class absent, `elementFromPoint` returning an `.orb` makes `blur` and `mousemove` call `ignore(true)` (fade window); `focus` after hide with the mouse over an `.orb` calls `ignore(false)`.
- All eight files in `test/` pass. Existing `test-main-ui.js`, `test-ui-update.js`, `test-manifest.js` must pass.
- Manual only: real focus, paint, fade, click-through (REQ-070). Steps are in `tickets.md` T-05 (owner check).
- `docs/test-traceability.md` has the full table (T-04).

## Deploy
- UI-only release via `docs/RELEASING.md`: merge to `main`, `publish-ui` runs all tests and publishes to `ui-published`. No installer and no new Apps Script version. Offer `/release-blobby` only if the owner wants a tagged build.
- Docs in the same PR: `docs/requirements.md` (T-01), `docs/ui-design.md` (T-02), `docs/test-traceability.md` (T-04), and `docs/architecture.md`: change "round action buttons" to "round action buttons (shown on focus)" in the `renderer.js` + `index.html` line (the plan expected no change; one phrase keeps it true). All four docs are done.

## Limits
- The greeting "Hi Gary! Try the buttons around me." is in `main.js` and stays. It is only slightly off when the buttons are hidden. Follow-up for a later non-UI release.
- Clicking Blobby to open the sheet hides the buttons at once (see Behaviour). This reads as a small conflict with REQ-068 ("clicks Blobby, buttons visible"); the buttons are visible while Blobby has focus. Left as is, because REQ-069 and Q2 say the sheet takes focus.
- No auto-hide timer, no setting to turn the feature off.

## Deviations from the design
None. The build matches this spec; the only edits here are detail (`updateIgnore` named, `focusin` listener placement).
