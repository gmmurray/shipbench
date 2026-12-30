---
title: 'Spike: run routine work from todo to done without a human gate'
status: backlog
priority: medium
tags:
  - spike
  - agents
  - workflow
  - product
related:
  - copy-a-configurable-handoff-for-a-task-from-the-board-and-cli
  - >-
    spike-make-project-reasoning-and-implementation-reviewable-through-git-history
created: '2026-12-16T16:32:43.122Z'
updated: '2026-12-29T19:57:49.558Z'
---

## Question

What does a board look like when routine work flows from `todo` to `done` with no human step, and the owner reviews only the work that asks for it? What would ShipBench need to change, if anything, so a user can run their board that way?

## Context

Today every finished task waits in `review` until the owner moves it to `done`. That gate is right while work is handed out by hand, but it turns into the bottleneck once work is dispatched without anyone watching. The intended end state is that agents can mark routine, merge-ready work done themselves and flag the reviews that need the owner, so not every task waits for a human.

A field sample from another project shows how this goes wrong today. An agent reviewer kept a card in `review` while requesting changes, so the board showed it as waiting on the reviewer when it was waiting on the implementer. The same review also added a cross-cutting refactor to the task with no human step. The fix for the first problem is now in this board's [Finishing Work](../AGENTS.md#finishing-work) rule. The second is the risk that grows most once nobody is in the loop.

The architectural boundaries settle one thing ahead of time. ShipBench has no orchestration layer, so whatever dispatches work, watches the board, or runs reviews lives outside it and acts as a client. This spike is about what that client needs from the convention, not about building the client.

## Possible lines of inquiry

- **Who moves to `done`, and on what grounds.** What separates routine work from work that needs the owner: priority, tags, the size of the diff, the reviewer's own judgment? Is that a project's config, its AGENTS.md, or a handoff template? How does it change this board's rule that only the owner marks `done`?
- **Escalation.** On this board, `flag` already means "needs the owner". Is that enough for "this review needs you", or does an escalated review need more than a one-line reason?
- **Whose turn it is.** A runner can't tell "someone is working on this" from "this was sent back and is waiting" when both sit in `in-progress`. Is a configured column (for example `changes-requested`) enough, or `assignee`, or neither?
- **Limits.** A cap on review rounds before a card is flagged. Scope a reviewer adds: when it may go in without the owner, and when it must be flagged or split into its own task.
- **Concurrency.** Two agents claiming the same task, and status writes against branches that haven't merged. The [worktree rules](../AGENTS.md#working-from-a-git-worktree) and the race the [handoff task](copy-a-configurable-handoff-for-a-task-from-the-board-and-cli.md) leaves to users both get exercised constantly instead of occasionally.
- **Git and CI, from the user's side.** Branches, pull requests, merges, and CI results are outside ShipBench's scope, but an unattended board depends on them. Is "merged with green CI" what `done` means for routine work? Where does a failed pipeline after a merge show up: a flag, a reopened task, a new task? What does a user's setup look like when the board and the pipeline have to agree, and does any of it suggest a convention change, or only documentation?

## Expected outcome

A short write-up of the workflow as a user would run it, what already supports it (columns, `flag`, Updates, handoff templates), and the gaps. Each gap is labelled as a convention change, documentation, or a choice for the user's own setup. "Nothing to build in ShipBench" is a valid conclusion.

This spike doesn't commit ShipBench to an orchestration layer, a hosted runner, or any change to the review gate.

## Task Updates

### 2026-12-16T16:52:23.881Z
The field project's tech lead agent found a gap in sending work back from review. A card returned to `in-progress` is invisible to a fresh agent, because `--available` only reads the default column. Telling agents to check `in-progress` for rework doesn't fix it, because that column also holds work other agents have claimed and are doing now, so a fresh agent can't tell rework from live work. Returned work goes to the default column instead. It is new work for whoever comes next, and this board's Finishing Work rule now says so.

Two things for this spike:

- `--available` ranks by priority, then oldest creation time, not by board order, so `--top` doesn't put rework ahead of new work. A process tag such as `changes-requested` can: a handoff template queries `--available --tag changes-requested` first, then plain `--available`. Nothing clears the tag, so whoever resubmits has to remove it. The owner's workplace does the same thing with a "QA Failed" tag beside "In QA", both in one in-progress column.
- Decide whether that stays a documented habit for templates, or whether returned work is common enough in unattended runs to need something in the convention.

### 2026-12-23T18:06:44.007Z
From a discussion about running several tasks at once: `done` has to mean merged when work happens on branches. If a reviewer marks a task `done` before its branch merges, `--available` treats it as a satisfied dependency and offers tasks whose code isn't on `main` yet. This doesn't show up when working one task at a time, because the commit follows straight away.

So a reviewer who passes a task can't always finish it. In the loop being tried in [the parallel work spike](spike-use-the-main-checkout-as-the-only-board-for-parallel-local-work.md), a passing review stays in `review` and is assigned to whoever merges. An unattended version would need the merge itself to be what moves the task to `done`.

### 2026-12-27T19:09:53.719Z
Findings are in [the write-up](../../docs/audits/routine-work-without-a-human-gate-spike.md). A board can run this way today with no ShipBench feature. The owner tags a task `routine` when promoting it, and whoever finishes it may close it only if a short list of conditions holds. They can escalate a task, never exempt one.

- With a strict meaning of routine, 4 of 25 past tasks would have qualified. Reviewing once per release could free more, which is a question for the Git history spike.
- Gaps: a recipe to write after a trial, and possibly a filter that leaves flagged tasks out of `--available`. Everything else is the user's own setup.
- The review gate in this board's AGENTS.md is unchanged. Whether to trial the rule here is the owner's decision.

This was done from a branch with no access to the canonical checkout, so the task's status was not moved.

### 2026-12-29T19:16:19.047Z
The owner chose to trial the rule on this board. It is now in [Routine Tasks](../AGENTS.md#routine-tasks), with a matching exception in the worktree rules and the root AGENTS.md. This replaces the statement above that the gate is unchanged. The rule covers closing a task and leaves merge permission as it was. The docs recipe waits for what the trial shows.

### 2026-12-29T19:57:49.558Z
The owner agreed to close two gaps in the trial rule, which replaces the earlier note that merge permission stays as it was:

- **Merging.** Whoever did a `routine` task, agents included, may merge it once its checks pass. Otherwise the owner was still a required step.
- **Escalating from a branch.** The board can't show a flag until the branch merges, so the pull request title starts with `Needs review:` and the final message says why.

Required checks on `main` are the owner's setting to change. The write-up says which check fits and what would break without an admin bypass. The root AGENTS.md also gained a rule, from a separate review: every feature has to work for a person, not only for agents.
