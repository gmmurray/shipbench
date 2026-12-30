# @shipbench/core

## 0.14.0

### Minor Changes

- f50cd77: Task templates from `.shipbench/templates/`. `@shipbench/core` adds `listTaskTemplates` and `getTaskTemplate`, and `withTemplateFields` for merging a template's starting values with given ones, also exported from the browser-safe `@shipbench/core/template`. `validateProject` reports templates that can't be used.
  
  `BoardAPI` gains an optional `listTemplates`, and `createTask` takes an optional third argument, `body`. A host that omits `listTemplates` sees no change. A host that adds it must also store `body`, or tasks created from a template lose their description.

## 0.13.0

### Minor Changes

- b96829e: New `updateConfig(adapter, changes)` writes the settings no task depends on to `config.json`: `name`, `done_display.max`, `handoff.task`, and `handoff.next`. Any other key throws `ConfigUpdateError`, as does a result that fails `validateConfig`. In either case nothing is written. The file is re-read just before the write and only the given keys change, so partial configs, unknown keys, and other hand edits are kept. It returns the resolved config and the file as written (`ConfigUpdateResult`).
  
  New `readConfigFile(adapter)` returns `config.json` as written, before defaults merge in.
  
  `BoardAPI` gains two optional methods: `getConfigFile()` and `updateConfig(changes)`. Existing hosts keep working without them, and the Board's settings view is read-only until a host adds `updateConfig`.

## 0.12.0

### Minor Changes

- 7f06859: New `@shipbench/core/handoff` subpath renders a project's handoff templates without I/O: `renderTaskHandoff(config, task)`, `renderNextHandoff(config, filters)`, `handoffQuery(filters)`, and the lower-level `renderHandoff`, `handoffPlaceholders`, and `unknownHandoffPlaceholders`. The barrel re-exports them.
  
  `ShipbenchConfig` gains an optional `handoff` (`HandoffConfig`), which `loadConfig` always fills from `DEFAULT_HANDOFF`. `validateConfig` rejects a template that is not a string or an array of strings, and `validateProject` reports a placeholder a template's kind does not fill as the `handoff-placeholder-unknown` warning.
  
  The board reads the templates from `getConfig()` and falls back to the defaults, so hosts need no new `BoardAPI` method. It adds "Copy handoff" to the detail view and "Next handoff" to the header toolbar.
- d076160: New `createTasks(adapter, config, drafts, { dryRun })` creates several tasks in one validated write and returns them with a `keys` map from each draft's `key` to its created slug. `depends_on` and `related` in a `TaskDraft` may name another draft's key or an existing slug. Any problem throws `TaskBatchError`, whose `problems` list every one found, and nothing is written. `parseTaskBatch(text)` reads the Markdown batch format `shipbench task batch` uses into drafts.
  
  The task files go to the adapter in one `writeFiles` call. If that call fails partway, `createTasks` removes the files it wrote before rethrowing.

## 0.11.0

### Minor Changes

- 1f18306: New `validateProject(adapter, { archived })` returns a `ProjectValidationReport`: every structural problem in the project, each with a `severity` (`error` or `warning`), a stable `code`, the file `path`, and a message. It writes nothing. `resolveConfig` is the non-throwing form of `loadConfig` it builds on, returning each config validation error separately.
  
  `TaskValidationWarning` and `ConfigLoadWarning` gain an optional `code` (`TaskWarningCode`, `ConfigWarningCode`), which core always sets, so a host can tell warnings apart without matching message text.
  
  Task reads now also warn about a missing or blank `title`, a missing or unparseable `created` or `updated`, a `tags` value that is not a list of strings, a `depends_on` list containing non-strings, a task that depends on itself, and one that lists itself in `related`. When a read has consulted the archive, a dangling dependency's message says it matches no live or archived task.
- 3d8c580: `initProject` takes a required `version`, which it stamps into the first line of the scaffolded `README.md` and `AGENTS.md`. It rejects an empty value or one containing whitespace or a colon. `InitProjectResult` gains `scaffold`, listing whichever of those two files exist with the version each one's stamp records, or `null` when it has none. The new `readScaffoldStamp(content)` reads the stamp from a file's text.
  
  **Breaking:** pass `version` to `initProject`, normally the version of the ShipBench release your host ships with.

## 0.10.0

### Minor Changes

- b9c1961: `@shipbench/core` exports `taskLinkTargets(markdown)`, which returns the slugs of the task files a Markdown document links to, and `tasksLinkingTo(tasks, slug)`, which returns the tasks whose description or Task Updates link to a slug. They recognise sibling, `archive/`, `../`, and `.shipbench/tasks/` paths, and skip links inside code.

## 0.9.0

### Minor Changes

- 08ab2d1: `queryTaskDependencies` walks the dependency chain around one task: what it depends on, what depends on it, or both, optionally bounded by `depth`. Readiness follows `listAvailableTasks`, and direct dependents report `unblocks_on_completion` and `waiting_on`. Each slug is expanded once per side, at its shallowest occurrence. A node whose neighbors aren't listed carries `omitted` (`repeat`, `cycle`, or `depth`), and `truncated` reports when `depth` cut a branch. Missing and unreadable dependencies, and a `depends_on` that isn't a list of slugs, are reported rather than dropped. The function is pure and exported from the main entry with its `TaskDependencyQuery*` types.
  
  The `.shipbench/AGENTS.md` that `initProject` writes now describes `shipbench task graph <slug>`. Existing projects keep the file they have.
- 37f2e13: `TaskFrontmatter` gains an optional `related` slug list. `createTask` and `updateTask` reject a self-reference or a slug that matches no live or archived task file, checking only the slugs a write adds. Reads warn on a dangling or malformed value with field `related`.
  
  `listTasks` now lists `tasks/archive/` without reading it, and returns the slugs as `archivedSlugs` on `TaskReadResult`. A `related` link to an archived task is therefore not reported as dangling.
  
  The new `@shipbench/core/related` subpath exports `createRelatedIndex` and `relatedSlugs`. Both are pure, and both are also exported from the main entry. `createRelatedIndex` resolves associations in both directions as `RelatedTask` entries.

## 0.8.0

### Minor Changes

- 0f38185: `GitHubAdapter`, `GitHubApiError`, `normalizeGithubUrl`, `normalizeGithubRemoteUrl`, and `parseGithubUrl` are no longer exported. Their only consumer was ShipBench Harbor, which was retired. `FsAdapter` is now the only built-in adapter, and `parseGithubRemoteUrl` stays.
  
  **Breaking:** code that imports any of the removed names fails to build. To read a board from GitHub, implement `ReadableStorageAdapter` over the GitHub Contents API in your host. To normalize a remote URL, build `https://github.com/${owner}/${repo}` from the result of `parseGithubRemoteUrl`.

## 0.7.1

## 0.7.0

### Minor Changes

- 63adb7c: `TaskFrontmatter` has an optional `flag` field: a one-line reason, or `true`. `createTask` and `updateTask` reject a blank or multi-line reason and any other value. `updateTask` clears the flag when `flag` is present and `undefined`. Reads return any other value as unflagged, with a `flag` validation warning.
  
  `taskFlag(task)` returns `{ reason }` or `null`, and `isTaskFlagged(task)` returns a boolean. Both are exported from the package root and from a new `@shipbench/core/flag` subpath that a browser host can import without pulling in `node:fs`.

## 0.6.0

### Minor Changes

- c5479e5: `searchTasks` is now also exported from a new `@shipbench/core/search` subpath. Browser hosts can import it from there without pulling in the package root, which imports `node:fs`.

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

- 0a42655: Confine task slugs to the tasks directory. Core built every task path by pasting the slug into `.shipbench/tasks/<slug>.md`, and nothing checked that the slug was a single path segment, so a slug containing `../` could reach any `.md` file relative to the tasks directory, inside the repository or outside it. `shipbench task delete ../../README` deleted the README, and the board server, which decodes `%2F` in its task routes, could be sent `POST /api/tasks/..%2F..%2FREADME/unarchive` to move it out of the repository.
  
  Every core function that turns a slug into a path (`getTask`, `updateTask`, `addComment`, `editComment`, `deleteComment`, `reorderTask`, `moveTask`, `deleteTask`, `archiveTask`, `unarchiveTask`) now rejects an empty slug, `.`, `..`, and anything containing `/`, `\`, or NUL before touching storage, with an error beginning `Invalid task slug`. The board server answers these with 400. A slug does not have to look like `slugify` output: a hand-created `My_Task.md` stays readable, movable, and deletable.
  
  `FsAdapter` also refuses a path that resolves outside its root, for reads, writes, deletes, and listings, as a second line of defense for anything that reaches the adapter without going through core's task functions.

## 0.4.0

### Minor Changes

- 6a93ad4: Let a Task Update hold ordinary Markdown headings. A line starting a heading at column 0 inside an entry's text — `#` through `######` — made the next read report a malformed Updates section, at every level, including the `####` that reads as plain body text. The write succeeded and the read failed later, so nothing surfaced the problem until someone touched that task's Updates again; by then `task comment`, `comment edit`, and `comment delete` all refused the task while `task get`, `list`, `move`, and `edit` kept working, leaving a board that looked healthy and a file only a hand edit could repair.
  
  Only a `### <ISO 8601 timestamp>` line opens an entry now. A heading whose text starts with a calendar date is still judged as an entry heading, so a hand-written one at the wrong level is caught rather than folded silently into the entry above it; every other heading is prose.
  
  `addComment` and `editComment` now validate entry text before writing, so the CLI can no longer produce a file it will refuse to read. Text carrying its own `## Task Updates` heading, a column-0 heading whose text is a date, or an unclosed code fence is rejected on the command that wrote it. `createTask` and `updateTask` reject a description that leaves a code fence open for the same reason: the fence ran past the end of the description and swallowed the marker below it, hiding every entry from `task get`, the board, and search while the file still held them.
  
  `shipbench task comment` and `shipbench task comment edit` accept `--body <text>` and `--body-file <path>` (`-` reads stdin) in place of the positional text, the same pair `task create` and `task edit` take. `--body-file` is the one to reach for when an update runs to several lines: ShipBench reads the file as UTF-8 itself, so the prose never passes through shell quoting or a shell's encoding.
  
  The CLI now parses each command's options where they are written. An option declared on a parent previously claimed every later occurrence of its flag, which is what kept `task comment edit <slug> <index> --body-file <path>` from reaching its subcommand. The visible consequence elsewhere is that `-C <path>` must precede the subcommand, which is the only place it was ever read.

## 0.3.0

### Minor Changes

- 4cddbc5: Let a task's description be written and revised without hand-editing the file. `createTask` now takes an optional body, and the CLI exposes it as `shipbench task create --body <text>` / `--body-file <path>` (`-` reads stdin) alongside a new `shipbench task edit <slug>` that replaces a description whole — an empty value clears it. Both paths preserve `created`, bump `updated`, and leave `## Task Updates` alone, which removes the read-modify-write against the file the CLI just wrote.
  
  `--body-file` is the path to prefer for anything multi-line: ShipBench opens the file itself and reads it as UTF-8, so the description never passes through shell quoting or a shell's encoding — on Windows, both a quoted argument and a pipe go through PowerShell's Windows-1252 decode and corrupt every non-ASCII character.
  
  `createTask` and `updateTask` now reject a body containing an unfenced `## Task Updates` heading, naming `task comment` instead. Serialization writes the body verbatim, so such a heading previously turned part of a description into comments on the next read — reachable today through the Board's description editor, not only through the new flags.

## 0.2.0

### Patch Changes

- e8f7c03: Keep scaffolded project documentation on public CLI commands and file-format rules instead of exposing an internal layout helper.

## 0.1.1

### Patch Changes

- 09068e0: No functional changes. The package contents are identical to 0.1.0.
  
  This release exists to exercise the release pipeline after it moved from a
  long-lived npm token to GitHub OIDC trusted publishing, and to attach the
  provenance attestations that 0.1.0 shipped without. Attestations are applied at
  publish time and published versions are immutable, so verifying the fix required
  publishing a version rather than amending one.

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
