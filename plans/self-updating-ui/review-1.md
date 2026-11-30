# Review 1 — Self-updating app and UI (B-001)
## Gaps
1. [needs-detail] The CSP lives in the downloaded `index.html`/`panel.html` meta tag, so "CSP unchanged" (section 7) is not enforced. A hostile or broken UI could loosen its own CSP and reach the network. Fix: have `main.js` enforce the CSP through `session.webRequest.onHeadersReceived` (or reject a UI whose CSP differs), and add a test or manual check for it.
2. [needs-owner] UI goes live on every merge to `main` with no approval step, and the hash comes from the same branch. The owner's assumption was a fingerprint "published with each release". The plan deviates and calls the risk "accepted". Fix: ask Gary to confirm live-on-merge, or gate publishing on a tag or manual workflow run.
3. [needs-detail] The `publish-ui.yml` path filter lists only the four UI files. `expectedScriptVersion` is read from `Code.gs`, so a `Code.gs` version bump will not republish the manifest, and the app-side warning will not match. Fix: add `apps-script/Code.gs` and `scripts/make-ui-manifest.js` to the triggers. Also say how the app avoids false "bad hash" bubbles when raw.githubusercontent caching serves a new manifest with old files. For example, fetch the files by commit SHA, or retry quietly once before showing a message.

## Notes (non-blocking)
- Manual step 3 (older Code.gs) will warn every PC as soon as a bumped manifest is published. That is by design, but mention it in RELEASING.md.
- Rollout order (release v1.1.0, then deploy the new Code.gs) is sensible. A new Code.gs deployed before the app update is harmless.

VERDICT: GAPS
