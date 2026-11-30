# Review 1 — Settings tab upgrades (B-007 + B-008)
## Gaps
None. The plan covers all three owner answers (app and look version, apply on close, wording-only token messages with no SCRIPT_VERSION bump). It reuses `checkAndInstall`, leaves mail handling alone and gates the new look with apiLevel 3. The code references match: `pendingUi`, `tryApplyUi` on panel hide, `API_LEVEL = 2`, the preload `apiLevel: 2`, and the Code.gs line 338 message.

## Notes (non-blocking)
- `checkAndInstall` has a 30 s retry sleep (`retryMs`). Pass a short `retryMs` for the manual check, as the plan suggests, so the button does not hang.
- If the manual check finds `ok` and `changed:false` while `pendingUi` is already true (a look downloaded earlier and not yet applied), report "ready" rather than "latest".
- The plan's `REQ-058` label for the apiLevel equality test should be REQ-082, as requirements-changes.md already notes.
- Feature detection (R9) is mostly a backstop, because the apiLevel gate already stops level-2 apps from loading this look.
- Round the version display from `uiVersion` carefully for the built-in look. `manifest` is null there, so show "built in" with a sensible fallback.

VERDICT: APPROVED
