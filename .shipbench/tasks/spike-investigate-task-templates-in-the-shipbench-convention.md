---
title: 'Spike: investigate task templates in the ShipBench convention'
status: backlog
priority: medium
tags:
  - spike
  - convention
  - agents
  - product
  - templates
created: '2026-09-08T22:34:56.625Z'
updated: '2026-12-27T19:09:21.655Z'
---

## Question

Should ShipBench support task templates, and if so, what form of support would meaningfully improve task authoring and later use?

The owner raised templates as a possible way to keep agent-written tasks more consistent. Existing AGENTS.md guidance can already influence their structure. Investigate what additional value templates or other authoring aids could provide, including whether a convention or product feature is warranted at all.

## Context

In dogfooding, agents consult related tasks, record explanations during work, and later retrieve those explanations to answer why a decision was made. Better task authoring may strengthen that project record. This is a motivation to investigate, not evidence that templates are the right solution.

The owner liked the initial discussion but explicitly requested an open-ended spike: develop an independent recommendation that can be compared with the earlier response. The investigation may revise or reject the initial ideas.

## Possible lines of inquiry

Choose the questions and methods that best inform the recommendation; this is not an exhaustive checklist.

- Where do current tasks fall short for humans or agents, and what information would have made them more useful?
- How do templates compare with examples, AGENTS.md guidance, client assistance, or leaving the convention as it is?
- What degree of structure helps across different kinds and sizes of work? Consider useful consistency, authoring effort, boilerplate, and pressure to invent information that is not yet known.
- Does the need arise at task creation, during decisions and Updates, at review, or across several moments?
- If support is justified, where should it live in the convention and its clients, and what is the smallest useful scope consistent with repo-owned files and agent-independent operation?

Use concrete examples or a small comparison of approaches where helpful. Distinguish observed improvement from assumptions about future use.

## Earlier proposal to compare against

The preceding discussion favored optional repo-local Markdown templates, with change, bug, and spike as possible starters; brief AGENTS.md guidance on choosing and adapting them; and later CLI or Board support based on dogfood friction. It favored allowing unknowns and omitting irrelevant sections, keeping completed tasks self-contained, and capturing decisions through Updates when the reasoning actually exists.

It also questioned whether a creation shortcut that merely copies unanswered prompts helps agents, compared with letting them inspect a template and compose a completed task first.

These are candidate ideas, not requirements. The directory, format, template categories, enforcement level, client behavior, and implementation sequence are all open.

## Expected outcome

Record a recommendation with its supporting evidence, tradeoffs, and remaining uncertainties. Explain where it agrees with, changes, or rejects the earlier proposal, so the owner can compare the reasoning.

If a change is worthwhile, outline a useful next step and the decisions that remain before implementation. A recommendation to improve guidance only, defer support, or make no change is equally valid. This spike does not commit ShipBench to shipping a template feature.

## References

- [Current convention and product spec](../../docs/spec.md)
- [Dogfood agent guidance](../AGENTS.md)
- [Project resumption and agent handoff walkthrough task](add-a-complete-project-resumption-and-agent-handoff-walkthrough.md)

## Findings (2026-12-27)

Based on the 39 live tasks on this board, current agent documentation, and drafts of the three skills the Update below plans. The archive was not read. Nothing has been tried in the owner's other projects yet, so **there is no evidence so far that skills improve tasks**, only that the need and the mechanism are plausible.

**The headings settled without a template.** Before mid-November, 2 of 18 work tasks opened with a Goal section. Since then, 7 of 9 have, usually followed by Why, Scope or Shape, and Acceptance. Agents copying recent tasks now copy a decent shape here. The risk is on boards with few tasks, or with poor early ones.

**What varies is judgment, which headings don't fix.** Nine of 27 work tasks have no section saying when the work is done, though some imply it. Separating what was seen from what was guessed matters too. [The unreadable-frontmatter bug](surface-a-task-whose-frontmatter-cannot-be-parsed-instead-of-dropping-it.md) had to correct its original report, which claimed there was no warning. An empty "Cause" heading would have invited the same wrong guess.

**One template would fit badly.** Useful descriptions here run from about 90 words to over 1,000. Small tasks read well with no headings at all.

**Updates are already strong.** Every done task but one has at least one, and the best record the option turned down and what was not verified. That is worth teaching to other projects. This board doesn't need it enforced.

**Bugs have the thinnest base.** Only one live task is tagged `bug`, so the bug skill rests on two examples and is the one most likely to need changes.

**The planned `disable-model-invocation` setting works against the test.** It keeps a skill out of the agent's context until someone types its name. The problem was seen when the owner asks for a spike in plain words, and that is when the skill would stay silent. The drafts leave it off, and each description says never to file a task the user didn't ask for. The setting is also specific to Claude Code, and skills uploaded to a claude.ai account can't carry it.

**Installing at user level misses cloud sessions.** Claude Code reads `~/.claude/skills/` only on the machine it is on. Skills saved to the claude.ai account load in cloud sessions, and in terminal sessions signed in to that account ([docs](https://code.claude.com/docs/en/skills)). The owner uses cloud sessions, so the account is the better place for the test.

**Skills are less agent-specific than the Update assumed.** `SKILL.md` with only `name` and `description` is a shared format. Codex reads it too, from `~/.agents/skills` ([docs](https://learn.chatgpt.com/docs/build-skills)). The folders and optional settings differ, but the text carries over.

**Prior art.** [Backlog.md](https://github.com/MrLesk/Backlog.md) adds configured "definition of done" items to every new task. ShipBench could do that, but fixed items on every task are the boilerplate this spike worries about, and project-wide checks already fit in a project's `AGENTS.md`.

**What was checked.** The spike and bug examples and the sample Update were written to a scratch board with the built CLI, and `validate` found no problems. That shows the format is valid, not that agents write better tasks.

## Recommendation

**Don't add templates to the convention, the CLI, or the Board. Test three skills in the owner's projects: spike, bug, and wrap-up.** How to write a good task is method, and [the plans spike](spike-plans-as-a-reading-order-over-tasks-and-building-on-top-of-shipbench-vs-inside-it.md) already settled that method belongs on top of ShipBench. No tool needs to read a template, so there is no format to agree on.

Compared with the earlier proposal:

- **Agrees:** allow unknowns, leave out sections that don't apply, keep tasks self-contained, record decisions as Updates, and compose a finished task instead of copying blank prompts.
- **Changes:** the guidance moves from repo-local template files to skills, and each kind gets one finished example instead of a form.
- **Rejects:** template files under `.shipbench/`, and later CLI or Board support for them. Nothing observed so far calls for either.

**Tradeoffs.** Skills reach only agents that load them. Copies drift once other people take them. They also depend on the agent noticing the skill applies.

**The test.** Use the skills for about two weeks in at least two other projects, one of them with few tasks. Aim for three spikes, three bugs, and three wrap-ups. For each, note whether the skill loaded without being named, what had to be fixed by hand, and anything invented to fill a section. For at least one of each kind, give the same request to a fresh session with the skill off and compare.

**What the result decides:**

- **Little difference:** drop the skills and close this with no change.
- **Clearly better:** publish them as copyable reference files. [The spec](../../docs/spec.md#platform-specific-agent-tooling) says this repository maintains such files, but it has none today.
- **Better, but agents without skills need it too:** put the same examples on a docs page as a recipe to paste into a project's root `AGENTS.md`.

**The issue-reporting spike.** The bug skill covers what a report should contain and how little to touch on someone else's board. `shipbench -C <path> task create` already writes to this board from another project. In a scratch test it added one task file and changed `layout.json`. Three questions stay with [that spike](spike-let-the-owner-s-agents-report-shipbench-issues-from-other-projects.md): how the agent learns the path, what happens in cloud sessions where this repository isn't present, and whether the `layout.json` write causes trouble while other work is in flight.

## Decisions for the owner

- Whether the draft skills match your taste, before they are used.
- After the test: drop, publish, or turn into a recipe.

## Task Updates

### 2026-09-26T20:45:01.005Z
A discussion with the owner suggested a different route than the repo-local templates in the earlier proposal: **agent skills, tested by the owner across their own projects before anything is added to ShipBench.** This is a direction to test, not a conclusion.

**The problem, as observed.** When asked to create a spike, agents often look at recent spikes to copy their format. Looking at related tasks is good behaviour, but taking the format from whatever they happen to read means a bad shape can become the standard by chance. The board already shows this. Early titles were lowercase chores or symptoms ("cleanup typecheck warnings", "updating shipbench init with new versions", "Playwright webServer aborts: astro preview now daemonizes"). Later titles describe the outcome ("Stop the Updates parser from rejecting…"). An agent that samples the early tasks copies the early style.

**The proposed split between the project and the skill:**

- The project's `.shipbench/AGENTS.md` and `config.json` stay the only source for mechanics: columns, the review gate, CLI usage, worktree rules. A skill starts by reading them and never restates them. Restating them would drift, and many rules are board-specific. For example, this board sends spikes to `backlog`, but other boards may not have a backlog column.
- The skill owns what doesn't change between projects: judgment about what each kind of task needs (spike, bug, feature), with one written-out example per kind. Agents copy examples far more reliably than they follow rules. The examples should be chosen and edited from the best existing tasks, not taken from the whole board, or they would carry the same accidents.
- The skill should say where the format comes from: read related tasks for context, decisions and `depends_on`, and take structure only from the skill.

**Why test with the owner first.** Using the skills across the owner's own projects separates what is generic from what is the owner's taste before anything becomes a public example. It also produces the "observed improvement" evidence this spike asks for. It fits the spec's position that platform-specific agent tooling lives in this repository as reference files people copy, not in the `init` scaffold.

**The planned test:** user-invoked skills (`disable-model-invocation`, so agents never file tasks unprompted) installed at user level, covering spike and bug creation plus a wrap-up step. The wrap-up step covers the Update-vs-description rule, recording decisions, filing follow-ups instead of expanding scope, and handing off to review. Feature creation, spike closure and review checking come later.

**Tension to resolve.** This spike's questions ask for support that works without any particular agent. Skills are agent-specific, which works against that. Possible answers:

- Skills are the right layer for authoring guidance, and the convention needs nothing new.
- The examples the test settles on later move into the repo as templates or AGENTS.md guidance any agent can read, and skills become thin wrappers around them.
- Both, in that order.

The personal test should show which.

Related: [spike-let-the-owner-s-agents-report-shipbench-issues-from-other-projects](spike-let-the-owner-s-agents-report-shipbench-issues-from-other-projects.md). A user-level bug skill that works from any project and files the task on this board is a candidate for the "smallest form that works" that spike asks about.

### 2026-12-27T19:09:21.655Z
Investigated and wrote up the findings and recommendation above. Drafted the spike, bug, and wrap-up skills for the owner to try. The drafts stay out of this repository until the test shows they help. Differs from the planned test in two ways, both explained in the findings: the skills go in the owner's claude.ai account instead of a user-level folder, and `disable-model-invocation` is left off. The task stays in `backlog` because the work is on an unmerged branch, and the test is still to be run.
