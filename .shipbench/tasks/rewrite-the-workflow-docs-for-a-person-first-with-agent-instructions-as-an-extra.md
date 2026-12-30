---
title: >-
  Rewrite the workflow docs for a person first, with agent instructions as an
  extra
status: backlog
priority: medium
tags:
  - docs
  - site
  - workflows
  - product
related:
  - spike-re-explore-orchestration-as-a-shipbench-feature
  - document-shipbench-s-building-blocks-and-what-to-do-when-a-review-fails
  - replace-the-building-blocks-page-with-a-how-to-guide
created: '2026-12-30T19:20:11.974Z'
updated: '2026-12-30T22:07:19.718Z'
---

**Who it's for:** ShipBench's users. This is public documentation.

## Goal

Someone who uses ShipBench with no agents can read any workflow page and follow it. Someone who uses agents gets the same workflow, plus text to give them. Neither reader comes away thinking the pasted text is what makes ShipBench work.

## Why

The [Workflows](../../apps/site/src/content/docs/workflows.md) page defines a recipe as "one optional convention with the exact text to paste". Several pages are built around that text, so the workflow itself is mostly a block for `AGENTS.md`. An instruction there reaches only agents, and they may not follow it. The root `AGENTS.md` now says a workflow has to be useful to a person and has to say that nothing enforces it ([What counts as a feature](../../AGENTS.md#what-counts-as-a-feature)). The public pages don't meet that yet.

## Scope

Pages: `workflows`, `concurrent-agents`, `recipe-review-gate`, `recipe-worktree-rules`, `recipe-gitignore-layout`, `recipe-several-boards`, and the block in `decision-trail`. `recipe-task-templates` describes a real feature and already works for a person, so it's a useful comparison. [Building Blocks is already replaced](replace-the-building-blocks-page-with-a-how-to-guide.md), and that task records the skill and steps used, to reuse here if the result is worth repeating.

1. **Sort each recipe first,** and record the result in a Task Update:
   - a choice that depends on the project, such as a review column;
   - a feature being explained;
   - a way around something ShipBench gets wrong.
2. **Rewrite the pages for a person.** Say what they do on the board or in the CLI, and what they get. Text for agents comes after that, marked as optional.
3. **Say what ShipBench does and doesn't enforce,** once per page, where the reader needs it.
4. **For a workaround, name the limit plainly.** The clearest case is the worktree rules: a task moved in a worktree changes only that copy of the board, and nothing warns you. Don't promise a fix. Add what you find to [the orchestration spike](spike-re-explore-orchestration-as-a-shipbench-feature.md).
5. **Redefine "recipe"** on the Workflows page to match, and update its description and the "Where conventions live" section.
6. **Remove references to this repository's own board.** The Workflows page uses our worktree section as an example, which tells a user nothing about their project.

A page may be merged into another or removed if nothing is left once it's written for a person. Say so before doing it, and keep old links working.

## Not doing

- New features, or changes to what `shipbench init` writes.
- Waiting for the orchestration spike. These pages describe what ShipBench does today.
- Polishing the wording. That comes next, in the voice pass.

## Acceptance

- Each page makes sense to a reader with no agents, and its steps work without the pasted block.
- Every page with a block says that nothing enforces it.
- The sorting of recipes is recorded, and each workaround is listed in the orchestration spike.
- Every command shown has been run. No page claims something ShipBench doesn't do today.
- Existing links still resolve, and the site's tests and build pass.
