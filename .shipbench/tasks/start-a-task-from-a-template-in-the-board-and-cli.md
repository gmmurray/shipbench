---
title: Start a task from a template in the Board and CLI
status: todo
priority: medium
tags:
  - board
  - cli
  - core
  - convention
  - templates
related:
  - spike-investigate-task-templates-in-the-shipbench-convention
created: '2026-12-29T19:21:19.480Z'
updated: '2026-12-29T20:08:19.489Z'
---

## Goal

A project can keep task templates as Markdown files in `.shipbench/templates/`. A person picks one in the Board's New task dialog or with `task create --template`, and starts from a filled-in description instead of a blank one. Agents read the same files.

## Why

Someone creating a task on the Board gives a title, status, and priority, and then faces an empty description. Agents have a different problem: they take a task's structure from whichever tasks they happen to read. One set of files in the repository serves both, with no dependence on any agent. The [templates spike](spike-investigate-task-templates-in-the-shipbench-convention.md) has the evidence and the options turned down.

## Behaviour

### The file

- A template is `.shipbench/templates/<name>.md`. The file name without `.md` is the template's name everywhere.
- The body becomes the description, copied as written. There are no placeholders or variables.
- Frontmatter is optional and sets starting values. The allowed fields are `status`, `priority`, `assignee`, and `tags`.
- For each field, a value the person gives wins over the template's, and the template's wins over the config default.
- A project without the folder behaves exactly as it does today.

```markdown
---
priority: high
tags: [bug]
---

## What happens

Steps, the exact output, and the version.

## What should happen

## Done when
```

Follow the convention's usual rule of being strict on write and graceful on read:

- Listing templates never hides a broken one. A file whose frontmatter doesn't parse is returned with the reason, and an unknown field is a warning.
- Creating a task from a template with an invalid value, such as a status the config doesn't have, fails with an error that names the template and writes nothing.
- `shipbench validate` reports both.

### Core

- Add a way to list templates and read one. The merge of given values, template, and config defaults lives here, so the CLI and the Board can't disagree. If the Board needs it at runtime, it goes behind a pure subpath like `@shipbench/core/flag`.
- `createTask` already accepts a body, so creation itself needs no new path.

### CLI

- `shipbench task create "Title" --template bug`. An unknown name is an error that lists the available names.
- `--body` or `--body-file` alongside `--template` replaces the template's description and keeps its starting values. Someone who has already written the full description can still use the template's tags and priority.
- `shipbench task templates` lists the names. `--json` includes each template's starting values, body, and any problem.

### Board

- `BoardAPI` gains an optional method that lists templates, and `createTask` gains an optional `body`. A host that doesn't provide the list sees no change.
- The New task dialog shows a Template select, defaulting to None, only when the project has templates. It reads the list each time it opens, so a newly added file appears without a reload.
- Picking a template fills in Status and Priority, unless the person already changed them. Opening the dialog from a column's own add button counts as choosing that status.
- After creating from a template, the Board opens the new task with its description in edit mode. With Add another checked, it stays in the dialog and keeps the chosen template.
- A broken template is listed but can't be picked, and shows why.

The board server needs a route for the list and has to pass `body` through on create.

### Agents

Add a short passage to the scaffolded `AGENTS.md`, and to this board's copy: when `.shipbench/templates/` has a template that fits, take the task's structure from it, not from other tasks. Write a finished task, leave out sections that don't apply, and never invent content to fill one.

### This board

Add `bug.md` and `spike.md` to this repository's `.shipbench/templates/`, for the owner to edit. The spike template leaves out `status` unless the owner wants spikes to start in `backlog`.

## Not doing

- Required sections, or any check that prompts were answered.
- Creating or editing templates in the Board. The file is the editor.
- Templates written by `init`. Examples go on a docs page to copy.
- Templates in `task batch`.
- Applying a template to a task that already exists.

## Edge cases to test

- The create is optimistic and uses a temporary slug. Opening the task for editing has to wait for the real one, and a failed create must not leave an editor open.
- A template containing a `## Task Updates` heading or an unclosed code fence is rejected on create like any other description, with the template named.
- Windows line endings in a template.
- A template name given on the command line can't reach a file outside `.shipbench/templates/`.

## Acceptance

- A task created from a template through the Board and through the CLI has the same description, tags, and other starting values. Tests cover the precedence rule and each edge case above.
- With no templates folder, the New task dialog and `task create` are unchanged.
- The spec, the convention page, the CLI reference, [design.md](../../docs/board/design.md), and the scaffold template describe the feature. A docs page has at least a bug and a spike template to copy.
- Two `minor` changesets, following [the changeset rules](../../.changeset/README.md): one for `shipbench`, and one for `@shipbench/core` and `@shipbench/board`.

## Task Updates

### 2026-12-29T20:08:19.489Z
Built. Decisions the description left open:

- A template name is matched against the folder's listing, so a name can't reach a file outside `.shipbench/templates/`.
- The precedence rule is one function in `@shipbench/core/template`, which the Board and the CLI both use.
- `--body` and `--body-file` replace a template's description and keep its starting values.
- The Board skips opening the new task if you went somewhere else while it was saving, or have unsaved edits.
- Picking the status or priority that is already selected doesn't count as a choice, so a template can still change it.
- A template's body is stored with LF line endings and without blank lines at either end.
- `bug.md` and `spike.md` on this board set only tags.

Checked:

- Unit tests cover the precedence rule and each edge case listed above. Typecheck, lint, build, and the site's browser tests pass.
- In a real browser against `shipbench board`, picking a template filled in priority. Creating the task opened its description for editing, and the saved file had the template's description, tags, and priority. A template with an invalid status was listed, couldn't be picked, and showed the reason.

Still open: whether templates should set status, priority, assignee, and tags. That part can be removed without touching the rest.
