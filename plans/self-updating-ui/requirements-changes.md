# Self-updating app and UI — requirement changes
Source: plans/self-updating-ui/plan.md (revised after review 1)

| ID | Action | Wording | Why |
|---|---|---|---|
| REQ-050 | change | The installed app checks GitHub Releases at start and every 4 hours, downloads quietly, and installs when next closed or when the owner presses "Restart to update". (was: ...at start and every 6 hours, downloads quietly, and installs when next closed.) | R8: shorter interval; button is a second way to install. |
| REQ-006 | change | The app only sends the five known actions, and only to a `script.google.com` HTTPS address. Downloaded UI files cannot add actions or change this list. (was: The app only sends the five known actions, and only to a `script.google.com` HTTPS address.) | R7: remote UI must not widen the bridge. |
| REQ-053 | add | A merge to `main` that changes one of the four UI files (`index.html`, `renderer.js`, `panel.html`, `panel.js`), `apps-script/Code.gs` or `scripts/make-ui-manifest.js` automatically adds a new folder `<uiVersion>/` to the `ui-published` branch and updates `latest.json` to name it. The folder holds the four UI files and `ui-manifest.json` (SHA-256 of each file, `apiLevel`, `expectedScriptVersion`). Existing folders are never rewritten. No installer is built. | R1: immutable versions, so files and manifest cannot be out of step; Code.gs is in the filter because `expectedScriptVersion` comes from it. |
| REQ-054 | add | The UI publish step runs only after the rule tests pass. | R1; same gate as REQ-051/052. |
| REQ-055 | add | The app reads `latest.json` at start and every 4 hours, then fetches that version's manifest and files from the same `<uiVersion>/` folder, and uses them only if every SHA-256 matches. | R2 |
| REQ-056 | add | A verified downloaded UI replaces the built-in UI on the next start, or at once when Blobby is idle (no sort running) and the panel is closed. | R3 |
| REQ-057 | add | If a fetch or hash check fails, the app retries once quietly (after about 30 s) and shows no message if the retry succeeds. If the retry also fails, or the downloaded UI is missing or the manifest is invalid, the app uses the built-in UI (or the last verified copy) and shows a message in Blobby's bubble. A plain no-network at start with a verified copy present shows no message. | R2, R4 |
| REQ-058 | add | The UI downloader accepts only the four known file names (no paths), a `uiVersion` of 7 to 40 lowercase hex characters, only https from `raw.githubusercontent.com`, and only files under the size cap; anything else is rejected as in REQ-057. | R5 |
| REQ-059 | add | If the manifest's `apiLevel` is higher than the app's built-in level, the new UI is not used and Blobby says the app needs updating. | R6 |
| REQ-060 | add | `preload.js`, `main.js` and the action list always come from the installed app, never from downloaded files. The secret is sent only to Google. | R7; keeps REQ-006/007/008 true. |
| REQ-061 | add | When an app update has downloaded, a "Restart to update" button appears near Blobby. Pressing it closes Blobby and installs the update. The button never appears in a non-installed run (Start-Blobby.bat). | R9 |
| REQ-062 | add | Every `Code.gs` reply, including error replies after a valid secret, includes `scriptVersion`. | R10 |
| REQ-063 | add | If a reply has no `scriptVersion`, or one lower than the app expects, Blobby tells the owner once per session that the script is out of date. Work is not blocked. | R11 |
| REQ-064 | add | `docs/RELEASING.md` describes the UI-merge path, the "Restart to update" button and the script-version warning, including that bumping `SCRIPT_VERSION` makes every PC warn until the new Code.gs is redeployed. | R13 |
| REQ-065 | add | The app rejects a downloaded UI (as in REQ-057) unless `index.html` and `panel.html` each contain exactly one CSP meta tag equal to the built-in policy, and contain no inline scripts, `<base>`, `<iframe>`, `<object>`, `<embed>` or `http(s):` URLs. | R7a: the app enforces the CSP, not the downloaded file. |
| REQ-066 | add | The Blobby and sheet windows cannot make `http`, `https`, `ws` or `wss` requests, cannot navigate away, and cannot open new windows. Only the main process talks to the network. | R7a: defence in depth if a bad UI gets through. |

## Plan requirement mapping
- R1 -> REQ-053, REQ-054
- R2 -> REQ-055, REQ-057 (quiet retry)
- R3 -> REQ-056
- R4 -> REQ-057
- R5 -> REQ-058
- R6 -> REQ-059
- R7 -> REQ-060 (and REQ-006 wording)
- R7a -> REQ-065, REQ-066
- R8 -> REQ-050
- R9 -> REQ-061
- R10 -> REQ-062
- R11 -> REQ-063
- R12 -> no change; REQ-001 and REQ-006 still hold.
- R13 -> REQ-064

## Assumptions
- REQ-007 and REQ-008 are unchanged; REQ-060 covers them for downloaded UI.
- "Every few hours" is 4 hours, as in the plan.
- "About 30 s" for the retry is the plan's figure; tests should not depend on the exact value.
