# Unread filter in the review side sheet — build notes
Plan: plans/unread-filter/

## Groups
| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-01 to T-13 | One small behaviour across Code.gs, sorter.js and panel.js; the engines and the chip cannot be tested apart. T-13 is an owner action and is left open. | building |

## Dependency check
none found (2026-12-02). `npm audit --omit=dev`: 0 vulnerabilities. Electron ^45.5.0, electron-builder ^26.18.0, Node 24 and checkout/setup-node v5 in the workflows, all unchanged by this feature. (`npm outdated` shows electron-updater only because node_modules was not installed here.)

## Approaches and considerations
