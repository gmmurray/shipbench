---
title: Let task move fail when the task has already left a column
status: backlog
priority: low
tags:
  - cli
  - core
  - agents
  - workflow
depends_on:
  - spike-use-the-main-checkout-as-the-only-board-for-parallel-local-work
created: '2026-12-23T18:06:35.396Z'
updated: '2026-12-23T18:06:35.396Z'
---

## Goal

`shipbench task move <slug> --to in-progress --from todo` moves the task only if it is still in `todo`. Otherwise it fails, names the task's current column and assignee, and changes nothing.

## Why

Two agents told to pick up an available task can choose the same one. With the published 0.12.0 CLI, moving a task to `in-progress` twice succeeds both times, and the second agent gets no sign that the task was taken.

The [handoff task](copy-a-configurable-handoff-for-a-task-from-the-board-and-cli.md) left this race to users, and handing each agent a named task avoids it. Build this only if the trial shows agents colliding.

## Scope

- `--from <column>` checks the status before anything is written. An unconfigured column is an error, as it is for `--to`.
- It is a check, not a lock. Two processes at the same instant can both pass it, and the docs should say so. A real lock is a separate decision.
- A move without `--from` is unchanged.

## Not doing

A `task claim` command, claim files, or claims that expire. A guarded move plus `--assignee` covers claiming without a new concept.

## Acceptance

- A mismatch exits non-zero, leaves the task file and `layout.json` untouched, and has a stable `--json` error.
- Tests cover a match, a mismatch, and an unconfigured column.
- The spec, the CLI reference, and the scaffolded AGENTS.md describe the option. A changeset covers the CLI, and core if it changes.
