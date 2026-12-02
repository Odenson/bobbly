# Review 1 — Unread filter in the review side sheet
## Gaps
None.

## Notes (non-blocking)
- Code references check out: `scan_` and `summarise_` in Code.gs, `scan` and `summarise` in sorter.js (messages carry `labelIds`), `chips`, `showPreview` and `showLog` in panel.js.
- The R6 reset is partly already handled. panel.js line 238 clears `filter` when the view type changes. The explicit reset in `showLog` is still a cheap guard.
- Owner's "first 100 only" answer is respected, with no extra Gmail calls.
- REQ-106 to REQ-108 follow REQ-105, the highest ID used. The duplicate REQ-075 is correctly left alone.
- The `script-version.js` bump is left to the builder, which is fine.

VERDICT: APPROVED
