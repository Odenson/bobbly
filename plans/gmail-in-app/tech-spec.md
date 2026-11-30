# Tech spec: Sort Gmail inside Blobby (B-009, gmail-in-app)
Status: as built (2026-11-30)
Plan: plans/gmail-in-app/plan.md · Tickets: tickets.md · REQ changes: requirements-changes.md

## Overview

Blobby gets a second engine, "direct", that sorts Gmail from the main process with the Gmail REST API. The Apps Script engine stays and stays the default. `callApi(action)` in `main.js` picks the engine and returns the same reply shape, so `cmd()`, the five action names and the side sheet do not change. All new code is main-process, CommonJS, built into the installer, with no new npm dependency (plain `fetch`, Node `http`, `crypto`, `fs`).

## Design

Layers (new files in `desktop-app/`, each added to `package.json` `build.files`):

| Module | Job | Knows about |
|---|---|---|
| `google-auth.js` | Sign-in (loopback, PKCE), credential store, refresh, revoke, scopes, error wording | Google OAuth only, not mail |
| `gmail-client.js` | Fixed set of Gmail REST calls, retry, concurrency | `gmail.googleapis.com` |
| `classify.js` | `classify()` and rule lists, copied from `Code.gs` | nothing external |
| `move-log.js` | Append-only JSON-lines log | files only |
| `sorter.js` | `status`, `preview`, `sort`, `undo`, `changes` replies | the four modules above |

None of the modules requires `electron` at top level. Electron parts (`safeStorage`, user data path, opening the browser) are passed in by `main.js`. Requiring a module makes no network call and no file read.

Data flow, direct engine: renderer `cmd` -> `main.js` `cmd()` -> `work()` -> `callApi(action)` -> `sorter[action]()` -> `gmail-client` -> `google-auth.getAccessToken()` -> Google. Reply goes back through the existing `toPanel` views.

Reuse: `ACTIONS` list, `busy` flag (blocks overlapping commands), `toPanel`, `mood`, `readCfg`. `Code.gs` is not changed (no `SCRIPT_VERSION` bump).

## Interfaces

### google-auth.js
`createAuth(opts)` returns an object. `opts`: `dir` (user data folder), `safeStorage` (Electron object or stub), `fetch`, `authBase` (default `https://accounts.google.com`), `tokenBase` (default `https://oauth2.googleapis.com`), `timeoutMs` (default 300000), `now`, `random`. Test hooks only change bases, timeout and clocks; the host allow-list check still runs against the base host (tests pass `allowedHosts`).

- `saveClient({ clientId, clientSecret })` -> `{ ok: true, clientId }` or `{ ok: false, error }`. Writes the encrypted store. If the client ID is unchanged, it keeps the existing refresh token and, when no secret is given (empty or missing), the stored secret too (the panel never shows the secret back, so an empty box must not wipe it). If the ID changed, it clears the refresh token and uses the given secret (may be empty; Google may issue none). Empty ID refused. Consequence: a saved secret cannot be cleared to empty without changing the ID or using Disconnect with "forget".
- `getState()` -> `{ hasClient, clientId, connected, scopes }`. Local only, no network. Never returns the secret or a token.
- `beginConnect(scopes = [GMAIL_MODIFY])` -> `{ url, done, blocked? }`. Synchronous (the caller needs `url` at once). `url` is the `accounts.google.com/o/oauth2/v2/auth` URL main will open. `done` resolves `{ ok: true }` or `{ ok: false, code, error }`. Two cases give no usable URL: with no saved client, `url` is `''` and `done` is `NO_CLIENT`; when encryption is unavailable, `blocked: true`, `url` is a dead but parseable address, and `done` is `NO_ENCRYPTION` at once. Callers must not open the URL when `blocked` is true or `url` is empty. Details in Behaviour.
- `cancelConnect()` closes a pending listener.
- `getAccessToken(scopes, { force })` -> access token string. `force: true` drops the cached token and any in-flight refresh and refreshes again (used for the 401 retry). Throws `GoogleError` with code `NOT_CONNECTED`, `CONSENT_NEEDED` (stored scopes lack one requested), `REVOKED`, `OFFLINE`. Access token cached in memory until 60 s before expiry; one refresh in flight at a time.
- `disconnect({ forget })` -> `{ ok: true, revoked: boolean }`. Always removes the refresh token. `forget: true` also removes client ID and secret. Default `false`.
- `describeError(e)` -> plain text with a next step (see Behaviour).
- `GMAIL_MODIFY = 'https://www.googleapis.com/auth/gmail.modify'` exported. It is the only scope string in the module set.

### gmail-client.js
`createGmail({ getToken, fetch, baseUrl, concurrency = 5, sleep })`. `getToken(opts)` is built in `main.js`: `(o) => auth.getAccessToken([GMAIL_MODIFY], o && o.force ? { force: true } : undefined)`. The first try calls `getToken()`; the 401 retry calls `getToken({ force: true })`. The force flag applies to that one retry only; later 429 retries do not force a refresh. A second 401 throws `REVOKED`. Also exports `LABELS` (key to name map). `modifyThread` accepts an `ai-*` label ID only if `listLabels()` or `createLabel()` returned it earlier, so the sorter calls `listLabels()` first (also in undo). Base `https://gmail.googleapis.com/gmail/v1/users/me`. Methods and nothing else:

| Method | Request |
|---|---|
| `listThreads({ q, max })` | `GET /threads?q=&maxResults=` -> `[{ id }]` (first page; max <= 500) |
| `getThread(id)` | `GET /threads/{id}?format=metadata&metadataHeaders=From&...Subject,To,Cc,List-Unsubscribe,Precedence` -> `{ id, messages: [{ labelIds, headers }] }`, where `headers` is the Gmail `[{ name, value }]` array as returned (not a map); the sorter reads it that way |
| `modifyThread(id, { add, remove })` | `POST /threads/{id}/modify`. Accepts only: add one of the four `ai-*` label IDs and remove `INBOX`, or add `INBOX` and remove one of the four. Anything else throws before any request. |
| `listLabels()` | `GET /labels` |
| `getLabel(id)` | `GET /labels/{id}` (read only, for unread counts; see Open points) |
| `createLabel(name)` | `POST /labels`, name must be one of the four `ai-*` names |
| `getProfile()` | `GET /profile` -> `{ emailAddress }` |

Retry: 429 and 5xx, up to 4 tries, backoff 1 s, 2 s, 4 s with jitter, honours `Retry-After`. 401 once: drop the cached token and retry once. `mapLimit(items, fn)` helper runs about 5 at a time. There is no method for trash, delete, spam, send, drafts, messages or unsubscribe.

### classify.js
`module.exports = { classify, emailOf, matchSender, isGov }` plus the rule lists. Same code, same rule text as `Code.gs` (ES5 style may stay). `Code.gs` has no `module.exports`; the parity test loads it the way `test-rules.js` does.

### move-log.js
`createLog(file)`:
- `appendMove({ runId, time, id, from, subject, label, rule })`
- `appendUndo({ runId, time })`
- `latestOpenRun()` -> `{ runId, moves: [...] }` or `null`
- `latestChanges(200)` -> items newest first, `undone` marked

File `userData/move-log.jsonl`. One JSON object per line:
`{"t":"move","runId","time","id","from","subject","label","rule"}` and `{"t":"undo","runId","time"}`. Append with `fs.appendFileSync`. The file is never rewritten. A truncated last line is skipped on read; if the file does not end in a newline, the next append starts with one so the new record stays readable. The folder is created on first append. A run is "undone" when an undo line with its `runId` exists after its moves (decided by line order). `latestChanges` strips `<...>` from `from`, like `changes_` in `Code.gs`.

### sorter.js
`createSorter({ gmail, log, now })` returns `{ status, preview, sort, undo, changes }`, each async, each returning the `Code.gs` shape (below) or `{ error }`. Every action catches errors itself and returns `{ error: describeError(e) }`. One sorter lives for the whole app life (it holds the replied-to cache and the run lock). A run mutex rejects a second `sort` or `undo` while one is running (`{ error: 'Blobby is already working. Try again in a moment.' }`).

### main.js additions
- `config.json` gains `engine`: `'script'` (default) or `'direct'`. Anything else reads as `'script'`.
- `cfg:set` currently rewrites the file with only `url` and `token`. It must merge into the existing config so `engine` survives. (Bug to avoid.)
- IPC (all `ipcMain.handle`, no input from the renderer except as listed):

| Channel | Input | Reply |
|---|---|---|
| `engine:get` | none | `'script'` or `'direct'` |
| `engine:set` | `'script'` or `'direct'` | `true`; other input -> `false`, no change |
| `google:status` | none | `{ hasClient, clientId, connected, address }`; `address` from `getProfile()` only when connected, else `null`; if the profile call fails, `address: null` and `error` is a fixed text ("I could not read the Gmail address. Check the internet, or press Connect Gmail again."), never the raw error |
| `google:save-client` | `{ clientId, clientSecret }`; `clientSecret` a string or omitted | `{ ok, clientId }` or `{ ok:false, error }`. Non-string ID or secret, or empty ID: `{ ok:false, error }` with a fixed text |
| `google:connect` | none | `{ ok:true, address }` (`address` is `null` if sign-in worked but the profile call failed) or `{ ok:false, error }` |
| `google:disconnect` | `{ forget }`; only `forget === true` counts | `{ ok, revoked }` |

- `preload.js` bridge: `engineGet`, `engineSet`, `googleStatus`, `googleSaveClient`, `googleConnect`, `googleDisconnect`; `apiLevel: 4`. `ui-update.js` `API_LEVEL = 4`.
- `callApi(action)`: keeps the `ACTIONS` check first. If engine is `direct`: `return await getDirect().sorter[action]()` (wrapped so errors become `{ error: describeError(e) }`); no link/secret check, no `isScriptOutdated`. Otherwise the existing code, unchanged.
- `getDirect()` builds one auth, Gmail client, log (`userData/move-log.jsonl`) and sorter on first use and keeps them. Creating them makes no network call and reads no file.
- Startup: `callApi('status')` only when engine is `script` and link and secret exist. First-start Settings opens only when no `url` and no Google client or connection (`getState().hasClient || connected`, a local read).
- `open:mail` unchanged. A separate internal `openSignIn(url)` is called only by the `google:connect` handler with the URL from `beginConnect`, and only when `blocked` is not true; it refuses any URL not starting with `https://accounts.google.com/o/oauth2/v2/auth?`. It is not an IPC channel.
- The `google:*` handlers do not use `busy`, so Connect or Disconnect can run during a sort. Disconnect mid-sort stops the sort with the `REVOKED` or `NOT_CONNECTED` text. Accepted.

### Reply shapes (direct engine, match `Code.gs`)
- `status`: `{ mode:'status', inbox, labels:{junk,subs,orders,review} }` (unread counts) and `account`.
- `preview`: `{ mode:'preview', account, scanned, counts:{junk,subs,orders,review,keep}, samples:{junk,subs,orders,review: up to 6 of {from,subject,rule}}, items:[{id,from,subject,label,rule}], wouldMove }`. `from` has `<...>` stripped as in `summarise_`.
- `sort`: preview fields with `mode:'sort'`, plus `runId`, `moved`, and `note` when threads failed (e.g. `"Moved 7. 2 could not be moved and were left in the Inbox."`).
- `undo`: `{ mode:'undo', runId, restored }` or `{ mode:'undo', restored:0, note:'Nothing to undo.' }`.
- `changes`: `{ mode:'changes', account, items:[{runId,time,id,from,subject,label,rule,undone}] }`.
- No `scriptVersion` field. `isScriptOutdated` is not called on this engine.

## Data

Files in the Electron user data folder:
- `config.json` (plain, as today): `url`, `token`, `engine`. No Google credentials.
- `google-credentials.bin`: `safeStorage.encryptString(JSON)` of `{ v:1, clientId, clientSecret, refreshToken, scopes:[...], savedAt }`. Written to a temp file then renamed. Never plain text.
- `move-log.jsonl`: see move-log.js.

Memory only: access token and expiry, replied-to set (6 h), label name -> ID map (per run), profile address.

Labels: `ai-junk-reviewed`, `ai-subscriptions`, `ai-order-status`, `ai-to-review` (same as `CONFIG.LABELS`). Label key to name map is shared by `sorter.js` and `gmail-client.js` (defined once in `gmail-client.js`, exported).

## Behaviour

### Connect (REQ-090 to 092)
1. `beginConnect` needs a saved client ID, else `NO_CLIENT` ("Paste your Google client ID first."). Only one connect at a time.
2. Create random `state` (32 bytes, base64url) and PKCE verifier (32 bytes, base64url); challenge = base64url(SHA-256(verifier)), method `S256`.
3. Pick a random port in 49152 to 65534 (`beginConnect` is synchronous, so the port must be known before the bind finishes) and listen on `127.0.0.1` only. Redirect URI `http://127.0.0.1:<port>`. If the port is taken, `done` resolves `LISTEN_FAILED`. Rare; the user presses Connect again.
4. URL: `response_type=code`, `client_id`, `redirect_uri`, `scope` (only `gmail.modify`), `state`, `code_challenge`, `code_challenge_method=S256`, `access_type=offline`, `prompt=consent`.
5. The listener handles `GET /` with query. Other paths (favicon) get 404 and the wait continues. A request on `/` with wrong or missing `state` gets 400, closes the listener, and `done` resolves `BAD_STATE`. A request with `error=access_denied` resolves `CANCELLED`. A matching request with `code`: reply a short plain "You can close this tab and go back to Blobby." page, close the listener, exchange the code at `POST {tokenBase}/token` (form body with `client_id`, `client_secret`, `code`, `code_verifier`, `redirect_uri`, `grant_type=authorization_code`).
6. Timeout (default 300 s) closes the listener, resolves `TIMEOUT`. `cancelConnect()` resolves `CANCELLED`.
7. On success store the refresh token and granted scopes encrypted. If `safeStorage.isEncryptionAvailable()` is false, or encrypt throws, nothing is written and `done` resolves `NO_ENCRYPTION` ("Windows will not let Blobby store the sign-in safely on this PC, so I did not save it."). A response without a refresh token resolves `NO_REFRESH` (ask to remove Blobby under Google account permissions, then connect again).
8. `google:connect` in `main.js` then calls `getProfile()` and returns the address (`null` if that call fails; sign-in still counts).
9. Known small gap: if the timeout or `cancelConnect()` fires while the code exchange is in flight, the caller sees `TIMEOUT` or `CANCELLED`, but the exchange may still save the token. Harmless; the user can disconnect.

### Token use
`getAccessToken` posts `grant_type=refresh_token` to `{tokenBase}/token`. `invalid_grant` -> `REVOKED`. Network failure -> `OFFLINE`. The access token is never written to disk or logged.

### Disconnect (REQ-093)
POST `{tokenBase}/revoke` with the refresh token. Whatever the result, delete the refresh token and scopes from the store. If `forget`, delete the whole file. Reply `revoked` true only if Google answered 200.

### Scan (preview and sort, REQ-023, R12)
1. `account` = profile email, lower case. Resolve label IDs with `listLabels()` (names -> IDs). Missing labels are not created in preview.
2. `q = in:inbox -label:ai-junk-reviewed -label:ai-subscriptions -label:ai-order-status -label:ai-to-review`, `listThreads({ q, max: 100 })`.
3. Promotions IDs: `listThreads({ q:'in:inbox category:promotions', max: 200 })` into a set.
4. Replied-to set: cached 6 h in memory. Build from `listThreads({ q:'in:sent newer_than:365d', max: 300 })`, `getThread` each; for each message whose `From` contains the account address, add `emailOf` of every To and Cc part (same comma split regex as `Code.gs`). On failure to build, treat as empty and continue (preview still works; same as `Code.gs` ignoring cache errors). A failed build is not cached.
5. For each inbox thread `getThread` (about 5 at a time). First message gives `from`, `subject`, `List-Unsubscribe`, `Precedence`. `info`:
   - `replied` = any message From contains account, or any message has label `DRAFT`, or `replied[emailOf(from)]`
   - `starred` = any message has label `STARRED`
   - `promo` = thread ID in promotions set
   - `bulk` = non-empty `List-Unsubscribe` or `/bulk|list/i` on `Precedence`
   - Empty thread (no messages): skipped.
6. `classify(info)` gives `action` and `rule`. Rows keep the input order.
A `getThread` failure on one thread in a scan drops that thread from the result and adds to a skipped count shown in `note` ("N thread(s) could not be read."). If the failure has a stop code (revoked, quota, offline and so on), the whole action fails with `{ error }` instead. Replied-to build errors of any kind give an empty, uncached set.

### Preview (REQ-004)
Scan, then summarise. Zero write calls: no `modifyThread`, no `createLabel`. If any of the four labels are missing, `note` reads "These labels will be created on the first sort: ...". It can be joined with the unreadable-threads note. Test: a recording client sees only GET calls.

### Sort (REQ-097)
1. Create missing labels with `createLabel`, refresh the name -> ID map.
2. Scan as above.
3. For each row with `action !== 'keep'`, one at a time (not parallel): `modifyThread(id, { add:[labelId], remove:['INBOX'] })`, then `log.appendMove` and only then the next thread. Same `runId` for the run: `'run-' + ISO time`.
4. If a modify fails (after retries), count it, keep going. If the error code is `REVOKED`, `NOT_CONNECTED`, `CONSENT_NEEDED`, `QUOTA` or `OFFLINE`, stop the run (every next call would fail the same way). A stopped sort returns `{ error }`, not a summary: the `describeError` text plus, if any moved, " N moved before it stopped; Undo will put them back." The panel shows it as an error. Moves already logged stay undoable.
5. Reply: summary of the scanned rows plus `runId`, `moved` (successes), and `note` when `failed > 0` ("Moved 7. 2 could not be moved and were left in the Inbox.") or threads were unreadable.
A move whose modify succeeded but whose log append failed (disk error) stops the run at once with an error that says how many were moved and that undo may miss the last one.

### Undo (REQ-098)
`log.latestOpenRun()`; none -> `{ mode:'undo', restored:0, note:'Nothing to undo.' }`. Else for each move: `modifyThread(id, { add:['INBOX'], remove:[labelId] })` where `labelId` comes from the logged label name. A 404 (thread gone) is skipped, not counted. Other failures are counted (a move whose label name is no longer in the label list also counts as failed). A stop code (as in Sort) ends the undo with `{ error }`; the count restored so far is not reported and no undo line is written, so Undo can be pressed again. Undo is sequential. If all succeeded or were skipped, `appendUndo`. If some failed, no undo line is appended; the reply says "N could not be put back. Press Undo again to retry." and `restored` counts successes. (A retry re-applies the label changes; they are idempotent.) Runs made through Apps Script are not in the log and are never touched.

### Changes (REQ-099)
`log.latestChanges(200)` wrapped with `account`.

### Status
`status`: `inbox` = `getLabel('INBOX').threadsUnread`; each `labels[k]` = `getLabel(id).threadsUnread`, 0 if the label does not exist. Also returns `account`. Uses `listLabels` and `getLabel` only, no write call. Used by nothing on the sheet today (startup status call runs only for the script engine); kept for shape parity.

### Error wording (REQ-101)
`describeError` maps codes to plain text with a next step:

| Code | Text |
|---|---|
| `NOT_CONNECTED` | "Blobby is not connected to Gmail yet. Open settings and press Connect Gmail." |
| `NO_CLIENT` | "Paste your Google client ID in settings first, then press Connect Gmail." |
| `CANCELLED` | "Sign-in was cancelled. Press Connect Gmail to try again." |
| `TIMEOUT` | "Sign-in took too long and was closed. Press Connect Gmail to try again." |
| `BAD_STATE` | "That sign-in did not match this request, so I ignored it. Press Connect Gmail to try again." |
| `REVOKED` | "Google no longer accepts Blobby's sign-in. Open settings and press Connect Gmail again." |
| `CONSENT_NEEDED` | "Blobby needs your OK for something new. Open settings and press Connect Gmail." |
| `OFFLINE` | "I could not reach Google. Check the internet and try again." |
| `QUOTA` (429, or 403 with a rate-limit reason) | "Google says I am asking too often. Wait a few minutes and try again." |
| `NO_ENCRYPTION` | "Windows will not let Blobby store the sign-in safely on this PC, so I did not save it." |
| `NO_REFRESH` | "Google did not give Blobby a lasting sign-in. Remove Blobby under your Google account permissions, then press Connect Gmail again." |
| `LISTEN_FAILED` | "I could not open the sign-in window on this PC. Press Connect Gmail to try again." |
| other (including a raw `SyntaxError` from a bad reply body) | "Google returned an error (<status>). Try again; if it keeps happening, check Settings." |

Texts never contain a token, secret or request URL.

### Engine rules (REQ-087, 088, 102)
- Default `script`. `engine:set` writes `config.json` (merge) and nothing else. Changing the engine does not start any network call.
- With `script`: `callApi` path unchanged, startup `status` unchanged, script-version warning unchanged.
- With `direct`: no call to `script.google.com`. No Google call at startup. `google:status` calls `getProfile()` only when a refresh token exists, and only when Settings asks.
- The Settings view for the script engine keeps the old boxes.

### Settings UI (REQ-087, 089, 093, 103)
Built in `panel.js` (`gmailControls`, called from `showSettings`) plus one CSS rule in `panel.html`; CSP and script tag unchanged. Shown only if `window.blobby` has all six new bridge calls (`engineGet`, `engineSet`, `googleStatus`, `googleSaveClient`, `googleConnect`, `googleDisconnect`), else nothing new is drawn and link/secret save as today (REQ-083 pattern). The panel needs no level logic; the apiLevel check stays in `main.js` and `ui-update.js`. Panel contract: `googleSaveClient({ clientId, clientSecret })`, `googleDisconnect({ forget })`, and `googleStatus()` returning `{ hasClient, clientId, connected, address, error? }`. Controls update in place, so typed text survives late replies; a late status reply fills the client ID box only if it is empty. The panel tracks the saved ID (`savedId`) and skips `googleSaveClient` when a client is saved, the ID is unchanged and the secret box is empty (so a saved secret is never overwritten with ''). Save sends `engineSet` (only if the choice changed) and `googleSaveClient` (only if an ID is typed) before `setCfg`, relying on IPC order. The secret box is cleared after a good save; on Connect it is kept until sign-in succeeds. Controls: engine choice (radio: Apps Script default, Gmail directly); client ID box (filled from `googleStatus().clientId`); client secret box (never filled back, placeholder "saved" when `hasClient`); Save; Connect Gmail; Disconnect with a "Forget the client ID and secret too" checkbox (default off); line "Connected as <address>" or "Not connected"; error text from main. Help text: the two engines keep separate logs; undo works only on the active engine's own runs. Ships through `ui-published` and requires apiLevel 4.

## Safety

- Mail changes are label changes only (`ai-*` add, `INBOX` remove, and the reverse). `modifyThread` validates labels before any request. `gmail-client.js` exposes no other write call. `gmail.modify` technically allows trash, so safety rests on this and on its test.
- Source scan test (`test-gmail-client.js`) over `google-auth.js`, `gmail-client.js`, `classify.js`, `sorter.js`, `move-log.js` (skip files not yet present): fails on endpoint strings and method names for trash, untrash, delete, batchDelete, spam, send, unsubscribe, and on the path strings `/messages` and `/drafts`. It scans for those path strings, not for the bare word `messages`: `getThread` legitimately reads `thread.messages` from the reply. The header name `List-Unsubscribe` is allowed. It also fails on `method: 'DELETE'`, and on any `https://` host other than `script.google.com`, `accounts.google.com`, `oauth2.googleapis.com`, `gmail.googleapis.com`, `www.googleapis.com` (scope string only).
- Network allow-list is enforced twice: each module checks the host of every URL it fetches against its own fixed list before calling `fetch`; the scan test covers the source.
- Secrets: client secret and tokens are never returned by an IPC reply, logged, put in an error text, or present in `panel.*`, `index.html`, `renderer.js`. Tests scan replies and files. `console` is not used in the new modules.
- The sign-in listener binds to `127.0.0.1` only, accepts one matching request, checks `state`, and closes on any end. The sign-in URL is built by main only; the renderer cannot supply a URL to open.
- Credentials at rest: `safeStorage` only (DPAPI on Windows, bound to the Windows user). No plain-text fallback.
- The engine ships dormant (default `script`), so updating cannot change how mail is sorted until Gary switches.
- Concurrency: `busy` in `main.js` plus a mutex in `sorter.js` stop two writes at once.

## Tests

All 16 files in `test/` pass (checked at build; Node 26 in the sandbox, CI uses Node 24). Every new test is listed in `.github/workflows/test.yml`; `publish-ui.yml` also runs them all, because `test-manifest.js` requires every test file there.

New files:
- `test-classify.js`: cases from `test-rules.js` against `classify.js`; parity against `Code.gs` (about 50k fixtures).
- `test-google-auth.js` (about 130 checks): fake token/revoke server; PKCE, state, one-shot listener, timeout, refresh, `force`, revoke failure, no safeStorage (`blocked`), no plain text on disk, no secret in outputs, scope only `gmail.modify`; `saveClient` keeps the secret when the ID is unchanged and none is given.
- `test-gmail-client.js`: fake Gmail server; shapes, 429 retry, 401 retry with force, rejected labels, source scan (forbidden paths, `DELETE`, other hosts).
- `test-move-log.js`: append-only bytes, undo lines, 200 newest first, truncated line.
- `test-sorter.js` (about 280 checks): preview makes zero writes, log written before the next modify, failing thread continues, stop codes, undo twice, nothing to undo, reply fields against what `panel.js` reads.
- `test-main-gmail.js`: `main.js` with a stubbed `electron`; engine default and persistence, `cfg:set` merge, `google:*` replies, no secret in replies, sign-in URL rule and `blocked`, apiLevel 4.
- `test-direct-e2e.js`: panel, main and fakes end to end.

Extended: `test-main-ui.js` (version 1.3.0; `build.files` lists the five new modules and covers every local `require` in `main.js` and the modules it loads, with a negative case), `test-panel-settings.js` (controls hidden without the bridge, link/secret still save, typed text kept, saved secret not overwritten). Existing tests that asserted level 3 or version 1.2.0 were updated.

Not tested here: the Windows installer, Electron 45 start-up, and real Google sign-in. These are owner checks.

Manual (owner): T-21 to T-23 in tickets.md.

## Deploy

1. Merge. UI files (Settings) publish to `ui-published`, but apiLevel 4 means level-3 apps keep the old look and say they need an app update.
2. Tag and run the release workflow right away (1.3.0), after the PR is merged green (`release.yml` runs only `test-rules.js`, so `test.yml` on the PR is the gate). 1.3.0 also carries the Electron upgrade (T-24, done in code), so T-21 depends on T-24. The upgrade is built and the tests pass, but the installer is untested: the owner checks that the installer runs, Blobby starts (transparent always-on-top window), and Connect Gmail works and a saved token still decrypts. Installed apps auto-update; the engine stays `script`.
3. Gary follows SETUP.md Part 1b (Google Cloud project, Gmail API, External consent screen, publish "In production", add `gmail.modify`, Desktop client), pastes the ID and secret, presses Connect Gmail, accepts the one-time "unverified app" warning. SETUP.md tells him to check the console for Google's current wording.
4. Compare previews, then sort, undo, restart, disconnect (T-22, T-23). Retiring Apps Script is a separate later item.

No change to `Code.gs`, so no Apps Script redeploy.

## Dependencies

Checked 2026-11-30. Electron dates are from endoflife.date, confirmed by web lookup on 2026-11-30. Other rows come from `build.md` (dependency check, `npm outdated`, `npm audit`) and are marked where not re-checked.

| Item | Version in repo | Status |
|---|---|---|
| Electron | `^45.5.0` (dev dependency; ships the runtime), locked 45.5.0 | Current: 45 is the latest line (released 2026-10-20) and is supported (43, 44, 45 are). Upgraded from `^33.2.0` (end of support 2025-04-28) by T-24. `npm outdated` prints nothing. Installer and start-up untested here (see Deploy, owner check). |
| electron-builder | `^26.18.0`, locked 26.18.0 | Current per `npm outdated` (2026-11-30). `npm audit` (dev) shows 6 moderate `minimatch` findings inside builder's build tooling, not shipped in the app; the only offered fix is a downgrade to builder 24, so left as is. `npm audit --omit=dev`: 0 vulnerabilities. |
| electron-updater | `^6.3.9` (6.8.11 latest per build.md) | Current per build.md. |
| Node (CI) | 24 | Not checked; 24 is LTS as far as I know. |
| actions/checkout, actions/setup-node | v5 | Current per build.md (B-006). |
| Gmail API | v1 (REST) | Stable. Not checked for deprecations this run. |
| Google OAuth desktop loopback flow with PKCE | n/a | The supported flow for desktop apps (the out-of-band flow is the one that was removed). Not re-checked this run. |
| Electron `safeStorage` (sync API: `isEncryptionAvailable`, `encryptString`, `decryptString`) | used in `google-auth.js` | **Deprecated in Electron 45 (and 44), removed in Electron 46.** Works in 45; behaviour on Windows is DPAPI. Follow-up needed before any move to 46 (see Open points 6). |

New runtime, library or Action added by this feature: none. Uses Node built-ins `http`, `crypto`, `fs`, global `fetch`.

This feature stores a Google refresh token, so the unsupported Electron 33 was not acceptable. T-24 upgraded Electron and electron-builder, and the whole suite passes on it. No test or app code changed for the upgrade. The Electron 34 to 45 breaking-change list was reviewed: `session.fromPartition`, `webRequest.onBeforeRequest`, permission and window-open handlers, `will-navigate`, `shell.openExternal`, `electron-updater` and the sandboxed `preload.js` are not affected. Electron 45 drops Windows 32-bit; the build is x64 only. Installer untested (owner check in T-21).

## Limits

- Up to 100 Inbox threads per run (same as Apps Script); promotions up to 200; replied-to set built from up to 300 sent threads.
- About 1 read per thread plus 1 write per move. Well under Gmail per-user quotas. The first replied-to build costs up to 300 reads, then is cached 6 hours (in memory, so lost on restart).
- Google "In production, unverified" apps are capped at 100 users and show a warning; Google may change these rules (SETUP.md says to check).
- Runs made by Apps Script are not in the local log and cannot be undone by the direct engine. The two logs are separate.
- Old Sheet rows are not imported. Only mail is supported; non-mail jobs need a new scope and a fresh consent through `google-auth.js`.
- One Google account, one client.

## Open points

Points 1 to 5 were settled by Clarifications 1 to 5 in `questions-and-answers.md` and by T-24. Point 6 is a new follow-up. Kept here as decisions.

1. Electron 33 is unsupported (ended 2025-04-28). Done: T-24 upgraded to Electron 45.5.0 and electron-builder 26.18.0 for 1.3.0; installer untested, owner checks it.
2. `status` needs unread counts. Decided (Clarification 2): add the read-only `getLabel(id)` call to the R10 list. It cannot change mail. T-05 lists it.
3. `cfg:set` currently drops unknown keys. Decided: it merges so `engine` is not lost. Tests cover it (T-11, T-12, T-16).
4. Undo with partial failure leaves the run open (no undo line) so Undo can be pressed again. This differs slightly from `Code.gs`, which marks each row. Accepted.
5. Sign-in address is shown via `getProfile()`; the profile call is the only network call `google:status` makes. Host lists: `www.googleapis.com` appears only as the scope string; `accounts.google.com` is only opened in the browser (Clarification 5).
6. Follow-up ticket needed (not built): the sync `safeStorage` calls in `google-auth.js` are deprecated in Electron 44/45 and removed in 46. Before upgrading to 46, switch to `isAsyncEncryptionAvailable`, `encryptStringAsync` and `decryptStringAsync` (same key store, so saved tokens stay readable). This changes the injected-`safeStorage` design and the tests, so it was not done in T-24. Must land before Electron 46 and before 45 leaves support.
