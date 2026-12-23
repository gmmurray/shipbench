---
title: Document a recipe for parallel local work with the board in the main checkout
status: backlog
priority: medium
tags:
  - docs
  - site
  - workflows
depends_on:
  - spike-use-the-main-checkout-as-the-only-board-for-parallel-local-work
  - hand-a-task-over-in-one-task-move-with-an-assignee-and-an-update
related:
  - document-shipbench-s-building-blocks-and-what-to-do-when-a-review-fails
created: '2026-12-23T18:06:35.396Z'
updated: '2026-12-23T18:06:35.396Z'
---

## Goal

Someone who works one task at a time can move to two or three at once by following one page, and still approve and commit every task themselves.

## Scope

Write this from what the trial found, not from the plan that preceded it.

- **The rule:** worktrees hold code, and the main checkout holds the board.
- **The loop:** start, build, review, merge, including the three review outcomes (passes, needs changes, needs a decision) and why `done` has to mean merged.
- **Assignee as whose turn it is.** This is the recipe's convention. ShipBench still treats `assignee` as a label. Include how to name assignees.
- **Handoff notes as Task Updates:** what the diff can't show, such as decisions, differences from the description, what wasn't tested, and where to look hardest. The note is written before or with the handover.
- **Worktree setup,** including how to keep an agent from writing to the worktree's copy of the board.
- **When not to use it:** pull requests, and agents in separate clones. [Concurrent Agents with Worktrees](../../apps/site/src/content/docs/concurrent-agents.md) covers those with its current rules. Decide whether this is a new page or a second mode on that one, and make sure a reader can't paste both sets of rules into one AGENTS.md.
- A pasteable AGENTS.md block.

The failed-review steps come from the building blocks task. Link to them instead of writing a second version.

## Acceptance

- A reader can follow the page from starting two tasks to committing both without inventing a step.
- An integration test runs the documented commands against real temporary repositories, as [cli.worktree.integration.test.ts](../../apps/cli/src/cli.worktree.integration.test.ts) does for the current workflow.
- The page says which existing rules it replaces and when to keep them.
- Copy follows the naming rules in the root AGENTS.md. The site's tests and build pass.
