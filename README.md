# Blobby

Blobby is a little desktop helper for Windows that sorts Gmail using plain rules (no AI, no cost).

- `apps-script/Code.gs` runs inside your Google account and does the sorting.
- `desktop-app/` is the Blobby window (Electron).
- `test/test-rules.js` checks the sorting rules without touching Gmail.
- `docs/SETUP.md` first-time setup. `docs/RELEASING.md` how to publish a new version.
- `docs/whiteboard/` the workflow whiteboard (idea to merged code) and its backup.

Your private Apps Script link and secret are **never** stored in this repo. They live in Google and in Blobby's settings box on your PC.
