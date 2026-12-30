---
title: 'Spike: run local and cloud tasks in parallel with one writer per task'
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
updated: '2026-12-30T16:32:13.873Z'
---

## Question

Can the owner run two or three tasks at once, with a separate reviewer, and keep the control and the one-commit-per-task history they have when working one task at a time? And can some of those tasks go to a cloud agent, which works in its own clone and can't reach the main checkout?

## The idea

Two rules cover both kinds of work:

- **One writer per task.** While a task is in flight, only one checkout writes its file.
- **`done` means merged.** `main` never shows a task as `done` before its code is there.

What differs is who the writer is. For local work it's the main checkout, because every worktree can reach it. For cloud work it's the task's own branch. The owner picks one when starting the task, and it stays that way until the merge.

### Local: the main checkout writes

**Worktrees hold code, and the main checkout holds the board.** Agents never write to `.shipbench/` in a worktree. Status, assignee, flags, Task Updates, descriptions, and new tasks all go to the main checkout with `-C`.

The current [worktree rules](../AGENTS.md#working-from-a-git-worktree) make the main checkout authoritative for status only, and let the branch write Updates and the description. Both sides then write the same task file, which is why a status move has to wait for the merge, and why a review of an unmerged branch can't show on the board. If the branch never writes the file, neither limit applies.

### Cloud: the branch writes

A cloud agent can't reach the main checkout, so its branch holds the code, the status, and the Updates for its own task, and nothing else in `.shipbench/`. The owner leaves that task's card alone until the merge and gives feedback in the pull request. An open pull request takes the place of the In Progress and Review columns.

## The loop to try

### Local

1. The owner starts two or three independent tasks, moves each to `in-progress`, and creates a worktree for each.
2. An implementer commits code to `task/<slug>`, adds a handoff note as a Task Update, moves the task to `review`, and assigns the reviewer.
3. The reviewer reads the branch and the task from the main checkout, then does one of three things:
   - **Passes:** leaves it in `review` and assigns the owner.
   - **Needs changes:** says what to change in an Update, moves it to `todo`, and clears the assignee. The next agent continues in the same worktree.
   - **Needs a decision:** flags it.
4. The owner squash-merges, moves the task to `done`, and commits the code and the task file together.

### Cloud

1. The owner hands the agent a named task. The agent checks that no open pull request already covers it.
2. The agent moves the task to `in-progress` on its branch, pushes, and opens a **draft** pull request. The draft is the sign that the task is taken, so it comes before the work.
3. It commits the code, adds the handoff note as a Task Update, moves the task to `done` in the branch's last commit, and marks the pull request ready for review.
4. The review happens in the pull request:
   - **Passes:** the owner squash-merges, and the code and `done` reach `main` together.
   - **Needs changes:** the agent fixes them on the same branch. The card doesn't move.
   - **Needs a decision:** the agent says so at the start of the pull request's title, because a flag on a branch doesn't show on the board until it merges.

`layout.json` stays out of the branch's commits: `task move` rewrites it, so the agent restores it before committing.

No commit on `main` only moves a card. A claim commit there would show the task as taken on every board, but the owner is hesitant about having those commits, so the trial uses the draft pull request instead.

### Why `done` has to mean merged

If a reviewer marks a task `done` before the merge, `--available` offers dependent tasks whose code isn't on `main` yet.

## Already checked

**Local**, in throwaway repositories with the published 0.12.0 CLI:

- Two tasks in flight. Status, assignee, Updates, and a flag showed on the main board before either merge, and both squash merges were clean with the board changes uncommitted. Each task landed as one commit holding its code and its task file.
- Leaving out `-C` in a worktree succeeds, and changes the worktree's copy of the board without a warning.
- Removing the board from the worktree makes that mistake fail instead, and the merge leaves the main board intact:

  ```bash
  git worktree add -b task/<slug> <path> main
  git -C <path> sparse-checkout set --no-cone '/*' '!/.shipbench/'
  ```

  Two catches: the error suggests running `shipbench init`, which would create a second board, and `.shipbench/AGENTS.md` is hidden too, so agents have to read it from the main checkout.

Not tested: real agents following the rule, or several writing at the same time. `layout.json` is last-write-wins, so two moves at once can lose a placement.

**Cloud and local together**, in throwaway repositories with two clones and the CLI built from this repository on 2026-12-30:

- The owner's board had uncommitted changes for a local task while a cloud branch took another task to `done`. With `layout.json` left out of the branch, pulling the squash merge worked, the local changes survived, and the task that depended on the cloud task became available.
- With `layout.json` in the branch, Git refused the same pull, because the owner's copy had uncommitted changes.
- Until the merge, `--available` on `main` still offered the task the cloud branch was working on.

Not tested: a real cloud agent following the loop, or draft pull requests.

## What to log during the trial

Run at least one cloud task while local tasks are in flight.

- How often an agent forgets `-C`, with and without the sparse checkout.
- Whether agent permissions or sandboxing block writes to the main checkout.
- Two agents picking the same task.
- `layout.json` changes that were lost, or that landed in the wrong task's commit.
- Uncommitted Updates that were lost.
- Whether a returned task gets picked up in its existing worktree.
- Whether a cloud agent opens its draft pull request before it starts work, and keeps `layout.json` out of its commits.
- Whether the owner or a local agent changes a cloud task's file before it merges.
- Whether checking the board and the open pull requests separately is a nuisance.
- Whether the owner's list (flagged tasks, plus reviews assigned to them) is enough to know what to do next.

## Known costs

**Local**

- The branch doesn't carry its own Updates, so a pull request shows code without them.
- It works on one machine.
- Board changes stay uncommitted until the task merges.

**Cloud**

- The board shows the card in its old column until the merge. The owner has to look at pull requests to see what is in progress or waiting for them.
- `--available` keeps offering the task, so an agent choosing its own work can pick one that is already taken. Handing out tasks by name and checking open pull requests makes that unlikely, not impossible. [A separate spike](spike-show-work-in-progress-on-other-branches-without-extra-commits-to-main.md) asks whether ShipBench can show this itself.

This board's own [worktree rules](../AGENTS.md#working-from-a-git-worktree) don't allow either loop: they let a branch write Updates, and they keep it from changing a status unless the task is `routine`. Changing them is a separate decision for the owner. The trial's rules go in the repository where it runs.

## Expected outcome

A decision on whether to document one loop, both, or neither, and which of the follow-up tasks that depend on this one are worth building. The trial runs in another repository of the owner's, and "keep working one task at a time" is a valid conclusion. This doesn't commit ShipBench to launching or managing agents.

## Task Updates

### 2026-12-30T16:32:13.873Z
Added a cloud mode, because the owner also hands tasks to cloud agents, which can't reach the main checkout. Before this, the spike covered local work only and left pull requests to the current worktree rules. A draft pull request marks a cloud task as taken. A claim commit on `main` was considered first and dropped, because the owner is hesitant about commits that only move a card.
