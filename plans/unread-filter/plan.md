# Plan: Unread filter in the review side sheet (B-012)

## 1. Goal
Add an "Unread" chip to the preview list in Blobby's side sheet. It shows which of the scanned emails are still unread, so Gary can see what he hasn't read yet. It only covers the emails the scan already looks at (the newest 100 not yet labelled by Blobby). An unread email still shows under its own category chip too.

## 2. Out of scope
- Counting unread over the whole inbox (owner: first 100 only).
- An Unread chip in the "What I sorted" log (it has no unread data).
- Changing what gets moved, any classification rule, or marking mail read/unread.
- Extra Gmail calls or a larger scan.

## 3. Current state
- `apps-script/Code.gs`: `scan_(limit)` (line ~201) builds rows `{thread, id, from, subject, action, rule}`. `summarise_(rows, mode)` (~231) builds `items` `{id, from, subject, label, rule}`.
- `desktop-app/sorter.js`: `scan(me)` (~85) builds the same rows from `gmail.getThread`, whose messages carry `labelIds`. `summarise(rows, mode, account)` (~22) builds the same `items`.
- `desktop-app/panel.js`: `showPreview` (~48) shows chips from `chips(keys, counts, total, current, onPick, allLabel)`. `filter` is one variable shared with `showLog`.

## 4. Approach
Each item gets a boolean `unread`. A thread is unread if any message in it is unread (Gmail's rule). Both engines already fetch the data, so there are no new calls.
- Apps Script: `t.isUnread()` (thread level, true if any message is unread).
- Direct engine: any message with `'UNREAD'` in `labelIds`.
The chip is a filter over the preview items only. It lists all unread items, including "Staying in inbox" (`keep`) ones. Rejected: a separate Gmail unread search (extra call, and could include threads outside the scan).

## 5. Changes by area
- `apps-script/Code.gs`: in `scan_`, add `unread: t.isUnread()` to each row. In `summarise_`, add `unread: !!r.unread` to each item. Counts, samples and `wouldMove` are unchanged.
- `desktop-app/sorter.js`: in `scan`, add `unread: msgs.some(m => m.labelIds.indexOf('UNREAD') >= 0)` to each row. In `summarise`, add `unread: !!r.unread` to each item.
- `desktop-app/panel.js`: in `showPreview`, count `unread = items.filter(i => i.unread).length`. Add an "Unread N" chip after the category chips. When picked, `shown = items.filter(i => i.unread)`. Keep the title and "Sort these N" button based on `moving`, unchanged. `showLog` gets no Unread chip, and must not inherit `filter === 'unread'` from the preview (reset to 'all' if it does). Extend `chips`/`NAMES` minimally to support the extra chip.
- Log sheet and move log: no change (`unread` is not stored).

## 6. Requirements
- R1. Every preview item from `scan_`/`summarise_` (Code.gs) carries a boolean `unread`, true when the thread has at least one unread message.
- R2. Every preview item from the direct engine (`sorter.js`) carries the same `unread` boolean, from the `UNREAD` label on any message.
- R3. The preview side sheet shows an "Unread N" chip, with N counted over the scanned items (all categories, including "Staying in inbox").
- R4. Picking the Unread chip lists exactly the unread items; other chips and "To move" still list and count as before, and an unread item still appears under its own category.
- R5. The scan size stays at the first 100 threads; no extra Gmail requests are added.
- R6. The "What I sorted" log has no Unread chip and is not left empty by a previously picked Unread filter.
- R7. Sorting, counts, `wouldMove` and the "Sort these N" button are unchanged; mail is only ever labelled/moved, never deleted.

## 7. Risks and safety
- Display-only change; nothing touches mail, releases or auto-update. No new Gmail permissions.
- Old deployed script versions return items without `unread`: the chip then shows 0 (treated as false). Gary must redeploy `Code.gs` to see Apps Script results; the app's script-version check may flag this. Check whether `desktop-app/script-version.js` expects a version bump, and bump it if the repo's convention requires it.
- Both engines must stay in step (existing tests compare shapes).

## 8. Testing
- `test/test-code-gs.js`: R1 (mock thread `isUnread` true/false, item flag).
- `test/test-sorter.js`: R2, R5 (UNREAD label on any message; call count unchanged).
- `test/test-panel-settings.js` or a new panel test: R3, R4, R6 (chip count, filtering, log view).
- Run the whole `test/` suite for R7.
- Manual: leave one email unread in the inbox, open the preview, press Unread, check only that email shows; check it also shows under its category; open "What I sorted" and confirm no Unread chip.

## 9. Core document changes
- `docs/requirements.md`: add the Unread chip requirement (preview only, first 100 scanned).
- `docs/ui-design.md`: add the Unread chip to the preview side sheet description.
- `docs/architecture.md`: note the per-item `unread` field in the shared preview shape of both engines.

## 10. Open assumptions
- Unread = at least one unread message in the thread (Q3).
- Chip includes "Staying in inbox" items (Q4).
- Chip placed after the category chips (optional; owner did not say).

## 11. Changes from review N
Not applicable (first version).
