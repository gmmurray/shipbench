---
title: Replace the Building Blocks page with a how-to guide
status: done
priority: medium
tags:
  - docs
  - site
  - copy
related:
  - >-
    rewrite-the-workflow-docs-for-a-person-first-with-agent-instructions-as-an-extra
  - take-the-generic-ai-phrasing-out-of-the-workflow-docs
  - rewrite-shipbench-s-public-copy-from-an-outline-with-a-new-landing-page
created: '2026-12-30T22:07:19.151Z'
updated: '2026-12-30T22:07:19.321Z'
---

**Who it's for:** ShipBench's users. This is public documentation.

## Goal

Replace Building Blocks with a page that helps someone change their board to fit how they work, with or without agents. It's also a test of one docs-writing skill on one page. If the owner decides to overhaul the rest of the docs, this record says what was done and how it went.

## The skill

`documentation-writer`, from [github/awesome-copilot](https://github.com/github/awesome-copilot/blob/main/skills/documentation-writer/SKILL.md). It is about 400 words long and follows [Diátaxis](https://diataxis.fr/), which sorts pages into tutorials, how-to guides, reference, and explanation.

- **What it does:** settles the page's type, reader, goal, and scope, proposes an outline, and waits for approval before writing.
- **What it doesn't do:** it has no guidance on AI-sounding writing beyond "simple, clear, and unambiguous language". That has to be a separate step.

It isn't installed in this repository. This page was written from a copy of the file.

## Steps to repeat for another page

1. Read the page and name every type of page it's trying to be. Pick one.
2. Check where its facts already live, so anything cut can be linked instead of lost.
3. Propose the reader, the goal, and an outline. Wait for the owner's approval.
4. Write from the outline, with the old page closed. Use one example throughout.
5. Check the wording against the banned patterns in the [public copy task](rewrite-shipbench-s-public-copy-from-an-outline-with-a-new-landing-page.md), under Voice.
6. Run every command on the page, in order, in an empty project, and compare the output. Check anything said about the board against the real board.

## Task Updates

### 2026-12-30T22:07:19.243Z
Building Blocks is now [Shape Your Own Process](../../apps/site/src/content/docs/shape-your-own-process.md), a how-to guide.

**What the skill changed.** The old page was a reference table, an explanation, and some how-to commands in one. Picking one type settled most of the structure. The owner approved the outline before any writing.

**Voice.** Handled separately, as the skill has nothing on it. Two things did most of the work: one example throughout (a personal site with posts and code), and writing from the outline instead of editing the old sentences. The owner's review of the page is the real test of the voice.

**Address.** Moved from `/docs/building-blocks/` to `/docs/shape-your-own-process/` with no redirect. The owner decided the old page was too new to have saved links.

**Left out on purpose:**

- The table of all the pieces. Project Files and the CLI Reference cover the same rules.
- Assignees and related tasks, which are in Project Files.
- "Where the pieces don't line up". Its warnings moved to the steps they affect: flags aren't cleared for you, flagged tasks still show as available, dependencies don't lock anything, and priority and board order can disagree.
- Using `position` from the JSON output to combine priority with board order. It's in the CLI Reference.
- Putting rules in handoff templates, which are in Project Files.

**Checked.** Every command was run in order in an empty project, and the outputs shown match. That caught one mistake: a reader following along had moved a task to Check, so later outputs didn't match until the page moved it back. The board's flag, link icon, and Flagged button were checked on the running board. Site tests, build, lint, and the browser tests pass.

**The rest of the docs.** The owner put the overhaul off, so the two related docs tasks moved to `backlog`. If it goes ahead, consider combining them: each page would then be restructured and reworded once instead of twice.
