---
title: Document ShipBench's building blocks and what to do when a review fails
status: done
priority: medium
tags:
  - docs
  - site
  - workflows
  - convention
related:
  - spike-run-routine-work-from-todo-to-done-without-a-human-gate
  - copy-a-configurable-handoff-for-a-task-from-the-board-and-cli
created: '2026-12-16T16:56:22.906Z'
updated: '2026-12-26T02:50:14.276Z'
---

## Goal

Someone using ShipBench can see what pieces the convention gives them, and what each one is for, before they need any of them. Most processes are an arrangement of those pieces, not a missing feature.

## Why

A review of a task from another project ended in a full process design: a reviewer sends work back, a fresh agent has to find it, rework should come before new work, and some reviews need the owner. Every part of it was built from existing pieces: columns, `flag`, tags, Task Updates, the description, and the `--available` / `--tag` queries. Nothing new was needed. Getting there took knowing the pieces and how they behave, and one fact tripped us up along the way: `--available` ranks by priority and then age, not board order, so `--top` doesn't put a card ahead in the query.

The docs don't teach that. [Workflows](../../apps/site/src/content/docs/workflows.md) and the four recipes each show one finished arrangement, and the [convention spec](../../apps/site/src/content/docs/convention-spec.md) is the file-format reference. Neither explains which question each piece answers, so a user can't tell how much they can already do.

## Scope

- **A new "Building blocks" page** in the Workflows group, placed before the recipes and linked from the Workflows page. For each piece: what ShipBench guarantees, what is left to the project, and the questions it answers. Draft:

  | Question a process needs answered | Piece | What ShipBench guarantees | What you decide |
  | --- | --- | --- | --- |
  | Whose turn is it? | columns, `default_column`, `done_column` | valid statuses, the finish state, what `--available` reads | what each column means, who moves cards between them |
  | Does this need a person? | `flag` | it's never cleared for you; it shows in any column; `--flagged` lists flagged tasks | what a flag means on your board |
  | What kind of work is this? | tags | filtering with `--tag` / `--exclude-tag`, also combined with `--available` | your vocabulary |
  | Who is it for? | `assignee` | nothing, it's only a label | whether it means anything |
  | What has to land first, and what's worth reading? | `depends_on`, `related` | strict checks on write, `--available` / `--blocked` | how finely you split work |
  | What happened and why? | Task Updates, the description | timestamps, search | what goes in the description and what goes in an Update |
  | What order? | board order (`task move` placement) | plain `task list` follows it; `--available` ranks by priority and age instead | the order within a column |

  Call out where the pieces don't line up with each other: `--available` ranking ignores board order, and nothing clears a flag or a process tag for you. Close by saying that the recipes are worked arrangements of these pieces, and that a process this page doesn't cover is usually still possible with them.
- **A "When review fails" section in [the review-gate recipe](../../apps/site/src/content/docs/recipe-review-gate.md).** The reviewer moves the card back to the default column, because the fix is new work for whoever picks it up next. `in-progress` also holds work someone is doing now, so a fresh agent can't tell rework from live work there. The reviewer says what to change in a Task Update, and any scope the review adds goes into the description. Optionally, a `changes-requested` tag queried with `--available --tag changes-requested` before plain `--available` puts rework ahead of new work; whoever resubmits removes the tag. Add the matching lines to the recipe's pasteable block. This board's [Finishing Work](../AGENTS.md#finishing-work) rule is the same decision.
- Link the page where a new user would come across it: the overview or the quickstart's next steps, whichever fits.

## Not doing

- Unattended runs, automatic sign-off, and CI as part of `done`. Those stay in [the spike](spike-run-routine-work-from-todo-to-done-without-a-human-gate.md) until it reaches a conclusion.
- Handoff templates. Mention them on the page once [the handoff task](copy-a-configurable-handoff-for-a-task-from-the-board-and-cli.md) ships, not before.
- Restating the convention spec. The page links to the spec for field rules and keeps to what each piece is for.

## Acceptance

- The Building blocks page is in the Workflows group before the recipes, linked from Workflows and from the overview or quickstart.
- Every piece in the table has its guarantee and its open choice, and each guarantee is checked against core and the CLI reference.
- The review-gate recipe covers a failed review, in both its prose and its pasteable block.
- Copy follows the naming rules in the root AGENTS.md: it describes a person's process, agents are one kind of reader and not the subject, and it claims nothing the product doesn't do today.
- The site's tests and build pass.

## Task Updates

### 2026-12-16T22:53:10.750Z
More dogfood feedback from the field project: when two available tasks share a priority, `--available` returns the older one first, even if the owner placed the newer one above it. The agent suggested breaking priority ties by board position before `created`.

The ranking stays as it is. [availability.ts](../../packages/core/src/availability.ts) computes it from frontmatter alone on purpose. That makes it the same in every clone and worktree, including under the gitignore-`layout.json` recipe. A position tiebreak would also follow board order between tasks of the same priority while ignoring it across priorities, which is harder to explain than ignoring it entirely.

For this task, the "What order?" row should:

- Name both answers to "what next?": `--available` ranks by priority and age, and plain `task list --status <column> --json` returns board order.
- Say that `--available` JSON carries each task's `position`, so a process that trusts board order can use it, for example "among equal priority, take the lowest `position`" in a handoff template.
- Give the reason in one line: the ranking reads only the task files, so it gives the same answer everywhere.

If this comes up again as real friction, the fix to consider is an explicit way to sort `--available` by board position, chosen by the user, not a tiebreak mixed into the default ranking.

### 2026-12-26T02:48:35.517Z
Added the Building Blocks page and the "When review fails" section. Choices beyond the scope as written:

- The table has a `priority` row, because `--available` ranks by it, and separate rows for `depends_on` and `related`.
- `assignee` is described as a label you can filter by, not "nothing": `--assignee` works on list and search.
- The page mentions handoff templates, since that task has shipped.
- The recipe's main pasteable block covers sending work back. The optional `changes-requested` rules are a second block, so a project can paste one without the other.
- The recipe says the send-back applies after a merge. A branch reviewed before merging is still `in-progress`, so its fixes stay on the branch.
- The page is linked from the overview's reading list, not the quickstart.
