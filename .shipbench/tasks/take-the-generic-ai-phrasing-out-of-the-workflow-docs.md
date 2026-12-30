---
title: Take the generic AI phrasing out of the workflow docs
status: backlog
priority: medium
tags:
  - docs
  - site
  - copy
depends_on:
  - >-
    rewrite-the-workflow-docs-for-a-person-first-with-agent-instructions-as-an-extra
related:
  - rewrite-shipbench-s-public-copy-from-an-outline-with-a-new-landing-page
  - rewrite-the-guide-docs-in-the-approved-voice
  - replace-the-building-blocks-page-with-a-how-to-guide
created: '2026-12-30T19:20:11.974Z'
updated: '2026-12-30T22:07:19.905Z'
---

**Who it's for:** ShipBench's users. This is public documentation.

## Goal

The docs read like someone who uses ShipBench wrote them. The owner finds some pages generic, most of all the workflow pages. [Building Blocks is already replaced](replace-the-building-blocks-page-with-a-how-to-guide.md), and that page is the model for the rest if the owner likes it.

## Why another pass

The last pass over the guides was in September. Several boards, task templates, and the review gate's "When review fails" section are newer than that. The September pass also edited the older guides in place, and the task before it had already found that editing sentence by sentence keeps the original shape, which is part of the problem.

## What to look for

Examples from the current pages, and one from the old Building Blocks:

- **Lines that sound wise and say little:** "a `review` column nobody empties is worse than not having one", "That queue is real information, but it is also a column only you empty".
- **Headings and openers written as slogans:** "You become a required step."
- **The same skeleton on every page:** What it does, When you'd want it, The block, Tradeoffs, with each tradeoff opening on a bold line.
- **Abstract openings:** "A process on a ShipBench board is an arrangement of a few pieces. Each one answers a different question."

The approved voice is plain product voice: declarative, specific, short to medium sentences. The [public copy task](rewrite-shipbench-s-public-copy-from-an-outline-with-a-new-landing-page.md) has the decision and the list of banned patterns, under Voice. Only the why page is in first person.

## How

1. **Read the task that replaced Building Blocks.** It has the steps, and what its skill doesn't cover: AI-sounding writing.
2. **Do the same for the other workflow pages.** List in plain notes what each page has to tell the reader, then write from the notes instead of from the current sentences.
3. **Read the remaining docs** (overview, quickstart, resuming a project, decision trail, upgrading) and list what stands out. Fix small things. Ask before rewriting a whole page.

Prefer a real example over a general statement. If a sentence can be deleted and nothing is lost, delete it.

## Not doing

- The why page, the landing page, and the body of the CLI reference.
- Changing commands, config examples, or text for agents, except to fix an error.
- Adding a style guide to `AGENTS.md`. An earlier set of copy rules there made the writing worse, and was removed for that reason.

## Acceptance

- The owner is happy with Shape Your Own Process before the other pages follow it.
- No fact, limit, or command was lost. List anything removed on purpose in a Task Update.
- Pages differ in structure where their content differs.
- The site's tests and build pass, and the changed pages were checked in a browser.
