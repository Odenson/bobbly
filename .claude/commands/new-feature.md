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

Read the backlog item and **every document in `docs/`** (the core documents:
architecture, UI design, requirements, test traceability, and any others), plus
the relevant code, so your questions are specific and fit the designs. Then ask
**3–7 clarifying questions** (fewer is better) covering what is unclear: what done
looks like, who/what it touches, things it must not break, and anything out of scope.

**Ask one question at a time, in an interactive prompt, never as a batch in a
message.** Use the interactive question tool you have (in Claude Code,
`AskUserQuestion`; in a project thread, a decision card via `request_decision`).
Each prompt has:

- the question in one plain sentence, with a line on why it matters;
- 2–4 options, the **recommended one first and marked "(Recommended)"**, each with
  a short consequence;
- a way to **enter their own answer** (the tool's "Other" option, or a typed reply
  if the tool has none);
- **multiple selection** when the answers are not mutually exclusive.

Wait for each answer before asking the next, and let it shape the next question
(drop questions it makes pointless). If no interactive tool exists, ask one
question per message, with the options listed and the recommendation first, and
wait. One follow-up question is allowed if an answer opens a real gap; no more.

Write everything to `plans/<slug>/questions-and-answers.md`:

```
# <title> — questions and answers
Backlog item: B-NNN · Interviewed: <date>

## Q1. <question>
**Recommended:** <your suggestion>
**Answer:** <owner's answer, verbatim or lightly tidied>
```

Record each answer as soon as it is given, exactly as given (the chosen option's
wording, or their own words); do not invent answers the owner didn't give.
Mark anything left open as `**Answer:** (open — assumed: …)`.

## Questions from the subagents (applies to steps 3–6)

Every subagent may stop and ask for input instead of guessing. When a subagent
needs clarity it ends its reply with a block starting `NEEDS INPUT:` and a
numbered list of questions (it must still save any work done so far). Subagents
never talk to the owner; only you do.

When a reply contains `NEEDS INPUT:`:

1. **Try to answer it yourself** from the backlog item, `questions-and-answers.md`,
   the code, docs and plans already in the repo. If you can, resume that same
   subagent with the answers (spawn it again with the questions and your answers
   quoted), and append them to `questions-and-answers.md` under
   `## Clarifications` marked `(answered by orchestrator, from <source>)`.
2. **If you cannot answer with confidence, ask the owner**, one question at a
   time in the same interactive way as the interview (recommended option first,
   own answer allowed), and say which agent asked and why it matters. Append the owner's answers to `questions-and-answers.md`
   under `## Clarifications` marked `(answered by owner)`, then resume the agent.
3. Don't pass the owner's raw words as new requirements unrecorded: everything
   that changes a plan goes in the Q&A file first.
4. If the same agent asks again after being answered, treat it as a signal the
   plan is unclear; summarise for the owner rather than looping. Maximum 2
   clarification rounds per agent per step.

## 3. Plan

Spawn the **planner** subagent (`.claude/agents/planner.md`). Tell it the
slug and that it must read the backlog item and
`plans/<slug>/questions-and-answers.md`. It writes `plans/<slug>/plan.md`.

## 4. Requirement changes

Spawn the **requirements-manager** subagent
(`.claude/agents/requirements-manager.md`). It compares the plan with
`docs/requirements.md` and writes `plans/<slug>/requirements-changes.md`: each
requirement to add, change or delete. It does not edit the core file; the build
step applies the changes with the code.

If any core document (`docs/architecture.md`, `docs/ui-design.md`,
`docs/requirements.md`, `docs/test-traceability.md`) is missing, tell the owner once, carry on, and note it
in `plan.md`. Creating them from the current code is a good first piece of work.

## 5. Review loop

Spawn the **plan-reviewer** subagent (`.claude/agents/plan-reviewer.md`) on
`plan.md` and `requirements-changes.md`. It writes `plans/<slug>/review-N.md` and ends with a verdict line:
`VERDICT: APPROVED` or `VERDICT: GAPS`.

- The reviewer reviews **in line with the designs** (architecture, UI design,
  requirements) and looks only for **high-level issues**: a missing or contradicted
  requirement, a wrong approach, or a serious risk. Never petty ones (wording,
  style, formatting, minor detail).
- Aim for **one review**. On `GAPS`: spawn the planner again, pointing it at
  `review-1.md`, telling it to revise `plan.md` (not start over) and add a short
  "Changes from review 1" section. If the gaps touch requirements, run the
  requirements manager again too. A second review is allowed only to check
  those fixes.
- **Maximum 2 reviews, ever.** If gaps remain after review 2, stop and tell the
  owner exactly what is still open; let them decide.
- If a gap can only be settled by the owner (a missing decision, not a missing
  detail), handle it as a clarification (see above): ask the owner, record the
  answer in `questions-and-answers.md`, then send it back to the planner.

## 6. Tickets

Spawn the **ticket-breakdown** subagent (`.claude/agents/ticket-breakdown.md`)
on the approved plan and requirement changes. It writes `plans/<slug>/tickets.md`,
including a ticket to apply each core document change.

## 7. Close off

1. Check `tickets.md` exists and every plan requirement maps to at least one
   ticket (the ticket agent includes a coverage table; sanity-check it).
2. Update the backlog item's status line to `📋 plan complete (<today>)` and add
   a line under the item's fields: `- **Plan:** plans/<slug>/`.
3. If the status values list in the backlog's "Entry format" section does not
   mention `🛠 planning` and `📋 plan complete`, add them.
4. Tell the owner, briefly: what the plan is (3–5 sentences), how many tickets,
   anything they should look at, and the files in `plans/<slug>/`.
5. Make the final commit (see "Committing" below), then **push the branch**
   (`git push -u origin plan/<slug>`; use the branch the session requires if it
   fixes one). This is the only push, and only now that the whole orchestration is
   complete.
6. **Land the plan on `main`.** Open a PR for the plan (template and attribution as
   the repo and session require), assign the owner, and subscribe to its activity.
   When CI is green, squash-merge it (standing permission from the owner; always
   squash). If CI fails, fix the root cause. `/build-feature` branches from `main`,
   so the plan must be merged before it can start. Tell the owner the PR and that
   it is merged.

## Committing

Commit plan files **as they are created**, and again whenever a later step
updates them. Don't wait until the end. Commit only the files you just wrote,
one commit each time, with a clear message:

- after the interview: `questions-and-answers.md`, plus the backlog status change
- after each planner run: `plan.md` (first draft, then each revision)
- after the requirements manager: `requirements-changes.md`
- after each review: `review-N.md`
- after tickets: `tickets.md`
- after any clarification: the updated `questions-and-answers.md`
- at close off: the backlog change

Before the first commit, if you are on `main`, create and switch to a branch
`plan/<slug>`. **Commit after each file, but do not push until close off (step 7).**

## Folder layout

```
plans/<slug>/
  questions-and-answers.md   interview record
  plan.md                    current plan
  requirements-changes.md    requirements to add, change or delete
  review-1.md, review-2.md   reviewer findings (2 at most)
  tickets.md                 executable tickets for the build step
```

## Rules

- **Keep every document concise and clear.** Short sentences, plain words, no
  filler, no repeating what another file already says. Every plan, review and
  ticket file should be easy to skim in a couple of minutes.
- Planning only: no changes to app code, workflows or releases. The only git
  actions are committing plan files and backlog changes as they are written,
  one push at the end, and the plan PR with its squash-merge, as described above.
- Subagents get the slug and file paths, not your paraphrase of the plan; they
  read the files themselves.
- If anything in the backlog item conflicts with the owner's answers, the
  answers win; note the conflict in `plan.md`.
