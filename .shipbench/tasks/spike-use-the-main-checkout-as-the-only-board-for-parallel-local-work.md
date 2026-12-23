---
title: 'Spike: use the main checkout as the only board for parallel local work'
status: backlog
priority: high
tags:
  - spike
  - workflow
  - agents
  - git
related:
  - spike-run-routine-work-from-todo-to-done-without-a-human-gate
  - document-shipbench-s-building-blocks-and-what-to-do-when-a-review-fails
created: '2026-12-23T18:06:35.396Z'
updated: '2026-12-23T18:06:35.396Z'
---

## Question

Can the owner run two or three tasks at once, with a separate reviewer, and keep the control and the one-commit-per-task history they have when working one task at a time?

## The idea

**Worktrees hold code, and the main checkout holds the board.** Agents never write to `.shipbench/` in a worktree. Status, assignee, flags, Task Updates, descriptions, and new tasks all go to the main checkout with `-C`.

The current [worktree rules](../AGENTS.md#working-from-a-git-worktree) make the main checkout authoritative for status only, and let the branch write Updates and the description. Both sides then write the same task file, which is why a status move has to wait for the merge, and why a review of an unmerged branch can't show on the board. If the branch never writes the file, neither limit applies.

## The loop to try

1. The owner starts two or three independent tasks, moves each to `in-progress`, and creates a worktree for each.
2. An implementer commits code to `task/<slug>`, adds a handoff note as a Task Update, moves the task to `review`, and assigns the reviewer.
3. The reviewer reads the branch and the task from the main checkout, then does one of three things:
   - **Passes:** leaves it in `review` and assigns the owner.
   - **Needs changes:** says what to change in an Update, moves it to `todo`, and clears the assignee. The next agent continues in the same worktree.
   - **Needs a decision:** flags it.
4. The owner squash-merges, moves the task to `done`, and commits the code and the task file together.

`done` has to mean merged. If a reviewer marks a task `done` before the merge, `--available` offers dependent tasks whose code isn't on `main` yet.

## Already checked

Tested in throwaway repositories with the published 0.12.0 CLI:

- Two tasks in flight. Status, assignee, Updates, and a flag showed on the main board before either merge, and both squash merges were clean with the board changes uncommitted. Each task landed as one commit holding its code and its task file.
- Leaving out `-C` in a worktree succeeds, and changes the worktree's copy of the board without a warning.
- Removing the board from the worktree makes that mistake fail instead, and the merge leaves the main board intact:

  ```bash
  git worktree add -b task/<slug> <path> main
  git -C <path> sparse-checkout set --no-cone '/*' '!/.shipbench/'
  ```

  Two catches: the error suggests running `shipbench init`, which would create a second board, and `.shipbench/AGENTS.md` is hidden too, so agents have to read it from the main checkout.

Not tested: real agents following the rule, or several writing at the same time. `layout.json` is last-write-wins, so two moves at once can lose a placement.

## What to log during the trial

- How often an agent forgets `-C`, with and without the sparse checkout.
- Whether agent permissions or sandboxing block writes to the main checkout.
- Two agents picking the same task.
- `layout.json` changes that were lost, or that landed in the wrong task's commit.
- Uncommitted Updates that were lost.
- Whether a returned task gets picked up in its existing worktree.
- Whether the owner's list (flagged tasks, plus reviews assigned to them) is enough to know what to do next.

## Known costs

- The branch doesn't carry its own Updates, so a pull request shows code without them.
- It works on one machine. An agent in its own clone can't reach the main checkout.
- Board changes stay uncommitted until the task merges.

The current rules stay the right ones for pull requests and for agents in separate clones.

## Expected outcome

A decision on whether to document this loop, and which of the follow-up tasks that depend on this one are worth building. The trial runs in another repository of the owner's, and "keep working one task at a time" is a valid conclusion. This doesn't commit ShipBench to launching or managing agents.
