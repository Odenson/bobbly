# Sort Gmail inside Blobby — requirement changes
Source: plans/gmail-in-app/plan.md

Note: `docs/requirements.md` has two entries numbered REQ-075 (hover rule, Show checkbox). Not touched here; flagged for the owner. New IDs start at REQ-087.

| ID | Action | Wording | Why |
|---|---|---|---|
| REQ-004 | change | Preview changes nothing. On the direct engine it makes no Gmail write call (no label change, no label create). (was: Preview changes nothing.) | Makes R11 observable on the new engine. |
| REQ-006 | change | On the Apps Script engine the app only sends the five known actions, and only to a `script.google.com` HTTPS address. On the direct engine the main process calls only `oauth2.googleapis.com` and `gmail.googleapis.com` (sign-in page `accounts.google.com` is only opened in the browser). Downloaded UI files cannot add actions or change these lists. (was: The app only sends the five known actions, and only to a `script.google.com` HTTPS address. Downloaded UI files cannot add actions or change this list.) | Direct engine adds Google hosts (R16). |
| REQ-007 | change | The app opens only Gmail mail links in the browser, plus the one Google sign-in URL that the main process builds during Connect. (was: The app opens only Gmail links in the browser.) | Sign-in needs the browser (R23). |
| REQ-037 | change | With neither a saved link nor a Google connection, the app opens Settings on first start. (was: With no saved link, the app opens Settings on first start.) | Direct engine needs no link. |
| REQ-060 | change | `preload.js`, `main.js` and the action list always come from the installed app, never from downloaded files. The secret is sent only to Google. The Google client secret and tokens are never returned by any IPC reply, written to a log, or present in any UI file. (was: ...The secret is sent only to Google.) | Covers new Google credentials (R3). |
| REQ-064 | change | `docs/RELEASING.md` describes the UI-merge path, the "Restart to update" button and the script-version warning, including that bumping `SCRIPT_VERSION` makes every PC warn until the new Code.gs is redeployed. It also describes the apiLevel 4 release order (merge, tag the installer promptly; old apps keep the old look and say they need an app update) and the direct-engine release path. (was: ...the apiLevel 3 release order...) | apiLevel moves to 4. |
| REQ-082 | change | `apiLevel` in `preload.js` and `API_LEVEL` in `ui-update.js` are both 4 and equal. A level-3 app does not load a level-4 look (REQ-059). (was: both 3 and equal; a level-2 app does not load a level-3 look) | R19. |
| REQ-085 | change | The `package.json` version is higher than 1.2.0 (now 1.3.0), so the installer release updates installed apps. (was: higher than 1.1.0, now 1.2.0) | New main-process code needs a release. |
| REQ-087 | add | Settings offers an engine choice: Apps Script or Gmail directly. The default is Apps Script. The choice is saved in `config.json` and is still set after restart. | R1. |
| REQ-088 | add | With the Apps Script engine, behaviour is unchanged: link, secret, the five actions and the script-version warning work as before, and the startup `status` call runs only for this engine. | R2. |
| REQ-089 | add | Settings has boxes for the Google client ID and client secret. Saving stores them encrypted. Settings shows the client ID back but never the client secret or a token. | R3. |
| REQ-090 | add | "Connect Gmail" opens the Google sign-in page in the normal browser using desktop OAuth: loopback listener on 127.0.0.1 on a random port, PKCE (S256) and a `state` check. The listener accepts one matching request, then closes, and times out after about 5 minutes. | R4. |
| REQ-091 | add | Only the `gmail.modify` scope is requested. | R5. |
| REQ-092 | add | The refresh token is stored only encrypted with Electron `safeStorage` in the user data folder. If encryption is not available, nothing is stored and Blobby says why in plain words. Access tokens are never written to disk. | R6. |
| REQ-093 | add | When connected, Settings shows "Connected as <address>". "Disconnect" calls Google's revoke endpoint, deletes the stored token (client ID and secret are kept or cleared as the owner chooses in the same step) and shows "Not connected". If revoke fails, the local token is still removed. | R7. |
| REQ-094 | add | On the direct engine, `status`, `preview`, `sort`, `undo` and `changes` return the same fields the side sheet reads today (`account`, `scanned`, `counts`, `samples`, `items`, `wouldMove`, `moved`, `runId`, `restored`, `note`, label counts), so the sheet shows them unchanged. | R8. |
| REQ-095 | add | For the same input, the direct engine's `classify.js` gives the same decision and rule as `Code.gs`. A parity test fails if they differ. | R9. |
| REQ-096 | add | The Gmail client offers only: list threads, get thread (metadata), modify labels (add one of the four `ai-*` labels and remove `INBOX`; undo the reverse), list labels, create label, get profile. It has no trash, delete, spam, send, draft-send or unsubscribe call. A test scans the module source for those endpoints. | R10. Keeps REQ-001 true on the direct engine. |
| REQ-097 | add | Every direct move is appended to the local move log before the next thread is processed. If one thread fails, the run continues, the failure is counted and reported, and the successful moves stay logged and undoable. | R13 (REQ-002 on the new engine). |
| REQ-098 | add | Direct undo restores the latest run not yet undone (removes the `ai-*` label, adds `INBOX`) and records it as undone by appending to the log. It does not touch runs made through Apps Script. | R14. |
| REQ-099 | add | Direct `changes` returns the latest 200 moves from the local log, newest first, with undone moves marked. | R15. |
| REQ-100 | add | Main-process network calls from the new modules go only to `script.google.com`, `oauth2.googleapis.com` and `gmail.googleapis.com`. A test fails if another host appears in them. | R16. |
| REQ-101 | add | Direct-engine errors come back as plain text with a next step for: not connected, sign-in cancelled or timed out, token revoked or expired (reconnect), no internet, Google quota or rate limit (retry later). | R17. |
| REQ-102 | add | Gmail access never starts until the owner presses Connect, and never runs while the engine is Apps Script, except sign-in state checks. | R18. |
| REQ-103 | add | If the app lacks the new Google bridge calls, Settings hides the new controls and still saves the link and secret. | R20 (as REQ-083). |
| REQ-104 | add | `docs/SETUP.md` has a step-by-step Google Cloud setup ("Part 1b"). No client ID, client secret, token or Google project detail is in the repo. | R21. |
| REQ-105 | add | Every new module is listed in `package.json` `build.files`. A test checks that each local `require` in `main.js` is in `build.files`. | R22. |

## Plan requirement mapping
- R1 = REQ-087
- R2 = REQ-088
- R3 = REQ-089 (and REQ-060)
- R4 = REQ-090
- R5 = REQ-091
- R6 = REQ-092
- R7 = REQ-093
- R8 = REQ-094
- R9 = REQ-095
- R10 = REQ-096
- R11 = REQ-004 (changed)
- R12 = REQ-023 (unchanged; already holds, direct engine must match it)
- R13 = REQ-097
- R14 = REQ-098
- R15 = REQ-099
- R16 = REQ-100 (and REQ-006)
- R17 = REQ-101
- R18 = REQ-102
- R19 = REQ-082 (changed)
- R20 = REQ-103
- R21 = REQ-104
- R22 = REQ-105 and REQ-085 (changed, version 1.3.0)
- R23 = REQ-007 (changed)

REQ-037 (first start) and REQ-064 (RELEASING) come from plan sections 5 and 9, not an R item.
Unchanged and still true: REQ-001, 002, 003, 005, 008 (Apps Script engine; direct engine covered by REQ-096, 097, 098).
