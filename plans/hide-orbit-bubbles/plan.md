# Plan: hide-orbit-bubbles (B-005)

## 1. Goal
The four round buttons around Blobby (Preview, Sort, Review, Settings) are hidden by default. They appear when Gary clicks Blobby or the Blobby window has focus, and hide when he clicks elsewhere (another app, or the side sheet). "Restart to update" stays always visible. The desktop is less cluttered.

## 2. Out of scope
- Any change to `main.js` or `preload.js` (this is the first real test of the UI self-update path, B-001).
- Minimise/close buttons (`.tiny`, already hover-only) and the speech bubble.
- New settings, animations beyond a short fade, or new buttons.
- The first-click greeting text "Hi Gary! Try the buttons around me." It lives in `desktop-app/main.js:190` and cannot change without breaking the UI-only rule. Left unchanged. It still reads fine, because the click that shows the buttons also triggers it. Suggested follow-up (optional): reword it in a later non-UI release.

## 3. Current state
- `desktop-app/index.html`: four `.orb` buttons, always shown. `.tiny` fades in on `body:hover`. `#upd` is `hidden` until an update is ready.
- `desktop-app/renderer.js`: `mouseenter`/`mouseleave` on `.orb` show and clear the hover tooltip in the bubble. A `mousemove` handler calls `blobby.ignore()` so only Blobby and the buttons catch clicks. A mousedown/mouseup handler on the SVG drags Blobby, or calls `blobby.toggle()` on a click without moving.
- `main.js` (`blobby:toggle`, `win:ignore`) is unchanged by this plan.

## 4. Approach
Add a `show-orbit` class on `document.body` (not `#stage`: `onMood` sets `stage.className = d.mood`, which would wipe it on every mood change). Without it, `.orb` gets `opacity:0; visibility:hidden`, with a short fade (`transition: opacity .2s, visibility 0s .2s`; shown state removes the delay).

Why `visibility:hidden` and not opacity alone: hidden elements are skipped by Tab, cannot be focused, are not hit-tested, and show no hover. That covers the accessibility and click-through concerns with one rule.

Trigger (renderer only, standard web events, no IPC):
- Start state: hidden at launch, even if the window starts focused. Do not read `document.hasFocus()` on load. Buttons first show on a click on Blobby, a `focus` event after launch, or Tab to Blobby.
- `window` `focus` adds the class; `window` `blur` removes it.
- Clicking Blobby (mousedown on the SVG) adds it and calls `window.focus()`, so the window really holds focus and a later click on the side sheet fires `blur` (without this, if the click did not refocus the window, no `blur` would follow and the buttons would stay). The existing click-without-moving handler still calls `toggle()`.
- Keyboard: give the SVG `tabindex="0"` and `role="button"` (it already has `aria-label="Blobby"`). `focusin` on the SVG or any `.orb` adds the class. Enter/Space on Blobby calls `toggle()` like a click.

Pressing a button (Sort, Preview, ...) opens the side sheet, which takes focus, so the buttons hide at once. This is intended (owner's answer to Q2).

Rejected: a timer to auto-hide (Gary asked for click-away, not a timer); hiding via `hidden` attribute (no fade, more JS).

## 5. Changes by area
- `desktop-app/index.html`: CSS for `.orb` hidden/shown state, `body.show-orbit .orb`, `.orb:focus-visible` unchanged; `tabindex="0" role="button"` on the SVG. `#upd` and `.tiny` untouched.
- `desktop-app/renderer.js`:
  - `setOrbit(on)`: toggles the class on `document.body`. Keep `onMood` unchanged. On hide, clear the tooltip bubble if it was a button tip (`mouseleave` will not fire on a hidden button).
  - Wire `focus`, `blur`, SVG mousedown, `focusin`, and Enter/Space on the SVG.
  - After hiding, re-run the click-through check using `document.elementFromPoint` at the last mouse position (a hidden button must not keep the window "catching" clicks until the mouse moves).
- `docs/ui-design.md`: update the Blobby window section (buttons appear on click or focus, hide when focus leaves; "Restart to update" always visible).
- `test/` and `docs/test-traceability.md`: see section 8.

## 6. Requirements
- R1: At launch, and whenever the window is not focused, the four orbit buttons are not visible (hidden at launch even if the window starts focused).
- R2: When the Blobby window has focus, or Gary clicks Blobby, the four buttons are visible.
- R3: When the Blobby window loses focus (click on the side sheet, another app, or the desktop), the buttons hide, including while the side sheet is open.
- R4: Hidden buttons cannot be reached by Tab, cannot receive focus, and cannot be clicked.
- R5: Tabbing to Blobby (focusable, Enter/Space toggles the side sheet) shows the buttons; the buttons are then tabbable in order.
- R6: Hidden buttons do not catch mouse clicks: clicks over their old positions pass through to the desktop, including right after they hide without a mouse move.
- R7: Hover tooltips work on visible buttons; no stale tooltip stays after the buttons hide.
- R8: Clicking Blobby (no drag) still toggles the side sheet; dragging still moves him.
- R9: "Restart to update" visibility is unchanged (shown whenever an update is ready, regardless of focus). Minimise/close behaviour is unchanged.
- R10: Only `index.html`, `renderer.js`, docs and tests change; `main.js` and `preload.js` are unchanged. Checked in review (the diff touches only UI files), not by an automated test.

## 7. Risks and safety
- Nothing touches mail, releases or auto-update logic. It is a UI-only release via the self-update path (B-001), so it needs the normal UI manifest/release steps in `docs/RELEASING.md`.
- Risk: if the frameless transparent window never receives focus on click (platform quirk), buttons would never show. Mitigation: the SVG mousedown shows them explicitly; confirm manually on Windows.
- Risk: a user with the window unfocused cannot see the buttons until clicking Blobby. This is the requested behaviour.
- If `main.js` turns out to be needed, stop and flag it.

## 8. Testing
- Add `test/test-orbit.js`, plain Node, no new dependency (no jsdom in the repo), and add `node test/test-orbit.js` to `test.yml` and `publish-ui.yml`. It has two parts:
  - Static checks of `index.html`: `.orb` is `visibility:hidden` by default and shown under `body.show-orbit`; SVG has `tabindex` and `role`; `#upd` is not tied to the class (R4, R5, R9).
  - Behaviour: load `renderer.js` in a `vm` context with a hand-rolled fake DOM (about 40 lines: `document.body.classList`, `getElementById`, `querySelectorAll`, `elementFromPoint`, a `window`/element event registry with a `fire()` helper, and a stub `window.blobby`). Cases: classes absent after load even when the fake `hasFocus()` is true (R1); `focus`, SVG mousedown, `focusin` add the class and mousedown calls `window.focus` (R2, R5); `blur` removes it (R3); a mood message sets `stage.className` and the body class survives (gap 1); `blur` clears a button tip but not a normal message (R7); `blur` re-runs the click-through check and calls `blobby.ignore(true)` when nothing is under the last mouse position (R6 logic); click-without-move calls `toggle()`, a move calls `moveBy` (R8); Enter/Space on the SVG calls `toggle()` (R5); `#upd` is never hidden by `blur` (R9).
  - Real focus, painting and click-through are not testable here; they stay manual.
- R10 is checked in review: the diff touches only UI files, docs and tests.
- Existing suite (`test-main-ui.js`, `test-ui-update.js`, `test-manifest.js`) must still pass.
- Manual steps for Gary: start Blobby (buttons hidden even though it just opened); click Blobby (buttons appear, sheet toggles); click another app (buttons hide); open the sheet, click into it (buttons hide); press Sort (sheet opens, buttons hide at once, as intended); click Blobby again (buttons show), then click the sheet (they hide); press Tab to Blobby (buttons appear); hover a button (tip shows); click through the old button spots when hidden (reaches the desktop); trigger an update-ready state (Restart button visible while others hidden).
- `docs/test-traceability.md`: map the new requirement IDs to `test/test-orbit.js` and the manual steps; R6 is covered by the fake-DOM logic check and the manual step; real click-through is manual only.

## 9. Core document changes
- `docs/requirements.md`: add requirements for R1-R9 (the requirements manager assigns REQ numbers).
- `docs/ui-design.md`: Blobby window section, buttons appear on click or focus and hide on blur; Restart button always visible.
- `docs/architecture.md`: none expected (no new IPC or files).

## 10. Open assumptions
- "Has focus" means the OS window focus, so a click on Blobby (which focuses the window) is the main trigger. Assumed.
- Start state is hidden (owner clarification). Pressing a button hides the buttons at once because the sheet takes focus (owner clarification).
- Hide is a short fade (about 0.2 s); not specified by Gary.
- Keyboard access to Blobby (`tabindex`) is an addition for R4/R5; it is needed so hidden buttons are reachable by keyboard. Flagged as the one suggestion beyond the interview.
- Minimise/close (`.tiny`) stay hover-only as today.

## 11. Changes from review 1
1. Gap 1 (`onMood` wipes the class): the class moved to `document.body`; `onMood` unchanged; test checks it survives a mood change.
2. Gap 2 (start state): decided hidden at launch, no `document.hasFocus()` on load; R1, REQ-067 and the manual steps aligned.
3. Gap 3 (sheet focus): stated that pressing a button hides the buttons at once (intended). Blobby mousedown now also calls `window.focus()` so a later click on the sheet fires `blur`; a test and a manual step cover it.
4. Gap 4 (verification): `test-orbit.js` uses a hand-rolled fake DOM plus static checks, and is added to both workflows. The "R10 via git diff in CI" claim is dropped; R10 is checked in review.
