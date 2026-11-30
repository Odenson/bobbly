# Settings tab upgrades (B-007 + B-008) — questions and answers
Backlog items: B-007, B-008 (combined, slug `settings-upgrades`) · Interviewed: 2026-11-30

## Q1. What should the Settings tab show about versions?
**Recommended:** App and look version
**Answer:** App and look version (Recommended): "Blobby 1.1.0" and "Look abc1234 (built in / downloaded)".

## Q2. When "Check for a new look now" finds one, when should it apply?
**Recommended:** Apply when I close the sheet
**Answer:** Apply when I close the sheet: it downloads and verifies the new look, Settings says it is ready, and it switches when the side sheet closes.

## Q3. Should the clearer token errors need a Code.gs version bump?
**Recommended:** No bump, wording only
**Answer:** No bump, wording only: clearer messages appear once Code.gs is redeployed; no out-of-date warning is forced.

## Assumptions (not asked; owner can change)
- B-007: the secret box is hidden each time Settings opens; a "Show" checkbox reveals it. "Missing" = no secret sent (or Code.gs still has the placeholder); "wrong" = secret sent but different.
- B-008: the check-now button reuses the existing verified download rules (same checks, same folder rules); it shows "You're on the latest look", "New look ready" or a plain failure message in Settings.
- Out of scope: checking for installer (app) updates from Settings.

## Clarifications
- Busy result of the check button (answered by orchestrator, from dev-lead note; REQ-079/081 don't conflict): if a check is already running (e.g. the scheduled one), Settings shows "A check is already running. Try again soon." and re-enables the button. It never stays on "Checking..." after the call returns.
