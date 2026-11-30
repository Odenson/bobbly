# Sort Gmail inside Blobby — questions and answers
Backlog item: B-009 · Interviewed: 2026-11-30

## Pre-interview answers (from the assessment thread, 2026-11-30)
- Sorting while the PC is off: **not needed.**
- Scope: mail only for now; the Google/Gmail layer should allow non-mail jobs later.
- Move log: **a local file is fine** (replaces the Google Sheet).

## Q1. Which Google sign-in setting should Blobby use?
**Recommended:** In production, unverified
**Answer:** In production, unverified (one "unverified app" warning at first sign-in, no weekly re-sign-in).

## Q2. How should the move from Apps Script to the app happen?
**Recommended:** Switchable, then retire
**Answer:** Switchable, then retire (engine switch in Settings, compare previews, then remove Apps Script and the secret in a later step).

## Q3. Where should Blobby get your Google OAuth client ID?
**Recommended:** Paste it in Settings
**Answer:** Paste it in Settings (nothing from Gary's Google project goes in the public repo).

## Assumptions (open — assumed by orchestrator, not asked)
- Google desktop OAuth clients also issue a client secret that Google treats as non-confidential; if needed it is pasted in Settings with the client ID, never stored in the repo.
- Only the `gmail.modify` scope is requested now. Future non-mail features add scopes later with a fresh consent.
- Runs logged earlier in the Google Sheet are not imported; undo of those stays an Apps Script action until retirement.
- A short step-by-step Google Cloud setup guide is part of the work (docs/SETUP.md).
