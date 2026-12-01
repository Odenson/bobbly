# Sort Gmail inside Blobby — build notes
Plan: plans/gmail-in-app/

## Groups
| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-01, T-05, T-06 | Pure modules with no Electron: rules (`classify.js`), Gmail client, move log. Independent, tested with plain Node. | pending |
| G2 | T-02, T-03, T-04 | Google sign-in, token storage, revoke: one module (`google-auth.js`). | pending |
| G3 | T-07, T-08, T-09, T-10 | `sorter.js` actions share one module and the reply shape. | pending |
| G4 | T-11, T-12, T-13, T-14 | `main.js` engine switch, apiLevel 4, version and file list change together. | pending |
| G5 | T-15, T-16 | Settings UI and its tests. | pending |
| G6 | T-24 | Electron upgrade (EOL dependency found at check); kept separate so any breakage is isolated. | pending |
| Docs | T-17 to T-20 | Done in step 9 (requirements, traceability, ui-design, architecture, SETUP, RELEASING). | pending |
| Owner | T-21 to T-23 | Owner actions, not built. | n/a |

Branch `build/gmail-in-app` starts from the pushed `plan/gmail-in-app` branch because the plan is not yet on `main`; the PR therefore carries the plan files too.

## Dependency check
- `npm outdated` (desktop-app): only electron-updater not installed locally (6.8.11 wanted/latest); nothing outdated. `npm audit --omit=dev`: 0 vulnerabilities.
- Workflows: Node 24, actions/checkout@v5, actions/setup-node@v5 (current after B-006).
- CI annotations on latest main run: not re-checked beyond B-006 fix (2026-11-30).
- Electron: ^33.2.0 (package.json). Support status to be confirmed by tech designer against Electron's support policy.
- Electron 33: end of support 2025-04-28; supported are 43, 44, 45 (latest, 2026-10-20) per endoflife.date, checked 2026-11-30. Feature stores a refresh token, so T-24 added.
Result (2026-11-30): one finding (Electron), ticketed as T-24.

## Approaches and considerations

### 2026-11-30 Design fit check (tech-spec vs architecture, requirements, tickets, Clarifications)
Result: sound, fits the architecture, not over-built. No code reviewed. Findings:
- Spec Dependencies table and Open points 1 to 5 are stale. Clarifications 1 to 5 and T-24 settle them. Update the spec: Electron 33 ended 2025-04-28, T-24 upgrades it (G6, after G5); open points are accepted. Keep the dates from endoflife.date, not "from memory".
- T-21 (release) does not list T-24 in "Depends on", yet the Electron upgrade must ship in 1.3.0. Add T-24 to T-21. Spec Deploy section should also say 1.3.0 carries the Electron upgrade and the owner checks the installer starts (T-24 owner check).
- T-05 lists the exact client calls and omits `getLabel(id)`. The spec adds it (accepted, Clarification 2). Add it to T-05 so the ticket and the spec agree.
- T-05 / T-11 host lists differ slightly from the spec (`www.googleapis.com` for the scope string; `accounts.google.com` for browser sign-in only). Clarification 5 accepts it. Make sure the scan test checks request paths, not the word `messages` as a data field: `getThread` reads `thread.messages` in the reply. Scan for endpoint strings (`/messages`, `/drafts`, `/trash`), not for the bare word.
- Consideration: `config.json` `cfg:set` merge bug and the partial-undo rule are covered by tests (T-11, T-12, T-16).
- Consideration: `gmail.modify` can trash. Safety rests on `modifyThread` validation plus the scan test. Both must stay in CI.
- As-built check later: confirm `Code.gs` parity of the replied-to rule and the 100-thread limit (REQ-011, REQ-023).

### 2026-11-30 G1 built (T-01, T-05, T-06)
- `classify.js`: lines 33 to 162 of `Code.gs` copied verbatim (rules and functions), plus `module.exports` of the functions and every rule list. Parity test passes (about 50k fixtures). Risk: a future rule edit in `Code.gs` must be copied by hand; the parity test catches drift.
- `gmail-client.js`: `modifyThread` accepts an `ai-*` label ID only after `listLabels()` or `createLabel()` returned it (test assumption). Sorter must call `listLabels()` first, also before undo. Also exports `LABELS` (key to name map). Host check on `baseUrl` allows `gmail.googleapis.com`; loopback only when a test passes `baseUrl`. 401 is retried once via a second `getToken()` call; a second 401 throws code `REVOKED`; 429 or 403 rate-limit reason throws `QUOTA`; network failure throws `OFFLINE`. Errors carry `status` and `code`, never token or URL. Backoff jitter is added on top (never shorter than the previous step).
- `getThread` returns `messages: [{ labelIds, headers }]`, `headers` being the Gmail `[{name,value}]` array (spec left the shape open). The sorter must read headers from that.
- `move-log.js`: if the file does not end in a newline (truncated last line), the next append starts with a newline so the new record stays readable. Still append-only. Creates the folder on append. `latestChanges` strips `<...>` from `from` like `changes_` in `Code.gs`. Undo is decided by line order: an undo line only counts if it comes after the move.
- Three tests added to `.github/workflows/test.yml`. `main.js` untouched.

### 2026-11-30 G1 code sanity review (T-01, T-05, T-06)
Result: OK. Matches tickets and tech-spec. No new dependency. No `package.json` or workflow change beyond three test lines. Not run here (no shell); read code and tests only.
- Safety: `gmail-client.js` has only the seven listed calls. `modifyThread` allows only `ai-*` add with `INBOX` remove, or the reverse, and only for IDs learned from `listLabels`/`createLabel`. `createLabel` allows only the four names. Host check on `baseUrl`. Source scan test covers forbidden paths, DELETE and other hosts, with positive and negative cases. No secret or token in the files.
- `classify.js` is a verbatim copy plus exports. Parity test is in CI.
- Logged deviations (getThread header shape, label-ID learning, newline repair in the log) are acceptable.
- Considerations for later:
  1. 401 retry calls `getToken()` again. `google-auth.getAccessToken` must drop its cached token on that second call (spec: "drop the cached token"), or the retry reuses the bad token. Give `getToken` a `{ force: true }` option in G2 or G3, and test it.
  2. `res.text()` JSON parse on a 2xx reply is not guarded. A bad body would throw a raw `SyntaxError`; `describeError` should map unknown errors to the generic text.
  3. A 403 that is not a rate limit becomes code `HTTP` (generic wording). Fine.
  4. Sorter must call `listLabels()` before `modifyThread`, including in `undo`.
  5. As-built check: spec text for `getThread` should state `headers` is the Gmail `[{name,value}]` array.

### 2026-11-30 G2 built (T-02, T-03, T-04)
- `google-auth.js` written to the spec; `test-google-auth.js` passes (126 checks, repeated runs stable); added to `test.yml`. `main.js` untouched. No console, no top-level electron.
- Deviation 1: `beginConnect` is synchronous (the test destructures `{ url, done }` at once), but Node cannot know a listen port before an async bind. It picks a random port in 49152 to 65534 and listens on `127.0.0.1`. If that port is taken, `done` resolves `LISTEN_FAILED` ("press Connect Gmail to try again"). Rare. Extra error code, not in the spec table.
- Deviation 2: when encryption is unavailable, `beginConnect` fails before the browser opens: `done` resolves `NO_ENCRYPTION` at once and the result carries `blocked: true` with a dead URL (the test needs a parseable URL). main must not open the URL when `blocked` is true (G4 follow-up). With no saved client, `url` is `''` and `done` is `NO_CLIENT`.
- `getAccessToken(scopes, { force })`: `force: true` drops the cached token and refreshes (G1 note 1). `gmail-client.js` calls `getToken()` with no argument, so main (G4) must pass a `getToken` that forces on its second call, or gmail-client must pass a flag. Not done here (G1 file, not in G2 scope); not yet tested end to end.
- `describeError` maps unknown errors (including a raw `SyntaxError`) to the generic text with `status` or "unknown" (G1 note 2). `access_denied` or any `error=` param gives `CANCELLED`. A second `beginConnect` cancels the pending one.
- `disconnect({forget:false})` rewrites the store without the token; if that rewrite fails the file is removed so the token cannot stay. Revoke result: `revoked` true only on HTTP 200.

### 2026-11-30 G2 code sanity review (T-02, T-03, T-04)
Result: OK. Read `google-auth.js` and the CI line only; tests not run here. Matches tickets and tech-spec; no new dependency, no `package.json` change, `test.yml` lists the test.
- Secrets: store is written only after `safeStorage` encryption works; no plain-text fallback (`NO_ENCRYPTION` on any failure, temp file removed). No logging. `getState` returns no secret or token. Only scope is `gmail.modify`. PKCE S256, `state` checked, listener on `127.0.0.1` only, closes on finish. Fetch host checked against the allow-list.
- Logged deviations (random port with `LISTEN_FAILED`, `blocked` result, `force`) are acceptable. The spec interface table should list `LISTEN_FAILED`, the `blocked` flag and `{ force }` at the as-built check.
- Considerations for later:
  1. G4 must not open `url` when `blocked` is true or `url` is empty, and must pass a forcing `getToken` on the gmail-client 401 retry (needs a small change in `gmail-client.js` or a wrapper in `main.js`, plus a test).
  2. Minor: if the 5-minute timer or `cancelConnect` fires while the code exchange is in flight, the caller sees TIMEOUT/CANCELLED but the exchange may still save the token. Harmless (user can disconnect), but could be guarded by checking `finished` before `writeStore`.
  3. Minor: the random port may collide; the user retries. Fine.

### 2026-11-30 G3 built (T-07, T-08, T-09, T-10)
- `sorter.js` written to the spec; `test-sorter.js` passes (279 checks); added to `test.yml`. Other five G1/G2 tests still pass. `main.js` untouched. Requires only `classify.js`, `gmail-client.js` (for `LABELS`) and `google-auth.js` (for `describeError`); the Gmail client and log are injected.
- Every action catches errors and returns `{ error: describeError(e) }`, so main need not wrap them.
- Deviation 1: sort and undo also stop the run on `CONSENT_NEEDED` and `OFFLINE` (spec lists `REVOKED`, `NOT_CONNECTED`, quota). Every later call would fail the same way. A stopped sort returns `{ error }` with the plain text plus "N moved before it stopped; Undo will put them back." (not the summary with a note), so the panel shows it as an error. Moves already logged stay undoable.
- Deviation 2: `status` also returns `account` (spec says so in prose) and calls `listLabels` plus `getLabel`; no write calls.
- Preview note for missing labels reads "These labels will be created on the first sort: ...". Unreadable threads: "N thread(s) could not be read." Both can appear in one note.
- A `getThread` failure with a stop code (revoked, quota, offline) in a scan fails the whole action instead of dropping the thread. Replied-to build errors of any kind give an empty, uncached set (spec).
- Undo: a move whose label name is no longer in the label list counts as "could not be put back". Undo is sequential.
- Risk: replied-to cache lives in the sorter instance; main must create one sorter for the app life (G4).

### 2026-11-30 G3 code sanity review (T-07, T-08, T-09, T-10)
Result: OK. Read `sorter.js` against tickets, tech-spec and `Code.gs` reply shapes; tests not run here. No new dependency, no workflow change beyond the test line.
- Safety: only `modifyThread` (add `ai-*`, remove `INBOX`, or the reverse), `createLabel` in sort only, and read calls. Preview and status make no write call (labels missing are reported, not created). Undo uses only moves from the local log, so Apps Script runs are untouched. `sort` and `undo` share one `running` guard. A log write failure stops the run at once with the "Undo may miss the last one" text.
- Reply shapes match `Code.gs` (`mode`, `account`, `scanned`, `counts`, `samples`, `items`, `wouldMove`, `runId`, `moved`, `restored`, `note`). Scan inputs and order follow the spec.
- Logged deviations (extra stop codes `CONSENT_NEEDED` and `OFFLINE`; error return on a stopped sort) are acceptable and sensible.
- Considerations for later:
  1. As-built spec update: list the extra stop codes, and that a stopped sort returns `{ error }` rather than a summary with `note`.
  2. Minor: on undo, a stop-code error mid-run loses the count restored so far (reply is only `{ error }`). No undo line is written, so Undo can be pressed again. Fine.
  3. Minor: `preview` and `status` are not exclusive, so they can run during a sort. Read-only, so harmless; `busy` in `main.js` covers it.
  4. G4 must make one sorter per app life, pass a `gmail` client whose `getToken` forces a refresh on the 401 retry, and call `listLabels` is already handled inside the sorter.

### 2026-11-30 G4 built (T-11, T-12, T-13, T-14)
- `main.js`: `engine` in `config.json` (`script` default, anything else reads as `script`). `callApi` keeps the `ACTIONS` check first, then `sorter[action]()` on `direct` (errors become `{ error: describeError(e) }`), else the old code unchanged. IPC `engine:get/set`, `google:status/save-client/connect/disconnect`. `cfg:set` now merges into the existing config. Startup `status` only on the script engine. First-start Settings only with no link and no Google client or connection (local `getState()` read).
- One auth, gmail client, log and sorter per app life, built lazily on first use by `getDirect()` (no network or file read on creation). The sorter holds the replied-to cache and run lock.
- `gmail-client.js` (G1 file, changed as asked): first try calls `getToken()`, the 401 retry calls `getToken({ force: true })`. main's `getToken` maps that to `auth.getAccessToken([GMAIL_MODIFY], { force: true })`. `test-gmail-client.js` still passes.
- Deviation: `google:status` on a profile error returns a fixed plain text, not `describeError(e)`, so no raw error text can reach the renderer. `google:connect` returns `{ ok: true, address: null }` if sign-in worked but the profile call failed. `google:connect` does not open the URL when `blocked` is true or the URL is empty or not `https://accounts.google.com/o/oauth2/v2/auth?...` (G2 follow-up done). Handlers catch errors and return `{ ok:false }` shapes.
- `preload.js` and `ui-update.js` at level 4; version 1.3.0 in `package.json` and both places in `package-lock.json`; five modules added to `build.files`.
- Workflows: `test-main-gmail.js` added to `test.yml`; `publish-ui.yml` also needed it and the earlier G1 to G3 tests (`test-manifest.js` requires every test file there). `release.yml` unchanged (runs only `test-rules.js`).
- Risk: the 401-retry force flag resets after each use, so later 429 retries do not force a refresh again.

### 2026-11-30 G4 code sanity review (T-11, T-12, T-13, T-14)
Result: OK. Read `main.js`, `preload.js`, `package.json`, `ui-update.js` (API_LEVEL), `gmail-client.js` force path, workflow test lists. Tests not run here.
- Script engine: `callApi` path is the old code after the `ACTIONS` check; startup `status` and first-start rule match the spec. Direct engine never reaches `script.google.com`.
- Secrets: `google:*` replies hold only flags, client ID, address, fixed or `describeError` text. No secret or token returned or logged. No console in new code.
- Sign-in URL: opened only from `google:connect` with the `beginConnect` URL, skipped when `blocked`, and must start with the `accounts.google.com/o/oauth2/v2/auth?` prefix. `open:mail` unchanged. No renderer URL path.
- `cfg:set` and `engine:set` merge into the existing config. One sorter per app life; the 401 retry forces a refresh (G2/G3 notes closed).
- Versions: 1.3.0, apiLevel 4 both sides, five modules in `build.files`. Workflows use checkout@v5, setup-node@v5, Node 24; `publish-ui.yml` now runs all tests (good, `test-manifest.js` needs that).
- Dependency: `package.json` still has `electron ^33.2.0` (end of support 2025-04-28) and electron-builder ^25. Expected: T-24 (G6) fixes it before release. Must not be tagged before G6.
- Considerations for later:
  1. As-built spec: `google:status` error text is fixed, not `describeError`; `google:connect` can return `{ ok:true, address:null }`; `blocked` and `LISTEN_FAILED`; extra stop codes in sorter; `getThread` header shape.
  2. Minor: `google:*` handlers do not use `busy`, so Connect or Disconnect can run during a sort. Disconnect mid-sort would stop the sort with REVOKED/NOT_CONNECTED text; acceptable.
  3. `release.yml` runs only `test-rules.js`; release safety relies on `test.yml` on the PR. Keep that order (merge green, then tag).
  4. T-14 asked for the `build.files` require test in `test-main-ui.js`; confirm at as-built that it exists there or in `test-main-gmail.js` (both are in CI).

### 2026-11-30 G5 built (T-15, T-16)
- Settings UI is in `panel.js` (`gmailControls`, called from `showSettings`) with one small CSS rule in `panel.html`. CSP and script tag untouched. All six bridge calls must exist, else nothing new is drawn and link/secret save as before.
- Controls update in place (no re-render), so typed text is kept. A late `googleStatus` reply fills the client ID box only if it is empty.
- Save starts `engineSet` (only if the user picked a different engine) and `googleSaveClient` (only if a client ID is typed) before `setCfg`, so main receives them in that order over IPC. The secret box is cleared after a good save. In the Connect path the secret box is kept until Connect succeeds, so a failed sign-in does not lose typed text (test requires it).
- `test-direct-e2e.js` added to `test.yml` and `publish-ui.yml` (in `publish-ui.yml` before the build step, as `test-manifest.js` requires).
- No deviation from the spec. All files in `test/` pass.

### 2026-11-30 G5 code sanity review (T-15, T-16)
Result: CHANGES (one bug). Read `panel.js`, `panel.html`, `preload.js` bridge lines, `main.js` save-client and status, `google-auth.js` `saveClient`. Tests not run here.
- OK: no secret or token is drawn. The secret box is never filled from a reply, is `type=password`, and is cleared after a good save or connect. Status shows only client ID, address and fixed text. CSP and script tag untouched (one CSS rule only; no inline script or handler attributes, handlers set as properties). New controls are drawn only if all six calls exist; link and secret save as before otherwise. Typed text survives late replies (in-place updates, client ID filled only if empty). Disconnect keeps the box unless "forget" is ticked. The apiLevel check stays in main and `ui-update.js` (level 4 both sides); the panel needs no level logic. Text matches REQ-103 wording and the "separate logs" help.
- BUG (must fix): after a restart the client ID box is pre-filled and the secret box is empty with the placeholder "saved (type to replace)". Pressing Save or Connect then calls `googleSaveClient({ clientId, clientSecret: '' })`. `google-auth.saveClient` writes the empty secret over the saved one (it keeps only the refresh token), so the saved secret is lost and the next sign-in or refresh fails. Fix one of: (a) in `panel.js` skip `googleSaveClient` when the secret box is empty and the client ID equals the saved one; (b) in `saveClient`, keep the old secret when the ID is unchanged and none is supplied. Add a test (test-panel-settings or test-google-auth).
- Minor: if a different client ID is saved, the old refresh token is dropped (by design); the panel still shows "Connected as" until the next status read. Low risk.
- Minor: Save does not wait for `engineSet`/`saveClient` before `setCfg`; ordering relies on IPC order, as logged. Fine.
- As-built spec: list the panel contract (six calls, `googleSaveClient({clientId, clientSecret})`, `googleDisconnect({forget})`, `hasClient` in the status reply).


### 2026-11-30 G6 / T-24 Electron and electron-builder upgrade
- Versions: electron `^33.2.0` -> `^45.5.0` (locked 45.5.0, latest 45.x per `npm view`); electron-builder `^25.1.8` -> `^26.18.0` (locked 26.18.0); electron-updater unchanged (`^6.3.9`, locked 6.8.11). App version stays 1.3.0. Only `package.json` devDependencies and `package-lock.json` changed. Installed with `ELECTRON_SKIP_BINARY_DOWNLOAD=1` (no Electron binary here, no GUI).
- Checks: `npm audit --omit=dev` found 0 vulnerabilities. `npm audit` (dev) shows 6 moderate, all `minimatch` inside electron-builder's build tooling (not shipped in the app); the only offered fix is a downgrade to builder 24, so left as is. `npm outdated` prints nothing (all current). All 16 files in `test/` pass (exit 0), including the 1.3.0 and package-contents checks; no test changed.
- Breaking-changes review (Electron 34 to 45 list, from the upstream docs): `session.fromPartition`, `webRequest.onBeforeRequest`, `setPermissionRequestHandler`, `setWindowOpenHandler`, `will-navigate`, `shell.openExternal`, `electron-updater`'s `autoUpdater` and the sandboxed `preload.js` (only `contextBridge` and `ipcRenderer`) are not affected. No code change needed.
- Risk / follow-up: the sync `safeStorage.isEncryptionAvailable/encryptString/decryptString` used in `google-auth.js` are deprecated in 45 and will be REMOVED in Electron 46. They still work in 45. Before moving to 46, switch to `isAsyncEncryptionAvailable/encryptStringAsync/decryptStringAsync` (same key store, so saved tokens stay readable). Not done now: it is not breaking and would change the injected-`safeStorage` design and tests. Suggest a new ticket.
- Not verified here: this sandbox runs Node 26.18 (CI uses Node 24); tests pass on it. I cannot build the Windows installer or start Electron here. The owner check in T-21 (installer runs, Blobby starts, transparent always-on-top window, Connect Gmail and saved token still decrypt) covers it. Electron 45 drops Windows 32-bit; the build is x64 only, so fine.

### 2026-11-30 G5 fix: saved secret no longer wiped
- Bug (dev-lead review): after restart the ID box is pre-filled, the secret box empty; Save/Connect sent `clientSecret: ''` and `saveClient` overwrote the stored secret.
- `panel.js`: tracks the saved ID from `googleStatus` (`savedId`, set after a good save, cleared on forget). `saveClient` skips `googleSaveClient` when a client is saved, the ID equals it and the secret box is empty. Typed secret or changed ID still saves. Connect then runs without a save.
- `google-auth.js` `saveClient`: if the ID is unchanged and the secret is empty or missing, keeps the stored secret. A changed ID uses the given secret (may be empty) and still clears the refresh token. Defence in depth for the panel fix.
- Tests added (none changed): 5 in `test-google-auth.js` checks, 4 in `test-panel-settings.js`. All 16 files in `test/` pass.
- Side effect: the user cannot clear a saved secret to empty without changing the ID or using "Forget". Acceptable; Google web clients need the secret.

### 2026-11-30 As-built check (tech-spec vs code and docs)
- Compared `tech-spec.md` with `main.js`, `preload.js`, `google-auth.js`, `gmail-client.js`, `sorter.js`, `move-log.js`, `classify.js`, `panel.js`, `package.json`, and `docs/architecture.md`, `ui-design.md`, `requirements.md`.
- Match: engine switch (default `script`, `cfg:set` and `engine:set` merge, `callApi` branch, startup status script-only); six IPC channels and bridge names; apiLevel 4 in `preload.js` and `ui-update.js`; version 1.3.0 (`package.json`, lockfile); `build.files` lists the five new modules; Gmail client has only the seven listed calls, `modifyThread` accepts only `ai-*` add with `INBOX` remove (or reverse), no trash, delete, spam, send, draft or unsubscribe call; hosts limited to `gmail.googleapis.com`, `oauth2.googleapis.com`, `accounts.google.com`; secrets only in `safeStorage` file, no secret or token in IPC replies; sign-in URL opened only with the `accounts.google.com` prefix and never when `blocked`; error texts match across spec, code and ui-design; sort logs each move before the next, undo is sequential and leaves the run open on partial failure.
- Small mismatches (no code change needed): (1) ui-design says the secret placeholder is "saved (type to replace)", spec says "saved"; align the wording. (2) Spec Dependencies row for `safeStorage` is consistent with `architecture.md` line 107; keep Open point 6 as a ticket before Electron 46.
- Consideration for later: the 401 retry in `gmail-client.js` is allowed once per request, so a 401 after a 429 retry still gets its one forced refresh; harmless.
