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


### 2026-11-30 — Dev-lead code sanity review (G1: T-03, T-04)
- Diff (`desktop-app`, `test`, `.github`) touches only UI files, one test and two workflow lines. No `main.js`, `preload.js`, `Code.gs` or IPC change (R10 holds). No safety-sensitive code or secrets.
- Code matches the tech spec: `show-orbit` on `body`, hidden `.orb` with delayed `visibility`, `catches`/`syncIgnore`/`setOrbit`, `tipShown`, focus/blur/mousedown/focusin/keydown wiring, `svg:focus-visible` rules, `onMood` untouched. No deviations to log.
- All 8 tests in `test/` pass; `test-orbit.js` is in both workflows.
- Open, not blocking: T-01, T-02, `docs/test-traceability.md` and the `architecture.md` phrase are still pending (docs step). T-05 manual check by Gary pending. Greeting text in `main.js` is slightly off while buttons are hidden (spec Limits).
- Verdict: OK.
