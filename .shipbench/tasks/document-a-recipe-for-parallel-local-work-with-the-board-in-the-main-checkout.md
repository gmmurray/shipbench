---
title: 'Document a recipe for parallel work, locally and in the cloud'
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
updated: '2026-12-30T16:32:04.698Z'
---

## Goal

Someone who works one task at a time can move to two or three at once by following one page, hand some of them to a cloud agent, and still approve and commit every task themselves.

## Scope

Write this from what the trial found, not from the plan that preceded it.

- **The rules both modes share:** one checkout writes a task's file while it's in flight, and `done` means merged.
- **Which mode to use.** Local if the agent can reach the main checkout, cloud if it can't. A task stays in one mode until it merges.
- **The local mode:** worktrees hold code, and the main checkout holds the board.
- **The cloud mode:** the task's branch holds its code and its card. A draft pull request opens before the work starts, is marked ready for review, and carries the move to `done`. Include why `layout.json` stays out of the branch, and how to say in the pull request that a decision is needed.
- **The loop for each mode:** start, build, review, merge, including the three review outcomes (passes, needs changes, needs a decision) and why `done` has to mean merged.
- **Assignee as whose turn it is.** This is the recipe's convention. ShipBench still treats `assignee` as a label. Include how to name assignees.
- **Handoff notes as Task Updates:** what the diff can't show in either mode, such as decisions, differences from the description, what wasn't tested, and where to look hardest. The note is written before or with the handover.
- **Worktree setup,** including how to keep an agent from writing to the worktree's copy of the board.
- **What cloud work looks like from the board:** the card stays in its old column until the merge, and `--available` still offers it, so check open pull requests before starting a task.
- **How this fits with [Concurrent Agents with Worktrees](../../apps/site/src/content/docs/concurrent-agents.md),** whose current rules have the branch write Updates and the main checkout write the status. Decide whether this replaces that page, adds modes to it, or stands alone, and make sure a reader can't paste two conflicting sets of rules into one AGENTS.md.
- A pasteable AGENTS.md block that covers both modes, so an agent can tell which one it is in.

The failed-review steps come from the building blocks task. Link to them instead of writing a second version.

## Acceptance

- A reader can follow the page from starting two tasks to merging both, one local and one in the cloud, without inventing a step.
- An integration test runs the documented commands against real temporary repositories, as [cli.worktree.integration.test.ts](../../apps/cli/src/cli.worktree.integration.test.ts) does for the current workflow. It covers a cloud branch merging while the main checkout has uncommitted board changes. Steps that happen on the Git host, such as opening a draft pull request, are outside the test.
- The page says which existing rules it replaces and when to keep them.
- Copy follows the naming rules in the root AGENTS.md. The site's tests and build pass.
