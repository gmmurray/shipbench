---
title: Let board commands in a linked worktree use the main checkout's board
status: backlog
priority: medium
tags:
  - cli
  - convention
  - git
  - dx
depends_on:
  - spike-use-the-main-checkout-as-the-only-board-for-parallel-local-work
related:
  - find-the-nearest-board-above-the-current-directory
created: '2026-12-23T18:06:35.396Z'
updated: '2026-12-23T18:06:35.396Z'
---

## Goal

In a project that opts in, a plain `shipbench task ...` command run in a linked worktree reads and writes the main checkout's board, so nobody has to remember `-C`.

## Why

If the main checkout is the only board, a command that leaves out `-C` succeeds against the worktree's copy and says nothing. The live board doesn't change, and the branch now edits a file that only the main checkout should write. A sparse checkout prevents that, but it adds a setup step and hides the board's instructions.

Build this only if the trial shows that forgetting `-C` is a real problem.

## Shape to evaluate

- An opt-in in `config.json`, off by default. The current behaviour is deliberate: `findBoard` in [processCli.ts](../../apps/cli/src/processCli.ts) never leaves the checkout it started in, and the branch-owned workflow depends on that.
- An explicit `-C` still names a board exactly.
- Which copy of the config decides: the worktree's may be stale, or missing under a sparse checkout.
- How to find the main checkout: from the worktree's `.git` file or by asking Git. Cover a bare repository with worktrees, a moved main checkout, submodules, and a board in a subdirectory.
- Whether `shipbench board` and `validate` follow the same rule. `validate` may need to check the branch's own copy.
- Writes say which board they changed, as they already do when the board is above the current directory.

## Also fix

When a linked worktree has no board but its main checkout does, the missing-board error suggests `shipbench init`. Following it creates a second board. Name the main checkout's board and the `-C` command instead. This doesn't need the opt-in, so it can be split out and done sooner.

## Acceptance

- With the setting on, every task command in a linked worktree acts on the main checkout's board. With it off, nothing changes.
- Tests use real worktrees and cover the cases above.
- The spec, the CLI reference, and the config docs describe the setting. A changeset covers the CLI, and core if the config type changes.
