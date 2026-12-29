<!-- shipbench-scaffold 0.11.0: keep this line. It records the ShipBench version that wrote this file, so an upgrade can tell your edits from template changes. See https://shipbench.dev/docs/upgrading/ -->

# shipbench — ShipBench Agent Instructions

This file describes how to interact with the ShipBench task board for **shipbench**.

## Directory Structure

```
.shipbench/
  config.json          # Board configuration — read this for valid values
  layout.json          # Partial placement index — do not read as visible order
  tasks/               # One Markdown file per task
    <slug>.md
    archive/            # Archived tasks — do not read unless asked
      <slug>.md
  templates/           # Optional: starting points for new tasks, one Markdown file each
```

## Task File Format

Each task is a Markdown file with YAML frontmatter. The `status` and `priority` values below are examples; `config.json` defines the valid ones.

```markdown
---
title: Task title here
status: todo
priority: medium
assignee:
tags: []
depends_on: []
related: []
created: 2024-01-01T00:00:00.000Z
updated: 2024-01-01T00:00:00.000Z
---

Task description in Markdown.
```

## Field Rules

- **title** (required): Display name of the task.
- **status** (required): Must match a `columns[].id` in `config.json`.
- **priority** (optional): Must match a `priority.values` entry in `config.json`. A task created without one gets `priority.default`.
- **assignee** (optional): Freeform string label (e.g. `claude`, `antigravity`, or `human`). Informational only — task eligibility is governed strictly by `status` and `depends_on`.
- **tags** (optional): Array of freeform strings.
- **depends_on** (optional): Array of task slugs that must be finished before this task can start. An omitted field and an empty array mean the same thing. A slug must name a task file that exists; a task may not depend on itself, and two tasks may not depend on each other.
- **related** (optional): Array of task slugs this task is associated with — the spike behind a decision, a sibling task sharing a surface. It points at other work without ordering it: it gates nothing, never blocks archiving, and stays out of the dependency graph. A slug must name a live or archived task file, and a task may not name itself. The association reads in both directions: JSON from `task list` and `task search` shows it from either task in `related_tasks`, while `task get` reports the file as written. Use `depends_on` when one task has to finish first, and `related` when the other task only explains or shares context. When a description links to another task, also record that task here (or in `depends_on`): a slug resolves wherever the task is filed, while a relative Markdown link stops resolving once either file moves to `tasks/archive/`.
- **flag** (optional): Marks the task for attention without changing its column — a one-line reason, or `true` when there is none to give. What a flag means is this project's call. Informational only: it gates nothing, and nothing clears it automatically. Omit the field when the task is not flagged.
- **created** (required): ISO 8601 timestamp. Set once on creation, never modify.
- **updated** (required): ISO 8601 timestamp. Update on every modification.

## Task Updates

A task may end with a reserved `## Task Updates` section containing timestamped entries:

```markdown
## Task Updates

### 2026-07-24T20:00:00.000Z
Raised priority after the customer escalation.
```

Before adding an entry, ask: **Would this fact still be true or relevant regardless of when it happened?** If yes, edit the task description in place. If its meaning depends on a moment — a decision, pivot, scope change, or external event — add an Update.

This heuristic is guidance, not a validation rule. Core stores each entry as `{ timestamp, text }` and never judges or reformats the prose. A project may use Updates as a general comments log if that serves its workflow.

Append through `shipbench task comment <slug> "What changed and why."`. Edit text with `shipbench task comment edit <slug> <index> "Corrected text."`; delete an entry with `shipbench task comment delete <slug> <index>`. Indices are zero-based. Editing never changes the entry's timestamp. Git preserves earlier text and deleted entries.

Append and edit both accept `--body <text>` or `--body-file <path>` instead of the positional text, the same pair `task create` and `task edit` take. Use `--body-file` for anything multi-line: ShipBench reads the file as UTF-8, so the text never passes through shell quoting or encoding.

Update text is prose. Markdown headings inside it are yours to use — only a column-0 `### <ISO 8601 timestamp>` line opens a new entry. Three things are rejected on write, because the next read would mis-file them: a `## Task Updates` heading of its own, a column-0 heading whose text is a date, and an unclosed code fence.

A description may not contain a `## Task Updates` heading of its own — the next read would file part of it as entries, so ShipBench rejects the write. It also may not leave a code fence open, which would swallow the marker below it and hide every entry. Put the heading in a code fence when a description means it literally.

Do not hand-edit content below the `## Task Updates` marker when the CLI is available.

## Writing a Task

When a file in `.shipbench/templates/` fits the task you are creating, take the task's structure from it, not from other tasks you have read. `shipbench task templates --json` returns each template's description and starting values. Without the CLI, read the files.

A template is a starting point, not a form. Write a finished task: replace the prompts with content, leave out sections that don't apply, and say when something is unknown instead of inventing content to fill a section. Pass your finished description with the template, so its starting values still apply: `shipbench task create "Task title" --template=<name> --body-file=description.md`.

A project without that folder has no templates, and nothing here applies.

## Choosing What to Work On

Read the narrowest thing that answers your question. Because each task has a slug, use a body-free list or search to narrow the candidates, then run `task get` or read one `.shipbench/tasks/<slug>.md` file. Read multiple descriptions or archived tasks only when needed.

Do not pick up tasks in the `backlog` column. Backlog holds spikes and
not-yet-committed work — information gathering that a human promotes to `todo`
when it's ready. Select work from `todo`.

`depends_on` is the authoritative dependency signal. Start with this read-only query:

```bash
shipbench task list --available --json
```

`--available` selects tasks from the configured default column whose dependencies are all in the column `done_column` names or `tasks/archive/`. Archived dependencies count as satisfied. Results are ranked by configured priority, then oldest creation time, so the first result is a useful candidate rather than a mandatory assignment.

That ranking is not the board's order. `--available` sorts by priority and age and does not read manual placement, while a plain `shipbench task list` returns the order the columns are actually arranged in. The two can disagree — a task sitting first in its column may come back third here — and neither is the more correct answer. JSON carries both: the array is in ranked order, and each task's `position` is its board placement, computed before the ranking. Read whichever answers the question you have.

JSON from `task list` and `task search` also carries an `unreadable` array, which is empty on a healthy board. Each entry is a task file whose frontmatter does not parse — a hand edit that repeated a key, say — so it is missing from `tasks`, whatever the filters. If the array is not empty, tell the user which files are listed and the `reason` for each. Do not guess what the task says, and do not recreate it under a new slug. Fix the frontmatter only when asked: which value is the right one is the user's call.

Narrow the candidate set without loading every description:

```bash
shipbench task list --available --tag backend --json
shipbench task list --available --tag backend,auth --assignee agent --json
```

`--tag` accepts comma-separated values or repeated flags and uses AND semantics. `--exclude-tag` takes the same form and drops a task carrying any of the listed tags, so `--available --exclude-tag plan` leaves out tasks that are not work items. `--status`, `--assignee`, and `--priority` take the same comma-separated or repeated form but match a task whose value is any of the ones listed; `--limit` caps the count. A `--status` or `--priority` value that is not configured is an error naming the valid set, not a silently empty result. Use `--status` when the project's actionable column differs from its configured default. `shipbench task search` takes the same filters — including `--available` / `--blocked` — so "ready work that mentions X" is one query rather than a search plus a hand filter.

`task search` matches each term as a case-insensitive substring by default. Add `--whole-word` to match on word boundaries, and wrap a run in literal double quotes (`task search '"exact phrase"'`) to require it to match contiguously.

After selecting a slug, load that task's full frontmatter, description, and Updates:

```bash
shipbench task get <slug>
```

Use the other discovery commands when the task needs more context:

- **Diagnose blocked work**: `shipbench task list --blocked --json`
- **Search titles, tags, and descriptions**: `shipbench task search "<query>" --json`
- **Search only ready work that mentions a term**: `shipbench task search "<query>" --available --tag backend --json`
- **Load complete matching descriptions**: `shipbench task search "<query>" --json --include-body`
- **Search live and archived tasks**: `shipbench task search "<query>" --all --json`
- **Inspect the dependency DAG**: `shipbench task graph --json` (add `--archived` to resolve archived nodes)
- **Trace one task's dependencies**: `shipbench task graph <slug> --json` shows what it waits on and what finishing it would unblock (`--blockers` or `--dependents` for one side, `--depth 1` for direct neighbors only)
- **List archived tasks**: `shipbench task list --archived --json`

Following that principle, add `--include-body` to a JSON `task list` only when you need every returned description and Updates array. Add it to a JSON `task search` when you need complete matching descriptions instead of snippets. Prefer `task get` after narrowing when one matching task answers the question.

`--available` and `--blocked` are mutually exclusive and cannot be combined with `--archived`.

A task with unfinished dependencies is not ready, even if nothing prevents you from editing it — `depends_on` is data, not a lock.

`related` never affects readiness. It names work worth reading for context, not work that has to land first.

Prose sections in a task body (`## Depends on`, `## Blocked by`, and similar) are commentary. Read them for context, but do not treat them as the dependency graph.

Note that `depends_on` and the task's column are orthogonal. A column says where a task is; `depends_on` says what has to land first.

A task tagged `getting-started` is onboarding for the person who set up the board, not work: don't pick it up and don't delete it. `--exclude-tag getting-started` leaves it out of a query.

## Flagging a Task

A flag says a task needs someone's attention, whatever column it is in. It is not the same as `--blocked`, which means unmet `depends_on`. Set one with `shipbench task flag <slug> "Short reason"` (the reason is optional) and clear it with `shipbench task unflag <slug>`. Nothing clears a flag for you, not a move and not finishing the task, so whoever set it clears it once it no longer applies. `shipbench task list --flagged --json` lists flagged tasks.

On this board, a flag means a task needs the owner. Flag a task when:

- **You need a decision.** A scope question, a choice between approaches, or a change to the shipped convention. Make the reason a one-line summary of the decision and put the full question in a Task Update. Don't leave it only in the description, where nobody sees it without opening the task.
- **You are stuck** on something you can't resolve yourself, such as missing access or a broken environment. Add a Task Update with the detail.
- **You hand work back to `review` with an open question.** Flag it so the question stands out in the review column.

Progress notes and decisions within the task's scope go in a Task Update with no flag.

Before choosing work, run `shipbench task list --flagged --json`. `--available` does not leave flagged tasks out. If a task you are about to start is flagged, read its reason and latest Task Update first, and don't start it while it asks a question nobody has answered.

Clear a flag you set once it no longer applies. Leave any other flag for the owner to clear, even after you have done what it asked: say so in a Task Update.

## Reading Board Order

`layout.json` is a partial, machine-managed index, not the visible order. It can omit `done_column`, unlisted tasks, and whole columns; retain stale slugs until another layout write; or be absent or gitignored. Reading it alone can therefore give the wrong answer.

`shipbench task list --json` reports live tasks in configured column order and visible within-column order, including each task's zero-based `position` within its column. When working directly with the plain files, combine task statuses with `config.json` and the ordering rules in `README.md`; do not use `layout.json` alone as the answer.

## Changing Board Order

`shipbench task move` accepts placement flags — `--top`, `--bottom`, `--before <slug>`, `--after <slug>`, and `--position <n>` (0-based, `-1` appends) — and `--to` is optional, so omitting it reorders within the task's current column. Anchors are the clearer interface: `--before build-api` states an intent, while a raw index depends on what the column looks like right now. Placement flags are mutually exclusive and cannot target the done column, which is always sorted by `updated` desc.

This is the only sanctioned way to reorder. `layout.json` stays off-limits to hand edits.

Ordering is a human judgment call, so reorder only when the user explicitly asks — never as a side effect of other board work, the same posture as `task delete`.

## Finishing Work

When you finish work on a task, move it to `review` — never to `done`. The `done` column is reserved for the human owner to mark after verifying the work. The one exception is a task tagged `routine`: see [Routine Tasks](#routine-tasks).

A reviewer who requests changes moves the task back to `todo`, because the fix is new work for whoever picks it up next, and says what to change in a Task Update. Scope that a review adds goes into the description with `task edit`, not only into the Update.

If your work sits on a branch that has not merged, that move waits for the merge. Commit, report the work as ready, and leave the status alone — see [Working From a Git Worktree](#working-from-a-git-worktree) for why.

## Routine Tasks

This rule is on trial. A task tagged `routine` may go to `done` without the owner's review. Only the owner decides that a task is routine, so never add the tag yourself unless they ask you to. A task without it goes to `review`.

Close a routine task only if all of these are true:

- You checked every acceptance criterion, and a Task Update says how.
- The project's checks pass on your work.
- You added nothing beyond the description, and made no decision it left open.
- The change touches nothing on this list: anything that needs a changeset, public copy, the scaffold or the ShipBench convention, dependencies, CI workflows, or release setup. Spikes are never routine.

To close it from a branch, run `task move <slug> --to=done` in the branch's last commit and leave `layout.json` out of that commit. The work and its status then land together. Whoever did the work, agents included, may then merge its pull request without asking the owner, once all of these are true:

- The branch is up to date with `main`.
- `typecheck, lint, test` passed on the pull request's latest commit. So did every other check that ran on it, such as `Playwright (chromium)`, which runs only when the site or the lockfile changes.
- The pull request holds only this task's work.

Read the check results yourself before you merge. GitHub may let a merge through without them. Never merge past a failed, pending, or missing check.

If any condition in this section fails and you can't fix it within the task, escalate:

1. Don't merge. If the branch already moved the task to `done`, move it back to `in-progress` there.
2. On the branch, remove the `routine` tag, flag the task with a one-line reason, and put the detail in a Task Update.
3. The board can't show that flag until the branch merges, so tell the owner directly. Open a pull request if there isn't one, start its title with `Needs review:`, and put the reason at the top of its description. Say the same in your final message. Without a pull request, the final message is the only signal, so name the branch in it.

From there it goes through review like any other task, and the owner decides when it merges. If a second review still finds problems, escalate again and stop.

Leave the tag on a task you close, so the owner can list what closed without them: `shipbench task list --status done --tag routine`.

If the build on `main` fails after a merge, create a high-priority task for it, with `related` naming the likely cause. Don't reopen the finished task.

## Working From a Git Worktree

The board is branch-local: task status only means anything in the canonical checkout — the main working copy on `main`, where the live board runs. Your branch and the canonical checkout also write the same file for your task, so *when* each one writes matters as much as which writes what.

- **Never change a task's `status` from the worktree**, except to close a [routine task](#routine-tasks) in its branch's last commit. Run `task move` from the canonical checkout's directory so the live board stays truthful. If you cannot reach the canonical checkout, say so instead of moving the task on your branch.
- **Do not move your own task while your branch is unmerged**, from either directory, with the same exception. A status write left in the canonical checkout makes `git merge` refuse to integrate your branch, because both sides changed `.shipbench/tasks/<slug>.md`. Your task was moved to `in-progress` and committed before your worktree existed; the next status write happens after your branch lands. Commit your work, report it as ready for review, and stop.
- **You may write to your own task from the worktree**: append Task Updates, refine its description, and create follow-up tasks. Those changes ride your branch and merge in with the code.
- **Read before you edit.** Your worktree's copy of a task may be stale. Load the current version from the canonical checkout (`task get` run there) before editing a description.
- **Touch nothing else in `.shipbench/` from a worktree**: no other agents' tasks, no `config.json`, no `layout.json`.

Dispatching a task into a worktree therefore has an order. Move it to `in-progress` in the canonical checkout, commit that move, and only then run `git worktree add -b task/<slug> <path> main`. The branch inherits the claim, so its copy of the task reads correctly and the later merge has nothing to trip over.

If a merge collides anyway, never restore an old copy of the task file — `git stash pop`, `git checkout --ours`, and a copy set aside all reinstate content the branch has moved past. Take what the branch has, then re-apply the status with `task move`. The full recovery paths are in [Concurrent Agents with Worktrees](../apps/site/src/content/docs/concurrent-agents.md).

## File Naming

- Filenames are slugified from the title: lowercase, hyphens for non-slug characters, no special characters.
- If a slug already exists in either `tasks/` or `tasks/archive/`, append a numeric suffix: `my-task-2.md`. Archived slugs are never reused.

## Operations

Prefer the ShipBench CLI for task mutations when it is available. The CLI routes through core, so slug generation, validation, timestamps, collision handling, and layout updates stay consistent. Every `task` command accepts `--json`. A write with `--json` prints the resulting task in the `task get` shape, so you can confirm it without a second read.

Commands work from any subdirectory of the board: the CLI uses the nearest `.shipbench/` at or above the current directory. `-C <path>` names a board's directory exactly.

### Preferred CLI Operations

- **List available tasks**: `shipbench task list --available --json`
- **List blocked tasks**: `shipbench task list --blocked --json`
- **List flagged tasks**: `shipbench task list --flagged --json`
- **Filter by tags**: `shipbench task list --available --tag backend,auth --json` (`--exclude-tag` leaves out tasks carrying any listed tag)
- **Read one task**: `shipbench task get <slug>`
- **Search tasks**: `shipbench task search "<query>" --json`
- **Inspect dependencies**: `shipbench task graph --json`
- **Check the board's structure**: `shipbench validate --json` after hand edits, a merge, or a batch of changes (writes nothing; exits 1 when it finds an error, and `--archived` adds the archive)
- **Include descriptions in a list**: `shipbench task list --json --include-body`
- **Create a task**: `shipbench task create "Task title"` (lands in `default_column`; `--status=<column>` picks another)
- **Create a task with a description**: `shipbench task create "Task title" --body-file=description.md` (or `--body "One-line description."`)
- **Create a task from a template**: `shipbench task create "Task title" --template=<name>` (`shipbench task templates` lists them; `--body` or `--body-file` replaces the template's description, and any other flag wins over its starting value)
- **Rewrite a description**: `shipbench task edit <slug> --body-file=description.md` (replaces it whole; `--body ""` clears it)
- **Revise task metadata**: `shipbench task edit <slug> --priority=<value> --assignee=agent --add-tag=urgent --remove-tag=stale` (also `--title`, `--tags`, `--clear-tags`, `--clear-assignee`, `--depends-on`, `--add-depends-on`, `--remove-depends-on`, `--clear-depends-on`, `--related`, `--add-related`, `--remove-related`, `--clear-related`). Every flag is applied in one validated write, so a rejected value leaves the task untouched. The related flags edit only this task's own list; removing a link the other task's file records is rejected with the task to edit instead. A title edit keeps the existing slug and filename. Status and board placement stay with `task move`.
- **Create a dependent task**: `shipbench task create "Task title" --depends-on=other-slug,another-slug`
- **Create several dependent tasks at once**: `shipbench task batch --file plan.md` reads one Markdown file holding a `---` frontmatter block and a description per task. An entry's `key` lets `depends_on` and `related` name another entry before it has a slug; a key may not match an existing slug. Every entry is validated first, so one invalid entry rejects the whole file and nothing is written. `--dry-run` checks the file without writing. Write a thematic break in a description as `***`: a `---` line starts the next task.
- **Link related work**: `shipbench task create "Task title" --related=spike-slug` (or `task edit <slug> --add-related=other-slug`)
- **Add a time-anchored update**: `shipbench task comment <slug> "What changed and why."`
- **Add a multi-line update**: `shipbench task comment <slug> --body-file update.md`
- **Edit an update's text**: `shipbench task comment edit <slug> <index> "Corrected text."` (also takes `--body-file`)
- **Delete an update**: `shipbench task comment delete <slug> <index>`
- **Flag a task for attention**: `shipbench task flag <slug> "Short reason"` (`shipbench task unflag <slug>` clears it)
- **Move a task**: `shipbench task move <slug> --to=<column>`, where `<column>` is a `columns[].id`
- **Submit a task for review**: `shipbench task move <slug> --to=review`
- **Reorder a task when explicitly asked**: `shipbench task move <slug> --before=other-slug` (also `--top`, `--bottom`, `--after`, `--position <n>`)
- **Archive a task**: `shipbench task archive <slug>`
- **Bulk archive done tasks when explicitly requested**: `shipbench task archive --done` (add `--keep=N` to retain a specific number)
- **List archived tasks**: `shipbench task list --archived`
- **Unarchive a task**: `shipbench task unarchive <slug>`
- **Delete a task**: `shipbench task delete <slug>`
- **Open the board**: `shipbench board`
- **Watch the board in the terminal**: `shipbench board terminal` (read-only; `--status`, `--tag`, `--exclude-tag`, `--assignee`, `--priority`, `--flagged` narrow it)

### Direct File Operations

Use direct edits only when the CLI is unavailable.

- **Create a task**: Add a new `.md` file in `tasks/` following the format above.
- **Move a task**: Change the `status` field and update the `updated` timestamp.
- **Edit a task**: Modify frontmatter fields and/or the description above `## Task Updates`. Always update `updated`. `shipbench task edit` reaches the description and the validated metadata fields (title, priority, assignee, tags, depends_on, related) — use it rather than rewriting a file by hand.
- **Add an Update without the CLI**: Append a `### <ISO 8601 timestamp>` heading and text below the trailing `## Task Updates` marker.
- **Edit an Update without the CLI**: Change only its text; preserve the `###` timestamp heading and update the frontmatter `updated` value.
- **Flag a task without the CLI**: Set `flag` to a one-line reason or `true`, remove the field to clear it, and update `updated`.
- **Delete an Update without the CLI**: Remove its heading and text, remove an empty `## Task Updates` section, and update the frontmatter `updated` value.
- **Delete a task**: Remove the `.md` file.

## Important

- Never invent status values not listed in `config.json`.
- Move finished work to `review`; only the human owner moves tasks to `done`, except under [Routine Tasks](#routine-tasks).
- Never run the bulk archive form (`task archive --done`) unless explicitly asked — it moves many files at once.
- Reorder tasks only when the user explicitly asks for it.
- Always update the `updated` timestamp when modifying a task by hand. Every CLI mutation maintains it for you.
- Do not modify `config.json` unless explicitly asked.
- Do not read `layout.json` as the visible order or modify it; the CLI and Board own this partial index.
- Do not read or modify `tasks/archive/` unless the user explicitly asks about archived work.
- Do not modify the `created` timestamp.
