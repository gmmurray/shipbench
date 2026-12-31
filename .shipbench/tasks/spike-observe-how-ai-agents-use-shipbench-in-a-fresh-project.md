---
title: 'Spike: observe how AI agents use ShipBench in a fresh project'
status: backlog
priority: medium
tags:
  - spike
  - product
  - agents
related:
  - spike-re-explore-orchestration-as-a-shipbench-feature
created: '2026-12-30T23:48:41.982Z'
updated: '2026-12-30T23:48:41.982Z'
---

## Question

When AI agents have to use ShipBench but can decide how, what do they do with it, and what does that say ShipBench should change, add, or leave alone?

## Who it's for

ShipBench's users, in any repository. The agents are the test subjects here, not the only audience. A change this suggests still has to help a person, unless it belongs in an optional package made for agents.

## Context

The owner suggested starting a fresh sample project and letting agents loose on it, required to use ShipBench but with latitude in how. The idea came out of asking whether agents would use an [orchestrator package](spike-re-explore-orchestration-as-a-shipbench-feature.md), and it is deliberately wider than that.

What we know about agents using ShipBench comes mostly from this repository. Its board has its own columns and long instructions, so it shows how well agents follow our rules, not what they do with ShipBench by default.

Two things to keep in mind when designing it:

- **`shipbench init` writes a detailed `AGENTS.md`.** An agent that reads it is following instructions, so what it does isn't all its own idea.
- **Requiring ShipBench shows how agents use it, not whether they would choose it.** That second question needs some runs where ShipBench is there but not required.

## How it could work

Everything below is a proposal to adjust after the first run.

**The project.** A new throwaway repository, set up with the published CLI and plain `shipbench init`, with no rules copied from this board. Give it a goal big enough for about ten tasks and leave the planning to the agents. Script the same events into every run:

1. One session plans and starts the work.
2. It stops partway, and a new session with no memory of it carries on.
3. Two workers run at the same time.
4. The goal changes midway.
5. Something comes up that only the owner can answer.

A board matters most at these moments. One uninterrupted session may never need it.

**The prompt.** Say what to build, and that work must be tracked in ShipBench in whatever way seems useful. Don't name commands, columns, flags, or the behavior we hope to see.

### What to record

- Every CLI call, with its arguments, result, time, and worker, including calls that failed.
- Every change to `.shipbench/`, including edits made by hand instead of through the CLI.
- Session transcripts, the code history, and the prompt, model, and tool versions used.
- Where tracking lives outside ShipBench: a `TODO.md`, the agent tool's own task list, or notes in chat.
- Whether the board was true at each of the five moments, checked against the code.
- Time and tokens used, and how often a person had to step in.

### What to look for

- Which features get used, ignored, misunderstood, or worked around.
- Commands or fields agents try that don't exist. These are the clearest hints of a missing feature.
- Conventions agents invent, such as tags, extra columns, or a format for Updates.
- Whether the second session recovers from the board alone, and what it gets wrong.
- What two workers do to avoid each other, and whether it works.

### What to vary

Change one thing at a time from a baseline of the scaffolded board and the prompt above:

| Vary | Why |
| --- | --- |
| The wording of the prompt, with the same meaning | Shows whether a behavior came from our phrasing |
| Instructions: full scaffolded `AGENTS.md`, or only a line saying the CLI exists | Separates what we taught from what agents do unprompted |
| ShipBench required, or only present | Separates how from whether |
| The model or agent tool | Shows whether a behavior belongs to one of them |
| The kind of project: an app, or something without code such as a short guide | Shows whether it holds outside software |

### Telling a pattern from chance

- **Write predictions down first**, including what would prove each one wrong.
- **Treat the first runs as a source of ideas only.** Test an idea on new runs, not on the ones that suggested it.
- **Repeat each setup at least three times**, and report counts ("4 of 6 runs") along with the runs that disagree. This is enough to spot strong patterns, not to measure rates.
- **Call it a pattern** only if it appears in most repeats, under both wordings. Say so if it appears with only one model or tool.
- **Decide what counts before reading transcripts**, and have someone other than the agent that ran the session check a sample.
- **Keep every run**, including failed and boring ones.

### Limits on time and cost

- **Pilot:** two baseline runs. Use them to fix the recording and measure what a run costs.
- **Then stop** and give the owner the pilot's findings, the cost per run, and a proposed total. Continue only if the owner agrees.
- **Main round:** at most 18 runs, which is the baseline and five variations, three times each. Drop variations before dropping repeats.
- **Each run:** a time and token cap set from the pilot. A run that hits the cap is a result, not something to restart.
- **Isolation:** a scratch repository with no publishing credentials and nothing to deploy.

## Lines of inquiry

- Do agents keep the board true without being told to, and when does it slip?
- What do they improvise for coordination? Compare it with the ideas in the [orchestrator spike](spike-re-explore-orchestration-as-a-shipbench-feature.md).
- Which problems would a person have hit too, and which only affect agents?
- Does the scaffolded `AGENTS.md` help, or is some of it ignored?
- Is this worth keeping as a repeatable check for later ShipBench releases?

## Not doing

- Ranking models or agent tools.
- Changing ShipBench or the scaffold during the runs. Findings become proposals afterwards.
- Treating what agents do as proof of what people need.

## Expected outcome

A write-up in `docs/audits/` with the setup, the counts, and what the runs can't tell us. For each pattern, say whether ShipBench should respond, and where the answer belongs, in the terms of [What counts as a feature](../../AGENTS.md#what-counts-as-a-feature). "Agents manage fine, change nothing" is a valid answer. So is "the pilot showed this method doesn't work".
