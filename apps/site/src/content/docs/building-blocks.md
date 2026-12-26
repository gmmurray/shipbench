---
title: Building Blocks
description: What columns, flags, tags, dependencies, Task Updates, and board order are each for, what ShipBench guarantees about them, and what it leaves to you.
group: Workflows
order: 3
updated: 2026-12-25
---

A process on a ShipBench board is an arrangement of a few pieces. Each one answers a different question. For each piece, ShipBench guarantees some behavior and leaves the meaning to you.

This page covers what each piece is for. For the field rules, see [ShipBench Project Files](/docs/convention-spec/).

## The pieces

| Question | Piece | What ShipBench guarantees | What you decide |
| --- | --- | --- | --- |
| Whose turn is it? | Columns, `default_column`, `done_column` | A task can only be moved to a configured column. `--available` reads the default column. The done column satisfies dependencies. | What each column means, and who moves tasks between them. |
| Does this need a person? | `flag` | It works in any column, `--flagged` finds it, and nothing sets or clears it for you. | What a flag means on your board. |
| What kind of work is this? | `tags` | `--tag` and `--exclude-tag` filter by them, alone or with `--available`. | Your vocabulary. |
| Who is it for? | `assignee` | It's a label you can filter by. It doesn't claim or lock the task. | Whether it means anything. |
| What has to land first? | `depends_on` | Writes reject unknown tasks, self-references, and two tasks that depend on each other. `--available` and `--blocked` read it. | How finely you split work. |
| What else is worth reading? | `related` | Writes reject unknown tasks and self-references. It never affects order or availability. | Which links are worth recording. |
| What is the work, and what happened along the way? | The description and Task Updates | Each Update added with the CLI gets a timestamp. Search covers both. | What goes in each. |
| How urgent is it? | `priority` | It must be a configured value. `--available` ranks by it first. | The levels, and what earns each one. |
| Where does it sit in the column? | Board order | Plain `task list` and the board show the same order. | The order within every column except done, which sorts by last update. |

Most rules combine two or three of these. "Agents skip planning tasks" is a tag and a query:

```bash
shipbench task list --available --exclude-tag plan --json
```

"Stop and ask when you need a decision" is a flag for the signal and an Update for the full question:

```bash
shipbench task comment build-api --body-file question.md
shipbench task flag build-api "Choose session or token auth"
```

ShipBench doesn't know either rule exists. Write yours in your repository's root `AGENTS.md`, where the people and agents working on the project will read them. If you hand work over with a standard message, put them in your [handoff templates](/docs/convention-spec/#handoff-templates) too.

## Where the pieces don't line up

### "What's next?" has two answers

`--available` ranks ready tasks by priority, then oldest first. It ignores board order, so moving a task to the top of its column doesn't move it up in that list. The ranking reads only configuration and task files, so it gives the same answer in every clone, even when [`layout.json` is gitignored](/docs/recipe-gitignore-layout/).

For the order you arranged on the board, list the column:

```bash
shipbench task list --status todo --json
```

That list includes tasks still waiting on a dependency. To combine the two, use the `position` that `--available --json` reports for each task. A rule such as "among tasks of equal priority, take the lowest `position`" fits in your instructions or a handoff template.

### Nothing cleans up after itself

Moving a task changes its column. It doesn't clear a flag or remove a tag, even when the task reaches done. If a flag or tag marks a temporary state, your rule needs to say who removes it.

### Only dependencies hold a task back

`--available` checks the column and `depends_on`. A flagged or assigned task still appears in the results. If a flag means "don't start this," say so in your instructions.

Dependencies don't lock anything either. They change what the queries return, and anyone can still edit or move a waiting task.

## Putting them together

The recipes are worked arrangements of these pieces. The [human review gate](/docs/recipe-review-gate/), for example, is one extra column, a rule about who moves tasks out of it, and Updates that say what to fix.

If no recipe covers your process, start with the question it needs answered and find the piece in the table. Often you only need to write down a rule.
