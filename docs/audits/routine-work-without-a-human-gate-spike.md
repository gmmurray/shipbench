# Routine work without a human gate: spike

**Date:** 2026-12-27
**Task:** `spike-run-routine-work-from-todo-to-done-without-a-human-gate`
**Scope:** what a board needs so that routine tasks go from `todo` to `done`
with no human step, while everything else still waits for the owner. The program
that dispatches the work is out of scope.
**Method:** probed with the CLI built at `06964ad` in throwaway repositories
with two clones, a `review` column, and parallel branches. Compared against this
board's live done tasks and the CI history of `main`. Archived tasks were not
read. No real unattended run was observed.

> **Note, 2026-12-30:** the verdict below answers how to run this repository's
> board, not what ShipBench should offer its users. The trial rule it led to was
> removed before any task used it. The probe results in section 3 still stand.
> The product question continues in
> [a new spike](../../.shipbench/tasks/spike-decide-what-shipbench-offers-for-work-that-can-finish-without-a-review.md).

---

## Verdict

**A board can run this way today. ShipBench needs a documented recipe, not a
feature.** Tags, `flag`, Updates, and the existing queries cover it.

The recipe rests on two rules:

1. **The owner says up front which tasks are routine**, with a `routine` tag
   added when the task is promoted to `todo`. No tag means today's review gate.
2. **Whoever finishes the task can escalate it but never exempt it.** They may
   remove the tag and send the task to `review`. They may not add it.

Start with a strict meaning of routine. On this board that frees few tasks
(section 2), so the first trial tests the mechanics more than it saves time.

---

## 1. The workflow

1. The owner promotes a task to `todo` and tags it `routine`.
2. One dispatcher claims it (`in-progress`) and pushes the claim before work
   starts.
3. The work happens on a branch, with a Task Update that says what was verified.
4. If every close condition holds, the branch's last commit moves the task to
   `done`. Whoever did the work merges it once its checks pass, so the work and
   its status land together with no human step.
5. If any condition fails, whoever finished removes `routine`, flags the task,
   and leaves the pull request open with `Needs review:` in its title. The work
   goes through review as it does now.

**Close conditions.** All of them:

- every acceptance criterion was checked, and the Update says how;
- the required checks passed on the branch;
- nothing was added beyond the description;
- no decision was made that the description left open;
- the diff touches nothing on the project's owner list.

The owner list is each project's own. For this repository, a strict one is:
anything that needs a changeset, public copy, the scaffold or convention,
dependencies, workflows, and release setup. Spikes are never routine, because
their result is a decision.

Because an escalated task loses its tag, the owner gets two lists. Only the pull
requests come from outside the board:

| Question | Query |
| --- | --- |
| What needs me? | `task list --flagged`, the `review` column, and open pull requests titled `Needs review:` |
| What closed without me? | `task list --status done --tag routine` |

---

## 2. How much is routine here

25 of the live done tasks have their own `complete <slug>` commit. Checked
against the strict list:

| Result | Tasks |
| --- | --- |
| Shipped a changeset, so users can see the change | 19 |
| No changeset, but public copy or a spike | 2 |
| Routine | 4 |

The four, by my reading, are the CLI module split, the comment cleanup, the derived e2e page
list, and stamping the scaffold files.

Path rules decide this better than size or priority do. The module split changed
over 12,000 lines and was routine. Several small tasks changed what users see.
The Updates also show why: agents often settle names, flags, and output shapes
while implementing, which are the choices an owner wants to see.

**The way to free more is a review per release.** User-visible work already
passes a second human step here, since nothing publishes until the owner merges
the version pull request. If the owner reviewed what closed since the last
release at that point, user-visible tasks with settled descriptions could also
be routine. That depends on a good way to review a release, which is a question
for the
[Git history spike](../../.shipbench/tasks/spike-make-project-reasoning-and-implementation-reviewable-through-git-history.md).

---

## 3. What the probes showed

| Question | Result |
| --- | --- |
| Does a task in `review` satisfy `depends_on`? | No. Dependents stay blocked until `done`, so the gate stalls whole chains, not only one card. |
| Two agents claim one task in the same checkout | Both `task move` calls succeed. Neither is told. |
| Two agents claim one task from separate clones | The second push is rejected, and pulling conflicts on the task file. The push works as the claim. |
| Two parallel branches each move their own task to `done` | The second merge conflicts in `layout.json`. |
| The same, leaving `layout.json` out of the commits | Both merge cleanly and `validate` passes. Stale layout entries are allowed. |
| `main` writes to a task while its branch is open | The merge conflicts on the task file, `done` on the branch or not. |
| Reopening a `done` task whose dependent has started | The dependent stays `in-progress` with no warning in `validate` or `--blocked`. `task graph <slug>` shows it. |
| A flagged task in `--available` | Still returned. With `--limit 1` it can be the only result, so a simple loop stops there. |
| Moving a flagged task to `done` | The flag stays. |

---

## 4. Answers to the task's questions

**Escalation.** `flag` is enough. The reason is the summary and a Task Update
holds the full question, as this board already does. The catch is where the flag
is written. On a branch it stays invisible to the board until the branch merges,
and an escalated branch is one that shouldn't merge yet. Writing the flag on
`main` instead conflicts with the branch (section 3). So the pull request carries
the signal until then, through its title, and the agent's final message repeats
it. GitHub won't notify the owner of a pull request opened under their own
account, so the title helps only when they look.

**Whose turn it is.** No new column. Returned work goes to `todo` with
`changes-requested`, which the
[review-gate recipe](../../apps/site/src/content/docs/recipe-review-gate.md)
already covers. Keep it a habit for templates. Under this workflow most fixes
happen on the branch before anything reaches `review`, so returned cards should
get rarer.

**Limits.** One round of requested changes. If the second review still fails,
flag the task and stop. The review Updates already record the rounds, so no
counter field is needed. A reviewer may ask only for what the description
requires. Anything more becomes its own `backlog` task, linked with `related`.
If it has to go into this task, the task is no longer routine.

**Concurrency.** Use one dispatcher, or treat the pushed claim as the lock: if
the push is rejected, drop the claim and pick another task.

**Status on a branch.** The worktree rules forbid it, because they assume the
owner writes status after the merge. An unattended pull request has nobody to do
that. Here `done` on the branch is safe if it is the branch's last commit,
`layout.json` stays out, and nothing writes that task on `main` meanwhile. This
is an exception for `routine` tasks only. PR 18 also closed its own task on the
branch, at the owner's request.

**What `done` means.** Merged with its checks green. For work committed straight
to `main`, it means the checks passed locally before the commit.

**A failure after the merge.** Open a new high-priority task in `todo`, with
`related` pointing at the likely cause, and flag it if the first fix fails.
Don't reopen the finished task: the commit that turns `main` red is often not
the cause, and dependents may have started.

This board has a real example. The new Upgrading docs page broke a site browser
test, and the Site E2E workflow on `main` was red from 2026-11-24 to 2026-12-25.
Two later pushes of unrelated work failed on the same test. The human gate
didn't catch it, and no live task mentions it before the fix. Two agents then
fixed it separately, and the fixes conflicted. A task filed on the first red run
could have prevented both the long red spell and the duplicate fix.

---

## 5. Gaps

| Gap | Kind | What to do |
| --- | --- | --- |
| No page describes this workflow | Documentation | A recipe beside the review gate, written after a trial |
| The worktree rules forbid the status write this needs | Documentation | State the exception in the recipe |
| `--available` can't leave out flagged tasks | CLI, optional | A filter such as `--unflagged`. JSON already carries `flag`, so wait until a trial shows it matters |
| What counts as routine | User's setup | An owner list in the project's `AGENTS.md` |
| Claims, dispatch, retries, filing red-build tasks | User's setup | Outside ShipBench |
| Merging only on green | User's setup | The rule tells whoever merges to read the checks. Required checks on `main` add a backstop, with catches (below) |
| A flag set on a branch doesn't reach the board | User's setup | `Needs review:` in the pull request title, and the final message |

Nothing needs a new field, status, or config block. Handoff templates also stay
as they are, since `task handoff --tag routine` already builds the query a
dispatcher needs.

### Required checks on this repository

`main` has none today, and auto-merge is off. What fits:

- **Require `typecheck, lint, test`.** It runs on every pull request.
- **Don't require `Playwright (chromium)`.** It is path-filtered, and GitHub
  leaves a required check that was skipped this way
  [pending, which blocks the merge](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks).
  The rule covers it instead: if it ran, it has to pass.

Two things would break without a bypass for the repository admin:

- **Direct pushes to `main`.** GitHub wants the checks to have
  [passed before the push](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
  CI runs only on pull requests and on `main` itself, so a new local commit would
  never qualify. Most work on this board lands that way.
- **The version pull request.** Its CI run is often held for manual approval or
  ends before any job starts, so the required check would be missing.

The bypass has a cost. Agents here act through the owner's GitHub account, so it
covers them as well. Required checks would then guard against accidents through
the normal merge button, not against an agent that ignores the rule. That is why
the rule has to stand on its own. None of this was tested by changing the
settings.

---

## 6. The block to try

For a project's agent instructions. This board had its own version, which named
its checks, until the trial ended. The block replaces "never move a task to `done`"
and leaves the rest of the review gate in place.

```text
## Routine tasks

A task tagged `routine` may go to `done` without the owner. Only the owner adds
that tag. Every other task goes to `review`.

Close a routine task only if all of these are true:
- You checked every acceptance criterion, and a Task Update says how.
- The project's checks pass on your branch.
- You added nothing beyond the description, and made no decision it left open.
- The diff touches nothing on this list: <the project's owner list>.

To close it, move it to `done` in your branch's last commit and leave
`layout.json` out of the commit. You may then merge it yourself, once the branch
is up to date with `main` and every check on its latest commit has passed.

If any condition fails, don't merge. Undo the move to `done`, remove the
`routine` tag, flag the task with a one-line reason, and put the detail in a
Task Update. The board can't show that flag until the branch merges, so start
the pull request's title with `Needs review:` and say why in your final message.

If a second review still finds problems, escalate the same way and stop.
If the build on `main` fails, create a high-priority task for it. Don't reopen
a finished one.
```

---

## 7. For the Git history spike

- **The main reader is an owner catching up** on tasks that closed without them,
  over a release or since a date. The tag query gives the list but has no
  "since", and it doesn't show the changes.
- **One commit per task made this spike's count possible.** 7 of the 32 live
  done tasks have no matching `complete <slug>` commit, so commit messages alone
  aren't a reliable link from a task to its work.
- **Git can't show who closed a task.** An agent committing with the owner's
  identity looks like the owner. The kept `routine` tag records it instead.
- **What the owner needs per task** is the decisions made, how it was verified,
  and the diff. Only the Updates hold the first two.
