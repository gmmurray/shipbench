---
title: >-
  Show the project's settings in the board and edit the ones that can't break
  tasks
status: done
priority: medium
tags:
  - board
  - core
  - cli
  - config
  - dx
related:
  - copy-a-configurable-handoff-for-a-task-from-the-board-and-cli
  - document-shipbench-s-building-blocks-and-what-to-do-when-a-review-fails
created: '2026-12-22T01:29:05.515Z'
updated: '2026-12-25T15:57:28.802Z'
---

## Goal

From the board, someone can see how their project is configured and change the settings that can't break existing tasks, starting with the handoff templates. Settings that could break tasks stay in `config.json`, and the board says where to change them.

## Why

The owner opened a board, looked at "Copy handoff", and couldn't remember how to change its template. The board reads `config.json` but never shows it, so the only way to find a setting is to know it exists and open the file. That is the discoverability gap the [building-blocks task](document-shipbench-s-building-blocks-and-what-to-do-when-a-review-fails.md) addresses for the docs, showing up in the tool.

Editing from the board gives up nothing in Git. A board edit writes the working tree, the same as moving a task, and the owner still reviews the diff and commits it. Core already rewrites `config.json` once: the legacy layout migration ([tasks.ts](../../packages/core/src/tasks.ts), around `CONFIG_PATH`) parses the file as written, so a partial config stays partial, and unknown keys survive.

What can't be edited from the board is any change that cascades. Renaming or removing a column ID, or a priority value, leaves tasks in "Uncategorized" or failing validation, and can make the root AGENTS.md, recipes, and handoff templates wrong. The settings split cleanly:

| Editable from the board | Read-only, with a pointer to `config.json` |
| --- | --- |
| `handoff.task`, `handoff.next` | `columns`, `default_column`, `done_column` |
| `name` | `priority.values`, `priority.default` |
| `done_display.max` | `schema.custom_fields` |

## Scope

- **Core.** A write operation that takes changes to the editable keys only, reads the raw `config.json`, replaces just those keys, validates the merged result with `validateConfig`, and writes the file. It rejects any other key, so the rule lives in core and not only in the UI. A key the file doesn't set is added. A value equal to the default is still written as given, because removing a key the user wrote would surprise them. Re-read the file right before writing, so a hand edit to another block since the board loaded isn't lost.
- **`BoardAPI`.** A new optional method for that write. A host without it, or a `readOnly` host, gets the panel read-only, the same pattern as `onTasksChanged` and `resolveRepoLink`.
- **CLI board server.** A route for the write next to the existing `GET /api/config`, and the matching call in the standalone client. The file watcher already covers `config.json`, and `refresh()` already refetches config, so other open boards and hand edits update with no new sync work.
- **Board.** A settings view reached from the header:
  - The effective config, each value marked as set in `config.json` or a default.
  - Handoff templates edited in place, with a live preview through `@shipbench/core/handoff` (the open task for `task`, the current filters for `next`), the variables each kind fills, and `unknownHandoffPlaceholders` warnings while typing. Multi-line text is edited as text; decide whether it saves as a string or an array, and keep whichever form the file already uses.
  - `name` and `done_display.max` as plain inputs.
  - Columns, priorities, and custom fields read-only, with a line saying what changing them affects and that the file is where to do it.
  - A link from "Copy handoff" and "Next handoff" to their template, since that is where the question came up.
  - Follows the [design doctrine](../../docs/design-doctrine.md) and the board's existing save model for metadata (save on blur, errors as toasts).
- **Docs.** The spec (`config.json` ownership, `BoardAPI`), [docs/board/design.md](../../docs/board/design.md) (header, the new view, the method), and the site's config documentation where it says how to change settings.
- **Changesets.** `minor` for `@shipbench/core` (the write and the new `BoardAPI` method), `@shipbench/board`, and `shipbench` (the view people reach through `shipbench board`), written per audience as `.changeset/README.md` describes.

## Not doing

- Editing columns or priorities from the board. That needs a core migration that moves task `status` and `priority` values along with the config, and it should start as a core operation with a CLI command. It's a separate task if the friction ever shows up.
- A CLI `config set` command. The file is the CLI user's editor. Add one only if someone needs it.
- Writing defaults into the file, reformatting keys the edit didn't touch beyond the JSON normalization the layout migration already does, or committing anything.

## Acceptance

- Opening settings shows every config value with its source, in both a writable and a read-only host.
- Editing a handoff template, `name`, or `done_display.max` writes only that key to `config.json`. A partial config stays partial, and unknown keys and other blocks are untouched. Tests cover a partial config, a config with unknown keys, and a hand edit made to another block after the board loaded.
- Core rejects writes to any other key, with a test.
- The template preview matches what "Copy handoff" and `shipbench task handoff` produce for the same input, and placeholders the kind doesn't fill are flagged.
- A hand edit to `config.json` while the board is open shows up in the settings view through the existing watcher.
- The board build stays free of `node:fs`, and anything the board imports from core comes from a pure subpath.
- Spec, board design doc, and site docs describe the view and the method. Changesets cover all three packages.

## Task Updates

### 2026-12-22T01:45:57.263Z
Implemented. Decisions made within scope:

- **Two optional `BoardAPI` methods, not one.** Marking each value as set in `config.json` or a default needs the file as written, and `getConfig()` only returns the merged result. So besides `updateConfig(changes)` there is `getConfigFile()`, re-read on every `refresh()` so hand edits show up. A host without it shows values with no source label. Read-only hosts can still implement it, so the acceptance case "sources in a read-only host" holds.
- **Template form lives in core, not the board.** The board sends text. `updateConfig` stores it as lines when the file already holds an array, as a string when it holds a string, and, for a template the file doesn't set yet, as lines only when it spans more than one. Any host gets the same rule.
- **A no-op edit writes nothing**, so saving an unchanged value doesn't reformat a hand-formatted file.
- **The template link** is a pencil button joined to each copy control ("Task handoff template" / "Next handoff template"). It opens settings focused on that template. The `task` preview uses the task you came from.
- **Header order** is now Next handoff, Archive, Settings, Sync, New task. Settings shows in read-only hosts too.

Core: `readConfigFile`, `updateConfig`, `ConfigUpdateError` (the CLI server maps it to 400). CLI server: `GET /api/config/file`, `PATCH /api/config`. I checked the view in the real CLI board against a partial config with an unknown key: the array template stayed an array, the unknown key and other blocks were untouched, a blank name was refused with a toast, and there's no horizontal scroll at 390px.
