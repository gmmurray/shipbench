---
title: 'Recipe: Task Templates'
description: Start bugs, spikes, and other recurring kinds of task from a file in your repository instead of a blank description, with two templates to copy.
group: Workflows
order: 8
updated: 2026-12-29
---

## What it does

Adds files to `.shipbench/templates/` that new tasks can start from. You pick one in the board's New task dialog or pass `--template` on the command line, and the description starts filled in. A template can also set a starting status, priority, assignee, and tags.

## When you'd want it

When you keep writing the same kind of task and keep leaving out the same thing, such as how to reproduce a bug or how you'll know the work is done. Agents can use the same files, so tasks they write follow your structure too.

Skip it if most of your tasks are a title and a sentence. A template you delete every time is only in the way.

## The block

For bugs, save this as `.shipbench/templates/bug.md`:

```markdown
---
tags: [bug]
---

What happens, with the exact steps or command and the full output.

## What should happen

And why you expect it.

## Environment

Version and platform.

## Cause

Only if you found it. Say so if it's a guess. Otherwise delete this section.

## Done when

- A check that fails today and passes once this is fixed.
```

For questions you need to answer before deciding what to build, save this as `.shipbench/templates/spike.md`:

```markdown
---
tags: [spike]
---

## Question

What will this decide? One or two sentences that a recommendation can answer.

## Context

What prompted it, what is already known and who saw it, and what is already settled.

## Lines of inquiry

- A question worth following. This is a starting point, not a checklist.

## Expected outcome

What gets written down at the end. Say so if "do nothing" is a valid answer.
```

Change them to fit how you work. The [file format](/docs/convention-spec/#task-templates) is short: the file name is the template's name, the body is copied as written, and the frontmatter is optional.

## Using a template

On the board, open **New task** and pick one under **Template**. When you create the task, it opens with the description ready to edit. The Template field only appears once your project has a template.

From the command line:

```bash
shipbench task templates
shipbench task create "Export drops the last row" --template bug
```

Anything you set yourself wins over the template, so adding `--priority low` overrides a priority it sets.

## Tradeoffs

- Nothing checks that you replaced the prompts. A task can go onto the board with "What happens" still unanswered.
- Changing a template doesn't change tasks already made from it.
- If you rename a column or a priority that a template sets, the template stops working until you update it. `shipbench validate` reports it.
