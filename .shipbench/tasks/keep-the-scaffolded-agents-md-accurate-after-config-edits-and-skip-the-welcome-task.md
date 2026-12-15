---
title: >-
  Keep the scaffolded AGENTS.md accurate after config edits and skip the welcome
  task
status: backlog
priority: medium
tags:
  - convention
  - agents
  - dx
related:
  - updating-shipbench-init-with-new-versions
  - exclude-tasks-by-tag-in-task-list-and-search
created: '2026-12-15T22:59:51.805Z'
updated: '2026-12-15T22:59:51.805Z'
---

## Goal

The `.shipbench/AGENTS.md` that `init` scaffolds stops contradicting `config.json` once a project changes its columns or priorities, and stops offering the welcome task to agents as work.

## Why

Both come from dogfooding on another project running 0.10.0.

**Config values baked into the scaffold.** `generateAgentsMd` interpolates the configured statuses, priorities, default priority, and done column ([init.ts](../../packages/core/src/init.ts), around the Field Rules and Choosing What to Work On sections). `init` only ever runs against `DEFAULT_CONFIG`, so those lines always name the defaults. When that project added a `review` column, its AGENTS.md still said "Must be one of: todo, in-progress, done" until someone fixed it by hand. The [scaffold drift spike](updating-shipbench-init-with-new-versions.md) noted this problem and left it unfixed.

**The welcome task reads as work.** The welcome task sits in the default column, so `task list --available --json` returns it as a candidate. Its Next Steps are written for the person who ran `init`, and one of them is "delete it", which an agent could act on. Every agent prompt then has to say "ignore welcome-to-shipbench".

## Scope

- Replace each baked config value with a pointer to where it lives. For example, status: "Must match a `columns[].id` in `config.json`"; priority: "Must match a `priority.values` entry; the default is `priority.default`". Check every `${config.…}` interpolation in the template, not only the two Field Rules lines. The `done_column` reference in Choosing What to Work On has the same problem.
- In Choosing What to Work On, add one sentence: a task tagged `getting-started` is onboarding for the person who set up the board, so don't pick it up and don't delete it. Decide whether the example query should also pass `--exclude-tag getting-started`, or whether the sentence is enough.
- Leave the welcome task's status and content as they are. Shipping it in `done` would be untrue, and `init --empty` would add a flag just to avoid one file.

## Not doing

- A `config add-column` or `sync` command. The project owns `.shipbench/AGENTS.md` and updates it by merge ([upgrading](../../apps/site/src/content/docs/upgrading.md)), so a command that rewrites it would undo that decision.

## Acceptance

- The scaffold names no status, priority, or column ID that a config edit could make stale. Tests in `init.test.ts` cover this.
- This board's `.shipbench/AGENTS.md` gets the same wording, keeping its own customizations.
- A `shipbench` minor changeset, because the scaffold changes.
