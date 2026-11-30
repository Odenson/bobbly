# Self-updating app and UI — questions and answers
Backlog item: B-001 · Interviewed: 2026-11-30

## Q1. Which parts of updating feel clunky today?
**Recommended:** All three, UI and Code.gs first
**Answer:** All three, UI and Code.gs first. (a) App updates only apply when Blobby is closed; (b) every UI tweak needs a release; (c) Code.gs changes need a manual redeploy.

## Q2. How should UI changes reach the PC without a new release?
**Recommended:** Load UI files from GitHub
**Answer:** Load UI files from GitHub (the repo), not from Apps Script.

## Q3. What if the downloaded UI is missing, broken or fails its fingerprint check?
**Recommended:** Use built-in UI and tell me
**Answer:** Use the built-in UI and tell me (message in Blobby's bubble).

## Q4. How should the installed app itself update?
**Recommended:** Check at start, Restart button
**Answer:** Check at every start (and every few hours); show a "Restart to update" button when an update is ready.

## Q5. What to do about Code.gs (lives in Gary's Google account)?
**Recommended:** Warn when it's out of date
**Answer:** Warn when out of date: Code.gs reports its version and Blobby tells Gary when the script is older than the app expects. Redeploy stays manual; automating it is a separate later item.

## Assumptions (not asked)
- Out of scope: new features, other operating systems, signing the app, automating the Code.gs deploy.
- UI files are served from this GitHub repo and checked against a fingerprint (hash) published with each release; the UI keeps to the five fixed actions and the secret never leaves the PC.

## Clarifications
### C1. When should a UI change go live on the PC? (raised by review 1)
**Recommended:** On a manual Publish UI run
**Answer (owner):** Automatically on merge to main. Accepted risk: the hash comes from the same repo, so it guards against corruption, not a hijacked repo; the app's built-in main process, five actions and CSP stay fixed.
