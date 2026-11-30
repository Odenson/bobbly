# Settings tab upgrades (B-007 + B-008) — build notes
Plan: plans/settings-upgrades/

Branch note: work is on `claude/project-thread-4oekil` (the branch this session may push to), not `build/settings-upgrades`.

## Groups
| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-06, T-07, T-08, T-12 | App side: apiLevel 3, versions and check-now IPC, preload, version bump. Tests share test-main-ui.js. | pending |
| G2 | T-09, T-10 | Settings panel UI (Show checkbox, versions, check button) all in showSettings. | pending |
| G3 | T-11 | Code.gs token messages, separate file and test. | pending |
| Docs | T-01–T-05, T-13 | Core documents; applied in step 8 (requirements manager, dev, testing lead). | pending |
| Owner | T-15–T-17 | Owner actions after merge. | not built by Claude |

T-14 (full test run) is step 8.

## Approaches and considerations
