---
title: 'Spike: re-explore orchestration as a ShipBench feature'
status: backlog
priority: medium
tags:
  - spike
  - product
  - orchestration
related:
  - spike-explore-a-local-workbench-across-shipbench-repositories
  - copy-a-configurable-handoff-for-a-task-from-the-board-and-cli
created: '2026-12-30T17:09:00.243Z'
updated: '2026-12-30T21:09:17.572Z'
---

## Question

What, if anything, should ShipBench offer someone who has several pieces of work in flight at once, some done by agents and some by hand, and wants to stay in charge of all of it from their board?

This is about the product, for people using ShipBench in any repository. How this repository's own agents work is out of scope.

## Where this came from

The owner asked what a "ShipBench orchestrator" would look like: a control panel for supervising agents at a higher level, next to the tasks ShipBench already holds, and possibly related to [Radar](https://github.com/gmmurray/shipbench-radar), the owner's personal tool that shows several boards in one window.

**Earlier attempt:** [pull request 22](https://github.com/gmmurray/shipbench/pull/22), closed without merging. It turned this question into a parallel workflow to try, with product ideas waiting behind it. Reuse its test results, not its plan.

## What orchestration can mean

Splitting it up helps, because ShipBench already does some of it:

| Job | Today |
| --- | --- |
| What is ready, and in what order | `--available`, `depends_on`, priority |
| Telling someone what to do | `task handoff`, the task itself |
| Knowing whose turn it is | Partly: columns, and `assignee` as a plain label |
| Asking for attention | `flag` |
| Seeing work in progress when it's on another branch or in another checkout | Missing |
| Stopping two workers from taking one task | Missing |
| Starting agents, watching them, restarting them | Missing |
| Limits, retries, and approving work automatically | Missing |

## Initial findings

These are starting points to check, not conclusions.

### Tested

In throwaway repositories, with the published CLI (0.12.0, and 0.13.0 for the first one):

- **The board can be wrong without saying so.** On a fresh project, moving a task to `in-progress` in a Git worktree succeeds and changes only that worktree's copy. The main board still lists the task as available. This happens to a person on a branch just as it does to an agent.
- **Two workers can take one task.** Moving a task to `in-progress` twice succeeds both times, and the second worker isn't told.
- **`--available` returns a task that is assigned to someone else.**
- **Handing a task over takes separate commands:** one to move it, one to set the assignee, and one to add a note. A task sent back to `todo` keeps its old assignee.
- **Assignee names match exactly**, including case.
- **Writing every board change to the main checkout works locally.** Status, assignee, Updates, and flags from two worktrees showed on one board before either merged, and both merges were clean. It depends on every command naming the main checkout with `-C`, and it can't work from a separate clone.
- **Git conflicts come from two checkouts writing one task file**, and from `layout.json`. A branch that writes its own task and leaves `layout.json` out merges cleanly. [The routine work write-up](../../docs/audits/routine-work-without-a-human-gate-spike.md) has more probes, in section 3.

### From reading the code and docs

- The Board can filter by text and by flag, but not by assignee.
- The published answer to work on branches is a guide and a block of rules to paste for agents. Nothing in ShipBench enforces it.

### Observed or reported, not verified

- Other tools already run and watch coding agents, and Claude Code has a view for its own background sessions. This was a quick search, not a comparison.
- Search summaries of two studies suggested that people run about two to four agents at once, and that review grows faster than output. The studies themselves weren't read.
- The owner's daily flow in another repository is one implementing agent and one long-running agent that reviews. The owner tells the second when a task is ready.

## Ideas to argue with

- **One board that stays true while work happens in several places.** Possibly the strongest gap, because no written rule can fix it, and it matters without agents. It covers worktrees, branches, and separate clones, which may need different answers.
- **Show whose turn a task is.** Better use of `assignee`: a filter on the Board, and handing over in one step. It would also serve "waiting on my editor".
- **A guarded move,** which fails if someone already took the task.
- **Runs.** A task is what should happen, and a run is one attempt at it. ShipBench has no such idea. Does it need one, and could it be derived from Git instead of stored?
- **One list of what needs you,** on a board or across several in Radar.
- **Launching and supervising agents** from the Board, or from a separate tool built on the published packages.

## Limits to respect or challenge

- [The spec's non-goals](../../docs/spec.md#non-goals) rule out orchestration in core, and `assignee` with built-in meaning as a team feature. The spike may recommend changing them, with reasons.
- Every feature has to work for a person without an agent. Launching agents may not pass that.
- Tasks stay in the repository. State that belongs to one machine, such as a running session, may not belong in `.shipbench/`.
- ShipBench doesn't use Git to decide what is ready, and core has no Git access.

## Lines of inquiry

- Who has this problem besides the owner, and what do they do today?
- Which ideas would help someone who writes, or works on branches alone, with no agents?
- What is the smallest change that keeps the board true? Where does it fail: stale branches, squash merges, separate clones, conflicting copies?
- Would an idea improve the way this repository already works with cloud agents? [A separate spike](spike-settle-how-cloud-agents-work-on-this-repository-s-board.md) settled that workflow, and its Task Update lists what ShipBench made hard. Treat it as one real user's setup to test ideas against, not as the requirement.
- What belongs in ShipBench, what belongs in a tool built on it, and what is better left to tools that already exist?
- Do the ideas depend on each other, or can each be judged alone?

## Not doing

- Rules or trials for this repository's board.
- Building anything. Follow-up tasks come after the owner agrees with the answer.

## Expected outcome

For each job in the table above: whether ShipBench should do it, where it belongs, and why, in the terms of [What counts as a feature](../../AGENTS.md#what-counts-as-a-feature). "Do nothing" is a valid answer for any of them. An answer that amounts to telling agents what to do isn't one.
