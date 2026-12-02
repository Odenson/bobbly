# Unread filter in the review side sheet: technical spec
Status: design
Plan: plans/unread-filter/plan.md · Tickets: tickets.md · Requirements: requirements-changes.md (REQ-033, 094, 106, 107, 108)

## Overview
Each preview item gets a boolean `unread`. The preview side sheet shows an "Unread N" chip that lists the unread items among the (up to 100) scanned threads. Display only. No new Gmail call, no change to what is sorted.

## Design
Components touched:
| File | Change |
|---|---|
| `apps-script/Code.gs` | `scan_` and `summarise_` carry `unread`. `SCRIPT_VERSION` 1 -> 2. |
| `desktop-app/sorter.js` | `scan` and `summarise` carry `unread`. |
| `desktop-app/panel.js` | Unread chip and filter in `showPreview`; filter reset in `showLog`. |
| `desktop-app/main.js` | `EXPECTED_SCRIPT_VERSION` 1 -> 2 (line 37). |
| docs | requirements, ui-design, architecture, test-traceability (T-05, 06, 09, 11). |

`main.js`, `preload.js`, IPC and `toPanel` pass `items` through untouched (no `items` use in `main.js`), so the field reaches the panel with no change. `apiLevel` stays 4 (no new bridge call). `panel.js` is a UI file: it goes live on merge to `main`. `Code.gs` and `sorter.js` change behaviour, so `Code.gs` needs a manual redeploy and `sorter.js` needs an app release (owner decisions, not part of the build).

## Interfaces
Preview item shape (both engines), one new field:
`{ id, from, subject, label, rule, unread }` with `unread` boolean.

- `scan_(limit)` row (Code.gs): add `unread: t.isUnread()`. `t` is the `GmailThread`; `isUnread()` is true if any message is unread. Row is `{thread, id, from, subject, action, rule, unread}`.
- `summarise_(rows, mode)`: item gets `unread: !!r.unread`.
- `scan(me)` row (sorter.js): add `unread: msgs.some(m => (m.labelIds || []).indexOf('UNREAD') >= 0)`. Row is `{id, from, subject, action, rule, unread}`. `msgs` is the thread already fetched by `gmail.getThread`.
- `summarise(rows, mode, account)`: item gets `unread: !!r.unread`.
- `sort`/`undo`/`changes` replies: unchanged. Sort uses rows only for `action`, so the extra field has no effect; `sorted` view items may carry `unread`, which the panel ignores.
- `chips(keys, counts, total, current, onPick, allLabel, extra)` in panel.js: new optional `extra` = `{ key, text }`, appended after the category chips as `add(extra.key, extra.text)`. Without it the function behaves as today (log call unchanged). Do not add `unread` to `NAMES` (it would show on label tags).
- `showPreview(v)`: `const unread = items.filter(i => i.unread).length;` pass `{ key: 'unread', text: 'Unread ' + unread }`. Shown list: `filter === 'all'` -> `moving`; `filter === 'unread'` -> `items.filter(i => i.unread)`; else `items.filter(i => i.label === filter)`.
- `showLog(v)`: before computing `shown`, `if (filter === 'unread') filter = 'all';` and pass no `extra`.

## Data
No stored data. `unread` is not written to the Sheet log, `move-log.jsonl` or `config.json`. Gmail data used is already fetched: Apps Script thread state; direct engine `labelIds` on each message from `getThread` (metadata format returns `labelIds`).

## Behaviour
- Unread = at least one unread message in the thread (Gmail's rule).
- Chip count N = scanned items with `unread` true, any category including `keep` ("Staying in inbox"). The chip is independent of "To move" and of the category chips: an unread item is also listed under its category chip, and under "To move" if it is moved.
- Picking Unread lists exactly the unread items, with their own label tags. Empty result shows the existing "Nothing here." row.
- Title ("I'd sort X of Y emails"/"Ready to sort X"), `wouldMove`, `counts`, and the "Sort these X" button stay based on `moving`. Picking a chip never changes them.
- Item with no `unread` (old deployed script) counts as false; the chip shows 0. Chip still renders.
- Scan stays at the newest 100 threads (`CONFIG.MAX_THREADS`, `max: 100`). Items beyond are never counted.
- Filter state: `filter` is shared with `showLog`. Opening a view of a different type already sets `filter = null` (panel.js ~238); `showLog` additionally resets a stale `'unread'` to `'all'`, so the log is never empty from it (REQ-108). Re-opening the preview after a sort or log starts at "To move".
- Edge: `d.items` missing -> `items = []`, chip "Unread 0".
- Chip placement is after the category chips (plan assumption, owner did not specify).

## Safety
- Display only. No mail change; mail is only ever labelled/moved, never deleted (REQ-001 unchanged). No new Gmail scope, endpoint or host. `gmail-client.js` untouched, so its source-scan safety test is unaffected.
- `panel.js` keeps its rules: no innerHTML, no network, no storage (existing source-scan tests in `test-panel-settings.js`). Chip text is built with `el()` text nodes.
- Version bump: every PC warns "My Google script is out of date" until `Code.gs` is redeployed (REQ-062/063, `docs/RELEASING.md`). `make-ui-manifest.js` reads `SCRIPT_VERSION` from `Code.gs`, so the manifest follows automatically. Owner should merge only when ready to redeploy.

## Tests
Run with the repo's `node test/test-*.js` style (T-12 runs all).
- `test/test-code-gs.js` (REQ-106): mock threads with `isUnread()` true and false -> item `unread` true/false; row without `unread` -> false in `summarise_`; `counts`, `wouldMove` and `samples` equal old values. Update the two assertions that hard-code `SCRIPT_VERSION` 1 (lines ~29-32 and ~135-137): expect 2. The REQ-084 "unchanged (1)" case applies to that earlier feature; change it to assert the integer value 2 and rename it (not "unchanged") so it does not contradict this feature.
- `test/test-sorter.js` (REQ-106, REQ-094, R5): `UNREAD` on any one message -> true; none -> false; message with no `labelIds` -> false; mixed threads in one scan; count of stubbed Gmail calls equals the count before this change. `test/test-direct-e2e.js` only if its shape check needs `unread`.
- `test/test-panel-settings.js` or new `test/test-panel-unread.js` (REQ-107, REQ-108): load `panel.js` in a vm as `test-panel-settings.js` does (line ~54). Cases: chip text "Unread N" with `keep` items counted; picking it lists exactly unread items; an unread item still listed under its category chip; items without `unread` -> "Unread 0"; title and "Sort these N" unchanged after picking; log view has no Unread chip and shows all rows after `filter` was `'unread'`. A new test file must follow the `package.json` test script and any `build.files` rule.
- `test/test-main-ui.js` (~141-142): `EXPECTED_SCRIPT_VERSION` regex expects 2; title updated.
- `test/test-manifest.js`: no change (derives the value from `Code.gs`); must still pass.
- Docs: `docs/test-traceability.md` rows for REQ-106, 107, 108; REQ-033 and REQ-094 rows mention `unread`.
- Manual (owner, T-13): redeploy `Code.gs`; leave one email unread; preview; press Unread; only it shows and it also shows under its category; "What I sorted" has no Unread chip. Check on both engines in use.

## Deploy
1. Merge to `main`: `panel.js` and `Code.gs` changes publish a new UI folder automatically (manifest `expectedScriptVersion` = 2).
2. Owner redeploys `Code.gs` as a new Apps Script version (`docs/RELEASING.md`). Until then, script-engine previews show "Unread 0" and the out-of-date warning appears once per session.
3. Direct engine needs an app release (tagged installer) for `sorter.js` and `main.js`. Not done by this feature. Old apps with the new look: the chip shows 0 on the direct engine until updated; no error.

## Dependencies
No new runtime, library or Action. Existing, unchanged by this feature: Electron ^45.5.0, electron-builder ^26.18.0, Node 24, `actions/checkout` and `actions/setup-node` v5. Dependency check in `build.md` (2026-12-02): none found, `npm audit --omit=dev` 0 vulnerabilities. Not re-verified against vendor policy here since nothing is added. Open note from the architecture doc: `safeStorage` sync calls are removed in Electron 46 (existing, unrelated).

## Limits
- Only the newest 100 unlabelled inbox threads are covered; unread elsewhere in the inbox is not counted.
- Thread-level unread: a thread with one unread reply among read messages counts as unread.
- "What I sorted" and the sorted view have no unread data.
- `docs/requirements.md` has REQ-075 twice (existing, not touched).
