# Plan: Sort Gmail inside Blobby (B-009, slug gmail-in-app)

## 1. Goal

Blobby sorts Gmail by itself, with no Apps Script, no redeploy step and no secret to paste. Gary signs in to Google once from Settings. The app then does what `Code.gs` does today: preview, sort, undo and the log. The Apps Script engine stays as a switch in Settings while the new engine is compared in preview. Retiring Apps Script and the old secret is a later, separate step. The Google layer is built so non-mail jobs can be added later.

## 2. Out of scope

- Removing `Code.gs`, `script-version.js`, the link and secret fields, or the SECRET. That is a follow-up item after a clean comparison period (Q2).
- Sorting while the PC is off (owner: not needed).
- Non-mail features. Only the layering for them is built.
- Importing old Google Sheet log rows. Undo of runs made through Apps Script stays an Apps Script action until retirement.
- Sharing Blobby with other people (each would need their own Google project).
- Publishing rule lists through `ui-published`.
- Changing any sorting rule. Rules are ported as they are.

## 3. Current state

- `apps-script/Code.gs`: rules (`classify()` is pure), Gmail work via `GmailApp`, Sheet move log, undo, secret check, `SCRIPT_VERSION` 1.
- `desktop-app/main.js`: `callApi(action)` fetches `script.google.com` with the link and token from `config.json` (plain text). Five fixed actions. Script-version warning. `open:mail` opens only `https://mail.google.com/mail/u/` links.
- `desktop-app/preload.js` (`apiLevel` 3) and `ui-update.js` (`API_LEVEL` 3). Downloaded UI is hash-checked and gated by `apiLevel`.
- `desktop-app/panel.js` Settings: link, secret, Show, versions, look check.
- `package.json` `build.files` is an explicit list, so new modules must be added to it.
- `test/test-rules.js` loads `Code.gs` with stubbed Google globals. `.github/workflows/test.yml` lists each test file by name.
- `docs/SETUP.md` describes only the Apps Script setup.

## 4. Approach

Follows the agreed assessment (Option A): Google OAuth for desktop apps (system browser, loopback redirect, PKCE), `gmail.modify` scope only, Gmail REST API with plain `fetch`, no new npm dependency. Consent screen set to "In production", unverified (Q1). Client ID pasted in Settings, nothing from Gary's Google project in the repo (Q3). Engine switch in Settings, default stays Apps Script (Q2).

Layers, all main-process, built into the installer (never downloaded):

1. `google-auth.js`: generic. Loopback sign-in with PKCE and `state`, token refresh, revoke, scope list kept with the stored token, `getAccessToken(scopes)`. Knows nothing about mail. A later non-mail job adds a scope and asks for a fresh consent.
2. `gmail-client.js`: mail only. A thin wrapper with a fixed set of calls (see R10).
3. `classify.js`: `classify()` and the rule lists as a CommonJS module. Same logic and rule text as `Code.gs`.
4. `sorter.js`: builds the same reply shapes as `Code.gs` for `status`, `preview`, `sort`, `undo`, `changes`, from the pieces above. Mapping: `threads.list` with `q`, `threads.get` format=metadata (From, Subject, To, Cc, List-Unsubscribe, Precedence), one `threads.modify` per move (add the `ai-*` label, remove `INBOX`). Replied-to set from `in:sent newer_than:365d` (up to 300), kept in memory for 6 hours. Promotions from `in:inbox category:promotions`. Starred and draft come from message labels. Small concurrency (about 5) and retry on 429/5xx.
5. `move-log.js`: JSON-lines file in the user data folder. One line per move (run, time, thread, from, subject, label, rule). Undo appends undo lines instead of editing, so the file is never rewritten.

`main.js`: `callApi(action)` picks the engine from config and returns the same reply shape, so `cmd()`, the five action names and the side sheet do not change. Engine "script" behaves exactly as today.

Alternatives rejected (from the assessment): IMAP (too broad a scope), Testing mode (weekly sign-in), the `googleapis` package (large, not needed), keeping the log in a Sheet (Q pre-answer: local file is fine).

Storage: one file in the user data folder encrypted with Electron `safeStorage` holding client ID, client secret and refresh token. Access tokens stay in memory. If `safeStorage` is not available the app refuses to save and says so; there is no plain-text fallback. Settings shows the client ID back but never the client secret or any token.

## 5. Changes by area

- `desktop-app/google-auth.js` (new), `gmail-client.js` (new), `classify.js` (new), `sorter.js` (new), `move-log.js` (new). Added to `package.json` `build.files`. Version 1.3.0.
- `desktop-app/main.js`: engine switch inside `callApi`; no script-version warning on the direct engine; new IPC handlers `google:status`, `google:save-client`, `google:connect`, `google:disconnect`, `engine:get`, `engine:set`. `config.json` gains `engine` (`script` or `direct`, default `script`). Main-process network allow-list: `script.google.com` (script engine), `accounts.google.com` (sign-in page, opened in the browser), `oauth2.googleapis.com`, `gmail.googleapis.com`. `open:mail` stays as is; the sign-in page is opened only from a URL main builds itself. First-start Settings opens when there is neither a link nor a Google connection. The startup `status` call runs only for the script engine.
- `desktop-app/preload.js`: new bridge calls for the IPC above; `apiLevel` 4. `ui-update.js` `API_LEVEL` 4.
- `desktop-app/panel.js`, `panel.html` (and `index.html` / `renderer.js` only if needed): Settings gets an engine choice, client ID and client secret boxes, "Connect Gmail" / "Disconnect", and "Connected as <address>". The old link and secret boxes remain. Hidden if the app lacks the new bridge calls (same pattern as REQ-083). These ship through `ui-published` and need the installer release first.
- `apps-script/Code.gs`: no behaviour change (no `SCRIPT_VERSION` bump).
- `test/`: new tests (section 8); `.github/workflows/test.yml` lists them; `docs/test-traceability.md` updated.
- `docs/SETUP.md`: new "Part 1b: connect Gmail directly" with Google Cloud steps (create project, enable Gmail API, consent screen External, publish "In production", add `gmail.modify`, create a Desktop app client, paste ID and secret in Settings, expect the "unverified app" warning once). It says to check the console for Google's current wording. `docs/RELEASING.md`: apiLevel 4 release order and the direct-engine release path.

## 6. Requirements

- R1. Settings offers an engine choice: Apps Script or Gmail directly. The default is Apps Script. The choice is saved and survives restart.
- R2. With the Apps Script engine, behaviour is unchanged (link, secret, five actions, script-version warning).
- R3. Settings has boxes for the Google client ID and client secret. Saving stores them encrypted. Settings shows the ID back but never the client secret or a token, and no IPC reply, log line or UI file ever contains them.
- R4. "Connect Gmail" opens the Google sign-in page in the normal browser using OAuth for desktop apps: a loopback listener on 127.0.0.1 on a random port, PKCE (S256) and a `state` check. The listener accepts one matching request, then closes, and times out after about 5 minutes.
- R5. Only the `gmail.modify` scope is requested.
- R6. The refresh token is stored only encrypted with `safeStorage`, in the user data folder. If encryption is not available, nothing is stored and Blobby says why in plain words. Access tokens are never written to disk.
- R7. Settings shows "Connected as <address>" when connected. "Disconnect" calls Google's revoke endpoint, deletes the stored token (and keeps or clears the client ID/secret as the owner chooses in the same step), and shows "Not connected". Disconnect still removes the local token if revoke fails.
- R8. On the direct engine, `status`, `preview`, `sort`, `undo` and `changes` return the same fields the side sheet reads today (`account`, `scanned`, `counts`, `samples`, `items`, `wouldMove`, `moved`, `runId`, `restored`, `note`, label counts). The side sheet needs no change to show them.
- R9. The direct engine gives the same decision as `Code.gs` for the same input. `classify.js` and `Code.gs` pass the same fixtures and a parity test fails if they differ.
- R10. The Gmail client offers only: list threads, get thread (metadata), modify labels (add one of the four `ai-*` labels, remove `INBOX`; undo does the reverse), list labels, create label, get profile. It has no trash, delete, spam, send, draft-send or unsubscribe call. A test checks the module source for those endpoints.
- R11. Preview changes nothing: it makes no write call (no modify, no create label).
- R12. A direct run looks at up to 100 Inbox threads that carry none of the four labels. Protection rules stay first. Replied-to, starred, draft, promotions and bulk signals are derived as in section 4.
- R13. Every direct move is appended to the local move log before the next thread is processed. If one thread fails, the run continues, the failure is counted and reported, and successful moves stay logged and undoable.
- R14. Direct undo restores the latest run that is not yet undone (remove the `ai-*` label, add `INBOX`) and records it as undone. It does not touch runs made through Apps Script.
- R15. `changes` on the direct engine returns the latest 200 moves, newest first, with undone moves marked, from the local log.
- R16. Calls from the main process to the network go only to the hosts in section 5. A test fails if another host appears in the new modules.
- R17. Errors on the direct engine come back as plain text with a next step: not connected, sign-in cancelled or timed out, token revoked or expired (ask to reconnect), no internet, Google quota or rate limit (retry later).
- R18. Gmail access never starts without the owner pressing Connect, and never runs while the engine is Apps Script, except sign-in state checks.
- R19. `apiLevel` in `preload.js` and `API_LEVEL` in `ui-update.js` are both 4. A level-3 app does not load the new look.
- R20. If the app lacks the new bridge calls, Settings hides the new controls and still saves link and secret (as REQ-083).
- R21. `docs/SETUP.md` has the step-by-step Google Cloud setup. No client ID, client secret, token or Google project detail is in the repo.
- R22. `package.json` is 1.3.0 and `build.files` includes every new module; a test checks that each local `require` in `main.js` is in `build.files`.
- R23. Opening a link in the browser is still limited to Gmail mail links, plus the one Google sign-in URL built by main during Connect.

## 7. Risks and safety

- Mail: only labels are changed (add `ai-*`, remove `INBOX`). `gmail.modify` technically allows trash, so safety rests on R10 plus its test, same as `GmailApp` today. Say this plainly in SETUP.md.
- A stored refresh token is a stronger asset than a link and secret. Mitigation: `safeStorage` (Windows user bound), revoke on Disconnect, revocable any time in the Google account. Gary should keep 2-step login on.
- Client secret in Settings: Google treats it as non-confidential for desktop apps, but it is still kept encrypted and out of the repo (assumption in the Q&A).
- "In production, unverified" caps at 100 users and shows a warning once. Google changes these rules; SETUP.md tells Gary to confirm in the console. If the 7-day expiry appears anyway, R17 gives a clear reconnect message.
- Release: new main-process code needs a tagged release. New Settings UI publishes on merge but requires apiLevel 4. Order: merge, tag promptly (old apps keep the old look and say they need an app update). Forgetting new files in `build.files` would break the installed app; R22 guards that.
- Auto-update: the new engine ships dormant (default Apps Script), so an update cannot change how Gary's mail is sorted until he switches.
- Quota: about one read per thread plus one write per move; 100 threads is well inside limits.
- Two engines write two different logs. Undo works only on the active engine's own runs. State this in Settings help text.

## 8. Testing

Existing suite stays green (`test/` files in `test.yml`). New, added to `test.yml`:

- `test-classify.js`: same cases as `test-rules.js` against `classify.js` (R9, R12), plus a parity run against `Code.gs`.
- `test-google-auth.js`: against a fake local HTTP server for token and revoke. Covers PKCE, state mismatch, one-shot listener, timeout, refresh, revoke failure, `safeStorage` stub missing (R3 to R7, R18).
- `test-gmail-client.js`: fake Gmail server. Checks request shapes, retry on 429, and a source scan for forbidden endpoints and hosts (R10, R16).
- `test-sorter.js`: preview makes no writes (R11), sort logs before next thread and survives a failing thread (R13), undo, changes, reply shapes (R8, R14, R15, R17).
- `test-move-log.js`: append-only, undo lines, 200 newest-first.
- Extend `test-main-ui.js` and `test-panel-settings.js`: engine default and persistence, hidden controls without the bridge, apiLevel 4, no secret in replies, `build.files` check (R1, R2, R19 to R23).

Owner steps (manual):
1. Follow SETUP.md Part 1b, paste ID and secret, press Connect Gmail, accept the one-time warning. Settings shows "Connected as ...".
2. With the engine on Apps Script, press Preview and note the list. Switch to Gmail directly, press Preview, compare. Nothing should have moved.
3. On the direct engine, sort a small batch, open the log, press Undo (twice to confirm), and check the mail is back in the Inbox.
4. Restart Blobby and confirm the choice and connection remain. Press Disconnect and confirm Google no longer lists the app under account permissions.

## 9. Core document changes

- `docs/requirements.md`: add the direct-engine requirements (R1 to R23), change REQ-006, REQ-007, REQ-037, REQ-060, REQ-082 and REQ-085 where they now differ, and add the new IDs without reusing old ones.
- `docs/ui-design.md`: new Settings section (engine choice, client ID and secret, Connect, Connected as, Disconnect) and the new error messages.
- `docs/architecture.md`: new modules, engine switch, token storage, network allow-list, local move log, apiLevel 4, release order.

## 10. Open assumptions

- The client secret is pasted in Settings with the ID if Google issues one (from the Q&A).
- Only `gmail.modify` now; later scopes need a fresh consent (from the Q&A).
- Old Sheet runs are not imported (from the Q&A).
- Disconnect keeps the client ID and secret by default so reconnecting is one click; a "forget these too" option is offered. Not asked; easy to change.
- Optional, not planned: a "compare engines" button that runs both previews side by side. Gary can compare by hand (step 2).
- Suggested ticket split: (1) auth + token store + Settings connect, (2) Gmail client + classify + sorter + log, (3) engine switch, docs, release.
