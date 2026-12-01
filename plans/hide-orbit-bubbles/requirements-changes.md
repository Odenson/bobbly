# Hide the bubbles around Blobby — requirement changes
Source: plans/hide-orbit-bubbles/plan.md

"Orbit buttons" = the four round buttons (Preview, Sort, Review, Settings).

| ID | Action | Wording | Why |
|---|---|---|---|
| REQ-031 | change | Round buttons give Preview, Sort and Review; a gear opens Settings. They are shown only as described in REQ-067 to REQ-071. (was: Round buttons give Preview, Sort and Review; a gear opens Settings.) | Buttons are no longer always shown. |
| REQ-061 | change | When an app update has downloaded, a "Restart to update" button appears near Blobby, whether or not the Blobby window has focus. Pressing it closes Blobby and installs the update. The button never appears, and a press does nothing, in a non-installed run (Start-Blobby.bat). (was: same, without "whether or not the Blobby window has focus") | Makes clear the new hiding does not apply to this button. |
| REQ-067 | add | At launch, and whenever the Blobby window does not have focus, the four orbit buttons are not visible (even if the window starts focused). | Less desktop clutter (R1). |
| REQ-068 | add | When the Blobby window has focus, or the owner clicks Blobby, the four orbit buttons are visible. | Buttons come back on demand (R2). |
| REQ-069 | add | When the Blobby window loses focus (click on the side sheet, another app or the desktop), the orbit buttons hide, including while the side sheet is open. | Click-away hides them (R3). |
| REQ-070 | add | Hidden orbit buttons cannot be reached by Tab, cannot take focus, cannot be clicked, and show no hover. Clicks over their old positions pass through to the desktop, including right after they hide with no mouse move. | Hidden must mean inert (R4, R6). |
| REQ-071 | add | Blobby can be reached by Tab, and Enter or Space on Blobby toggles the side sheet like a click. Focusing Blobby shows the orbit buttons, and they are then tabbable in order. | Keyboard route to hidden buttons (R5). |
| REQ-072 | add | Hovering a visible orbit button shows its tip in Blobby's bubble. When the buttons hide, no button tip stays in the bubble. | Tooltips keep working, none go stale (R7). |
| REQ-073 | add | Clicking Blobby without dragging toggles the side sheet; dragging moves him. | Existing click and drag behaviour must survive the change (R8). |

## Plan requirement mapping
- R1 → REQ-067
- R2 → REQ-068
- R3 → REQ-069
- R4 → REQ-070
- R5 → REQ-071
- R6 → REQ-070 (click-through; manual test only)
- R7 → REQ-072
- R8 → REQ-073 (drag part also REQ-030)
- R9 → REQ-061 (Restart button visibility); minimise/close unchanged, no requirement touched
- R10 → no REQ. It is a build constraint (UI-only change), checked in review; REQ-060 already says `main.js` and `preload.js` come from the installed app.

## Notes
- No deletions. New IDs continue after REQ-066.
- Assumption: the "Hi Gary! Try the buttons around me." greeting stays as is (out of scope in the plan), so no requirement mentions it.
