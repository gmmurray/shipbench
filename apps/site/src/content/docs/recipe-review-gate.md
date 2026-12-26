---
title: 'Recipe: Human Review Gate'
description: Add a review column and the ownership line that makes it mean something, so agents can submit finished work without marking it complete.
group: Workflows
order: 5
updated: 2026-12-25
---

## What it does

Adds a `review` column between `in-progress` and `done`, and reserves `done` for you. Agents get a way to say "I believe this is finished" that is distinct from "this is verified and closed" — a distinction the default three columns cannot express.

## When you'd want it

When agents produce work you intend to check before accepting. The default lifecycle forces a choice between leaving finished work in `in-progress`, where it looks unstarted, and letting an agent close its own task, which makes `done` mean "an agent thinks so."

It helps most with [concurrent agents](/docs/concurrent-agents/), where several tasks finish while you're still reading the first. There, `review` holds the ones you've already merged, so the column is your list of things left to verify.

## The block

Two parts. First, the column in `.shipbench/config.json`:

```json
{
  "columns": [
    { "id": "todo", "label": "To Do" },
    { "id": "in-progress", "label": "In Progress" },
    { "id": "review", "label": "Review" },
    { "id": "done", "label": "Done" }
  ],
  "default_column": "todo",
  "done_column": "done"
}
```

The lifecycle becomes:

```text
todo → in-progress → review → done
```

Second, the ownership rule. A column alone changes nothing — an agent that does not know who owns `done` will still move a task there. Paste this into your repository's root `AGENTS.md`:

```text
## Task board: the review gate

This project uses a `review` column between `in-progress` and `done`.

- Move a task to `in-progress` when you start work on it.
- Move a task to `review` when the work is committed and you have verified it
  yourself: `shipbench task move <slug> --to review`. If that work sits on a
  branch that has not merged, leave the task where it is and say it is ready
  instead — whoever merges the branch moves it.
- Never move a task to `done`. Only the human owner moves `review` to `done`,
  after reviewing the change.
- If a review asks for changes, move the task from `review` back to `todo`, not
  `in-progress`. Say what to change in a Task Update. If the review adds scope,
  add it to the task description too.

Agents move verified work to review. Only the human owner moves review to done.

If you believe a task is complete, say so in your summary and move it no
further than `review`. Do not open a new task to represent the same work.
```

When the work sits on a task branch, that move waits for the merge. The branch and the canonical checkout edit the same task file, so writing `review` while the branch is unmerged is exactly what makes `git merge` refuse to integrate it — see [one writer at a time per task file](/docs/concurrent-agents/#one-writer-at-a-time-per-task-file). Review the branch, merge it, then submit:

```bash
git switch main
git merge --no-edit task/build-api

shipbench task move build-api --to review
git add .shipbench
git commit -m "Submit build-api for review"
```

With worktrees, then, `review` means "integrated and waiting on your verification" rather than "an agent believes it is finished." The earlier signal still exists, in Git rather than on the board: `git branch --list 'task/*' --no-merged main` is the list of agents that have stopped and are waiting on you. The two stack — branches queue while you are away, and each one you merge lands in `review` until you have verified the integrated result and moved it to `done`.

## When review fails

Move the task back to the default column and say what needs to change:

```bash
shipbench task comment build-api --body-file review-notes.md
shipbench task move build-api --to todo
```

The fix is new work for whoever picks it up next, and `todo` is where they'll look. `--available` reads the default column, so a task sent back to `in-progress` doesn't show up there. `in-progress` also holds work someone is doing right now, and a fresh agent can't tell the two apart.

What to change goes in a Task Update, because it belongs to this review. If the review adds scope, put that in the description with `shipbench task edit`, so the description still says everything the task has to deliver.

If you review a branch before merging it, the task is still `in-progress` and there is nothing to move back. Have the changes made on that branch. This section applies once the work is merged and the task is in `review`.

### Optional: put rework ahead of new work

`--available` ranks by priority and then age, so a returned task can land behind new ones. Moving it to the top of its column doesn't change that. A tag gives rework its own query. Add this below the block above:

```text
- When you send a task back from review, add the `changes-requested` tag:
  `shipbench task edit <slug> --add-tag changes-requested`.
- Before choosing new work, check for rework:
  `shipbench task list --available --tag changes-requested --json`.
  If it returns nothing, run `shipbench task list --available --json`.
- When you move a reworked task back to `review`, remove the tag:
  `shipbench task edit <slug> --remove-tag changes-requested`.
```

Nothing removes the tag automatically, so the last rule matters. Without it, a task that fails review once stays marked as rework.

## Tradeoffs

**You become a required step.** Work accumulates in `review` at whatever rate agents produce it and leaves at whatever rate you read it. That queue is real information, but it is also a column only you empty — and a full `review` column is easy to misread as progress.

**`done` lags behind the work.** A task reaches `done` only after you've checked it, so at any moment the board shows less finished than has actually been built. In exchange, nobody but you can mark something done.

**It is one more column to explain.** Every agent instruction, query, and habit that assumed three columns now has a fourth to account for. Adopt it when you actually review agent work — a `review` column nobody empties is worse than not having one.

This gate is a project choice, not a ShipBench default. Other useful workflows may add `backlog`, `blocked`, `waiting`, or release-specific columns instead.
