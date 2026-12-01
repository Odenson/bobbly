# Test summary report

How well tested each Blobby release is. The testing lead adds one section per
`/build-feature` run, in the same PR as the code. Newest section first. Older
sections are never rewritten, except to close a manual check (say who and when).
Which test covers which requirement is in `test-traceability.md`.

## Current state (v1.3.0, 2026-12-02)

- 16 test files, all passing on `main`. CI runs every file on each PR and on `main`.
- Known gaps (no automated test): REQ-001, 002, 003 and 023 on the Apps Script
  engine (no Gmail stub), REQ-030, 032 to 036, 038, 039 (Electron UI, checked by
  hand), REQ-008, 064 and 104 (docs or review only).
- Manual checks still open: the six B-001 checks (1 to 6 in
  `plans/self-updating-ui/tech-spec.md`). The 1.1.0 install and script deploy
  worked, but the live `ui-published` update has not been confirmed.

## v1.3.0 baseline (2026-12-02)

Written when this report was introduced. Counts come from a fresh run on `main`.

| Test file | Result | Covers |
|---|---|---|
| `test-rules.js` | all passed | Apps Script sorting rules |
| `test-code-gs.js` | all passed | `doGet`, secret check, `scriptVersion` |
| `test-script-version.js` | all passed | Out-of-date script check |
| `test-ui-update.js` | 63 of 63 | UI download, hash, CSP, cache |
| `test-manifest.js` | all passed | Manifest, publish workflow |
| `test-app-update.js` | all passed | App update, preload, CSP |
| `test-main-ui.js` | 54 of 54 | `main.js` rules, UI window safety |
| `test-orbit.js` | 40 of 40 | Orbit buttons |
| `test-panel-settings.js` | 79 of 79 | Settings panel |
| `test-main-gmail.js` | 58 of 58 | Direct Gmail wiring in `main.js` |
| `test-classify.js` | 106 checks, 49,776 parity fixtures | Direct engine matches `Code.gs` |
| `test-gmail-client.js` | 72 checks | Gmail API client |
| `test-google-auth.js` | 131 checks | Sign-in |
| `test-move-log.js` | 33 checks | Move log |
| `test-sorter.js` | 279 checks | Preview, sort, undo |
| `test-direct-e2e.js` | 7 of 7 | Direct engine end to end |

Verdict: ready. No failing tests. Gaps and open manual checks are as listed above.

## v1.1.0 (2026-11-30): self-updating app and UI (B-001)

- Added 7 test files (rules, script version, `Code.gs`, UI update with 63 tests,
  manifest, app update, `main.js` UI with 31 tests). All passed before merge.
- Manual checks: the install and the Code.gs deploy were confirmed by the owner on
  2026-11-30. Checks 1 to 6 for the live UI update are still open.
- Verdict: shipped with the gaps listed in the traceability doc.
