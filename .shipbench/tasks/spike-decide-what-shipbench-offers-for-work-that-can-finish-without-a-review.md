---
title: 'Spike: decide what ShipBench offers for work that can finish without a review'
status: backlog
priority: medium
tags:
  - spike
  - product
  - workflow
related:
  - spike-run-routine-work-from-todo-to-done-without-a-human-gate
created: '2026-12-30T17:08:26.843Z'
updated: '2026-12-30T17:08:26.843Z'
---

## Question

What should ShipBench offer someone who wants some of their work to finish without reviewing it, and to be sure they see the rest?

"Nothing new" is a valid answer, if it holds for users in general and not only for this board.

## Context

A project can add a `review` column so that finished work waits for its owner. Not all work needs that. A user might want small, low-risk tasks to go straight to `done`, while anything uncertain waits. Today they can arrange this with tags, flags, and columns, and nothing in ShipBench knows about the arrangement.

**Earlier attempt:** `spike-run-routine-work-from-todo-to-done-without-a-human-gate` (archived) and [its write-up](../../docs/audits/routine-work-without-a-human-gate-spike.md). It answered how to run this repository's board and ended in rules for agents here. Reuse its test results, not its conclusions.

## What was tested, and still holds

- A task in `review` doesn't satisfy `depends_on`. Its dependents stay blocked until it reaches `done`.
- Two `task move` calls claiming the same task in one checkout both succeed, and neither is told.
- `--available` still returns flagged tasks, and a flag stays on a task that moves to `done`.
- If a task is marked `done` on `main` before its branch merges, `--available` offers dependent tasks whose code isn't there yet.

## What isn't known

- Whether users other than this project's owner want this.
- What "doesn't need a review" means in a project without pull requests, CI, or code.

## Lines of inquiry

- What does the user want to see: what is waiting for them, what finished without them, or both? Can the Board and the CLI show that today?
- Should a project be able to say who moves work to `done`, or is that a rule ShipBench can't usefully hold?
- Which parts fail silently today, and would a feature fix them where a written rule can't?

## Not doing

- Rules for this repository's board.
- Running or dispatching agents.

## Expected outcome

An answer in the terms of [What counts as a feature](../../AGENTS.md#what-counts-as-a-feature): what users would get, where it belongs, and why. Test it against at least one project unlike this one.
