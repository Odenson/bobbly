# Hide the bubbles around Blobby — questions and answers
Backlog item: B-005 · Interviewed: 2026-11-30

## Q1. When should the round buttons appear around Blobby?
**Recommended:** On click or focus
**Answer:** On click or focus. Buttons appear when Gary clicks Blobby or the Blobby window has focus, and hide when he clicks elsewhere.

## Q2. While the side sheet is open, should the buttons stay visible?
**Recommended:** Hide when I click away
**Answer:** Hide when I click away. Clicking into the sheet or another app hides the buttons; clicking Blobby brings them back.

## Q3. Should the "Restart to update" button stay visible when the other buttons hide?
**Recommended:** Yes, always visible
**Answer:** Yes, always visible (it only shows when an update has downloaded).

## Constraints from the project thread
- Keep the change to UI files only (index.html, renderer.js, and docs/tests); no main.js or preload.js change if at all possible. Purpose: first real test of the UI self-update path (B-001, v1.1.0). If main.js must change, flag it.

## Clarifications
- Start state: buttons are hidden at launch even if the window starts focused; they show on the first click on Blobby or a focus event after launch. (answered by orchestrator, from Q1 and the backlog note "hidden by default")
- Pressing a button opens the side sheet, which takes focus, so the buttons hide at once. This is intended. (answered by orchestrator, from Q2)
