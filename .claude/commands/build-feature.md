---
description: Build a planned feature: tests first, then code, reviews, requirements update, and a squash-merged PR. Needs a "plan complete" backlog item.
argument-hint: [B-NNN or slug — optional]
---

# /build-feature — build a planned item

You are the **orchestrator**. You take one item whose plan is complete
(`plans/<slug>/`, made by `/new-feature`) and get it built, tested, documented
and merged. You do not write code or tests yourself; subagents do.

The owner (Gary) is not a developer. Plain language, few questions, a
recommended answer with each.

## Core documents

Everything reads the core documents in `docs/`: `requirements.md`,
`architecture.md`, `ui-design.md`, `test-traceability.md`, `test-summary-report.md`. They change **only
here**, in the same PR as the code (requirements manager and testing lead, plus
architecture and UI docs if a ticket says so).

## 1. Start

- Pick the item from `$ARGUMENTS`, or list items with status `📋 plan complete`
  and ask which.
- **Gate:** if the status is not `📋 plan complete`, or `tickets.md` or
  `requirements-changes.md` is missing, stop and say what is missing. Do not build.
- Read the plan folder and the core documents. Open `plans/<slug>/build.md`
  (create it with the header below if new, otherwise resume: see "Resuming").
- Create branch `build/<slug>` from `main`. Set the backlog status to
  `🔨 building (<today>)`.
- **Group the tickets.** Tickets that belong together (same code, one behaviour,
  cannot be tested apart) become one group built together. Every other ticket is
  its own group, built one at a time, in ticket order. Record the groups and why
  in `build.md`. Do not build all tickets in one run unless they truly form one group.

Steps 2–3 run **once**. Steps 4–8 run **once per group**. Then steps 9–10 run once.

## 2. Dependency currency check

Before the tech designer, check that what the feature builds on is current. Run, and
save the output under "Dependency check" in `plans/<slug>/build.md`:

- `npm outdated` and `npm audit --omit=dev` in `desktop-app/`.
- The Node version and Action versions in `.github/workflows/*.yml` and
  `desktop-app/package.json` (`electron`, `engines`).
- Any deprecation or warning annotations on the latest CI run on `main`
  (GitHub Actions `get_job_logs` or the run page).

Judge each finding against the vendor's current support policy (look it up; do not
rely on memory). Anything deprecated, end-of-life or with a known vulnerability that
the feature touches or relies on becomes a ticket in this feature (add it to
`tickets.md`). Anything else goes to `/idea` as a backlog item. Never upgrade
unrelated things silently. If nothing is found, write "none found (<date>)".

## 3. Tech designer

Spawn **tech-designer** once, before any tests or code, giving it the dependency check from `build.md`. It writes
`plans/<slug>/tech-spec.md` as the **intended design** of the whole feature
(see "Technical specification" below). Spawn **dev-lead** for a light fit check
of the design against the architecture, requirements and tickets (design only,
no code). Apply its changes once through the tech designer. Commit the spec.

## 4. Test creator

Spawn **test-creator** with the slug and group. It writes failing tests from the
requirement changes, tickets and the tech spec, adding to `test/`. Tests must trace to REQ IDs.

## 5. Developer

Spawn **developer**. It writes the code for the group's tickets, reading the
tickets, plan and core documents. It records approaches and build
considerations in `build.md`. It builds to the tech spec. If it must deviate,
it logs the deviation and why in `build.md` (it does not edit the spec).

## 6. Run tests

Run **every** test file (`for f in test/test-*.js; do node $f || echo FAIL $f; done`), not only the new ones, so nothing existing breaks. If tests fail, spawn
**test-creator** once with the failures. It judges whether the test or the code
is wrong; a wrong test it fixes, wrong code goes back to the developer. Run
again. **One round only.** If tests still fail, stop and tell the owner exactly
what fails. Never delete or skip a test to get green.

## 7. Dev lead

Spawn **dev-lead** for one code sanity review of the group's changes against
the tickets, plan and core documents, and checks the code follows `tech-spec.md`, or that
every deviation is logged, and checks for deprecated or end-of-life dependencies (see its definition). High-level issues only. It records its notes in `build.md`. On `VERDICT: CHANGES`, send the list to the developer once,
run the tests again, and move on. No second review.

## 8. Checkpoint

Commit the group (code, tests, `build.md`) with a clear message, tick its
tickets as `in build` in `tickets.md`, and note the group as done in `build.md`.
Then the next group. Do not push yet.

## 9. Testing lead, spec and requirements

- Spawn **tech-designer** again in **as-built mode**: it revises `tech-spec.md`
  to match the final code, resolving every deviation logged in `build.md`.
  Spawn **dev-lead** once to check the revised spec against the code.
- Spawn **testing-lead**: it de-duplicates tests across the whole suite, keeps
  them lean, and updates `docs/test-traceability.md` for the requirements built.
  Run all tests again, then it adds this release's section to
  `docs/test-summary-report.md` (real counts, gaps, manual checks pending the
  owner, verdict). The testing lead also runs `node scripts/make-test-report.js <slug>`,
  which runs every test file and writes the **feature test report**:
  `plans/<slug>/test-report.md` (for agents) and `plans/<slug>/test-report.html`
  (for the owner: verdict, requirements covered, every named check; failing files
  open). It is generated, never hand-edited. Commit both in the same PR. Spawn **dev-lead** to check the report's numbers against the
  run you just did.
- Spawn **requirements-manager in apply mode**: it updates
  `docs/requirements.md` to match what was built. Spawn the developer or
  dev-lead to update `docs/architecture.md` and `docs/ui-design.md` if the build
  changed them.

## 10. Ship

1. Check `tech-spec.md` is marked as built and is complete. Mark every ticket `done` in `tickets.md`, except tickets marked `**Owner action:** yes` (deploying `Code.gs`, running a release, manual checks): leave those open and list them for the owner. Set them in the backlog line as `✅ built (<date>), owner steps still to do: <tickets>`, and record the manual checks as pending in the test summary report. Backlog status to
   `✅ built (<today>)`, with `- **Built:** PR #N`.
2. Commit, push `build/<slug>` once, open a PR (template and attribution as the
   repo and session require), assign the owner, and subscribe to its activity.
3. When CI is green, squash-merge it (standing permission from the owner; always
   squash). If CI fails, fix the root cause; never skip a test.
4. Tell the owner: what was built, where the technical specification is, what to try, the test verdict from `docs/test-summary-report.md`, where to open `plans/<slug>/test-report.html`, and the PR. If `Code.gs` changed,
   remind them it needs **Deploy > Manage deployments > New version**. If the
   change should ship to the installed app, offer `/release-blobby`.

## Questions from subagents

Subagents never talk to the owner. They end a reply with `NEEDS INPUT:` and a
numbered list. Answer from the repo and plan folder if you can, and add the
answer under `## Clarifications` in `plans/<slug>/questions-and-answers.md`
marked `(answered by orchestrator)`. If you cannot answer with confidence, ask
the owner (one question at a time, recommended option first), record it the same way, and
resume the agent. Max 2 rounds per agent per step.

## Resuming

`build.md` records each group's state. If it exists, continue from the first
group not marked done; never redo finished groups. Check the branch has the
commits it lists.

## Technical specification

Architecture is the high-level view. `plans/<slug>/tech-spec.md` describes **this
feature in detail**. It is written twice: first as the **intended design**, before
any tests or code (step 3), so tests and code have a clear target; then revised
to **as built** after the code is done (step 9), so it matches reality. Sections:

```
# <title> — technical specification
Status: design | as built (<date>) · Plan: plans/<slug>/ · Requirements: REQ-…

## Overview        what it does, in a few sentences
## Design          how it works: components touched, data flow, key decisions and why
## Interfaces      new or changed actions, functions, messages, settings, files, with inputs and outputs
## Data            stored data, labels, log columns, config, and any migration
## Behaviour       rules, edge cases, error handling
## Safety          what could go wrong and how it is guarded
## Tests           which tests cover it (the traceability doc has the full table)
## Deploy          anything to redeploy or reconfigure (e.g. new Code.gs version)
## Dependencies    runtimes, libraries and Actions used, with the version and the date each was checked as current and supported
## Limits          known gaps and follow-ups
```

Skip a section that does not apply, and keep it short. For now each spec stays in
its plan folder, which travels with the feature. If feature-by-feature
documentation later moves into the core documents, the specs are the source.

## build.md

```
# <title> — build notes
Plan: plans/<slug>/

## Groups
| Group | Tickets | Why together | State |
|---|---|---|---|
| G1 | T-01, T-02 | <reason> | pending / building / done |

## Dependency check
(npm outdated / audit results, runtime and Action versions, CI warnings, what was found)

## Approaches and considerations
(developer and dev lead add short dated entries: what was chosen, why, risks)
```

## Rules

- Keep every document concise and clear.
- Never delete, skip or weaken a test to pass. Never merge on red CI.
- Subagents get the slug, group and file paths, not your summary of them.
- Build only what the tickets say. A good idea outside them goes to `/idea`.
