# Blobby requirements

What Blobby does today, as testable statements. Written from the current code and tests.
Changed only by `/build-feature`, in the same PR as the code. Planned changes live in
`plans/<slug>/requirements-changes.md`. IDs are never reused.

## Safety

- REQ-001: Sorting only adds a label and removes the thread from the Inbox. It never deletes, marks spam, unsubscribes or sends.
- REQ-002: Every move is logged (run, time, thread, from, subject, label, rule) so it can be undone.
- REQ-003: Undo puts the latest not-yet-undone run back in the Inbox and removes the label.
- REQ-004: Preview changes nothing.
- REQ-005: Every sorter call needs the secret. A wrong or missing secret, or the unchanged default secret, returns an error and does nothing.
- REQ-006: The app only sends the five known actions, and only to a `script.google.com` HTTPS address.
- REQ-007: The app opens only Gmail links in the browser.
- REQ-008: The web app link and secret are never stored in the repo.

## Sorting rules

- REQ-010: Starred threads stay in the Inbox.
- REQ-011: Threads the owner has replied to, drafted, or sent to the same person in the last year stay in the Inbox.
- REQ-012: Mail from protected senders, government domains, and mail whose subject is a receipt, invoice, bill, security alert, password or code stays in the Inbox.
- REQ-013: AGL account mail stays; AGL promotional mail goes to junk.
- REQ-014: Booking.com stay mail stays, promos go to junk, unclear mail goes to review.
- REQ-015: Medibank account mail stays, promos go to junk, unclear mail goes to review.
- REQ-016: Amazon order, shipping and delivery mail goes to orders; other Amazon mail goes to junk.
- REQ-017: Mail from known order senders goes to orders.
- REQ-018: Mail from known subscription senders goes to subscriptions. World Vision goes to subscriptions unless the subject is about the account, then review.
- REQ-019: Mail from known junk senders goes to junk.
- REQ-020: Mail in the Gmail Promotions tab goes to junk, except from senders that need a person's judgement.
- REQ-021: Other bulk mail (has an unsubscribe header or bulk precedence) goes to review. Other personal mail stays.
- REQ-022: Each decision records which rule matched.
- REQ-023: One run looks at up to 100 Inbox threads and skips threads already carrying one of the four labels.

## Desktop app

- REQ-030: Blobby sits bottom right, always on top, and can be dragged.
- REQ-031: Round buttons give Preview, Sort and Review; a gear opens Settings.
- REQ-032: Sort first shows the preview. Nothing moves until the owner presses "Sort these N".
- REQ-033: The preview lists each thread with label, from, subject and rule, filterable by label.
- REQ-034: Clicking a row opens that email in Gmail.
- REQ-035: After a sort, the owner can undo the batch, after a second confirming press.
- REQ-036: The log shows the latest 200 moves, newest first, with undone moves struck through.
- REQ-037: With no saved link, the app opens Settings on first start.
- REQ-038: Errors appear in Blobby's bubble and the sheet, in plain words.
- REQ-039: Blobby shows moods for idle, working, done and error.

## Release

- REQ-050: The installed app checks GitHub Releases at start and every 6 hours, downloads quietly, and installs when next closed.
- REQ-051: A release builds the Windows installer only after the rule tests pass.
- REQ-052: Rule tests run on every pull request and on main.
