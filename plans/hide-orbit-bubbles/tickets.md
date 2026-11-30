# Hide the bubbles around Blobby — tickets
Plan: plans/hide-orbit-bubbles/plan.md

Requirement IDs are the REQ numbers from `requirements-changes.md`. Plan R10 (UI-only diff) has no REQ; it is a constraint on every code ticket and is checked in review.

## Coverage
| Requirement | Tickets |
|---|---|
| REQ-031 | T-01, T-02, T-04 |
| REQ-061 | T-01, T-02, T-03, T-04, T-05 |
| REQ-067 | T-01, T-03, T-04, T-05 |
| REQ-068 | T-01, T-03, T-04, T-05 |
| REQ-069 | T-01, T-03, T-04, T-05 |
| REQ-070 | T-01, T-03, T-04, T-05 |
| REQ-071 | T-01, T-03, T-04, T-05 |
| REQ-072 | T-01, T-03, T-04, T-05 |
| REQ-073 | T-01, T-03, T-04, T-05 |
| R10 (no REQ) | T-03, T-04 (review check) |

## Tickets
### T-01 — Apply requirement changes
- **Status:** ✔ done
- **Depends on:** none
- **Covers:** REQ-031, REQ-061, REQ-067, REQ-068, REQ-069, REQ-070, REQ-071, REQ-072, REQ-073
- **Files:** `docs/requirements.md`
- **Do:** Apply the table in `plans/hide-orbit-bubbles/requirements-changes.md`. Replace the wording of REQ-031 (line 38) and REQ-061 (line 64). Add REQ-067 to REQ-073 after REQ-066, in the same list style. Do not renumber anything.
- **Done when:** The nine IDs read exactly as in the changes file; no other REQ line changed (`git diff docs/requirements.md`).

### T-02 — Update UI design doc
- **Status:** ✔ done
- **Depends on:** T-01
- **Covers:** REQ-031, REQ-061 (and REQ-067 to REQ-073 by reference)
- **Files:** `docs/ui-design.md`
- **Do:** In the Blobby window section, say the four round buttons are hidden at launch and whenever the window lacks focus; they show when Blobby is clicked, focused or tabbed to, and hide on blur (including while the sheet is open, so pressing a button hides them at once). Say Blobby is keyboard-focusable and Enter/Space toggles the sheet. In the "Restart to update" line (line 21) add that it stays visible regardless of focus. Cite REQ-031, REQ-067 to REQ-073. Leave `architecture.md` alone (no new IPC or files).
- **Done when:** The section matches the plan's goal; REQ IDs cited; no mention of timers.

### T-03 — Hide buttons by default, show on focus or click
- **Status:** ✔ done
- **Depends on:** T-01
- **Covers:** REQ-061, REQ-067, REQ-068, REQ-069, REQ-070, REQ-071, REQ-072, REQ-073
- **Files:** `desktop-app/index.html`, `desktop-app/renderer.js` (no change to `main.js` or `preload.js`)
- **Do:**
  - `index.html`: give `.orb` `opacity:0;visibility:hidden;transition:transform .12s,opacity .2s,visibility 0s .2s`. Add `body.show-orbit .orb{opacity:1;visibility:visible;transition:transform .12s,opacity .2s,visibility 0s}`. Add `tabindex="0" role="button"` to the Blobby `<svg>`. Leave `.tiny`, `#upd` and `.orb:focus-visible` as is.
  - `renderer.js`: add `setOrbit(on)` that toggles `show-orbit` on `document.body`. Do not touch `onMood` (it overwrites `stage.className`). Do not read `document.hasFocus()` at load; start hidden.
  - Wire: `window` `focus` shows; `window` `blur` hides; SVG `mousedown` shows and calls `window.focus()` (keep the existing drag/click handler, which calls `blobby.toggle()` on a click without moving); `focusin` on the SVG or any `.orb` shows; Enter/Space keydown on the SVG calls `blobby.toggle()`.
  - On hide: if the bubble shows a button tip (not a normal message), clear it; then re-run the click-through check using `document.elementFromPoint` at the last known mouse position and call `blobby.ignore(true)` if nothing catchable is there.
- **Done when:** Run `node test/test-main-ui.js` and `node test/test-ui-update.js` (still pass). `git diff --stat` lists only these two files. Behaviour is verified by T-04 and T-05.

### T-04 — Add orbit test, workflows and traceability
- **Status:** ✔ done
- **Depends on:** T-03
- **Covers:** REQ-031, REQ-061, REQ-067, REQ-068, REQ-069, REQ-070, REQ-071, REQ-072, REQ-073, R10
- **Files:** `test/test-orbit.js`, `.github/workflows/test.yml`, `.github/workflows/publish-ui.yml`, `docs/test-traceability.md`
- **Do:**
  - Write `test/test-orbit.js`, plain Node, no new dependency. Static checks of `index.html`: `.orb` is `visibility:hidden` by default and shown under `body.show-orbit`; SVG has `tabindex` and `role`; `#upd` is not tied to the class. Behaviour: load `renderer.js` in a `vm` context with a small hand-rolled fake DOM (`document.body.classList`, `getElementById`, `querySelectorAll`, `elementFromPoint`, event registry with a `fire()` helper, stub `window.blobby`). Cases: class absent after load even when fake `hasFocus()` is true; `focus`, SVG mousedown (also calls `window.focus`) and `focusin` add the class; `blur` removes it; a mood message sets `stage.className` and the body class survives; `blur` clears a button tip but not a normal message; `blur` calls `blobby.ignore(true)` when nothing is under the last mouse position; click without move calls `toggle()`, a move calls `moveBy`; Enter/Space on the SVG calls `toggle()`; `#upd` is never hidden by `blur`.
  - Add `- run: node test/test-orbit.js` to `test.yml` and `publish-ui.yml`.
  - In `docs/test-traceability.md` map REQ-067 to REQ-073 (and REQ-031, REQ-061) to `test-orbit.js` and the manual steps. State that real focus, painting and click-through (REQ-070) are manual only.
  - In review, confirm the diff touches only UI files, docs, tests and workflows (R10).
- **Done when:** `node test/test-orbit.js` passes; it fails if `show-orbit` is removed from the focus handler; all existing tests in `test/` still pass.

### T-05 — Manual check and UI release
- **Status:** ☐ todo (Gary: manual check)
- **Depends on:** T-04
- **Covers:** REQ-061, REQ-067, REQ-068, REQ-069, REQ-070, REQ-071, REQ-072, REQ-073
- **Owner action:** yes
- **Files:** none (follow `docs/RELEASING.md`)
- **Do:** Gary checks on Windows: start Blobby (buttons hidden at launch); click Blobby (buttons show, sheet toggles); click another app (hide); open the sheet and click into it (hide); press Sort (sheet opens, buttons hide at once); click Blobby then the sheet (show, then hide); Tab to Blobby (show, then tab through the buttons); hover a button (tip shows, none left after hide); click the old button spots while hidden (click reaches the desktop); with an update ready, "Restart to update" stays visible while the others hide. Then run the normal UI release steps in `docs/RELEASING.md` (publish-ui workflow, manifest).
- **Done when:** All manual steps pass and the UI release is published; Blobby picks it up through the self-update path without a new installer.
