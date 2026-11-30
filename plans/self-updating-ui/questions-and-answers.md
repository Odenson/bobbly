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
