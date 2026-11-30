# Settings tab upgrades (B-007 + B-008) — build notes
Plan: plans/settings-upgrades/

Branch note: work is on `claude/project-thread-4oekil` (the branch this session may push to), not `build/settings-upgrades`.

## Groups
| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-06, T-07, T-08, T-12 | App side: apiLevel 3, versions and check-now IPC, preload, version bump. Tests share test-main-ui.js. | done |
| G2 | T-09, T-10 | Settings panel UI (Show checkbox, versions, check button) all in showSettings. | pending |
| G3 | T-11 | Code.gs token messages, separate file and test. | pending |
| Docs | T-01–T-05, T-13 | Core documents; applied in step 8 (requirements manager, dev, testing lead). | pending |
| Owner | T-15–T-17 | Owner actions after merge. | not built by Claude |

T-14 (full test run) is step 8.

## Approaches and considerations

### 2026-11-30 G1 (T-06, T-07, T-08, T-12)
- apiLevel 3 in `preload.js` and `ui-update.js` (`API_LEVEL`). Version 1.2.0 in `package.json` and `package-lock.json` (top level and `packages['']`).
- `ui:versions` and `ui:check-now` added in `main.js` as in the spec; `getVersions` and `checkUiNow` added to `preload.js`.
- Choice beyond the spec: one `checkingNow` flag is shared with the scheduled `checkUiUpdate`. A scheduled run now sets it (cleared in `finally`) and skips if a manual check runs. The button returns `busy` during a scheduled run. This stops two overlapping downloads into the same cache folder. Risk: a scheduled run that hangs holds the button as busy until it ends (bounded by the fetch timeouts).
- Review (2026-11-30, G1 sanity check): OK. Code matches spec and tickets: both IPC calls return only the listed fields (no secret/URL), mapping and `retryMs: 2000` as specified, no `tryApplyUi` or mood in the manual path, flag cleared in `finally`, apiLevel 3 in both files with the REQ-082 test, version 1.2.0 in `package.json` and lockfile. The shared `checkingNow` flag is a sensible, logged deviation. Consideration for later: a scheduled check that finds `changed` still calls `tryApplyUi` (unchanged); if a scheduled run installs a look while Settings is open, the next manual check says `ready` via `pendingUi`, which is right. The old open `test-manifest.js` problem is now fixed (call uses 3). No git history in this checkout, so the diff was judged from current files.
- (Resolved) Open test problem: `test/test-manifest.js` REQ-053 calls `makeManifest(d, 'abc1234', 2)` but asserts `m.apiLevel === 3`. `makeManifest` only echoes its argument (the script reads `API_LEVEL` in its main part), so this test fails. The test needs the argument changed to 3. Not edited (tests are fixed); raised with the orchestrator.
