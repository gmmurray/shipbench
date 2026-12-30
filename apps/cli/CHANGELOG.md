# shipbench

## 0.14.0

### Minor Changes

- f50cd77: Start a task from a template. Add Markdown files to `.shipbench/templates/`, then pick one in the board's New task dialog or run `shipbench task create "Title" --template bug`. The file's text becomes the description, and optional frontmatter sets a starting `status`, `priority`, `assignee`, or `tags`. Anything you set yourself wins.
  
  On the board, a task created from a template opens with its description ready to edit. `shipbench task templates` lists the templates, and `shipbench validate` reports any that can't be used.
  
  Projects without the folder see no change. The `AGENTS.md` and `README.md` that `shipbench init` writes now describe templates; existing projects can [merge in the new text](https://shipbench.dev/docs/upgrading/).

### Patch Changes

- Updated dependencies [f50cd77]
  - @shipbench/board@0.14.0

## 0.13.0

### Minor Changes

- b96829e: `shipbench board` has a **Settings** view in its header. It shows every value in `.shipbench/config.json` and whether the file sets it or it's a default. You can edit the handoff templates there, with a live preview of the text they copy, along with the project `name` and `done_display.max`. The pencil button beside "Copy handoff" and "Next handoff" opens its template.
  
  An edit writes only that key to `config.json` and leaves the rest of the file as written. Review and commit it like any other change. Columns, priorities, and custom fields are shown but stay file-only, because task files name those values.
- 0185f0a: `shipbench task list` groups tasks under a heading per column with a count, as a Markdown list that also reads well pasted into a chat. With no filters, the done column shows only its count; `--status done` lists it. `--available`, `--blocked`, and `--archived` print one list in their own order.
  
  **Breaking:** text output no longer has one `[status] title (slug)` line per task, and it leaves out slugs. Pass `--oneline` to get the previous format. `--json` is unchanged.
- 2d35b9a: The `.shipbench/README.md` that `shipbench init` scaffolds now says that task files change often while work is underway, and that a dev server or build tool that reacts to those writes should exclude `.shipbench/`. It gives Tailwind CSS v4's `@source not` and Vite's `server.watch.ignored` as examples. If your page reloads every time a task changes, the [Quickstart](https://shipbench.dev/docs/quickstart/) has the snippets.
  
  Existing projects keep their current file. Merge the new template in as described in [Upgrading](https://shipbench.dev/docs/upgrading/).

### Patch Changes

- Updated dependencies [b96829e]
  - @shipbench/board@0.13.0

## 0.12.0

### Minor Changes

- 7f06859: New `shipbench task handoff <slug>` prints the text you paste when handing a task to an agent, a person, or yourself later. Without a slug it prints a handoff for finding the next task, whose `{{query}}` is a `task list --available` command narrowed by the same filter flags `task list` takes. It composes with launching an agent: `claude "$(shipbench task handoff build-api)"`. `--json` prints `{ kind, slug?, text }`.
  
  The text comes from a new `handoff` block in `config.json`, with a `task` and a `next` template. Write how you work into them. The defaults point at `.shipbench/AGENTS.md` and the task file. A template can be an array of lines. `shipbench validate` warns about a placeholder a template does not fill.
  
  The board copies the same text: "Copy handoff" in a task's detail view, and "Next handoff" in the header, carrying the board's search and Flagged filter.
  
  `shipbench init` scaffolds the block in `config.json` and describes it in `README.md`.
- c642d38: The `.shipbench/AGENTS.md` that `shipbench init` scaffolds no longer lists your columns and priorities. It used to copy the default values into its Field Rules and Operations sections, so once you added a column or renamed a priority the file contradicted `config.json`. It now points agents at the config fields instead: `columns[].id`, `priority.values`, `priority.default`, `default_column`, and `done_column`. It also stops treating `in-progress` as the column that means work has started, because that is only a default column name.
  
  The file also tells agents that a task tagged `getting-started`, like the welcome task, is onboarding for whoever set up the board. Agents shouldn't pick it up or delete it.
  
  Existing projects keep their current file. Merge the new template in as described in [Upgrading](https://shipbench.dev/docs/upgrading/).
- d076160: New `shipbench task batch --file <path>` creates several tasks from one Markdown file in a single validated write. Write each task the way a task file is written: a `---` frontmatter block, then its description. Give an entry a `key`, and `depends_on` or `related` in another entry can name it before the task has a slug. The `--json` output maps each key to the slug it became.
  
  Every entry is checked before anything is written, so one invalid entry or dependency cycle rejects the whole file, and the error lists every problem by entry and line. `--dry-run` runs the same checks without writing.
  
  Newly scaffolded `AGENTS.md` files list the command under Operations.

### Patch Changes

- Updated dependencies [7f06859]
  - @shipbench/board@0.12.0

## 0.11.0

### Minor Changes

- 1f18306: New `shipbench validate` checks a project's structure after hand edits, a merge, or a batch of agent changes, and writes nothing. It reports problems in `config.json`, `layout.json`, and each task file, grouped by file, with a repair command where one exists. Beyond the warnings `task list` prints, it finds dependency cycles of any length, a slug used both live and in the archive, non-`.md` files in `tasks/`, and unknown config keys. `--archived` adds the archive; `--json` prints only the report on stdout.
  
  It exits `0` when nothing is an error, `1` when anything is, and `2` when it cannot run. Warnings, such as a preserved unknown field, do not fail it.
  
  Task read warnings now also cover a missing `title`, a malformed `created` or `updated`, non-list `tags`, and a task that depends on or relates to itself. `task edit` now repairs a `tags`, `depends_on`, or `related` value that isn't a list, instead of failing or ignoring the request.
  
  The `.shipbench/AGENTS.md` that `shipbench init` writes now lists the command. Existing projects keep their file.
- ab3e411: The board's detail view now renders task descriptions and Task Updates as GitHub Flavored Markdown, so a task reads the same on the board as on GitHub. Strikethrough, tables, task lists, footnotes, and bare URLs all render.
  
  Wide tables scroll sideways inside the detail pane. Task-list checkboxes are read-only. A bare URL opens in a new tab, the same as any other external link.
- cf16cf8: After you follow a link from one task to another in the board's detail view, a "Back to *<task title>*" button takes you back to the task you came from, and you can keep going back along the chain. Links in descriptions, Task Updates, and the Related list all count. j/k doesn't add to the trail, and going back skips a task that has since been archived or deleted.
  
  In `shipbench board`, the open task is now part of the URL (`?task=<slug>`). The browser's back and forward buttons move between tasks and the board, a reload keeps the open task, and a link to a task that no longer exists opens the board.
  
  `createBoard` and `<Board>` take a new `navigation` option for hosts that want the open task in their own URL: a starting task, a callback when the board navigates, a way to select a task from outside, and an optional `back`. Without it, the board leaves `window.history` and the URL alone, as before.
- 268f0ae: In the board's detail view, Ctrl+Enter (Cmd+Enter on macOS) now adds a new Task Update or saves an edited one, the same shortcut the new-task dialog already takes. Plain Enter still starts a new line.
- 25fe697: Running `shipbench init` on an existing project now also names a scaffolded `.shipbench/README.md` or `.shipbench/AGENTS.md` that carries no version stamp, which is every file written before this release. Whenever it names a file, it links to [Upgrading ShipBench](https://shipbench.dev/docs/upgrading/), which explains how to bring the file up to date by merging in the new template, keeping your edits. The scaffold's stamp line links to the same page.
- 3d8c580: `shipbench init` now starts `.shipbench/README.md` and `.shipbench/AGENTS.md` with a comment recording the ShipBench version that wrote them, such as `<!-- shipbench-scaffold 0.11.0: … -->`. Keep that line when you edit either file. It identifies the exact template the file started from, which `npx shipbench@<version> init` can regenerate, so you can tell your edits from template changes after an upgrade.
  
  Running `init` on an existing project still writes nothing. It now also names each of the two files whose stamp records a version other than the one you're running. Files written by earlier versions carry no stamp and aren't mentioned.

### Patch Changes

- Updated dependencies [ab3e411]
- Updated dependencies [cf16cf8]
- Updated dependencies [268f0ae]
  - @shipbench/board@0.11.0

## 0.10.0

### Minor Changes

- b9c1961: `shipbench task archive` now warns when live tasks link to the task it archives. The warning names those tasks and where the archived file is now. Archiving still goes ahead, and nothing is rewritten. A bulk `task archive --done` skips links between tasks archived in the same run, since those still resolve.
  
  The board now opens a linked task from a bare link such as `[the decision](choose-a-store.md)`, which is how most task bodies link to each other. Before, it only recognised `./choose-a-store.md`. A link to a task that has been archived now points at its file in `tasks/archive/`, and a link that names the archive opens the task if it has been restored.
  
  The `.shipbench/AGENTS.md` that `shipbench init` writes now recommends recording a linked task in `related` as well, because a slug keeps resolving after either task is archived. Existing projects keep the file they have.

### Patch Changes

- Updated dependencies [b9c1961]
  - @shipbench/board@0.10.0

## 0.9.0

### Minor Changes

- 64b7c27: `shipbench task list`, `shipbench task search`, and `shipbench board terminal` take `--exclude-tag`. It leaves out any task carrying one of the listed tags, so `task list --available --exclude-tag plan` returns ready work without the tasks that aren't work items. It takes comma-separated or repeated values, matches case-insensitively, and combines with every other filter. Unlike `--tag`, which keeps tasks carrying every listed tag, one match is enough to drop a task.
  
  The `.shipbench/AGENTS.md` that `shipbench init` writes now describes the flag. Existing projects keep the file they have.
- 08ab2d1: `shipbench task graph <slug>` shows the dependency chain around one task instead of the whole graph: what it waits on, what lies behind those blockers, and what finishing it would unblock. `--blockers` and `--dependents` limit it to one side, and `--depth <n>` bounds the walk. When `--depth` cuts a branch, the output says so. Readiness matches `task list --available`, so an archived dependency counts as satisfied with or without `--archived`, which only decides whether the walk continues through archived tasks. Interactive terminals get a tree, and redirected output and `--json` get JSON. `shipbench task graph` with no slug is unchanged.
- 391fbfc: Every `shipbench task` command now accepts `--json`. `task get` used to reject it as an unknown option, even though its output is already JSON. It now accepts the flag and prints the same output either way.
  
  The commands that write a task (`move`, `comment` and its `edit` and `delete`, `flag`, `unflag`, `archive`, and `unarchive`) print the resulting task on stdout with `--json`, in the `task get` shape, instead of the confirmation on stderr. `task archive --done --json` prints an array of the archived tasks, and `task delete --json` prints `{ "slug": "<slug>", "deleted": true }`. Without `--json`, output is unchanged.
  
  The `.shipbench/AGENTS.md` that `shipbench init` writes now mentions the flag. Existing projects keep the file they have.
- 37f2e13: Tasks can point at related work without depending on it. The optional `related` field lists other tasks' slugs, live or archived. It never affects `--available`, `--blocked`, archiving, or `task graph`.
  
  `task create` takes `--related`. `task edit` takes `--related`, `--add-related`, `--remove-related`, and `--clear-related`, applied in the same validated write as the other edits. Removing a link that the other task's file records is rejected, and the error names the task to edit.
  
  `task list --json` adds `related` and `related_tasks` to each task, and `task search --json` adds `related_tasks` to each match. `related_tasks` covers both directions and gives each target's title, status, and whether it is archived. The board's detail view edits the field and shows associations recorded on other tasks as read-only.
  
  **Breaking:** scripts that compare `task list` or `task search` JSON objects exactly will see the new keys.
  
  The `.shipbench/AGENTS.md` that `shipbench init` writes now describes the field. Existing projects keep the file they have.

### Patch Changes

- 2b739d7: The `.shipbench/AGENTS.md` that `shipbench init` writes now tells agents that commands work from any subdirectory of the board, and that `-C <path>` names a board's directory exactly. Existing projects keep the file they have; add the line by hand if you want it.
- Updated dependencies [37f2e13]
  - @shipbench/board@0.9.0

## 0.8.0

### Minor Changes

- d17cd52: Commands now find the nearest board at or above the current directory, the way `git` finds its repository. `shipbench task list` from `src/` reads the board at the project root instead of failing with a raw `ENOENT`. The search stops at the first `.shipbench/` directory and at the top of the Git checkout, including a linked worktree, so it never reaches another checkout's board. When the board was found above the current directory, commands that change a task print `Using .shipbench/ from <path>` on stderr; stdout and `--json` output are unchanged.
  
  `-C <path>` still names a board exactly and never searches. `init` still creates its board where it runs, and now notes when a board already exists above it in the same checkout. With no board found, every command prints `No .shipbench/config.json found ... Run shipbench init first.`, naming where it looked.
- 0f38185: `shipbench connect` and `shipbench init --harbor` are removed. ShipBench Harbor, the hosted client they connected a repository to, was retired before it launched, so neither command had a working destination. The CLI now makes no outbound network requests.
  
  **Breaking:** scripts that call `shipbench connect` now fail with an unknown-command error, and `shipbench init --harbor <url>` fails with an unknown-option error. Drop the call, or run plain `shipbench init`. Exit codes 3 and 4, which only the connect request used, no longer occur.
  
  `init` refusals now read `ShipBench files were not modified.` without the old note that Harbor was not contacted. The `README.md` that `shipbench init` scaffolds no longer lists Harbor among the ways to work with the board.

### Patch Changes

- @shipbench/board@0.8.0

## 0.7.1

### Patch Changes

- 2462ab2: `task create --tags` now accepts the flag more than once, like `task edit --tags` and `--depends-on`. `--tags a --tags b` used to keep only `b`; it now writes both. Tags that differ only by case are kept once, matching `task edit --tags`.
- @shipbench/board@0.7.1

## 0.7.0

### Minor Changes

- 63adb7c: Tasks can be flagged for attention without moving them. `shipbench task flag <slug> [reason]` sets a flag with an optional one-line reason, and `shipbench task unflag <slug>` clears it. What a flag means is your project's call. Nothing clears it for you, including moving the task to done.
  
  `task list`, `task search`, and `board terminal` take `--flagged`. Text output from `task list` and `task search` ends a flagged task's line with `— flagged: <reason>`, and `task search --json` adds `flag` to a flagged match. The terminal board marks flagged rows with `!` and counts them on the status line. On the browser board, flagged cards stand out, columns count them, and a header toggle shows only flagged tasks.
  
  `shipbench init` documents flags in the `AGENTS.md` it scaffolds.

### Patch Changes

- 63adb7c: Clearing a task's priority or assignee on the board served by `shipbench board` now saves. Before, the field emptied and then came straight back, because the change never reached the file.
- b58fe35: `shipbench task show <slug>` now works as an alias of `task get`.
- Updated dependencies [63adb7c]
  - @shipbench/board@0.7.0

## 0.6.0

### Minor Changes

- b741ea0: The board now asks before you leave a task with unsaved text in the description, the Task Updates box, or an update you're editing. Every way out of the task asks first: the back button, the breadcrumb, previous and next, `j`/`k`, a link to another task, the archive, and Escape. "Keep editing" leaves everything as it was, and "Discard" continues where you were going. With nothing unsaved, you leave at once as before.
  
  While text is unsaved, reloading or closing the tab also shows the browser's leave prompt. The board adds that prompt only while something is unsaved, so an embedding page's unload behavior is otherwise unchanged. Read-only boards have no editors and never ask.
- ebd3305: A page that embeds the board can now fit it under its own app bar or inside a panel by setting two CSS custom properties on the mount element or any ancestor. `--sb-viewport-h` is the height the board treats as its viewport, and defaults to `100vh`. `--sb-sticky-top` is where the board's sticky header and detail panel stop, and defaults to `0px`. With neither set, the board looks exactly as before.
- e0963cf: The board's search box has a clear button while it holds text, and Escape in a non-empty search box clears it too. Either way the full board comes back at once, without the usual search delay, and focus stays in the box so you can type a new query.
  
  When a task is open, Escape in a non-empty search box clears the search first. The next Escape closes the task as before. Read-only boards get the same control.
- a9ff486: The board's search box now finds tasks by their descriptions and Task Updates, as well as their titles, slugs, assignees, and tags. It matches the way `shipbench task search` does: every term, or double-quoted phrase, has to appear somewhere in the task.
  
  When a match is only in a task's content, the card shows where it was found: a snippet of the description, or the matching Update's excerpt and timestamp, with a count of any other matching Updates. Search still hides cards without reordering columns. The empty state now lists what search covers, and the archive view's filter works the same way.
- 9db1d21: The welcome task that `shipbench init` writes now ends with a Task Updates entry, timestamped when the board was created, and its next steps include `shipbench task comment`. A new board shows what an Update looks like and which command adds one.
  
  Only newly initialized boards change. `init` still leaves an existing project untouched.
  
  A fresh welcome task now starts with one Update, so an entry you append to it sits at index 1, not 0. Scripts that seed a board with `init` and then edit or delete Updates by index should account for it.

### Patch Changes

- 9a2ae9e: The board no longer loses what you're typing when the open task changes on disk. If you have unsaved changes to a title, description, or Task Update and the task file changes underneath you, the board keeps your text and says the task changed. You can load the new version, which discards your text, or keep yours. An editor with no unsaved changes still picks up the new version silently.
  
  Editing a Task Update now stays attached to that entry when another entry is added or deleted on disk, so a save can no longer land on a different update. If the entry you're editing is itself deleted, the board keeps your text and won't save it. A pending delete confirmation also stays on the update you chose.
- 4fa3fbf: A page that mounts several boards and hides the inactive ones, with the `hidden` attribute or `display: none`, now sends the board's keyboard shortcuts only to the visible board. Before, Escape closed open tasks on every board, and a hidden board with a task open could take `j`/`k` and the arrow keys, which blocked page scrolling and the visible board's own navigation.
  
  Escape pressed in a text field no longer closes the open task or the archive view. A description or Task Update you're writing stays open with your text. Escape in the search box still clears it first and then closes the task.
- Updated dependencies [b741ea0]
- Updated dependencies [9a2ae9e]
- Updated dependencies [ebd3305]
- Updated dependencies [e0963cf]
- Updated dependencies [a9ff486]
- Updated dependencies [4fa3fbf]
  - @shipbench/board@0.6.0

## 0.5.0

### Minor Changes

- 2617c6b: Stop an unreadable Updates section from eating the description it sits under. When the trailing `## Task Updates` section did not parse, core returned the entire raw body as `Task.body` — the field documented as "Timeless task description, excluding the reserved trailing Task Updates section" — and every consumer that trusted that comment inherited the damage.
  
  The sharpest consequence was silent data loss: `task edit --body` on such a task succeeded, reported success, and deleted the whole section, good entries included, because the raw text lived in `body` and the write serialized an empty `comments` over it. The description guard could not catch it, since the incoming body was clean. Git was the only trail.
  
  Core now keeps the split it already computed. `Task.body` is the description above the marker; the section is quarantined verbatim on a new optional `Task.unreadableUpdates` (`{ text, reason }`) and written back byte-identical on every write. A frontmatter or description edit can no longer drop it, the Board's description editor holds a real description again, and `task search` stops matching broken entry text as if it were the description. Comment mutations still refuse a task in this state — appending to a section that cannot be read would leave it just as unreadable.
  
  The warning now names the line that broke the parse rather than only the rule, and `unreadableUpdatesWarning` builds it from a single task, so `shipbench task get` reports it too. That was the narrowest read — the one agents are told to prefer — and it used to say nothing at all, because validation ran only over a whole directory. `task get --json` carries the quarantined section as `unreadable_updates`.
  
  Consumers reading `Task.body` for a malformed task will see a shorter string than before: the description, without the section appended.
- b1e6037: `task search` now ranks results by relevance instead of returning them in board order. `searchTasks` in `@shipbench/core` scores each match on which fields the query terms landed in — title outweighs tags, tags outweigh the description, the description outweighs Task Updates — scaled by how much of the query each field covers. A more recently `updated` task breaks a score tie, then the caller's input order. The ranking lives in `searchTasks` itself, so the Board inherits the same order when its description-search work adopts the shared function.
  
  `--limit` no longer truncates silently. The CLI's JSON output gains `total_matches` (the count before the limit), and text output ends with a `… N of M matches not shown (raise --limit)` line whenever the limit drops a match, including `--limit 0`.
  
  Still staged to follow-up tasks: metadata and availability filters on `task search`, whole-word and exact-phrase matching, semantic retrieval.
- 50df087: `task search` now takes `task list`'s own filters: `--status`, `--assignee`, `--priority`, `--tag` (comma-separated or repeated, AND semantics), and `--available` / `--blocked`. They narrow the candidate set before the search runs, so "ready work that mentions X" is one command instead of a search whose output you filter by hand.
  
  The filters reuse `task list`'s predicate and the `listAvailableTasks` / `listBlockedTasks` helpers verbatim, so semantics match exactly — `--available` / `--blocked` rank on `config.default_column` unless `--status` overrides it, and an archived dependency counts as satisfied. `--available` excludes `--blocked`, and availability is a live-column concept that cannot combine with `--archived` / `--all`. Filtering never changes the relevance ordering; it only decides which tasks are searched.
  
  This completes the metadata/availability narrowing that `make-cli-search-retrieve-recorded-decisions-with-useful-context` deferred. Still staged: whole-word and exact-phrase matching, semantic retrieval.
- d5ad53b: `task search` now retrieves recorded decisions. The search corpus gains **Task Updates**: every parsed entry, plus a quarantined unreadable section, alongside the title, tags, and description it already covered. A pivot or rationale recorded only in an Update — the place ShipBench tells you to record it — is now findable with the one command built for that.
  
  `searchTasks` in `@shipbench/core` is now the shared lexical retrieval contract; the Board implements the same semantics next. Each `TaskSearchMatch` carries more source context so a caller can act on a hit without loading the whole task:
  
  - `status` — the task's current column, so an Update match reads as a record, not a claim that the decision still stands.
  - `matched_fields` may now include `"updates"` (additive to the `title` / `tags` / `body` set).
  - `update_matches` — present when an Update matched. A readable entry gives its zero-based `index`, ISO `timestamp`, and an excerpt, so the source is retrievable exactly; an unreadable section gives `{ unreadable: true, snippet }`.
  
  The CLI adds `location` (`"live"` / `"archive"`) to every JSON match and prints `[live · in-progress]` and `↳ update N (timestamp): …` lines in text mode. `--include-body` now also attaches `comments` so an Update hit resolves in one call. Search output never labels a match "current" or "decided".
  
  Deliberately staged to follow-up tasks, not in this change: metadata and availability filters on `task search`; whole-word and exact-phrase matching; semantic retrieval.
- ea2df5b: `task search` gains two opt-in precision controls. Both narrow how a term matches and leave the corpus, ranking, and result context untouched.
  
  - **Exact phrase.** A double-quoted run in the query — `"token exchange"` — is one term that must match contiguously. Internal whitespace matches any whitespace run, so a phrase still hits when it wraps across a line; an empty or unbalanced quote is dropped. The CLI reads the quote characters from the `<query>` argument literally, so protect them from the shell: `shipbench task search '"token exchange"'`.
  - **`--whole-word`.** Matches every term — loose or quoted — on word boundaries, so `ci` stops matching `decision`, `explicit`, and `specific`.
  
  The grammar lives in `searchTasks` in `@shipbench/core`, which now takes an optional third `TaskSearchOptions` argument (`{ wholeWord?: boolean }`); the quote grammar is parsed from the query string. The Board inherits both when it adopts the shared function. Substring, whitespace-delimited matching stays the default.
  
  This completes the whole-word and exact-phrase matching staged by `make-cli-search-retrieve-recorded-decisions-with-useful-context`. Still staged: semantic retrieval.
- 56be8c8: A task file whose frontmatter does not parse now shows up everywhere instead of disappearing. A hand edit that repeats a key, such as a second `depends_on:`, makes the YAML invalid. Until now, core dropped that file from every read and left a single warning behind. The Board showed nothing, and `task list --json` returned a `tasks` array that looked complete.
  
  Core now returns the file itself. `TaskReadResult` has a new required `unreadable` array of `UnreadableTaskFile` entries (`slug`, `path`, the whole file verbatim, and a `reason` that names the file line where it can, such as "Duplicated mapping key at line 5."). The `frontmatter` warning is still there. Frontmatter that parses to a list or a bare value, which used to come through as a task with fields named `0` and `1`, is treated the same way. `getTask` and every mutation now throw an exported `UnreadableTaskError` whose message names the task and the file and whose `file` carries the same record. Before, `getTask` threw the raw js-yaml message, which named neither. Hosts that build a `TaskReadResult` themselves must add `unreadable`.
  
  The Board shows these files in an Unreadable column at the leading edge of the board and in the archive view. Each read-only card shows the path, the reason, and the frontmatter exactly as written.
  
  `shipbench task list` and `task search` print each file as an `[unreadable]` line after the tasks, whatever the filters, and their JSON has an `unreadable` array (`--include-body` adds the raw `content`). Both still exit `0`, because the read succeeded and the file is in the output. `task get` on such a file fails with the new message. The terminal board shows an "N unreadable" alert, and the board server answers a write to the file with 422.
- debafc0: `shipbench task edit` now revises validated task metadata, not just the description. New flags: `--title` (which never renames the file), `--priority`, `--assignee` / `--clear-assignee`, `--tags` / `--add-tag` / `--remove-tag` / `--clear-tags`, and `--depends-on` / `--add-depends-on` / `--remove-depends-on` / `--clear-depends-on`. Array flags take comma-separated or repeated values; replacement and incremental forms are mutually exclusive, and clearing a field is always its own flag. Every requested change goes through one `updateTask` call, so core's validation runs before any write and a rejected value (an unconfigured priority, a `depends_on` slug with no task file) leaves the task exactly as it was. `status` and board placement stay with `task move`; the Updates section stays with `task comment`.
  
  `core`'s `updateTask` now rejects a `title` with no slug-able character, mirroring `createTask`, rather than writing a task with an empty title.
  
  `task list` and `task search` filters are now consistent: `--status`, `--assignee`, and `--priority` accept a comma-separated or repeated list and match a task whose value is any of the ones listed (`--tag` keeps AND). A `--status` or `--priority` value that is not configured is now an error that names the valid set — previously `task list --status backlog,todo` matched nothing and exited zero. `TaskAvailabilityOptions.status` accepts a list alongside a single id.
  
  Completes `complete-validated-task-metadata-editing-in-the-cli`, including the multi-value filter-flag defect folded into its scope during board review.

### Patch Changes

- dcf2a94: `shipbench board` now refuses requests that a web page could send on your behalf. The server binds `127.0.0.1`, which keeps other machines out, but it answered every request that reached it, including ones from other pages open in the same browser.
  
  Two attacks were possible. A page on any site could send a `no-cors` POST with a `text/plain` body, which the browser sends without a preflight, and create, reorder, comment on, archive, or unarchive tasks. The attacker could not read the response, but the write had already happened. And a page on a hostname that re-resolves to `127.0.0.1` (DNS rebinding) became same-origin with the board, so it could read the whole board and send any write.
  
  The server now answers with 403 when the `Host` header names anything other than `127.0.0.1` or `localhost` on the port it actually bound. This covers API routes, the event stream, and static files. It also returns 403 for a state-changing request whose `Origin` is not the board's own, including the literal `null` that sandboxed frames and `file:` pages send. Requests with no `Origin`, such as those from curl or scripts, are still accepted, and the standalone board's own requests are unchanged.
- 0a42655: Confine task slugs to the tasks directory. Core built every task path by pasting the slug into `.shipbench/tasks/<slug>.md`, and nothing checked that the slug was a single path segment, so a slug containing `../` could reach any `.md` file relative to the tasks directory, inside the repository or outside it. `shipbench task delete ../../README` deleted the README, and the board server, which decodes `%2F` in its task routes, could be sent `POST /api/tasks/..%2F..%2FREADME/unarchive` to move it out of the repository.
  
  Every core function that turns a slug into a path (`getTask`, `updateTask`, `addComment`, `editComment`, `deleteComment`, `reorderTask`, `moveTask`, `deleteTask`, `archiveTask`, `unarchiveTask`) now rejects an empty slug, `.`, `..`, and anything containing `/`, `\`, or NUL before touching storage, with an error beginning `Invalid task slug`. The board server answers these with 400. A slug does not have to look like `slugify` output: a hand-created `My_Task.md` stays readable, movable, and deletable.
  
  `FsAdapter` also refuses a path that resolves outside its root, for reads, writes, deletes, and listings, as a second line of defense for anything that reaches the adapter without going through core's task functions.
- Updated dependencies [e2d15c9]
- Updated dependencies [56be8c8]
  - @shipbench/board@0.5.0

## 0.4.0

### Minor Changes

- 6a93ad4: Let a Task Update hold ordinary Markdown headings. A line starting a heading at column 0 inside an entry's text — `#` through `######` — made the next read report a malformed Updates section, at every level, including the `####` that reads as plain body text. The write succeeded and the read failed later, so nothing surfaced the problem until someone touched that task's Updates again; by then `task comment`, `comment edit`, and `comment delete` all refused the task while `task get`, `list`, `move`, and `edit` kept working, leaving a board that looked healthy and a file only a hand edit could repair.
  
  Only a `### <ISO 8601 timestamp>` line opens an entry now. A heading whose text starts with a calendar date is still judged as an entry heading, so a hand-written one at the wrong level is caught rather than folded silently into the entry above it; every other heading is prose.
  
  `addComment` and `editComment` now validate entry text before writing, so the CLI can no longer produce a file it will refuse to read. Text carrying its own `## Task Updates` heading, a column-0 heading whose text is a date, or an unclosed code fence is rejected on the command that wrote it. `createTask` and `updateTask` reject a description that leaves a code fence open for the same reason: the fence ran past the end of the description and swallowed the marker below it, hiding every entry from `task get`, the board, and search while the file still held them.
  
  `shipbench task comment` and `shipbench task comment edit` accept `--body <text>` and `--body-file <path>` (`-` reads stdin) in place of the positional text, the same pair `task create` and `task edit` take. `--body-file` is the one to reach for when an update runs to several lines: ShipBench reads the file as UTF-8 itself, so the prose never passes through shell quoting or a shell's encoding.
  
  The CLI now parses each command's options where they are written. An option declared on a parent previously claimed every later occurrence of its flag, which is what kept `task comment edit <slug> <index> --body-file <path>` from reaching its subcommand. The visible consequence elsewhere is that `-C <path>` must precede the subcommand, which is the only place it was ever read.

### Patch Changes

- @shipbench/board@0.4.0

## 0.3.0

### Minor Changes

- 4cddbc5: Let a task's description be written and revised without hand-editing the file. `createTask` now takes an optional body, and the CLI exposes it as `shipbench task create --body <text>` / `--body-file <path>` (`-` reads stdin) alongside a new `shipbench task edit <slug>` that replaces a description whole — an empty value clears it. Both paths preserve `created`, bump `updated`, and leave `## Task Updates` alone, which removes the read-modify-write against the file the CLI just wrote.
  
  `--body-file` is the path to prefer for anything multi-line: ShipBench opens the file itself and reads it as UTF-8, so the description never passes through shell quoting or a shell's encoding — on Windows, both a quoted argument and a pipe go through PowerShell's Windows-1252 decode and corrupt every non-ASCII character.
  
  `createTask` and `updateTask` now reject a body containing an unfenced `## Task Updates` heading, naming `task comment` instead. Serialization writes the body verbatim, so such a heading previously turned part of a description into comments on the next read — reachable today through the Board's description editor, not only through the new flags.

### Patch Changes

- @shipbench/board@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies [bac700d]
- Updated dependencies [7d32f8a]
  - @shipbench/board@0.2.0

## 0.1.1

### Patch Changes

- 09068e0: No functional changes. The package contents are identical to 0.1.0.
  
  This release exists to exercise the release pipeline after it moved from a
  long-lived npm token to GitHub OIDC trusted publishing, and to attach the
  provenance attestations that 0.1.0 shipped without. Attestations are applied at
  publish time and published versions are immutable, so verifying the fix required
  publishing a version rather than amending one.
- Updated dependencies [09068e0]
  - @shipbench/board@0.1.1

## 0.1.0

### Minor Changes

- 4920743: First public release.
  
  ShipBench is Git-native project management for solo developers: the task board
  lives in the repository as Markdown files with YAML frontmatter, so Git carries
  the history and every client is optional.
  
  - **`shipbench`** — the CLI. `shipbench init` scaffolds a `.shipbench/`
    directory into any Git repository; `shipbench board` serves a local Kanban
    board with live file watching.
  - **`@shipbench/core`** — the headless library the CLI is built on. No
    filesystem, UI, or network of its own; all I/O goes through a
    `StorageAdapter`, with local-filesystem and GitHub Contents API
    implementations included.
  - **`@shipbench/board`** — the React board. Published so the CLI and
    out-of-repository hosts can resolve it; not a supported standalone library.

### Patch Changes

- Updated dependencies [4920743]
  - @shipbench/board@0.1.0
