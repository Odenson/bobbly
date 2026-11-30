# Hide the bubbles around Blobby — build notes
Plan: plans/hide-orbit-bubbles/

## Groups
| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-03, T-04 | Code and its test cannot be checked apart | pending |
| Docs | T-01, T-02 | Core docs are applied at step 8 (requirements manager, developer) | pending |
| Owner | T-05 | Manual check and UI release by Gary | pending |

## Approaches and considerations

### 2026-11-30 — G1 (T-03): hide orbit buttons until focus
- Built to the tech spec. `index.html`: `.orb` hidden by default, `body.show-orbit .orb` shown, SVG gets `tabindex`/`role`, focus ring only on `:focus-visible`. `renderer.js`: `setOrbit`, `catches`, `syncIgnore`, `tipShown`, window focus/blur, SVG mousedown/focusin/keydown, orb focusin.
- `focusin` listeners are on the SVG and each `.orb` directly (not window), so only those targets show the buttons.
- Deviations: none. Test change: none; `test-orbit.js` (already present) passes. All tests in `test/` pass.
- Check: real focus, paint, fade and click-through are manual only (T-05). T-04 workflow and traceability edits are not part of this change.

