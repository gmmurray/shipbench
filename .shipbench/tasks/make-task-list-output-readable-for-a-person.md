---
title: Make task list output readable for a person
status: done
priority: medium
tags:
  - cli
  - dx
created: '2026-12-25T21:46:57.385Z'
updated: '2026-12-25T21:46:57.492Z'
---

## Goal

`shipbench task list` is easy for a person to read, including on a phone and when pasted into a chat, and agents and scripts still have a stable format.

## Why

The owner often works through chat instead of the Board or the terminal board, and wanted an update showing what to work on next, usually without the done column. The command already had the data, but it printed one `[status] title (slug)` line per task. The slug mostly repeats the title, so the output read as a wall of text.

## Behavior

- Text output has a heading and count per column, with titles as a Markdown list. Empty columns stay visible, so an empty review column is a fact and not a gap.
- With no filters and no `--limit`, the done column is only a count that names `--status done`. Any filter lists the done tasks it matches.
- `--available`, `--blocked`, and `--archived` print one list under one heading, because grouping by column would lose their order. Tasks name their column when the list spans more than one.
- Tasks with an unknown status and unreadable files always appear, under their own headings.
- `--oneline` prints the previous format, slugs included. `--json` is unchanged.

## Decisions

- **The default changed instead of adding a flag for the readable form.** The scaffolded agent instructions use `--json` to select work, so plain text is mostly read by people. Scripts that parse the old text have to add `--oneline`, so the release note marks the change as breaking.
- **Slugs left the default view.** They caused most of the clutter. `--oneline` is where to find one.

## Task Updates

### 2026-12-25T21:46:57.492Z
Built in [PR 18](https://github.com/gmmurray/shipbench/pull/18). The owner asked for this task to go straight to done and approves it through the PR, so it skipped review.

The PR also adds the `upgrading` page to the page list in the site's browser tests. That page was missing, so the search index check was already failing on `main`.
