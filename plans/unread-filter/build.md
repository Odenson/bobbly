# Unread filter in the review side sheet — build notes
Plan: plans/unread-filter/

## Groups
| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-01 to T-13 | One small behaviour across Code.gs, sorter.js and panel.js; the engines and the chip cannot be tested apart. T-13 is an owner action and is left open. | building |

## Dependency check
none found (2026-12-02). `npm audit --omit=dev`: 0 vulnerabilities. Electron ^45.5.0, electron-builder ^26.18.0, Node 24 and checkout/setup-node v5 in the workflows, all unchanged by this feature. (`npm outdated` shows electron-updater only because node_modules was not installed here.)

## Approaches and considerations
- 2026-12-02, design check of tech-spec.md (reviewer): spec fits architecture, plan, tickets and REQ-033/094/106-108. Display only, no new calls, no new scope, not over-built. One change needed:
  1. REQ-084 in `docs/requirements.md` says "`SCRIPT_VERSION` is not changed". Bumping to 2 makes that live requirement false, and the spec only renames the test. Add a doc step (T-05 or T-09) to edit REQ-084 (drop that sentence, or say "as of the bump to 2 in REQ-106"), and add it to `requirements-changes.md`. Otherwise requirements and code disagree.
  Minor, no action: plan.md section 5 omits the `|| []` guard that the spec and T-03 use; spec is right.
- 2026-12-02, G1 code tickets T-01..T-04, T-07, T-08, T-10 (builder): followed tech-spec.md, no deviation. `unread` added to `scan_`/`summarise_` (Code.gs) and `scan`/`summarise` (sorter.js, `|| []` guard, no new Gmail calls). panel.js: `chips` got an optional `extra` arg; Unread chip and filter in `showPreview`; `showLog` resets a stale `'unread'` filter. `SCRIPT_VERSION` and `EXPECTED_SCRIPT_VERSION` set to 2. Tests were already written; all `test/test-*.js` pass. Docs tickets (T-05, 06, 09, 11) not done. Risk: every PC warns "script out of date" until Code.gs is redeployed (T-13).
- 2026-12-02, code sanity review of G1 code (reviewer): Code.gs, sorter.js, panel.js, main.js and the version tests match tech-spec.md; no deviation, no unrelated change, no new Gmail call, no safety break, no dependency change. Not yet done (expected, owner of build to finish before the as-built check): docs tickets T-05, T-06, T-09 (incl. REQ-084 edit from the design check), T-11. Later: no git history in this checkout, so the diff was checked by reading the files.
- 2026-12-02, docs T-06 (architecture.md) and ui-design.md part of T-09 (builder): added the `unread` field to the shared preview item shape and the Direct engine rules; added the "Unread N" chip to the Preview row. No deviation. requirements.md, REQ-084, traceability and test report left to others.
