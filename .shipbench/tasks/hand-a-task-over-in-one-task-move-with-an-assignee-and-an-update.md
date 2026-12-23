---
title: 'Hand a task over in one task move, with an assignee and an update'
status: todo
priority: medium
tags:
  - cli
  - core
  - dx
  - workflow
related:
  - spike-use-the-main-checkout-as-the-only-board-for-parallel-local-work
  - copy-a-configurable-handoff-for-a-task-from-the-board-and-cli
created: '2026-12-23T18:06:35.396Z'
updated: '2026-12-23T18:06:35.396Z'
---

## Goal

Handing a task to its next owner is one command:

```bash
shipbench task move <slug> --to review --assignee <name> --comment-file handoff.md
```

## Why

Today it takes three: `task comment`, `task move`, and `task edit --assignee`. An agent that forgets one leaves the task in `review` with no note, or with the wrong name on it. Clearing is easy to miss as well: a task moved from `review` back to `todo` keeps the reviewer as its assignee, so it looks reserved.

This helps when working one task at a time, so it doesn't wait for the parallel trial.

## Scope

- `task move` accepts `--assignee <label>` and `--clear-assignee` (mutually exclusive), meaning the same as on `task edit`.
- `task move` accepts `--comment <text>` and `--comment-file <path>` (mutually exclusive), which append a Task Update under the same rules as `task comment`.
- The status, assignee, and Update are saved in **one write of the task file**. Everything is validated first, so a rejected value or an Update that would not parse back leaves the task and `layout.json` untouched. `layout.json` stays a separate write, as it is for any move.
- The options work with or without a column change, and alongside the placement flags. Check the done column, which rejects placement flags but should accept these.
- A move without the new options behaves exactly as it does now. In particular, it never clears the assignee on its own.
- `--json` prints the resulting task as `task move` does today.

`updateTask` in [tasks.ts](../../packages/core/src/tasks.ts) already writes status and assignee together, but appending an Update is its own write, and `reorderTask` handles placement. Decide where the combined write belongs in core.

## Not doing

- Any other metadata on `task move`. That stays with `task edit`.
- Giving `assignee` built-in meaning. It stays a label.
- Board UI changes.

## Acceptance

- One command moves a task, sets or clears its assignee, and appends an Update, with a single task-file write and one `updated` timestamp.
- Tests cover each option alone and combined, both conflicts, a rejected Update leaving both files unchanged, a same-column move, and a move to the done column.
- The spec, the CLI reference, the scaffolded AGENTS.md, and this board's copy describe the options. A changeset covers core and the CLI.
