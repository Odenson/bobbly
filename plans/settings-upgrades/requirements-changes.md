# Settings tab upgrades (B-007 + B-008) — requirement changes
Source: plans/settings-upgrades/plan.md

| ID | Action | Wording | Why |
|---|---|---|---|
| REQ-005 | change | Every sorter call needs the secret. A wrong or missing secret, or the unchanged default secret, returns an error and does nothing. Each of the three cases returns a different plain message (see REQ-084). (was: Every sorter call needs the secret. A wrong or missing secret, or the unchanged default secret, returns an error and does nothing.) | Access rule is unchanged; only the messages now differ. |
| REQ-064 | change | `docs/RELEASING.md` describes the UI-merge path, the "Restart to update" button and the script-version warning, including that bumping `SCRIPT_VERSION` makes every PC warn until the new Code.gs is redeployed. It also describes the apiLevel 3 release order (merge, tag the installer promptly; old apps keep the old look and say they need an app update). (was: same text without the last sentence) | The plan adds a release-order note to RELEASING.md. |
| REQ-075 | add | Settings has a "Show" checkbox next to the secret box. Ticked, the secret shows as text; unticked, it shows as dots. | B-007: let Gary see the secret he pasted. |
| REQ-076 | add | Every time Settings opens, the secret box is masked, even if it was shown the last time. | B-007: the secret is not left visible. |
| REQ-077 | add | Settings shows "Blobby <app version>" and "Look <first 7 characters of the look version> (built in)" or "(downloaded)". | B-008: show which versions are running. |
| REQ-078 | add | Settings has a "Check for a new look now" button. It fetches a newer look at once using the same download, hash, size, CSP, https-host and folder checks as the scheduled check (REQ-055, REQ-058, REQ-065). It does not check for installer updates. | B-008: do not wait up to 4 hours. |
| REQ-079 | add | After the button runs, Settings shows one of: "You're on the latest look", "New look ready. It switches when you close this sheet", "I need an app update first", or a plain failure message. | B-008: clear result for each outcome. |
| REQ-080 | add | A look found by the button is not applied while the side sheet is open. It is applied when the sheet closes (REQ-056). Text typed in Settings is not lost. | B-008 (owner chose "apply on close"). |
| REQ-081 | add | While a manual look check is running, pressing the button again does not start a second check or download. | B-008: avoid double downloads. |
| REQ-082 | add | `apiLevel` in `preload.js` and `API_LEVEL` in `ui-update.js` are both 3 and equal. A level-2 app does not load a level-3 look (REQ-059). | The new look calls functions only the new app has. |
| REQ-083 | add | If the app does not offer `getVersions` or `checkUiNow`, Settings hides the version lines and the button, and still saves the link and secret normally. | Safety net for older apps. |
| REQ-084 | add | `Code.gs` replies with a different message for each case: (a) the default secret is still in Code.gs, (b) no token was sent, (c) a token was sent but does not match. The replies still include `scriptVersion` (REQ-062). `SCRIPT_VERSION` is not changed. | B-007: say which secret problem it is. |
| REQ-085 | add | The `package.json` version is higher than 1.1.0, so the installer release updates installed apps. | Preload and main.js changes ship only by installer. |
| REQ-086 | add | The version and manual-check calls never return the secret, and never log it. | Keeps REQ-060 true with the new calls. |

## Plan requirement mapping
- R1 -> REQ-075
- R2 -> REQ-076
- R3 -> REQ-077
- R4 -> REQ-078
- R5 -> REQ-079
- R6 -> REQ-080
- R7 -> REQ-081
- R8 -> REQ-082
- R9 -> REQ-083
- R10 -> REQ-084 (and REQ-005 change)
- R11 -> REQ-085
- Plan section 7 (no secret exposure) -> REQ-086

## Notes
- The plan calls the apiLevel equality test "REQ-058". In `docs/requirements.md` REQ-058 is the downloader rule, so the equality is now REQ-082. The build step should fix the test label.
- REQ-059 is unchanged: it says "built-in level", which becomes 3 without rewording.
- Nothing deleted.
