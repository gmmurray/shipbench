# shipbench

**Plans that ship with the work.**

Git-native project management for solo developers. ShipBench keeps each task as
a Markdown file in the repository it belongs to, inside a `.shipbench/` folder.
This CLI creates, lists, searches, and moves those tasks, and opens a local
board over the same files. Your editor and your coding agents work from the
files too. There's no account and nothing to host.

## Install

```bash
npm install --global shipbench
```

Or run it without installing:

```bash
npx shipbench init
```

## Quickstart

```bash
cd your-repo
shipbench init                          # scaffold .shipbench/
shipbench task create "Build the API"   # create your first task
shipbench task list                     # see the board
shipbench board                         # open the local Kanban board
```

`init` creates a `.shipbench/` directory holding `config.json`, `layout.json`,
a `README.md`, an `AGENTS.md` for coding agents, and a starter task. Commit it
like any other project file. Running `init` on an already-valid project leaves
it byte-for-byte unchanged.

## Commands

| Command | What it does |
| --- | --- |
| `shipbench init` | Create `.shipbench/` when absent. `--name <name>` sets the project name (defaults to the directory basename). |
| `shipbench task create <title>` | Create a task. `--status`, `--priority`, `--assignee`, `--tags=a,b,c`, `--depends-on=slug`, `--related=slug`, `--template=<name>` to start from a file in `.shipbench/templates/`, and `--json` to print the created task — the only way to learn a collision-suffixed slug programmatically. |
| `shipbench task templates` | List the project's task templates and the starting values each one sets. `--json` adds their descriptions. |
| `shipbench task list` | List live tasks in board order. Filters: `--status`, `--priority`, `--assignee` (comma-separated or repeatable, match any; unconfigured status/priority errors), `--tag` (AND), `--exclude-tag` (drops a task carrying any), `--flagged`, `--available`, `--blocked`, `--archived`. Text output groups tasks by column and, with no filters, shows done as a count. `--oneline` prints `[status] title (slug)` per task; `--json` for machine output. |
| `shipbench task get <slug>` | Retrieve one task as JSON (`--json` is accepted and changes nothing). Alias: `task show`. |
| `shipbench task edit <slug>` | Revise the description (`--body` / `--body-file`) and/or validated metadata: `--title` (keeps the slug), `--priority`, `--assignee` / `--clear-assignee`, `--tags` / `--add-tag` / `--remove-tag` / `--clear-tags`, `--depends-on` / `--add-depends-on` / `--remove-depends-on` / `--clear-depends-on`, `--related` / `--add-related` / `--remove-related` / `--clear-related`. One validated write; a rejected value changes nothing. Status stays with `task move`. |
| `shipbench task move <slug>` | `--to=<status>` picks the column; `--top`, `--bottom`, `--before=<slug>`, `--after=<slug>`, `--position=<n>` pick the spot within it. |
| `shipbench task flag <slug> [reason]` | Flag a task for attention without moving it. The reason is optional and one line; flagging again replaces it. `task unflag <slug>` clears it. What a flag means is your project's call. |
| `shipbench task comment <slug> <text>` | Append a timestamped entry to the task's `## Task Updates` section. `edit` and `delete` subcommands take a zero-based index. |
| `shipbench task search <query>` | Case-insensitive search over titles, tags, bodies, and Task Updates. Each term is a substring by default; `--whole-word` matches on word boundaries and a literal `"quoted"` run matches contiguously. Narrow with `task list`'s filters — `--status`, `--assignee`, `--priority` (comma-separated or repeatable, match any), `--tag` (AND), `--exclude-tag`, `--flagged`, `--available`/`--blocked` — plus `--archived`, `--all`, `--limit`. |
| `shipbench task graph` | Dependency graph as JSON when piped or with `--json`; an ASCII summary in an interactive terminal. |
| `shipbench task archive <slug>` | Move a task to `tasks/archive/`, byte-identical and restorable. `--done [--keep=N]` bulk-archives completed tasks. |
| `shipbench task unarchive <slug>` | Restore an archived task exactly as it was. |
| `shipbench task delete <slug>` | Delete a task file and prune it from the layout. |
| `shipbench board` | Serve the Kanban board locally in your browser, with file watching for live updates. `shipbench board terminal` draws a live, read-only board in the terminal instead. |

Global options: `-C <path>` runs any command against another directory,
`-v, --version`, `-h, --help`.

## Working with coding agents

`shipbench init` writes an `AGENTS.md` into `.shipbench/` describing the board's
conventions, so an agent that reads your repository can operate the board
without extra prompting. Two commands are built for that workflow:

```bash
shipbench task list --available --json   # unblocked, ranked candidates
shipbench task list --blocked            # waiting on dependencies
shipbench task list --flagged            # someone asked for attention
```

`--available` returns tasks in the default column whose `depends_on` entries are
all complete or archived, ranked by priority then age. Dependencies are data,
not locks — they never gate a write or move a task between columns.

A flag is the opposite signal from `--blocked`: not planned order, but a
request for someone. An agent that gets stuck can run
`shipbench task flag <slug> "Waiting on API credentials"` so the task stands
out on the board while it stays in its column.

## The `.shipbench/` convention

Tasks are Markdown files with YAML frontmatter:

```markdown
---
title: Setup GitHub OAuth
status: todo
priority: medium
tags: [auth, backend]
created: 2026-06-16T10:00:00Z
updated: 2026-06-16T10:00:00Z
---

Freeform Markdown body.
```

Columns, priorities, and the completion column are configured per project in
`.shipbench/config.json`. Any tool that can read a file can read the board.

## Documentation

- [shipbench.dev/docs](https://shipbench.dev/docs) — quickstart, CLI reference, and recipes
- [Why ShipBench](https://shipbench.dev/docs/why/) — where it came from and what it does differently
- [Tracing a Decision](https://shipbench.dev/docs/decision-trail/) — link tasks and record decisions so you can find out later why something was built
- [Repository](https://github.com/gmmurray/shipbench)

## License

MIT
