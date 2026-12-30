---
title: 'Spike: show work in progress on other branches without extra commits to main'
status: backlog
priority: medium
tags:
  - spike
  - git
  - cli
  - board
  - workflow
related:
  - spike-use-the-main-checkout-as-the-only-board-for-parallel-local-work
created: '2026-12-30T16:32:04.545Z'
updated: '2026-12-30T16:32:04.545Z'
---

## Question

Can ShipBench show work in progress on other branches, without extra commits to `main`?

## Context

ShipBench reads the task files in the checkout it runs in, and nothing else. When a branch moves its own task to `in-progress`, the board and `--available` on `main` still show that task as ready until the branch merges.

This came up while planning [parallel local and cloud work](spike-use-the-main-checkout-as-the-only-board-for-parallel-local-work.md). A cloud agent can't write to the owner's checkout. A commit on `main` that only moves the card would show the claim, but the owner is hesitant about those. The trial there uses draft pull requests instead, so the owner checks two places, and an agent choosing its own work can pick a task that is already taken.

The idea to look at: read task files from unmerged branches through Git, and show that a task is being worked on elsewhere. It would only read. It helps anyone who works on branches, with or without agents.

## Lines of inquiry

- **What already works.** Is a draft pull request plus handing out tasks by name enough? Use what the trial logs.
- **Stale information.** ShipBench would know only about branches that have been fetched. Should it say how old that is, and should it ever fetch by itself?
- **Abandoned branches.** A dead branch could make a task look taken forever. What makes a branch count, and how does the owner dismiss one?
- **Conflicting copies.** Two branches, or a branch and `main`, can show different statuses for one task. Which one is shown, and does the user see that they disagree?
- **`done` on a branch.** In the cloud loop, a branch moves its task to `done` before it merges. That has to read as unmerged work, and must not satisfy another task's `depends_on`.
- **Squash merges.** Git doesn't see a squash-merged branch as merged. How would ShipBench know its work has landed?
- **Races.** Two agents can still start the same task before either one pushes. This narrows the gap and doesn't close it. Is that good enough, and how would the docs say so?
- **What it relies on.** A branch has to move its card and push before the work starts. What does the user see when it doesn't?
- **Where it belongs.** Core has no Git access, and ShipBench doesn't use Git to decide what is ready. Should this be optional and live in the CLI? What would the Board need from its host to show it, and what does a board outside a Git repository do?
- **What changes for the user.** Options include a label on the card, a separate list, and leaving the task out of `--available`. Which of these help someone using the board without agents?
- **Cost.** How long does reading task files take on a repository with many branches?

## Not doing

- Writing to other branches or to `main`.
- Locking or claiming tasks.
- Calling GitHub or another host's API. If the answer turns out to need one, say so and stop there.

## Expected outcome

A recommendation with its evidence: build it, and the smallest useful version; document the draft pull request habit instead; or do nothing. Test the risks above in real repositories before recommending a build.
