# Settings tab upgrades (B-007 + B-008) — build notes
Plan: plans/settings-upgrades/

Branch note: work is on `claude/project-thread-4oekil` (the branch this session may push to), not `build/settings-upgrades`.

## Groups
| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-06, T-07, T-08, T-12 | App side: apiLevel 3, versions and check-now IPC, preload, version bump. Tests share test-main-ui.js. | done |
| G2 | T-09, T-10 | Settings panel UI (Show checkbox, versions, check button) all in showSettings. | done |
| G3 | T-11 | Code.gs token messages, separate file and test. | done |
| Docs | T-01–T-05, T-13 | Core documents; applied in step 8 (requirements manager, dev, testing lead). | done |
| Owner | T-15–T-17 | Owner actions after merge. | not built by Claude |

T-14 (full test run) is step 8.

## Approaches and considerations

### 2026-11-30 G1 (T-06, T-07, T-08, T-12)
- apiLevel 3 in `preload.js` and `ui-update.js` (`API_LEVEL`). Version 1.2.0 in `package.json` and `package-lock.json` (top level and `packages['']`).
- `ui:versions` and `ui:check-now` added in `main.js` as in the spec; `getVersions` and `checkUiNow` added to `preload.js`.
- Choice beyond the spec: one `checkingNow` flag is shared with the scheduled `checkUiUpdate`. A scheduled run now sets it (cleared in `finally`) and skips if a manual check runs. The button returns `busy` during a scheduled run. This stops two overlapping downloads into the same cache folder. Risk: a scheduled run that hangs holds the button as busy until it ends (bounded by the fetch timeouts).
- Review (2026-11-30, G1 sanity check): OK. Code matches spec and tickets: both IPC calls return only the listed fields (no secret/URL), mapping and `retryMs: 2000` as specified, no `tryApplyUi` or mood in the manual path, flag cleared in `finally`, apiLevel 3 in both files with the REQ-082 test, version 1.2.0 in `package.json` and lockfile. The shared `checkingNow` flag is a sensible, logged deviation. Consideration for later: a scheduled check that finds `changed` still calls `tryApplyUi` (unchanged); if a scheduled run installs a look while Settings is open, the next manual check says `ready` via `pendingUi`, which is right. The old open `test-manifest.js` problem is now fixed (call uses 3). No git history in this checkout, so the diff was judged from current files.
- (Resolved) Open test problem: `test/test-manifest.js` REQ-053 calls `makeManifest(d, 'abc1234', 2)` but asserts `m.apiLevel === 3`. `makeManifest` only echoes its argument (the script reads `API_LEVEL` in its main part), so this test fails. The test needs the argument changed to 3. Not edited (tests are fixed); raised with the orchestrator.

### 2026-11-30 G2 (T-09, T-10)
- `showSettings` in `panel.js`: Show checkbox (built unchecked; secret built `password` each call; `onchange` toggles type). Version lines and check button are added only if `typeof window.blobby.getVersions` / `checkUiNow` is `'function'`. Handlers are set as properties (no inline script).
- Busy follows the owner clarification, not the spec: `busy` shows "A check is already running. Try again soon." and re-enables the button. Any unknown status or throw shows the failure text.
- The status element is updated in place, so typed link and secret survive a check (REQ-080). Version lines load async; a failed call leaves them empty.
- `panel.html`: small styles only (Show row, version lines, status). CSP and scripts unchanged.
- `test-panel-settings.js` added to `test.yml` and `publish-ui.yml` after `test-orbit.js`.
- Review (2026-11-30, G2 sanity check): OK. `panel.js` matches T-09/T-10: secret built `password` and Show unchecked on each call, `onchange` property handlers only, feature detection per function, status updated in place (typed text kept), exact status strings, throw and unknown status give the failure text, Save unchanged. `panel.html`: CSS only; CSP and script tag untouched (REQ-065 holds: no inline script, handler attribute or external URL). Workflows run the new suite in both files. The `busy` text differs from the spec ("keep Checking...") but follows the logged owner answer in questions-and-answers.md; tech-spec.md still says the old thing, so fix it in the as-built pass. Later: version lines render async into a detached node if Settings is reopened fast (harmless). Tests were read, not run.

### 2026-11-30 G3 (T-11)
- `doGet` in `Code.gs` now checks in order: placeholder secret, then missing/empty token (`!p.token`), then `p.token !== CONFIG.SECRET`. Wording is exact from T-11. Order means the placeholder case wins even if a token is sent. Access check stays strict `!==`.
- `scriptVersion` is still set on every reply; `SCRIPT_VERSION` stays 1. Replies never include the secret or the token.
- Deviation: T-11 says keep the `ACTIONS` allow-list, but `Code.gs` has none (action dispatch is an if/else chain with `status_` as default). Nothing changed there. Risk: none new.
- Follow-up: owner must redeploy Code.gs (T-16) for the new messages to appear.
- Review 2026-11-30 (G3 sanity): OK. Messages match T-11 exactly; secret and token never echoed; placeholder (even sent as token) never grants access; `scriptVersion` set on all paths; tests cover the three cases, no-action-run and correct secret. The `ACTIONS` deviation is logged and correct. Later: `!p.token` runs before the strict compare, so an empty SECRET could never be matched by an empty token (good).

### 2026-11-30 Docs (T-04, T-05, T-13 RELEASING part)
- Updated `docs/ui-design.md` (Settings row, check status table), `docs/architecture.md` (IPC `ui:versions`, `ui:check-now`, preload functions, apiLevel 3, 2 s manual retry, shared `checkingNow` flag, three Code.gs messages) and `docs/RELEASING.md` (apiLevel 3 rollout order, manual redeploy, rollback).
- Docs follow the as-built code, not the spec: `busy` shows "A check is already running. Try again soon." and the flag is shared with the scheduled check. Spec needs fixing on both points. No tests run (docs only).
