# Self-updating app and UI — build notes
Plan: plans/self-updating-ui/

## Groups
Docs tickets (T-01, T-02, T-03, T-16, T-17) are done in step 8 (requirements manager, tech designer/developer, testing lead). Owner tickets T-19 and T-20 are not built.

| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-04, T-05 | Script version: Code.gs reply field and the pure check function | pending |
| G2 | T-06, T-07, T-18 | Manifest builder, publish workflow and the workflows' test lists | pending |
| G3 | T-08, T-09, T-15 | `ui-update.js`: validation, fetch, install, packaging | pending |
| G4 | T-10, T-11 | App update: 4 h timer, restart IPC, Restart button | pending |
| G5 | T-12, T-13, T-14 | `main.js` integration: load verified UI, blocking, script-version warning | pending |

Branch note: this session may only push to `claude/project-thread-olxukw`, so it is used instead of `build/self-updating-ui`.

## Approaches and considerations
