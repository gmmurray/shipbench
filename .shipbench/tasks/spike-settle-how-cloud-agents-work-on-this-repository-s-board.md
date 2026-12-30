---
title: 'Spike: settle how cloud agents work on this repository''s board'
status: done
priority: high
tags:
  - spike
  - workflow
  - agents
  - git
related:
  - spike-re-explore-orchestration-as-a-shipbench-feature
created: '2026-12-30T19:20:11.974Z'
updated: '2026-12-30T21:09:17.732Z'
---

**Who it's for:** this project only. The answer is a set of rules for this repository, not a ShipBench feature or a published workflow.

## Question

What steps should a cloud agent follow here, from being handed a task to its pull request merging, so that the board on `main` ends up right without the owner fixing cards by hand?

The owner wants this in use soon. The spike ends with a pull request that changes the rules, and merging it is the approval.

## Context

A cloud agent works in its own clone, on a branch. It can't reach the owner's main checkout. This board's [worktree rules](../AGENTS.md#working-from-a-git-worktree) say every status change goes through that checkout, so a cloud agent can't follow them. What happened instead:

- Pull requests 19 and 20 finished work and left their cards where they were.
- Pull request 21 then moved cards to `done` from a branch, which the rules don't allow. Pull request 18 did the same, at the owner's request.

In practice the owner reviews and merges pull requests, and that is already the review step for cloud work.

## What is known

Tested in throwaway repositories, for [pull request 22](https://github.com/gmmurray/shipbench/pull/22) and [the routine work write-up](../../docs/audits/routine-work-without-a-human-gate-spike.md):

- A branch that changes its own card and leaves out `layout.json` merges cleanly, even while the owner has uncommitted board changes for other tasks.
- With `layout.json` in the branch, Git refused the owner's pull because their copy had changed too. Two branches that both include it conflict with each other.
- If `main` and the branch both change a task's file, the merge conflicts.
- Until the merge, `main` shows the card in its old column, and `--available` still offers the task.
- If a card says `done` on `main` before its code is there, tasks that depend on it look ready too early.

## Starting proposal

This is a candidate to check and trim, not a decision:

1. The owner names the task. The agent checks that no open pull request already covers it.
2. The agent works on a branch. Until it merges, only that branch changes the task's file.
3. It opens a pull request, as a draft while work is in progress, so the task is visibly taken.
4. It records decisions and what it checked in a Task Update, and moves its own card to `done` in the branch. `layout.json` stays out of the commit.
5. The pull request is the review. Fixes go on the same branch. If the agent needs a decision, it says so at the top of the pull request.
6. The owner merges, which puts the work and `done` on `main` together.

## Lines of inquiry

- **`done` or `review`?** Moving to `done` on the branch is an exception to "never to `done`". Is a merged pull request the owner's approval, or should cloud work still pass through `review`?
- **New tasks.** Cloud agents also create tasks, as spikes and follow-ups do. Can they add files freely, and what about cards other than their own?
- **How an agent knows which rules apply.** It has to tell a cloud clone from a local worktree without guessing.
- **The CLI in a fresh clone.** The root `AGENTS.md` says to use the locally built CLI, and a new clone has no build. What should an agent run, and does it need a setup step?
- **Several pull requests at once.** Is merge order in the description enough?
- **Do the local worktree rules still earn their place?** Ask the owner whether they use worktrees here. If not, replace those rules instead of adding a second set.

## Keep it small

- The result should be shorter than the worktree section it sits beside or replaces.
- The rules go in [.shipbench/AGENTS.md](../AGENTS.md) or the root [AGENTS.md](../../AGENTS.md), in one place, with any conflicting rule changed in the same pull request.
- Changing anything in `packages/`, `apps/`, or what `shipbench init` writes is out of scope.

## Expected outcome

- A pull request with the rules, following them itself.
- A Task Update with the choices made, the options turned down, and anything ShipBench made harder than it should be. That last part is evidence for [the orchestration spike](spike-re-explore-orchestration-as-a-shipbench-feature.md), which should be judged against how this repository really works, as one user among others.

## Task Updates

### 2026-12-30T21:09:17.653Z
Settled. The rules are in `.shipbench/AGENTS.md`, under Finishing Work and Working Through a Pull Request. Merging the pull request that adds them is the owner's approval.

**What the owner uses here:**

- Away from the computer: cloud sessions, either one directly or a Claude project, where one session hands tasks to others. The owner approves by merging the pull request.
- At the computer: one or more agents on `main` with unrelated tasks. The owner reviews, commits, and moves the task to `done`.
- At the computer, when parallel tasks are too close to share `main`: worktrees.

**Choices:**

- **How the work lands decides the rule,** not which tool or agent did it.
- **A pull request branch moves its own task to `done`.** The merge is the approval, so `done` still means approved. Going through `review` would ask the owner to approve the same work twice, from a computer they may not be at.
- **The worktree rules stay,** because that setup is in use. They now say they are for branches merged locally.
- **Every cloud task gets a pull request, opened early as a draft.** Nothing else shows that a cloud task is taken.
- **A task stays in its column if work is left after the merge.** Otherwise a partly finished task would unblock others.

**Turned down:** a commit on `main` to claim each task. It works as a lock, but adds commits that only move a card.

**Checked** with the published CLI (0.13.0) in throwaway repositories: two branches, one merged and one squash-merged, each moved its own task to `done` and added a new task. The owner's checkout had an uncommitted move of another task. The pull was clean, `validate` found nothing, and the dependent task became available. A third branch was left unmerged, and its task on `main` was unchanged. In a fresh clone of this repository, the two setup commands took about 20 seconds and the CLI worked.

**What ShipBench made harder,** for the orchestration spike. This comes from one repository:

- The board on `main` can't show that a branch is working on a task, and `--available` still offers it.
- Moving or creating a task changes `layout.json`, so each agent has to remember to leave it out.
- A flag set on a branch is invisible where the owner looks for flags.
- Nothing checks any of these rules. They depend on agents reading them.
