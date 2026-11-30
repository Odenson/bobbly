# Plan: Settings tab upgrades (B-007 + B-008)

Slug: `settings-upgrades`. Backlog: B-007 (show secret, clearer token errors), B-008 (show versions, check for a new look now).

## 1. Goal

Make the Settings tab more useful for Gary. He can tick "Show" to see the secret he pasted. He sees which Blobby app version and which look (UI) version he is on. A "Check for a new look now" button fetches a newer look straight away, instead of waiting for the 4-hour check. The new look switches on when he closes the side sheet. When the secret is missing or wrong, Blobby says which one it is.

## 2. Out of scope

- Checking for installer (app) updates from Settings (owner's answer).
- Any change to what mail actions do. Nothing here moves, labels or deletes mail.
- Bumping `SCRIPT_VERSION` or forcing an out-of-date warning (owner's answer, Q3).
- Changing the verification rules for downloaded looks (they are reused as they are).
- Storing the secret differently (still plain `config.json` in userData, as today).

## 3. Current state

- `desktop-app/panel.js` `showSettings(v)`: URL box and a masked secret box (`type: 'password'`), a Save button. No versions, no refresh.
- `desktop-app/preload.js`: exposes `getCfg`, `setCfg`, `closePanel`, `apiLevel: 2` (must equal `API_LEVEL` in `desktop-app/ui-update.js`; test `REQ-058` checks this).
- `desktop-app/main.js`: `checkUiUpdate()` runs at start and every 4 h. It calls `checkAndInstall`, sets `pendingUi`, and `tryApplyUi()` switches the look only when idle, not busy and the panel is hidden (`panel.on('hide', tryApplyUi)`). `uiSource.manifest.uiVersion` is the look in use (`null` manifest means built in). `app.getVersion()` is the app version. `callApi` blocks an empty URL or secret with "Open settings ... first."
- `desktop-app/ui-update.js`: `checkAndInstall` already does all the verified download (hash, size, CSP, https host, folder rules). It returns `{ok, changed, uiVersion}` or `{ok:false, reason, silent}`.
- `apps-script/Code.gs` line ~338: one message for both cases: "Wrong or missing token. Check the secret in Code.gs and in Blobby settings."
- `scripts/make-ui-manifest.js` takes `apiLevel` from `API_LEVEL` in `ui-update.js`. `.github/workflows/publish-ui.yml` runs on changes to `panel.js`, `panel.html`, `index.html`, `renderer.js`, `Code.gs` and the manifest script.

## 4. Approach

**Secret "Show" (B-007):** a checkbox beside the secret box toggles `type` between `password` and `text`. The box starts hidden every time Settings opens. Purely in `panel.js`.

**Clearer token errors (B-007):** done in `Code.gs` only, wording only. Three cases:
- Code.gs still has the placeholder secret: "The secret in Code.gs has not been set yet. Change CONFIG.SECRET in Code.gs, redeploy, then paste the same secret in Blobby settings."
- No token was sent: "Blobby sent no secret. Open settings and paste the secret."
- Token sent but different: "The secret in Blobby settings does not match the one in Code.gs. Use Show to compare them."
Alternative rejected: also splitting messages in `main.js`. The app already refuses to call with an empty secret, so the "missing" case seldom reaches Code.gs. Optional suggestion (not required): in `main.js` `callApi`, say "add the secret" separately from "add the link". Left out to avoid an installer-only change for wording.

**Versions + check now (B-008):** the panel cannot learn the app version or look version by itself, so main.js adds two things through preload:
- `getVersions()` returns `{ app, ui, source }`: `app.getVersion()`, `uiSource.manifest.uiVersion` (short), and `'builtin'` or `'cache'`. Settings shows "Blobby 1.1.0" and "Look abc1234 (built in)" or "(downloaded)".
- `checkUiNow()` runs the same `checkAndInstall` as the scheduled check and returns a plain result: `latest` (nothing new), `ready` (new look downloaded, will switch on close), `needs-app-update` (api-level) or `failed`. On `ready`, main.js sets `pendingUi = true` and the existing `panel.on('hide', tryApplyUi)` switches the look when the sheet closes. A run-in-progress flag stops double clicks from starting two downloads.
Alternative rejected: switching the look immediately. Reloading the panel while Settings is open would lose what Gary typed (owner chose "apply on close").

**apiLevel gate:** the new UI calls `getVersions` and `checkUiNow`, so raise `apiLevel` to 3 in `preload.js` and `API_LEVEL` in `ui-update.js`. `make-ui-manifest.js` then stamps manifests with 3. An old app (level 2) refuses the level-3 look through the existing api-level rule and says "There's a newer look, but I need an app update first." It never loads a UI that calls missing functions. As a second safety net, `panel.js` feature-detects (`typeof window.blobby.getVersions === 'function'`) and hides the version lines and the button if absent, so Settings still works on any app.

## 5. Changes by area

| Area | Change | Ships via |
|---|---|---|
| `desktop-app/panel.js` | Show checkbox; version lines; "Check for a new look now" button with status text; feature detection | Publish UI |
| `desktop-app/panel.html` | Small styles for checkbox row and status text (CSP unchanged, no inline script) | Publish UI |
| `desktop-app/preload.js` | Add `getVersions`, `checkUiNow`; `apiLevel: 3` | Installer |
| `desktop-app/main.js` | Add `ui:versions` and `ui:check-now` IPC handlers; reuse `checkAndInstall`, set `pendingUi` | Installer |
| `desktop-app/ui-update.js` | `API_LEVEL = 3` (only that) | Installer |
| `desktop-app/package.json` | Bump `version` (e.g. 1.2.0) | Installer |
| `apps-script/Code.gs` | Three clearer token messages. No `SCRIPT_VERSION` change | Redeploy Code.gs by hand |
| `test/` | Update expectations for apiLevel 3; add new tests (see section 8) | CI |

## 6. Requirements

Each says how it ships.

- **R1** Settings has a "Show" checkbox next to the secret box. Ticked shows the secret as text; unticked masks it. *UI-only* (`panel.js`, Publish UI, no installer).
- **R2** The secret box is masked every time Settings opens, even if it was shown before. *UI-only.*
- **R3** Settings shows "Blobby <app version>" and "Look <short look version> (built in | downloaded)". *Needs main.js + preload.js (installer release).* The UI part is `panel.js`, but it depends on the new `getVersions` call.
- **R4** Settings has a "Check for a new look now" button. It downloads and verifies a newer look using the existing rules (same checks, same folder rules). *Needs main.js + preload.js (installer release)*, with a `panel.js` button.
- **R5** The button result shows in Settings as one of: "You're on the latest look", "New look ready. It switches when you close this sheet", "I need an app update first", or a plain failure message. *UI text in `panel.js` (Publish UI); result values come from main.js (installer).*
- **R6** A look found by the button is not applied while the sheet is open. It applies when the side sheet closes (existing `tryApplyUi` on panel hide). Nothing typed in Settings is lost. *main.js (installer).*
- **R7** The button cannot start a second check while one is running. *main.js (installer).*
- **R8** `apiLevel` in `preload.js` and `API_LEVEL` in `ui-update.js` are both 3, so an old app (level 2) will not load the new look. *preload.js + ui-update.js (installer).* Existing `REQ-058` keeps them equal.
- **R9** If `getVersions` or `checkUiNow` is missing, `panel.js` hides the version lines and button and Settings still saves normally. *UI-only (`panel.js`).*
- **R10** `Code.gs` replies with a different message for (a) placeholder secret still in Code.gs, (b) no token sent, (c) token wrong. The access rule is unchanged. *Needs Code.gs redeploy by Gary.* `SCRIPT_VERSION` stays 1.
- **R11** The `package.json` version is raised so the installer release updates installed apps. *Installer.*

## 7. Risks and safety

- **Mail:** no change to mail handling. Only the token error text in `Code.gs` changes; the check `p.token !== CONFIG.SECRET` stays the same. The `ACTIONS` allow-list is untouched.
- **Secret exposure:** "Show" only reveals it on Gary's own screen, and resets on every open. Do not log it. The new IPC calls must not return the secret.
- **Auto-update / UI download:** `checkUiNow` must call the existing `checkAndInstall` (no second download path). The 30-second retry sleep inside it could make the button wait. Pass a short retry for the manual check, or show "Checking..." for up to ~45 s. The network block on UI windows stays; the download happens in main.js, not the panel.
- **Release order matters.** Merging the `panel.js`/`ui-update.js` change to `main` publishes a level-3 look straight away (any `Code.gs` or UI file change triggers Publish UI and writes a new manifest). Old apps will then say once, "There's a newer look, but I need an app update first," and keep the old look. This is safe but noisy. Suggested order: merge, tag the installer release promptly, then Gary installs. Gary's installed app gets level-3 looks only after the installer update.
- **Code.gs merge also publishes a new UI folder** (new `uiVersion`, same `expectedScriptVersion` because `SCRIPT_VERSION` stays 1). Harmless: apps just fetch the same files under a new folder name.
- **Code.gs wording only reaches Gary after he redeploys** (new version of the deployment). Until then the old single message still appears. That is accepted (owner's Q3).
- **Rollback:** revert the commit on `main` (per `docs/RELEASING.md`). Do not re-run an old Publish UI run.

## 8. Testing

Existing suites (`test/test-ui-update.js`, `test-manifest.js`, `test-app-update.js`, `test-main-ui.js`, `test-code-gs.js`, `test-script-version.js`) all run in CI and in Publish UI.

- Update tests that hard-code level 2: `test-manifest.js` (`eq(m.apiLevel, 2)`), `test-ui-update.js` (`API_LEVEL` is 2; the "higher apiLevel" cases use 3, so use 4), `test-ui-update.js` helper default `apiLevel: 2`. `REQ-058` still checks preload equals `API_LEVEL` and now needs `>= 3`.
- New tests: R8 (both are 3); R4/R6/R7 (`ui:check-now` handler: latest, ready sets `pendingUi`, no apply while panel visible, in-progress guard, failure result) in `test-main-ui.js` style; R3 (`ui:versions` returns app, ui, source and no secret); R10 in `test-code-gs.js` (three cases return three different messages; correct secret still works); R1, R2, R9 as string/DOM checks on `panel.js` if the existing tests allow it, otherwise manual.
- Manual steps for Gary:
  1. Open Settings. The secret is dots. Tick Show, compare it with Code.gs. Close and reopen: dots again (R1, R2).
  2. Settings shows "Blobby 1.x.x" and the look line (R3).
  3. Press "Check for a new look now" with no new look: "You're on the latest look" (R4, R5).
  4. After a new look is published, press it: "New look ready". Close the sheet: Blobby says "I've got a fresh look", and Settings now shows the new look code (R4-R6).
  5. Turn off Wi-Fi and press it: a plain failure message, Blobby still works (R5).
  6. After redeploying Code.gs: save a wrong secret and press the eye button: the "does not match" message shows (R10). Placeholder case: checked by test only.
  7. Old app check: on a PC still on the old installer, the new look is not loaded (R8).

## 9. Core document changes

- `docs/requirements.md`: add Settings requirements for Show secret, version display, check-for-new-look-now (applies on close), and the three token messages; note apiLevel 3.
- `docs/ui-design.md`: update the Settings tab layout (Show checkbox, version lines, check button with status text).
- `docs/architecture.md`: add the `ui:versions` and `ui:check-now` IPC calls, preload API level 3 and the manual-check path through `checkAndInstall`.
- (Also `docs/RELEASING.md` and `docs/test-traceability.md`: add a note on the apiLevel 3 release order and map the new tests. Not one of the three core documents.)

## 10. Open assumptions

- Secret hidden on each open; "missing" means no secret sent or placeholder still in Code.gs; "wrong" means sent but different (from the owner's assumptions list, unchanged).
- Look shown as the first 7 characters of `uiVersion` (e.g. `abc1234`). The manifest value is 10 characters; shortening is a display choice. Easy to change.
- New app version is 1.2.0 (the next minor); the owner may choose another number.
- Check-now has no schedule change: the 4-hour check stays as is.
- Optional, not requested: a "Check for app update" button (explicitly out of scope).
