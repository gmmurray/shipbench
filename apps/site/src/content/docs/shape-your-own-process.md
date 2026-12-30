---
title: Shape Your Own Process
description: Change a ShipBench board to fit how you work. Add a checking step, mark tasks that are stuck, separate kinds of work, and decide what to do next.
group: Workflows
order: 3
updated: 2026-12-30
---

A new board has three columns: To Do, In Progress, and Done. This guide shows what to change when those aren't enough. Each section covers one need, so you can use the ones that apply and skip the rest.

The examples come from the board for a personal site, which tracks both posts and code:

```bash
shipbench task create "Write up the bike tour" --tags writing
shipbench task create "Add an RSS feed" --tags code --priority high
shipbench task create "Announce the RSS feed" --tags writing --depends-on add-an-rss-feed
shipbench task create "Fix the footer on phones" --tags code
```

You can do most of this on the board or from the command line. To change a task on the board, open it and use the fields beside its description.

## Check work before it counts as done

Say you like to reread a post the next day before publishing it. Add a column for posts that are written but not reread.

The board can't edit columns, so change `columns` in `.shipbench/config.json`. Include every column you want, in order:

```json
{
  "columns": [
    { "id": "todo", "label": "To Do" },
    { "id": "in-progress", "label": "In Progress" },
    { "id": "check", "label": "Check" },
    { "id": "done", "label": "Done" }
  ]
}
```

When you finish a draft, drag the task to Check, or run:

```bash
shipbench task move write-up-the-bike-tour --to check
```

A task in Check isn't done, so any task that depends on it keeps waiting. If the post needs more work, move it back to To Do:

```bash
shipbench task move write-up-the-bike-tour --to todo
```

`task list --available` only looks in the column new tasks go to, so a task left in Check won't come up as something to work on.

ShipBench doesn't make a task pass through Check. You can still move one straight to Done.

If someone else does the work and you do the checking, see [Human Review Gate](/docs/recipe-review-gate/).

## Mark a task that's stuck

The bike tour post can't go out until you know which of Sam's photos you can use. You don't need a Waiting column for that. Flag the task where it is, with a short reason:

```bash
shipbench task flag write-up-the-bike-tour "Ask Sam which photos I can use"
```

The reason shows on the card. The board's **Flagged** button hides everything else, and `shipbench task list --flagged` does the same in the terminal.

A flag is one line. Put the details in a Task Update, which is saved with the date:

```bash
shipbench task comment write-up-the-bike-tour "Sam took most of the photos from day two. I emailed to ask about the ones from the ferry."
```

When Sam answers, clear the flag yourself. Moving the task to Done doesn't clear it.

```bash
shipbench task unflag write-up-the-bike-tour
```

A flagged task still appears in `task list --available`. The flag is there for you to read, and it doesn't stop anyone from starting the task.

## Keep different kinds of work apart

On a Sunday afternoon you might want to write and not see any code. Give each task a tag for the kind of work it is, then filter by it:

```bash
shipbench task list --available --tag writing
```

`--exclude-tag` does the opposite and leaves a kind of work out. On the board, type the tag into the search box. Search also matches titles and descriptions, so a common word brings up more than the tag does.

If the two kinds of work have different columns or different rules, [give each its own board](/docs/recipe-several-boards/) instead.

## Make one task wait for another

You can't announce the RSS feed until there is one, so the announcement was created with `--depends-on add-an-rss-feed`. To add a dependency to a task you already have:

```bash
shipbench task edit announce-the-rss-feed --add-depends-on add-an-rss-feed
```

Until the feed is done, the announcement stays out of `task list --available` and shows up here:

```bash
shipbench task list --blocked
```

```text
Blocked (1)
- Announce the RSS feed
```

On the board, the announcement stays in its usual column. Its card shows a link icon and the number of tasks it's waiting for. You can still open it, edit it, or move it, because a dependency isn't a lock.

## Decide what to do next

There are two ways to choose the next task, and they can give different answers.

**By priority.** `--available` lists tasks that are ready to start, highest priority first, then oldest first:

```bash
shipbench task list --available
```

```text
Available (3)
- Add an RSS feed
- Write up the bike tour
- Fix the footer on phones
```

**By the order you arranged.** Drag tasks up and down a column on the board, then work from the top. From the command line:

```bash
shipbench task move fix-the-footer-on-phones --top
shipbench task list --status todo
```

```text
To Do (4)
- Fix the footer on phones
- Add an RSS feed
- Announce the RSS feed
- Write up the bike tour
```

The footer is now first on the board, but `--available` still puts the RSS feed first because it has a higher priority. The board's order also includes tasks that aren't ready, such as the announcement.

Pick one way and keep to it. If you use priorities, change a task's priority when you want it sooner. If you arrange the board, you can leave every priority alone.

## Write down what you decided

ShipBench stores the columns, tags, and flags, but not what you mean by them. In a few months you may not remember whether a flag meant "waiting on someone" or "look at this first." A few lines in your project's README are enough:

```markdown
## How this board works

- Check: written, but not reread yet. I reread it the next day.
- A flag means I'm waiting for an answer from someone.
- Every task is tagged `writing` or `code`.
- I work from the top of To Do.
```

If you use coding agents, put the same lines in the `AGENTS.md` at the root of your repository, where many of them look for instructions. ShipBench doesn't check that anyone follows them, whether that's you or an agent.

## Look up the details

- [ShipBench Project Files](/docs/convention-spec/) lists every task field and setting, including assignees and related tasks.
- [ShipBench CLI Reference](/docs/cli-reference/) covers every command and filter.
- [Workflows](/docs/workflows/) has complete setups you can copy.
