---
title: Copy configurable handoffs for a task or the next task from the board and CLI
status: done
priority: medium
tags:
  - board
  - cli
  - config
  - dx
related:
  - spike-investigate-task-templates-in-the-shipbench-convention
  - >-
    keep-the-scaffolded-agents-md-accurate-after-config-edits-and-skip-the-welcome-task
created: '2026-12-16T14:51:54.527Z'
updated: '2026-12-20T00:35:42.384Z'
---

## Goal

Handing work to someone takes one click on the board or one CLI command. There are two kinds of handoff: "take this task" and "find your next task". The text for each comes from a template the project configures, with details filled in.

## Why

The owner hands most work to agents by pasting a slug ("take task X") or with a long prompt written from memory. A real one, used on another project:

> Read AGENTS.md, .shipbench/AGENTS.md, and SPEC.md first. Run `shipbench task list --available --json` to find the top ready task (ignoring welcome-to-shipbench), claim it via `shipbench task move <slug> --to=in-progress`, read its full specification via `shipbench task get <slug>`, implement and verify every acceptance criterion (including `npm run build` and tests), log a concise summary via `shipbench task comment`, and move the task to `review` (`shipbench task move <slug> --to=review`) for sign-off.

Longer prompts work better, but nobody types one out every time. A saved template removes the typing.

## Where this sits

Three layers, each with its own job:

1. **Convention:** structure the config declares and core enforces: columns, a finish state (`done_column`), dependencies, Updates. Opinionated, with config as the escape hatch.
2. **Scaffold AGENTS.md:** describes layer 1, reading its values from config. It adds no habits ([config-accuracy task](keep-the-scaffolded-agents-md-accurate-after-config-edits-and-skip-the-welcome-task.md)).
3. **Handoff templates:** how this user works: what to read first, what "done" means, how much autonomy to give, whether to claim and summarize.

Most of the sample prompt above is layer 3 (project files to read, build and tests, claim, summary, review gate), and that is the right place for it. Templates are how ShipBench supports any workflow without baking one in, so they are configurable from the start rather than a hardcoded string.

## Shape

- **Config.** Two fixed kinds, not open-ended names:

  ```json
  "handoff": {
    "task": "Take {{slug}} (\"{{title}}\"). Read .shipbench/AGENTS.md first, then {{path}}.",
    "next": "Find your next task with `{{query}}` and follow .shipbench/AGENTS.md."
  }
  ```

  Defaults live in `DEFAULT_CONFIG` and deep-merge like every other block; `init` scaffolds the block so people find it. The Board already reads config through `BoardAPI.getConfig()`, so it needs no new host method. Decide whether a template also accepts a string array joined with newlines, since multi-line text in JSON is awkward. Open-ended named templates can come later beside these two without a breaking change; wait until one is actually wanted.
- **Variables.** A fixed, documented set per kind. The fixed set is where the convention's opinions sit; the text around it is the user's.
  - `task`: `{{slug}}`, `{{title}}`, `{{path}}` (repo-relative task file), `{{status}}`, `{{priority}}`.
  - `next`: `{{query}}`, a `shipbench task list --available … --json` command. On the board it reflects the active filters (tags, excluded tags, assignee, priority), so what the owner is looking at becomes the agent's search. Without filters, and in the CLI unless filter flags are passed, it is the plain `--available` command.
- **Rendering.** One pure function in core, behind its own subpath so the Board can import it without the barrel (same reason as `layout`, `search`, and `flag`). An unknown placeholder renders as literal text instead of failing, so a typo shows up in the pasted text.
- **Validation.** `validate` warns about unknown placeholders, including a `task` variable used in `next` and the reverse.
- **Board.** "Copy handoff" in the task detail view renders `task`. A board-level control (header or toolbar) renders `next` from the current filters. Both copy to the clipboard and confirm. Decide whether cards get the task action too (hover or context menu). Follow the [design doctrine](../../docs/design-doctrine.md).
- **CLI.** `shipbench task handoff <slug>` prints `task`. `shipbench task handoff` with no slug prints `next`, accepting the same filter flags as `task list` to build `{{query}}`. It composes with launching an agent: `claude "$(shipbench task handoff <slug>)"`. `--json` returns `{ kind, slug?, text }`.
- **Default templates stay thin and generic.** They point at `.shipbench/AGENTS.md` and the task file instead of restating them, and name no column IDs or commands that a config edit could break. They don't ask the agent to confirm before starting or to claim: autonomy and lifecycle habits are each user's call. A user's own template may restate as much as they like; the sample above is a fine template.

## Not doing

- A `--next` mode where the CLI picks the top task and renders `task`. "Ranking decides" and "the agent decides" are different jobs; the `next` template keeps the agent's judgment (skipping flagged tasks, reading related context, noticing a task isn't ready).
- Mentioning templates in the scaffolded `.shipbench/AGENTS.md`. A handoff is the owner's message to an agent, not something agents look up, and leaving it out keeps it from becoming agent infrastructure.
- Calling it an "agent prompt" in user-facing copy. The same text hands work to a person or a future you. "Handoff" keeps agents from becoming the subject (see the naming rules in the root AGENTS.md).
- Solving the race when two agents are sent to find work at once. Moving a task out of the waiting column is how a board shows it is taken, and a user who runs agents in parallel can say so in their `next` template.

## Acceptance

- With no `handoff` block in `config.json`, both board controls and both CLI forms produce the default text.
- A project's templates override the defaults on both surfaces, and they render the same text for the same input.
- The board's `next` handoff reflects its active filters in `{{query}}`, and the command it renders returns the tasks the board is showing in the default column.
- Unknown placeholders render literally and `validate` warns about them.
- The Board imports the renderer from a pure subpath, and the Vite build stays free of `node:fs`.
- Spec, CLI reference, and config docs describe the block, both kinds, their variables, and the command. A changeset covers core, CLI, and board.

## Task Updates

### 2026-12-20T00:27:44.748Z
Implemented across core, CLI, and board. Decisions on the open questions:

- **String arrays: yes.** A template is a string or an array of lines joined with `\n`. `validateConfig` rejects anything else.
- **Card action: no.** "Copy handoff" lives in the detail view only, and the header's "Next handoff" hides in detail and archive views so one control shows at a time. Reasoning is in docs/board/design.md under Handoffs.
- **`handoff` is optional on `ShipbenchConfig`.** `loadConfig` always fills it, but hand-built configs (Board test fixtures, out-of-repo hosts) still type-check, and every renderer falls back to `DEFAULT_HANDOFF`.
- **Board `{{query}}` reflects the filters the board actually has: search and Flagged.** The board has no tag/assignee/priority filters yet, so those flags exist only on the CLI side. A search turns the command into `task search <q> --available`. The board's search also matches slug, flag reason, and assignee, which `task search` doesn't, so a query that matched only one of those gives fewer CLI results. Documented.
- **Shell quoting.** Values that aren't bare words are single-quoted; a value containing `'` gets POSIX escaping, which PowerShell doesn't read the same way.
- **`{{path}}`** is `.shipbench/tasks/<slug>.md`, relative to the directory holding `.shipbench/` (the repo root in the usual layout, not under `-C` sub-boards).
- **Filter flags with a slug are an error**, not silently ignored.

Verified: `pnpm typecheck`, `pnpm lint`, `pnpm test` (1226 passing), `pnpm build`; the board dist has no `node:fs`; ran `task handoff` against this board. Board UI covered by tests, not checked by eye in a browser.

Not changed: this repo's own `.shipbench/config.json` (no handoff block, so the defaults apply, and they say `shipbench`, not `node apps/cli/dist/index.js`) and `.shipbench/README.md` (the scaffold template gained a `handoff` section, so this repo's copy is now one section behind).
