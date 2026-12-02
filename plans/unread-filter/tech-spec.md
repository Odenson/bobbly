# Unread filter in the review side sheet: technical spec
Status: as built (2026-12-02)
Plan: plans/unread-filter/plan.md · Tickets: tickets.md · Requirements: requirements-changes.md (REQ-033, 094, 106, 107, 108)

## Overview
Each preview item gets a boolean `unread`. The preview side sheet shows an "Unread N" chip that lists the unread items among the (up to 100) scanned threads. Display only. No new Gmail call, no change to what is sorted.

## Design
Components touched:
| File | Change |
|---|---|
| `apps-script/Code.gs` | `scan_` and `summarise_` carry `unread`. `SCRIPT_VERSION` 1 -> 2. |
| `desktop-app/sorter.js` | `scan` and `summarise` carry `unread`. |
| `desktop-app/panel.js` | Unread chip and filter in `showPreview` (lines 53-60); filter reset in `showLog` (line 80); `chips` gets `extra` (line 40). |
| `desktop-app/main.js` | `EXPECTED_SCRIPT_VERSION` 1 -> 2 (line 37). |
| docs | requirements, ui-design, architecture, test-traceability (T-05, 06, 09, 11). **Not done at the time of this as-built check** (see Docs below). |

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
Each file runs with `node test/<file>`; all `test/test-*.js` pass (build.md). T-12 runs all.
- `test/test-code-gs.js` (REQ-106): `scan_` row `unread` true/false from `isUnread()`; preview items carry a boolean; `summarise_` row without `unread` -> false; unread `keep` item -> true; `counts`, `wouldMove` and `samples` equal for all-read and all-unread input, and `samples` carry no `unread`. `SCRIPT_VERSION` asserted as integer 2 (lines 29-32 and 135-137; the REQ-084 case is renamed "REQ-084 / REQ-106 ... integer 2").
- `test/test-sorter.js` (REQ-106, REQ-094): `UNREAD` on a later or first message -> true; none -> false; unread item in a move category and in `keep`; `unread` boolean on every item; `counts`/`wouldMove` unchanged; same Gmail call sequence for unread and read threads, one `getThread` per thread, only existing read calls; `sort` still moves an unread thread; item fields are `from, id, label, rule, subject, unread` (line 175). `test-direct-e2e.js` needed no change.
- `test/test-panel-unread.js` (new, REQ-107, REQ-108): runs `panel.js` in a vm. Covers: "Unread N" chip counts every category incl. `keep`; chip after the category chips; picking it lists exactly the unread items with their own label tags; unread item still under its category chip and "To move"; other chip counts unchanged; no `unread` field -> "Unread 0"; missing `items` -> "Unread 0", no throw; title (preview and sort intent) and "Sort these N" unchanged, button still sends `sort-run`; unread-only-in-`keep` case; `NAMES` unchanged; log view has no Unread chip and is full after `'unread'` was picked (also via sorted view); log category chips still filter; re-opening preview after the log starts at "To move"; no `innerHTML`. Added to `.github/workflows/test.yml` (line 22) and `publish-ui.yml` (line 34).
- `test/test-main-ui.js` (lines 141-142): `EXPECTED_SCRIPT_VERSION = 2` regex; title updated.
- `test/test-manifest.js`: unchanged; derives the version from `Code.gs`.
- Docs: `docs/test-traceability.md` rows for REQ-106, 107, 108 and the REQ-033/094 `unread` mentions are **not yet written**.
- Manual (owner, T-13, open): redeploy `Code.gs`; leave one email unread; preview; press Unread; only it shows and it also shows under its category; "What I sorted" has no Unread chip. Check on both engines in use.

## Docs (open)
At this check, `docs/requirements.md`, `docs/test-traceability.md`, `docs/architecture.md` and the UI design doc hold no mention of REQ-106/107/108 or `unread`. Still to do (T-05, 06, 09, 11): add REQ-106/107/108; edit REQ-084 (drops "`SCRIPT_VERSION` is not changed"; it is now 2) and its traceability row ("`SCRIPT_VERSION` still 1"); add the `unread` field to REQ-033/094 and the traceability rows; update `requirements-changes.md`. Until then the docs disagree with the code on `SCRIPT_VERSION`.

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
