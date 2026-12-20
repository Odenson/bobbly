# Blobby backlog

Ideas, problems and suggestions captured with `/idea`. Nothing here is committed
to; items are listed and prioritised later.

## Entry format

```
### B-NNN — <title>

- **Status:** 💡 idea (YYYY-MM-DD)   (later: 🛠 planning, 📋 plan complete — set by /new-feature; 🔨 building, ✅ built — set by /build-feature)
- **Slug:** kebab-case-folder-name
- **Kind:** bug | feature | improvement
- **Area:** Orbit UI | side sheet | sorting rules | Code.gs | releases | ...
- **Added:** YYYY-MM-DD

Two to five plain-language sentences: what was wanted or seen, why it matters,
and any direction already given.
```

## Items

### B-001 — Self-updating app and UI served from Apps Script

- **Status:** ✅ built (2026-11-30). Code.gs deployed and v1.1.0 released and installed by Gary (2026-11-30)
- **Slug:** self-updating-ui
- **Kind:** improvement
- **Area:** releases
- **Added:** 2026-11-29
- **Plan:** plans/self-updating-ui/
- **Built:** PR #19; spec in plans/self-updating-ui/tech-spec.md

Rebuilding and restarting Blobby for every change feels clunky. Gary wants the app to update itself, and floated serving the UI from Apps Script so a change needs no rebuild. Installer auto-update from GitHub Releases is already in place; this is about going further.

### B-002 — Voice commands

- **Status:** 💡 idea (2026-11-29)
- **Slug:** voice-commands
- **Kind:** feature
- **Area:** Orbit UI
- **Added:** 2026-11-29

Talk to Blobby instead of clicking, for example saying "sort my inbox", and have him answer out loud.

### B-003 — Real conversation with Blobby via an AI model

- **Status:** 💡 idea (2026-11-29)
- **Slug:** blobby-conversation
- **Kind:** feature
- **Area:** Orbit UI
- **Added:** 2026-11-29

Chat with Blobby properly, backed by an AI model, rather than only pressing buttons. Natural next step after voice commands. Today Blobby uses plain rules with no AI.

### B-004 — "Put this one back" button on reviewed rows

- **Status:** 💡 idea (2026-11-29)
- **Slug:** put-back-button
- **Kind:** improvement
- **Area:** side sheet
- **Added:** 2026-11-29

Add a button on each row in the reviewed list to return just that email to the Inbox, instead of undoing a whole batch.

### B-005 — Hide the bubbles around Blobby until clicked or focused

- **Status:** ✅ built (2026-11-30)
- **Slug:** hide-orbit-bubbles
- **Kind:** improvement
- **Area:** Orbit UI
- **Added:** 2026-11-29
- **Plan:** plans/hide-orbit-bubbles/
- **Built:** PR #21

Gary wants the round buttons that encircle Blobby to be hidden by default. They should only appear when he clicks Blobby or when Blobby has focus, so the desktop stays uncluttered.

### B-006 — Workflows use actions on the deprecated Node.js 20

- **Status:** ✅ built (2026-11-30), with dependency-currency checks (Dependabot, build-feature step 2, tech designer, dev lead)
- **Slug:** workflow-node-update
- **Kind:** bug
- **Area:** releases
- **Added:** 2026-11-29

GitHub shows a warning on the Release Blobby workflow, and probably the test workflow too: "Node.js 20 is deprecated. The following actions target Node.js 20 but are being forced to run on Node.js 24: actions/checkout@v4, actions/setup-node@v4." The workflows should be moved to action versions that support the newer Node.js so the warning goes away and releases don't break later.

### B-007 — Show the secret in Blobby settings and clearer token errors

- **Status:** ✅ built (2026-11-30), combined with B-008
- **Slug:** show-secret-setting
- **Kind:** improvement
- **Area:** side sheet
- **Added:** 2026-11-29
- **Plan:** plans/settings-upgrades/ (combined with B-008)
- **Built:** with B-008; spec in plans/settings-upgrades/tech-spec.md

The secret box in settings is masked, so Gary can't check that what he pasted matches the secret in Code.gs. Add a "Show" checkbox next to the field. Also make the error clearer, telling a missing secret apart from a wrong one.

### B-008 — Show the UI version and check for a new look on demand

- **Status:** ✅ built (2026-11-30), combined with B-007
- **Slug:** pull-ui-update
- **Kind:** feature
- **Area:** settings, self-updating UI
- **Added:** 2026-11-30
- **Plan:** plans/gmail-in-app/
- **Built:** PR #34; spec in plans/gmail-in-app/tech-spec.md
- **Plan:** plans/settings-upgrades/ (combined with B-007)
- **Built:** with B-007; spec in plans/settings-upgrades/tech-spec.md

Gary wants a new setting that pulls a UI change straight away, instead of waiting for Blobby's next scheduled check (at start and every 4 hours).

Gary also wants settings to show the version number Blobby is on, so he can tell which version he has. This works together with the refresh: he can see when a later version exists and then pull it straight away.

### B-009 — Sort Gmail inside Blobby (no Apps Script)

- **Status:** ✅ built (2026-11-30)
- **Slug:** gmail-in-app
- **Kind:** improvement
- **Area:** sorting engine, Code.gs, settings, releases
- **Added:** 2026-11-30
- **Plan:** plans/gmail-in-app/
- **Built:** PR #34; spec in plans/gmail-in-app/tech-spec.md

Gary wants the Gmail sorting to move out of Google Apps Script and into the Blobby app itself, so there is no redeploy step and no secret to paste. Direction from the assessment (docs: blobby/architecture-assessment-gmail-in-app.md): sign in with Google OAuth for desktop apps (loopback and PKCE), keep the token encrypted with Electron safeStorage, and use the Gmail API with the gmail.modify scope, published unverified for one user. Keep Apps Script as a switchable engine while the new one is compared in preview, then retire it and the SECRET. Sorting only needs to work while the PC is on, and a local move log is fine. Mail is the only function for now, but the Google and Gmail layer should be built so Blobby can take on non-mail jobs later.

### B-010 — Move Blobby's token storage to Electron's async safeStorage

- **Status:** 💡 idea (2026-11-30)
- **Slug:** async-safe-storage
- **Kind:** improvement
- **Area:** sign-in, releases
- **Added:** 2026-11-30

The direct Gmail engine (B-009) stores its Google sign-in with Electron's synchronous `safeStorage` calls. Electron deprecated those in versions 44 and 45 and removes them in 46. Before Blobby moves to Electron 46, switch to the async calls (`isAsyncEncryptionAvailable`, `encryptStringAsync`, `decryptStringAsync`), which use the same key store, so a saved sign-in should stay readable.

### B-011 — Manage and add sorting rules inside Blobby

- **Status:** 💡 idea (2026-11-30)
- **Slug:** manage-sorting-rules
- **Kind:** feature
- **Area:** sorting rules, side sheet, direct Gmail engine
- **Added:** 2026-11-30

Gary wants to see, add and change the sorting rules from inside Blobby on the new direct Gmail engine, instead of editing the rule lists in code and waiting for a release. This matters because new senders keep turning up in the review pile and each one currently needs a code change. No direction yet on how rules should be shown or stored.

### B-012 — Unread filter in the review side sheet

- **Status:** ✅ built (2026-12-02), owner steps still to do: T-13 (redeploy Code.gs, check the chip)
- **Slug:** unread-filter
- **Kind:** feature
- **Area:** side sheet
- **Added:** 2026-12-02
- **Plan:** plans/unread-filter/
- **Built:** PR #42

Gary wants another filter chip in Blobby's side sheet for emails that are unread in the inbox, so he can see what he hasn't read yet. It only needs to cover the emails the scan already looks at (the first 100), not the whole inbox. An unread email still shows under its own category as well.

### B-013 — Change a suggested label in the preview

- **Status:** ✅ built (2026-12-20), not yet released (v1.5.0, apiLevel 5)
- **Slug:** relabel-suggestion
- **Kind:** feature
- **Area:** side sheet, direct Gmail engine
- **Added:** 2026-12-20

Gary wants to click the suggested label on a preview row and change it to another standard label or a free-text label before pressing Sort. Direct engine only; the Apps Script engine would need a Code.gs redeploy and is being retired. Choices are not remembered as rules (see B-011).
