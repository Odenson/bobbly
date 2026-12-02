# Unread filter in the review side sheet — requirement changes
Source: plans/unread-filter/plan.md

| ID | Action | Wording | Why |
|---|---|---|---|
| REQ-033 | change | The preview lists each thread with label, from, subject and rule, filterable by label and by an "Unread" chip (see REQ-107). (was: The preview lists each thread with label, from, subject and rule, filterable by label.) | Preview gains the Unread filter. |
| REQ-084 | change | `Code.gs` replies with a different message for each case: (a) the default secret is still in Code.gs, (b) no token was sent, (c) a token was sent but does not match. The default-secret case (a) wins even if a token is sent. The replies still include `scriptVersion` (REQ-062). (was: same, plus "`SCRIPT_VERSION` is not changed." The version is raised to 2 by REQ-106.) | Dev lead found the old sentence contradicts the bump. |
| REQ-094 | change | On the direct engine, `status`, `preview`, `sort`, `undo` and `changes` return the same fields the side sheet reads today (`account`, `scanned`, `counts`, `samples`, `items` (each with `unread`, see REQ-106), `wouldMove`, `moved`, `runId`, `restored`, `note`, label counts), so the sheet shows them unchanged. (was: same, without the `unread` note on `items`) | Direct engine preview items now carry `unread`. |
| REQ-106 | add | Every preview item, from both `Code.gs` (`scan_`/`summarise_`) and the direct engine (`sorter.js`), carries a boolean `unread`. It is true when the thread has at least one unread message (Apps Script: `isUnread()`; direct: `UNREAD` label on any message), otherwise false. An item from an older script with no `unread` is treated as false. It adds no Gmail request and does not change the scan size (REQ-023). | R1, R2, R5: both engines give the same field from data already fetched. |
| REQ-107 | add | The preview side sheet shows an "Unread N" chip after the category chips. N is the number of scanned items with `unread` true, in every category including "Staying in inbox". Picking it lists exactly those items. Other chips and "To move" list and count as before, and an unread item still appears under its own category. Counts in the title, `wouldMove` and the "Sort these N" button do not change. | R3, R4, R7: display-only filter over the first 100 scanned threads. |
| REQ-108 | add | The "What I sorted" log has no Unread chip. Opening it after the Unread chip was picked in the preview shows the full log (filter reset to "all"), not an empty list. | R6: the log has no unread data. |

## Plan requirements to REQ IDs
- R1 -> REQ-106 (Code.gs)
- R2 -> REQ-106 (direct engine), REQ-094
- R3 -> REQ-107 (chip and count)
- R4 -> REQ-107 (filtering), REQ-033
- R5 -> REQ-106 (no extra requests), REQ-023 (scan size, unchanged)
- R6 -> REQ-108
- R7 -> REQ-107 (counts, button unchanged); REQ-001 and REQ-032 already cover never deleting and sort-after-preview, unchanged

## Notes
- No deletions.
- `docs/requirements.md` already uses REQ-075 twice (orbit hover, Settings "Show"). Not touched by this feature; flagging for the owner.
