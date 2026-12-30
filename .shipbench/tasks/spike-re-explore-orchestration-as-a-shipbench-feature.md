---
title: 'Spike: find what coordinating agents needs beyond a board'
status: backlog
priority: medium
tags:
  - spike
  - product
  - orchestration
related:
  - spike-explore-a-local-workbench-across-shipbench-repositories
  - copy-a-configurable-handoff-for-a-task-from-the-board-and-cli
  - spike-observe-how-ai-agents-use-shipbench-in-a-fresh-project
  - spike-decide-what-shipbench-offers-for-work-that-can-finish-without-a-review
  - spike-settle-how-cloud-agents-work-on-this-repository-s-board
created: '2026-12-30T17:09:00.243Z'
updated: '2026-12-30T23:48:54.690Z'
---

## Question

What does coordinating several agents need that a board can't provide, and what is the smallest optional package that provides it?

The working name is `@shipbench/orchestrator`. It would coordinate tasks, not run agents. "A board is enough" and "existing tools already do this" are both valid answers.

## Who it's for

ShipBench's users who run several agents at once, in any repository, with whichever agent tool they like. How this repository's own agents work is out of scope.

The package may be openly for agents. The owner accepts that this goes against ShipBench's usual focus. Core, the CLI, and the Board stay useful without agents and without the package.

## Context

**What the owner wants:** to orchestrate tasks in a way that suits agents, so that people can use their own agent orchestrator alongside ShipBench. The open question is where existing board features stop being enough, and what agent-driven development needs beyond them.

**The working distinction:** a board records the plan, at the pace of a person who looks, decides, and moves a card. An orchestrator would manage work while it is happening, when several agents change things every few minutes and nobody is watching. The spike should test this, not assume it.

**Earlier attempt:** [pull request 22](https://github.com/gmmurray/shipbench/pull/22), closed without merging. It turned this question into a parallel workflow to try. Reuse its test results, not its plan.

**Suggested order:** run [the spike on how agents use ShipBench](spike-observe-how-ai-agents-use-shipbench-in-a-fresh-project.md) first. It shows what agents do without an orchestrator, which is the evidence this one lacks.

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

- [Symphony](https://github.com/openai/symphony) takes tasks from an issue tracker and runs an agent on each. The tracker is described as replaceable, so a ShipBench board might fill that role. [Kandev](https://github.com/kdlbs/kandev) combines a board, agents, and review in one app. [Vibe Kanban](https://github.com/BloopAI/vibe-kanban) did something similar, and its README says it is shutting down. This was a quick look, and none of them were run.
- [The spike on this repository's cloud workflow](spike-settle-how-cloud-agents-work-on-this-repository-s-board.md) lists, in its Task Update, what ShipBench made hard for cloud agents. That is one setup's evidence, not the requirement.
- Claude Code has a view for its own background sessions.
- Search summaries of two studies suggested that people run about two to four agents at once, and that review grows faster than output. The studies themselves weren't read.
- The owner's daily flow in another repository is one implementing agent and one long-running agent that reviews. The owner tells the second when a task is ready.

## Ideas to test

None of these are decided. Each needs a real situation where the board fails, and a check that a smaller fix wouldn't do.

| Idea | What it would do | Why it might not be needed |
| --- | --- | --- |
| Leases | A task goes back in the queue if its worker goes quiet | A move that fails when the task is already taken may be enough |
| Attempts | Each try at a task keeps its own history and result | Git branches and Task Updates may already show this |
| Enforced rules | Limits how many tasks run at once, and which must stop for review | The agent tool may already do it. Overlaps with [work that can finish without a review](spike-decide-what-shipbench-offers-for-work-that-can-finish-without-a-review.md) |
| Live answers | A worker asks for its next task and gets one, reserved, with its context | `--available` and `task handoff` cover the parts, without the reservation |
| An inbox | Shows the owner only the decisions that need a person | `flag` and a `review` column cover some of it |

**Some gaps may belong in ShipBench itself.** A guarded move, handing over in one step, filtering the Board by assignee, and a board that stays true across worktrees would help a person working on several branches with no agents. Sort these out first and list them separately, so the package isn't built around gaps that core or the CLI should close.

## Would agents actually use it?

This is the biggest risk, so answer it before designing much.

1. **Look for the need.** In the sample project runs, did agents collide, lose work, or invent their own claims and logs? If they didn't, the case is weak.
2. **Find out who would call it.** It could be the agent, through a command or an MCP server, or the orchestrator that launches the agent. Check what two or three current tools can connect to, and what they already coordinate themselves.
3. **Try a throwaway prototype** of the one or two ideas with the best evidence. Give the same work to agents with the board alone, with the prototype available but not mentioned, and with one line saying it exists. Use the repeats and limits from the sample project spike.
4. **Measure use and benefit separately.** For use: do agents find it, keep using it after the first call, release what they reserve, or go around it? For benefit: is there less duplicated or lost work, and does the owner step in less often?

**Reasons to stop:** agents use it only when reminded at every step, the board alone does about as well, or the tools people already use do the same job.

## Limits to respect or challenge

- It doesn't start, watch, or restart agents. That stays with the user's own tool.
- Tasks stay in the repository, and the package is not a second place to store them. Short-lived state, such as a lease, probably belongs on the machine, not in `.shipbench/`. Decisions and results go in the task files.
- Start with one machine. A separate clone only knows what was last pushed, so remote work is best effort.
- [The spec's non-goals](../../docs/spec.md#non-goals) rule out orchestration in core. An optional package may fit within that, but [the architectural boundaries](../../AGENTS.md#architectural-boundaries) say there is no orchestration layer and that every feature works for a person. If the answer is to build it, say how both documents should change.
- Core has no Git access, and ShipBench doesn't use Git to decide what is ready.

## Lines of inquiry

- Play out a session with two workers and a reviewer, using only today's board. Where exactly does it break?
- Which failures need something that runs or remembers between commands, and which need only a better command?
- Does the package need a running process, or can it work from files and commands?
- Where does it fail: a crashed worker, two worktrees, a stale branch, a separate clone?
- Would connecting ShipBench to an existing orchestrator give users the same thing for less?
- How does it relate to [Radar](https://github.com/gmmurray/shipbench-radar), the owner's tool that shows several boards in one window?

## Not doing

- Rules or trials for this repository's board.
- Launching or supervising agents.
- Shipping anything. A prototype is for the test and gets thrown away. Follow-up tasks come after the owner agrees with the answer.

## Expected outcome

- For each idea in the table: build it, leave it out, or put it in core, the CLI, or the Board instead, with the evidence.
- A recommendation to build the package, connect to an existing tool, or do neither. If it's to build, describe the smallest first version and what a user would do with it.
- What the test says about whether agents would use it, including what it couldn't show.

An answer that amounts to telling agents what to do isn't one. See [What counts as a feature](../../AGENTS.md#what-counts-as-a-feature).

## Task Updates

### 2026-12-30T23:48:42.186Z
Rewrote the question after talking it through with the owner. The owner wants to orchestrate tasks, not agents, so people can use their own agent orchestrator alongside ShipBench. The owner expects this to become an optional package, and accepts that it goes against ShipBench's non-agent focus. The earlier version asked more broadly what to offer someone with several pieces of work in flight. Those ideas are kept as gaps that may belong in ShipBench itself.
