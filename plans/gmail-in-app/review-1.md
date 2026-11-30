# Review 1 — Sort Gmail inside Blobby (B-009)
## Gaps
None at a high level. The plan covers all three owner answers (Q1 in production and unverified, Q2 switchable then retire, Q3 client ID pasted in Settings) and the pre-interview answers (local log, mail only, no PC-off sorting). It fits the architecture (built-in main-process code, `apiLevel` gating, release order) and keeps REQ-001/002/003 true on the new engine through R10, R11 and R13. It has automated tests and manual owner steps.

## Notes (non-blocking)
1. The Google "restricted scope" rules for `gmail.modify` may add a warning or limits for unverified apps. SETUP.md already says to check the console. Keep that wording.
2. Bumping `apiLevel` to 4 means installed level-3 apps stop getting new looks until the installer update. This is accepted in section 7. Make sure the release is tagged right after merge.
3. The duplicate REQ-075 numbering is flagged in requirements-changes.md for the owner. It does not block this plan.
4. "Disconnect keeps the client ID and secret by default" is an unasked choice. It is low risk and easy to change.

VERDICT: APPROVED
