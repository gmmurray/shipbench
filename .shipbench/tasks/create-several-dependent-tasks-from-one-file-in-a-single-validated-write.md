---
title: Create several dependent tasks from one file in a single validated write
status: done
priority: low
tags:
  - cli
  - core
  - dx
created: '2026-12-15T22:59:51.899Z'
updated: '2026-12-16T14:50:59.024Z'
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

## Task Updates

### 2026-12-15T23:27:13.529Z
Shipped as `shipbench task batch --file <path>` with `--dry-run` and `--json`, backed by `createTasks` / `parseTaskBatch` / `TaskBatchError` in core. How each open question was settled:

- **Format: Markdown with several frontmatter blocks.** Each entry is written the way a task file is, so a person or agent who can write one task file can write a batch, and descriptions need no escaping. YAML and JSON were set aside because they need block scalars or escaped newlines for multi-line Markdown. The cost is that a `---` line outside a code fence always starts the next task, so a description has to write a thematic break as `***`. The parse error says so when that is the likely cause.
- **References: an optional `key:` per entry.** `depends_on` and `related` try a key first, then an existing slug. A key that equals any live or archived slug is rejected, so the two can't be confused and no sigil is needed. Keys are never written to task files.
- **All-or-nothing.** Every entry is validated before any write: fields, references, duplicate keys, and every dependency cycle that includes a new task (Tarjan's from `validate`, not only the two-hop check `createTask` does). A cycle the board already had is ignored. All problems are reported at once, by entry, key, and file line. Unknown fields are rejected (catches `depends-on`). An archived dependency gets its own message, since it already counts as finished.
- **Partial writes.** Task files go to `adapter.writeFiles` in one call. `FsAdapter` writes them one at a time, so core can't promise atomicity. If that call throws, `createTasks` removes whichever new files exist (they didn't exist before the batch) and rethrows. `layout.json` is written after, and a missing layout entry is a valid state.
- **Stdin.** `--file -` works, for consistency with `--body-file -`. The help text and docs steer to a file because of the PowerShell 5.1 encoding problem.
- **Command name.** `task batch` rather than `task create --from`. `create` takes a required title and prints one task, so overloading it would have muddied both its arguments and its `--json` shape.

Docs: scaffold template + this board's AGENTS.md (Operations list), site CLI reference (new section + JSON output note), spec CLI list. Changesets: `shipbench` minor and `@shipbench/core` minor, one per audience.
