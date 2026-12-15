---
title: Create several dependent tasks from one file in a single validated write
status: backlog
priority: low
tags:
  - cli
  - core
  - dx
created: '2026-12-15T22:59:51.899Z'
updated: '2026-12-15T22:59:51.899Z'
---

## Goal

Create several tasks, with dependencies between them, from one file in a single validated write.

## Why

Reported from dogfooding on another project running 0.10.0. Turning a spec into a 10-task plan with `depends_on` links between the tasks took 10 sequential `task create` calls and 10 scratch `--body-file` files. `--body-file -` doesn't help on Windows PowerShell 5.1, because piped text goes through `$OutputEncoding` before ShipBench reads it, so the temp files were the right call. A failure partway through also leaves a partial plan on the board, because each `create` is its own write.

This is the first report of the problem. Keep it in backlog until it comes up again.

## Shape to settle

- **References inside the file.** A slug isn't known until creation, because a collision adds a numeric suffix. Entries need local keys, and `depends_on` / `related` should accept either a local key or an existing slug. Settle how the two are told apart.
- **All-or-nothing.** Validate the whole set before any write: titles, statuses, priorities, references, and cycles across the new tasks and the existing board. Then write everything with the adapter's batch write. Check what core can guarantee if the batch write fails partway.
- **Format.** JSON only, or YAML too? Bodies are multi-line Markdown, which is awkward in JSON. That favours YAML, or a Markdown file holding several frontmatter blocks. Choose the one an agent and a person can both write without escaping.
- **Command surface.** A new `task batch --file <path>`, or `task create --from <path>`. Decide whether stdin (`-`) is supported, given the PowerShell encoding problem above.
- **Output.** Map each local key to the slug it was created as, in text and in `--json`.
- **Core or CLI.** Probably a core function, so any host gets the same validation. Keep it general-purpose: this is bulk creation, not an agent planning feature.

## Acceptance (once shaped)

- One invalid entry rejects the whole file, and nothing is written.
- Local-key references resolve to the created slugs, including when a slug collides.
- The scaffolded AGENTS.md, this board's copy, and the CLI reference document it.
- A changeset: `shipbench` minor, plus `@shipbench/core` minor if core gains the function.
