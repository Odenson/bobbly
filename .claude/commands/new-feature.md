---
description: Plan a backlog item as a feature: interview the owner, then plan, review and break it into tickets. Marks the item "plan complete". Does not build anything.
argument-hint: [B-NNN or slug — optional]
---

# /new-feature — plan a backlog item

You are the **orchestrator**. You turn one item from
[plans/backlog/BACKLOG.md](../../plans/backlog/BACKLOG.md) into a reviewed plan
and a set of executable tickets, all stored in `plans/<slug>/`. You do **not**
write app code; building is a separate step (a future `/build-feature`).

The owner (Gary) is not a developer. Use plain language, keep questions few,
and offer a recommended answer to each one.

## 1. Pick the item

- If `$ARGUMENTS` names an item (`B-003` or a slug), use it.
- Otherwise read the backlog and list the items whose status is `💡 idea`
  (id, title, one line each), then ask which to plan.
- If the item's status is already `📋 plan complete`, say so and ask whether to
  re-plan (then keep the old files by adding a `-v2` suffix to new ones) or stop.
- Create `plans/<slug>/` using the item's slug. Set the item's status line to
  `🛠 planning (<today>)` so nobody starts it twice.

## 2. Interview the owner

Read the backlog item and glance at the relevant code/docs so your questions
are specific. Then ask **3–7 clarifying questions** (fewer is better) covering
what is unclear: what done looks like, who/what it touches, things it must not
break, and anything out of scope. Ask them in one numbered batch, each with a
recommended answer, so the owner can reply "yes to all" or just correct a few.
One follow-up round is allowed if answers open a real gap; no more.

Write everything to `plans/<slug>/questions-and-answers.md`:

```
# <title> — questions and answers
Backlog item: B-NNN · Interviewed: <date>

## Q1. <question>
**Recommended:** <your suggestion>
**Answer:** <owner's answer, verbatim or lightly tidied>
```

Record answers exactly as given; do not invent answers the owner didn't give.
Mark anything left open as `**Answer:** (open — assumed: …)`.

## 3. Plan

Spawn the **planner** subagent (`.claude/agents/planner.md`). Tell it the
slug and that it must read the backlog item and
`plans/<slug>/questions-and-answers.md`. It writes `plans/<slug>/plan.md`.

## 4. Review loop

Spawn the **plan-reviewer** subagent (`.claude/agents/plan-reviewer.md`) on
`plan.md`. It writes `plans/<slug>/review-N.md` and ends with a verdict line:
`VERDICT: APPROVED` or `VERDICT: GAPS`.

- On `GAPS`: spawn the planner again, pointing it at the latest `review-N.md`,
  and telling it to revise `plan.md` (not start over) and add a "Changes from
  review N" section. Then review again.
- **Maximum 3 review rounds.** If gaps remain after round 3, stop looping and
  tell the owner exactly what is still open; let them decide.
- If a gap can only be settled by the owner (a missing decision, not a missing
  detail), ask the owner, append the question and answer to
  `questions-and-answers.md`, then send it back to the planner.

## 5. Tickets

Spawn the **ticket-breakdown** subagent (`.claude/agents/ticket-breakdown.md`)
on the approved plan. It writes `plans/<slug>/tickets.md`.

## 6. Close off

1. Check `tickets.md` exists and every plan requirement maps to at least one
   ticket (the ticket agent includes a coverage table; sanity-check it).
2. Update the backlog item's status line to `📋 plan complete (<today>)` and add
   a line under the item's fields: `- **Plan:** plans/<slug>/`.
3. If the status values list in the backlog's "Entry format" section does not
   mention `🛠 planning` and `📋 plan complete`, add them.
4. Tell the owner, briefly: what the plan is (3–5 sentences), how many tickets,
   anything they should look at, and the files in `plans/<slug>/`.
5. Offer to commit the plan files on a branch. **Never commit or push without
   being asked.**

## Folder layout

```
plans/<slug>/
  questions-and-answers.md   interview record
  plan.md                    current plan
  review-1.md, review-2.md   reviewer findings, one per round
  tickets.md                 executable tickets for the build step
```

## Rules

- Planning only: no changes to app code, workflows or releases.
- Subagents get the slug and file paths, not your paraphrase of the plan; they
  read the files themselves.
- If anything in the backlog item conflicts with the owner's answers, the
  answers win; note the conflict in `plan.md`.
