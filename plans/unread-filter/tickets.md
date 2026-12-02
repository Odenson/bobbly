# Unread filter in the review side sheet — tickets
Plan: plans/unread-filter/plan.md
Requirement changes: plans/unread-filter/requirements-changes.md

## Coverage
| Requirement | Tickets |
|---|---|
| R1 / REQ-106 (Code.gs) | T-01, T-02, T-05, T-10 |
| R2 / REQ-106, REQ-094 (direct) | T-03, T-04, T-06, T-10 |
| R3 / REQ-107 (chip, count) | T-07, T-08, T-11 |
| R4 / REQ-107, REQ-033 (filtering) | T-07, T-08, T-11 |
| R5 / REQ-106, REQ-023 (no extra calls) | T-03, T-04, T-10 |
| R6 / REQ-108 | T-07, T-08, T-11 |
| R7 / REQ-107 (unchanged counts, button) | T-08, T-12 |
| Core doc: REQ-033 change | T-05 |
| Core doc: REQ-094 change | T-06 |
| Core doc: REQ-106 add | T-05 |
| Core doc: REQ-107, REQ-108 add | T-09 |
| Script version / redeploy | T-10, T-13 |

## Tickets

### T-01 — Code.gs: unread flag on items
- **Status:** ✅ done
- **Depends on:** none
- **Covers:** R1, REQ-106
- **Files:** apps-script/Code.gs
- **Do:** In `scan_(limit)` (~line 201) add `unread: t.isUnread()` to each row. In `summarise_(rows, mode)` (~231) add `unread: !!r.unread` to each item. Leave counts, samples and `wouldMove` untouched.
- **Done when:** a preview from `Code.gs` returns items with a boolean `unread`; existing `test/test-code-gs.js` still passes.

### T-02 — Test: Code.gs unread
- **Status:** ✅ done
- **Depends on:** T-01
- **Covers:** R1, REQ-106
- **Files:** test/test-code-gs.js
- **Do:** Give mock threads an `isUnread()` method. Add cases: unread thread gives `unread: true`; read thread gives `false`; a row with no `unread` gives `false` in `summarise_`. Check `counts` and `wouldMove` equal the old values.
- **Done when:** `node test/test-code-gs.js` passes with the new cases.

### T-03 — sorter.js: unread flag on items
- **Status:** ✅ done
- **Depends on:** none
- **Covers:** R2, R5, REQ-106, REQ-094
- **Files:** desktop-app/sorter.js
- **Do:** In `scan(me)` (~85) add `unread: msgs.some(m => (m.labelIds || []).indexOf('UNREAD') >= 0)` to each row. In `summarise(rows, mode, account)` (~22) add `unread: !!r.unread` to each item. Add no new `gmail.*` calls; keep the 100-thread limit.
- **Done when:** direct-engine preview items carry a boolean `unread`; existing sorter tests pass.

### T-04 — Test: sorter unread and call count
- **Status:** ✅ done
- **Depends on:** T-03
- **Covers:** R2, R5, REQ-106, REQ-094
- **Files:** test/test-sorter.js, test/test-direct-e2e.js (only if its shape check needs `unread`)
- **Do:** Add cases: UNREAD on any one message gives `unread: true`; no UNREAD gives `false`; mixed threads in one scan. Assert the number of stubbed Gmail calls equals the count before this change. Keep the shape comparison with Code.gs items in step.
- **Done when:** `node test/test-sorter.js` and `node test/test-direct-e2e.js` pass.

### T-05 — Docs: requirements.md for REQ-033 and REQ-106
- **Status:** ✅ done
- **Depends on:** none
- **Covers:** REQ-033, REQ-106
- **Files:** docs/requirements.md
- **Do:** Replace REQ-033 (line 40) with the "change" wording in requirements-changes.md. Add REQ-106 after REQ-105 using the exact "add" wording. Do not touch the duplicate REQ-075.
- **Done when:** the two entries match requirements-changes.md word for word.

### T-06 — Docs: requirements.md REQ-094, architecture.md
- **Status:** ✅ done
- **Depends on:** none
- **Covers:** REQ-094, R2
- **Files:** docs/requirements.md, docs/architecture.md
- **Do:** Replace REQ-094 (line 104) with the "change" wording. In `docs/architecture.md`, in the shared preview/items shape (both engines, and the Direct engine section), note the per-item `unread` boolean: any unread message in the thread; old scripts omit it and it counts as false.
- **Done when:** REQ-094 matches requirements-changes.md; architecture.md mentions `unread` in the items shape.

### T-07 — panel.js: Unread chip, filter, log reset
- **Status:** ✅ done
- **Depends on:** none
- **Covers:** R3, R4, R6, REQ-107, REQ-108, REQ-033
- **Files:** desktop-app/panel.js
- **Do:** In `showPreview` (~48) compute `unread = items.filter(i => i.unread).length`. Add an "Unread N" chip after the category chips (extend `chips`/`NAMES` minimally, e.g. an optional extra-chip argument; key `'unread'`). When `filter === 'unread'`, set `shown = items.filter(i => i.unread)`. Keep other chips, "To move", the title and the "Sort these N" button based on `moving`, unchanged. In `showLog`, add no Unread chip and set `filter = 'all'` if it is `'unread'`. Note the view-type change at ~line 238 already clears `filter`; keep that.
- **Done when:** preview shows the chip with the right count, including `keep` items; picking it lists only unread items; the log view shows no chip and is not empty after Unread was picked.

### T-08 — Test: panel Unread chip
- **Status:** ✅ done
- **Depends on:** T-07
- **Covers:** R3, R4, R6, R7, REQ-107, REQ-108
- **Files:** test/test-panel-settings.js (or new test/test-panel-unread.js; if new, follow how existing tests load panel.js and check `package.json` test script/build.files rules)
- **Do:** Test with items across categories incl. `keep`: chip count N; picking Unread lists exactly unread items; an unread item is still under its category chip; items with no `unread` count 0; title and "Sort these N" unchanged; log view has no Unread chip and shows the full log after `filter` was `'unread'`.
- **Done when:** the panel test passes and fails if the chip filter or the log reset is removed.

### T-09 — Docs: requirements.md REQ-107/108, ui-design.md
- **Status:** ✅ done
- **Depends on:** T-05
- **Covers:** REQ-107, REQ-108, REQ-084
- **Files:** docs/requirements.md, docs/ui-design.md
- **Do:** Add REQ-107 and REQ-108 after REQ-106 using the exact "add" wording. Edit REQ-084 as in requirements-changes.md (drop "`SCRIPT_VERSION` is not changed"). In `docs/ui-design.md` add the "Unread N" chip (after the category chips, preview only, first 100 scanned, not in "What I sorted") to the preview side sheet description.
- **Done when:** entries match requirements-changes.md; ui-design.md describes the chip.

### T-10 — Script version bump
- **Status:** ✅ done
- **Depends on:** T-01, T-03
- **Covers:** R1, R2, R5
- **Files:** apps-script/Code.gs (line 18), desktop-app/main.js (line 37), test/test-script-version.js and any test asserting version 1
- **Do:** `docs/RELEASING.md` and `architecture.md` say `SCRIPT_VERSION` is bumped when `Code.gs` behaviour changes. Set `SCRIPT_VERSION = 2` in Code.gs and `EXPECTED_SCRIPT_VERSION = 2` in main.js. Update tests that hard-code 1. If that causes a failing test about REQ-084 ("not changed"), keep REQ-084 as is: it applies to that earlier feature. Do not release.
- **Done when:** both constants are 2; `test/` script-version and code-gs tests pass. A bump makes every PC warn until `Code.gs` is redeployed (T-13).

### T-11 — Traceability docs
- **Status:** ✅ done
- **Depends on:** T-02, T-04, T-08, T-09
- **Covers:** REQ-033, REQ-094, REQ-106, REQ-107, REQ-108
- **Files:** docs/test-traceability.md
- **Do:** Add rows for REQ-106 (`test-code-gs.js`, `test-sorter.js`), REQ-107 and REQ-108 (the panel test). Update the REQ-033 and REQ-094 rows to mention `unread`.
- **Done when:** every new or changed REQ in this feature has a traceability row naming a real test file.

### T-12 — Full test run
- **Status:** ✅ done
- **Depends on:** T-02, T-04, T-08, T-10
- **Covers:** R7, R5
- **Files:** none
- **Do:** Run every `test/test-*.js` (or the repo's test command). Fix regressions in this feature's code only. Confirm no code path deletes mail and `wouldMove` and counts tests are unchanged.
- **Done when:** the whole suite passes.

### T-13 — Owner: redeploy Code.gs and manual check
- **Status:** ☐ todo
- **Owner action:** yes
- **Depends on:** T-12
- **Covers:** R1, R3, R4, R6
- **Files:** none
- **Do:** Owner redeploys `Code.gs` as a new Apps Script version (steps in docs/RELEASING.md) and decides when to release the app. Then: leave one email unread in the inbox, open the preview, press Unread, check only that email shows and that it also shows under its category; open "What I sorted" and confirm no Unread chip.
- **Done when:** owner confirms the manual check on both engines used, and the out-of-date warning is gone after redeploy.
