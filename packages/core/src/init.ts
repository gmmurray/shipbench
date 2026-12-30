import { loadConfig } from './config.js';
import { DEFAULT_CONFIG } from './defaults.js';
import { listTasks } from './tasks.js';
import type {
  ConfigLoadWarning,
  ProjectWarning,
  ReadableStorageAdapter,
  ShipbenchConfig,
  StorageAdapter,
} from './types.js';

export interface InitProjectOptions {
  name: string;
  /**
   * The ShipBench version writing the scaffold. It is stamped into README.md
   * and AGENTS.md so a later release can regenerate the exact text they
   * started from.
   */
  version: string;
}

export interface MissingProjectInitializationState {
  kind: 'missing';
}

export interface InitializedProjectInitializationState {
  kind: 'initialized';
  config: ShipbenchConfig;
  warnings: ProjectWarning[];
}

export interface IncompleteProjectInitializationState {
  kind: 'incomplete';
  paths: string[];
}

export interface MalformedProjectInitializationState {
  kind: 'malformed';
  errors: string[];
}

export interface InvalidProjectInitializationState {
  kind: 'invalid';
  errors: string[];
}

export type ProjectInitializationState =
  | MissingProjectInitializationState
  | InitializedProjectInitializationState
  | IncompleteProjectInitializationState
  | MalformedProjectInitializationState
  | InvalidProjectInitializationState;

/** A scaffolded file and the version its stamp records. */
export interface ScaffoldFileStamp {
  path: string;
  /** `null` when the file has no stamp, as files written before 0.11 don't. */
  version: string | null;
}

export interface InitProjectResult {
  created: boolean;
  config: ShipbenchConfig;
  warnings: ProjectWarning[];
  /** README.md and AGENTS.md, whichever exist, with their stamped versions. */
  scaffold: ScaffoldFileStamp[];
}

type FailedProjectInitializationState = Exclude<
  ProjectInitializationState,
  MissingProjectInitializationState | InitializedProjectInitializationState
>;

export class ProjectInitializationError extends Error {
  constructor(public readonly state: FailedProjectInitializationState) {
    super(formatProjectInitializationError(state));
    this.name = 'ProjectInitializationError';
  }
}

const CONFIG_PATH = '.shipbench/config.json';
const LAYOUT_PATH = '.shipbench/layout.json';
const README_PATH = '.shipbench/README.md';
const AGENTS_PATH = '.shipbench/AGENTS.md';
const SCAFFOLD_PATHS = [README_PATH, AGENTS_PATH];
const TASKS_DIR = '.shipbench/tasks';
const ARCHIVE_DIR = `${TASKS_DIR}/archive`;

function formatProjectInitializationError(
  state: FailedProjectInitializationState,
): string {
  if (state.kind === 'incomplete') {
    return `ShipBench project is incomplete: ${CONFIG_PATH} is missing while these project files exist: ${state.paths.join(', ')}. Restore the config or move the partial .shipbench directory aside before retrying.`;
  }

  const label = state.kind === 'malformed' ? 'malformed' : 'invalid';
  return `ShipBench project is ${label}: ${state.errors.join(' ')}`;
}

function parseJsonObject(
  raw: string,
  label: string,
): { value: Record<string, unknown> } | { error: string } {
  try {
    const value = JSON.parse(raw) as unknown;
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return { error: `${label} must contain a JSON object.` };
    }
    return { value: value as Record<string, unknown> };
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Invalid JSON.';
    return { error: `${label} contains malformed JSON: ${detail}` };
  }
}

async function findPartialProjectPaths(
  adapter: ReadableStorageAdapter,
): Promise<string[]> {
  const [readme, agents, layout, liveFiles, archivedFiles] = await Promise.all([
    adapter.readFileIfExists(README_PATH),
    adapter.readFileIfExists(AGENTS_PATH),
    adapter.readFileIfExists(LAYOUT_PATH),
    adapter.listFiles(TASKS_DIR),
    adapter.listFiles(ARCHIVE_DIR),
  ]);
  const paths: string[] = [];
  if (readme !== null) paths.push(README_PATH);
  if (agents !== null) paths.push(AGENTS_PATH);
  if (layout !== null) paths.push(LAYOUT_PATH);
  paths.push(
    ...liveFiles
      .filter(file => file.endsWith('.md'))
      .map(file => `${TASKS_DIR}/${file}`),
    ...archivedFiles
      .filter(file => file.endsWith('.md'))
      .map(file => `${ARCHIVE_DIR}/${file}`),
  );
  return [...new Set(paths)].sort();
}

export async function inspectProjectInitialization(
  adapter: ReadableStorageAdapter,
): Promise<ProjectInitializationState> {
  const rawConfig = await adapter.readFileIfExists(CONFIG_PATH);
  if (rawConfig === null) {
    const paths = await findPartialProjectPaths(adapter);
    return paths.length > 0
      ? { kind: 'incomplete', paths }
      : { kind: 'missing' };
  }

  const parsedConfig = parseJsonObject(rawConfig, 'config.json');
  if ('error' in parsedConfig) {
    return { kind: 'malformed', errors: [parsedConfig.error] };
  }

  let config: ShipbenchConfig;
  const configWarnings: ConfigLoadWarning[] = [];
  try {
    config = await loadConfig(adapter, {
      onWarning: warning => {
        configWarnings.push(warning);
      },
    });
  } catch (error) {
    return {
      kind: 'invalid',
      errors: [
        error instanceof Error
          ? error.message
          : 'Could not resolve ShipBench configuration.',
      ],
    };
  }

  try {
    const { warnings } = await listTasks(adapter, config);
    return {
      kind: 'initialized',
      config,
      warnings: [...configWarnings, ...warnings],
    };
  } catch (error) {
    return {
      kind: 'invalid',
      errors: [
        `Could not read ShipBench tasks: ${
          error instanceof Error ? error.message : 'Unknown task read error.'
        }`,
      ],
    };
  }
}

const SCAFFOLD_STAMP_PATTERN = /^\uFEFF?<!-- shipbench-scaffold ([^\s:]+):/;

function scaffoldStamp(version: string): string {
  return `<!-- shipbench-scaffold ${version}: keep this line. It records the ShipBench version that wrote this file, so an upgrade can tell your edits from template changes. See https://shipbench.dev/docs/upgrading/ -->\n\n`;
}

/**
 * The version recorded on the first line of a scaffolded README.md or
 * AGENTS.md, or `null` when the file carries no stamp.
 */
export function readScaffoldStamp(content: string): string | null {
  return SCAFFOLD_STAMP_PATTERN.exec(content)?.[1] ?? null;
}

async function readScaffoldStamps(
  adapter: ReadableStorageAdapter,
): Promise<ScaffoldFileStamp[]> {
  const files = await adapter.readFiles(SCAFFOLD_PATHS);
  return SCAFFOLD_PATHS.flatMap(path => {
    const content = files.get(path);
    return content === undefined
      ? []
      : [{ path, version: readScaffoldStamp(content) }];
  });
}

function generateReadme(name: string, version: string): string {
  return `${scaffoldStamp(version)}# ${name} — ShipBench Project Board

This directory contains the ShipBench project board for **${name}**. Everything lives in Git alongside your code — no external service required.

## Structure

- \`config.json\` — Human-owned board configuration (columns, priorities, schema)
- \`layout.json\` — Machine-managed partial index of manual placements
- \`tasks/\` — Individual task files as Markdown with YAML frontmatter
- \`tasks/archive/\` — Archived task files, kept byte-for-byte for later restore
- \`templates/\` — Optional. Starting points for new tasks. ShipBench doesn't create this folder; add it when you want one.
- \`README.md\` — This file. Human-facing reference for the board configuration.
- \`AGENTS.md\` — Machine-facing reference for autonomous agents

## Working with the board

Tasks can be managed through any combination of:

- **The ShipBench CLI** (\`shipbench\` commands) — recommended for scripted or agent-driven changes; centralizes slug generation, validation, timestamps, and layout updates.
- **The Board UI** (\`shipbench board\`) — local kanban in your browser, with live file watching.
- **The terminal board** (\`shipbench board terminal\`) — the same board as a read-only live view, for leaving open in a pane beside your work.
- **Direct file editing** — always valid; task files are plain Markdown.

Files here change whenever a task does, often several times a minute while work is underway. If a dev server or build tool reacts to those writes, exclude \`.shipbench/\` from it (for example with \`@source not\` in Tailwind CSS v4, or Vite's \`server.watch.ignored\`).

## \`config.json\` reference

Every field has a sensible default. \`config.json\` is deep-merged over ShipBench's built-in defaults on read, so you can delete any block you don't care about and it will fall back to default behavior. \`shipbench init\` scaffolds the full file for discoverability.

### \`version\`

Schema version. Currently informational. Leave as \`1\`.

### \`name\`

The project's display name. Every consumer (the CLI and the Board) reads this for the breadcrumb root. Defaults to the basename of the current directory when \`shipbench init\` runs; override with \`--name\`.

### \`columns\`

The source of truth for valid task \`status\` values. Each entry is:

- \`id\` — used verbatim in task frontmatter \`status\` fields.
- \`label\` — what the Board UI displays as the column header.

Add a column by appending to the array (e.g. \`{ "id": "review", "label": "Review" }\`). Tasks that reference a column ID that no longer exists surface in an "Uncategorized" column on the board — they're never dropped.

### \`default_column\`

The column ID used when a task is created without an explicit \`status\` (\`shipbench task create "..."\`, the Board's new-task dialog). Must reference an existing column ID. If omitted, falls back to the first column in \`columns\`.

### \`done_column\`

The single column ID that represents task completion. Two behaviors ride on this:

- The board ignores manual \`layout\` order for this column and time-sorts by \`updated\` desc (most-recently-touched at the top). Within-column drag reorder is disabled.
- \`done_display\` (below) applies to it.

### \`done_display\`

Controls how the done column is rendered.

- \`max\` — number of most-recent done tasks shown by default. Older tasks live behind a \`Show N more\` toggle. Set to \`0\` (or any negative number) to disable the cap and show everything. Search bypasses the cap so hidden matches remain findable.

Omit \`done_display\` to fall back to \`{ "max": 20 }\`.

### \`priority\`

- \`values\` — the allowed \`priority\` values for task frontmatter.
- \`default\` — the value assigned when a task is created without a priority. Must appear in \`values\`.

Priority is optional on individual tasks; it just needs to match \`values\` when set.

### \`handoff\`

The text the board and \`shipbench task handoff\` copy when you hand work to someone.

- \`task\` — hands over one task. Fills \`{{slug}}\`, \`{{title}}\`, \`{{path}}\`, \`{{status}}\`, and \`{{priority}}\`.
- \`next\` — sends someone to find their next task. Fills \`{{query}}\`, a \`shipbench task list --available --json\` command narrowed by any filters in effect.

Each is a string, or an array of lines joined with newlines. Write how you work into them: what to read first, whether to claim the task, what counts as finished. A placeholder the template does not fill is copied as written, and \`shipbench validate\` warns about it. Omit either one to fall back to its default.

### \`schema.custom_fields\`

Reserved for future user-defined frontmatter fields. Ignored today. Safe to leave as \`{}\`.

## \`layout.json\`

\`layout.json\` is a partial, machine-managed index of manual placements. It is not a complete snapshot of visible board order: it can omit whole columns and unlisted tasks, never retains \`done_column\`, may carry stale slugs until a relevant write prunes them, and may be absent or gitignored.

Visible order comes from \`config.json\`, the task files, and this partial index together:

- Configured columns render in \`config.columns\` order, followed by Uncategorized tasks.
- Tasks whose slug appears in \`layout[columnId]\` render in that order.
- Tasks with a matching status but no layout entry render below, sorted by \`created\` desc.
- Slugs in \`layout\` that don't correspond to a task on disk are ignored at render time.
- The Uncategorized column and the \`done_column\` both ignore \`layout\` entirely.
- The CLI and Board do not record \`layout[done_column]\`; any existing entry is removed on the next layout write.

Do not read \`layout.json\` alone to determine board order. \`shipbench task list --json\` returns live tasks in canonical board order, including each task's zero-based \`position\` within its column. Direct file readers must apply the rules above. Treat the index as machine-managed: do not hand-edit or hand-order it. You may gitignore it if ordering should stay machine-local, but fresh clones will then fall back to deterministic \`created\`-descending order for unlisted tasks.

## Task files

Every file in \`tasks/\` is a Markdown document with a YAML frontmatter block. See \`AGENTS.md\` for the frontmatter schema and field rules — the same rules apply whether a human or an agent is editing.

Read the narrowest thing that answers the question. Because each task has a slug, read one task when one task is enough. Use list, search, or archive reads only for broader questions.

Write a description with the task instead of after it: \`shipbench task create "Task title" --body-file description.md\`, and \`shipbench task edit <slug> --body-file revised.md\` to replace one. ShipBench reads the file as UTF-8 itself, so multi-line Markdown never passes through shell quoting or a shell's encoding.

To start tasks from a template, add Markdown files to \`templates/\`. The file name is the template's name, the text becomes the new task's description, and optional frontmatter sets a starting \`status\`, \`priority\`, \`assignee\`, or \`tags\`. The board's new-task dialog offers them once there is at least one, and \`shipbench task create "Task title" --template <name>\` uses one from the CLI.

Each task may end with a reserved \`## Task Updates\` section. Use it for time-anchored decisions, pivots, and external events that would lose meaning without their timestamp. Keep timeless facts in the description instead. Append with \`shipbench task comment <slug> "What changed and why."\`, edit text with \`shipbench task comment edit <slug> <index> "Corrected text."\`, or delete with \`shipbench task comment delete <slug> <index>\`. Indices are zero-based. Edits preserve the entry's timestamp; Git preserves earlier text and deleted entries.

Both commands also take \`--body <text>\` and \`--body-file <path>\` in place of the positional text, and \`--body-file\` is the one to reach for when an update runs to several lines: ShipBench reads the file as UTF-8 itself, so the prose never passes through shell quoting or a shell's encoding.

Archived tasks live in \`tasks/archive/\` and are excluded from normal board reads. Archiving moves the file without changing its frontmatter or timestamps; unarchiving restores the same file to \`tasks/\`.
`;
}

function generateAgentsMd(name: string, version: string): string {
  return `${scaffoldStamp(version)}# ${name} — ShipBench Agent Instructions

This file describes how to interact with the ShipBench task board for **${name}**.

## Directory Structure

\`\`\`
.shipbench/
  config.json          # Board configuration — read this for valid values
  layout.json          # Partial placement index — do not read as visible order
  tasks/               # One Markdown file per task
    <slug>.md
    archive/            # Archived tasks — do not read unless asked
      <slug>.md
  templates/           # Optional: starting points for new tasks, one Markdown file each
\`\`\`

## Task File Format

Each task is a Markdown file with YAML frontmatter. The \`status\` and \`priority\` values below are examples; \`config.json\` defines the valid ones.

\`\`\`markdown
---
title: Task title here
status: todo
priority: medium
assignee:
tags: []
depends_on: []
related: []
created: 2024-01-01T00:00:00.000Z
updated: 2024-01-01T00:00:00.000Z
---

Task description in Markdown.
\`\`\`

## Field Rules

- **title** (required): Display name of the task.
- **status** (required): Must match a \`columns[].id\` in \`config.json\`.
- **priority** (optional): Must match a \`priority.values\` entry in \`config.json\`. A task created without one gets \`priority.default\`.
- **assignee** (optional): Freeform string label (e.g. \`claude\`, \`antigravity\`, or \`human\`). Informational only — task eligibility is governed strictly by \`status\` and \`depends_on\`.
- **tags** (optional): Array of freeform strings.
- **depends_on** (optional): Array of task slugs that must be finished before this task can start. An omitted field and an empty array mean the same thing. A slug must name a task file that exists; a task may not depend on itself, and two tasks may not depend on each other.
- **related** (optional): Array of task slugs this task is associated with — the spike behind a decision, a sibling task sharing a surface. It points at other work without ordering it: it gates nothing, never blocks archiving, and stays out of the dependency graph. A slug must name a live or archived task file, and a task may not name itself. The association reads in both directions: JSON from \`task list\` and \`task search\` shows it from either task in \`related_tasks\`, while \`task get\` reports the file as written. Use \`depends_on\` when one task has to finish first, and \`related\` when the other task only explains or shares context. When a description links to another task, also record that task here (or in \`depends_on\`): a slug resolves wherever the task is filed, while a relative Markdown link stops resolving once either file moves to \`tasks/archive/\`.
- **flag** (optional): Marks the task for attention without changing its column — a one-line reason, or \`true\` when there is none to give. What a flag means is this project's call. Informational only: it gates nothing, and nothing clears it automatically. Omit the field when the task is not flagged.
- **created** (required): ISO 8601 timestamp. Set once on creation, never modify.
- **updated** (required): ISO 8601 timestamp. Update on every modification.

## Task Updates

A task may end with a reserved \`## Task Updates\` section containing timestamped entries:

\`\`\`markdown
## Task Updates

### 2026-07-24T20:00:00.000Z
Raised priority after the customer escalation.
\`\`\`

Before adding an entry, ask: **Would this fact still be true or relevant regardless of when it happened?** If yes, edit the task description in place. If its meaning depends on a moment — a decision, pivot, scope change, or external event — add an Update.

This heuristic is guidance, not a validation rule. Core stores each entry as \`{ timestamp, text }\` and never judges or reformats the prose. A project may use Updates as a general comments log if that serves its workflow.

Append through \`shipbench task comment <slug> "What changed and why."\`. Edit text with \`shipbench task comment edit <slug> <index> "Corrected text."\`; delete an entry with \`shipbench task comment delete <slug> <index>\`. Indices are zero-based. Editing never changes the entry's timestamp. Git preserves earlier text and deleted entries.

Append and edit both accept \`--body <text>\` or \`--body-file <path>\` instead of the positional text, the same pair \`task create\` and \`task edit\` take. Use \`--body-file\` for anything multi-line: ShipBench reads the file as UTF-8, so the text never passes through shell quoting or encoding.

Update text is prose. Markdown headings inside it are yours to use — only a column-0 \`### <ISO 8601 timestamp>\` line opens a new entry. Three things are rejected on write, because the next read would mis-file them: a \`## Task Updates\` heading of its own, a column-0 heading whose text is a date, and an unclosed code fence.

A description may not contain a \`## Task Updates\` heading of its own — the next read would file part of it as entries, so ShipBench rejects the write. It also may not leave a code fence open, which would swallow the marker below it and hide every entry. Put the heading in a code fence when a description means it literally.

Do not hand-edit content below the \`## Task Updates\` marker when the CLI is available.

## Writing a Task

When a file in \`.shipbench/templates/\` fits the task you are creating, take the task's structure from it, not from other tasks you have read. \`shipbench task templates --json\` returns each template's description and starting values. Without the CLI, read the files.

A template is a starting point, not a form. Write a finished task: replace the prompts with content, leave out sections that don't apply, and say when something is unknown instead of inventing content to fill a section. Pass your finished description with the template, so its starting values still apply: \`shipbench task create "Task title" --template=<name> --body-file=description.md\`.

A project without that folder has no templates, and nothing here applies.

## Choosing What to Work On

Read the narrowest thing that answers your question. Because each task has a slug, use a body-free list or search to narrow the candidates, then run \`task get\` or read one \`.shipbench/tasks/<slug>.md\` file. Read multiple descriptions or archived tasks only when needed.

\`depends_on\` is the authoritative dependency signal. Start with this read-only query:

\`\`\`bash
shipbench task list --available --json
\`\`\`

\`--available\` selects tasks from the configured default column whose dependencies are all in the column \`done_column\` names or \`tasks/archive/\`. Archived dependencies count as satisfied. Results are ranked by configured priority, then oldest creation time, so the first result is a useful candidate rather than a mandatory assignment.

That ranking is not the board's order. \`--available\` sorts by priority and age and does not read manual placement, while a plain \`shipbench task list\` returns the order the columns are actually arranged in. The two can disagree — a task sitting first in its column may come back third here — and neither is the more correct answer. JSON carries both: the array is in ranked order, and each task's \`position\` is its board placement, computed before the ranking. Read whichever answers the question you have.

JSON from \`task list\` and \`task search\` also carries an \`unreadable\` array, which is empty on a healthy board. Each entry is a task file whose frontmatter does not parse — a hand edit that repeated a key, say — so it is missing from \`tasks\`, whatever the filters. If the array is not empty, tell the user which files are listed and the \`reason\` for each. Do not guess what the task says, and do not recreate it under a new slug. Fix the frontmatter only when asked: which value is the right one is the user's call.

Narrow the candidate set without loading every description:

\`\`\`bash
shipbench task list --available --tag backend --json
shipbench task list --available --tag backend,auth --assignee agent --json
\`\`\`

\`--tag\` accepts comma-separated values or repeated flags and uses AND semantics. \`--exclude-tag\` takes the same form and drops a task carrying any of the listed tags, so \`--available --exclude-tag plan\` leaves out tasks that are not work items. \`--status\`, \`--assignee\`, and \`--priority\` take the same comma-separated or repeated form but match a task whose value is any of the ones listed; \`--limit\` caps the count. A \`--status\` or \`--priority\` value that is not configured is an error naming the valid set, not a silently empty result. Use \`--status\` when the project's actionable column differs from its configured default. \`shipbench task search\` takes the same filters — including \`--available\` / \`--blocked\` — so "ready work that mentions X" is one query rather than a search plus a hand filter.

\`task search\` matches each term as a case-insensitive substring by default. Add \`--whole-word\` to match on word boundaries, and wrap a run in literal double quotes (\`task search '"exact phrase"'\`) to require it to match contiguously.

After selecting a slug, load that task's full frontmatter, description, and Updates:

\`\`\`bash
shipbench task get <slug>
\`\`\`

Use the other discovery commands when the task needs more context:

- **Diagnose blocked work**: \`shipbench task list --blocked --json\`
- **Search titles, tags, and descriptions**: \`shipbench task search "<query>" --json\`
- **Search only ready work that mentions a term**: \`shipbench task search "<query>" --available --tag backend --json\`
- **Load complete matching descriptions**: \`shipbench task search "<query>" --json --include-body\`
- **Search live and archived tasks**: \`shipbench task search "<query>" --all --json\`
- **Inspect the dependency DAG**: \`shipbench task graph --json\` (add \`--archived\` to resolve archived nodes)
- **Trace one task's dependencies**: \`shipbench task graph <slug> --json\` shows what it waits on and what finishing it would unblock (\`--blockers\` or \`--dependents\` for one side, \`--depth 1\` for direct neighbors only)
- **List archived tasks**: \`shipbench task list --archived --json\`

Following that principle, add \`--include-body\` to a JSON \`task list\` only when you need every returned description and Updates array. Add it to a JSON \`task search\` when you need complete matching descriptions instead of snippets. Prefer \`task get\` after narrowing when one matching task answers the question.

\`--available\` and \`--blocked\` are mutually exclusive and cannot be combined with \`--archived\`.

A task with unfinished dependencies is not ready, even if nothing prevents you from editing it — \`depends_on\` is data, not a lock.

\`related\` never affects readiness. It names work worth reading for context, not work that has to land first.

Prose sections in a task body (\`## Depends on\`, \`## Blocked by\`, and similar) are commentary. Read them for context, but do not treat them as the dependency graph.

Note that \`depends_on\` and the task's column are orthogonal. A column says where a task is; \`depends_on\` says what has to land first.

A task tagged \`getting-started\` is onboarding for the person who set up the board, not work: don't pick it up and don't delete it. \`--exclude-tag getting-started\` leaves it out of a query.

## Flagging a Task

A flag says a task needs someone's attention, whatever column it is in. It is not the same as \`--blocked\`, which means unmet \`depends_on\`. Set one with \`shipbench task flag <slug> "Short reason"\` (the reason is optional) and clear it with \`shipbench task unflag <slug>\`. Nothing clears a flag for you, not a move and not finishing the task, so whoever set it clears it once it no longer applies. \`shipbench task list --flagged --json\` lists flagged tasks.

For example: if you are stuck, flag your task with a short reason and add a Task Update with the detail. Clear the flag when you resume.

## Reading Board Order

\`layout.json\` is a partial, machine-managed index, not the visible order. It can omit \`done_column\`, unlisted tasks, and whole columns; retain stale slugs until another layout write; or be absent or gitignored. Reading it alone can therefore give the wrong answer.

\`shipbench task list --json\` reports live tasks in configured column order and visible within-column order, including each task's zero-based \`position\` within its column. When working directly with the plain files, combine task statuses with \`config.json\` and the ordering rules in \`README.md\`; do not use \`layout.json\` alone as the answer.

## Changing Board Order

\`shipbench task move\` accepts placement flags — \`--top\`, \`--bottom\`, \`--before <slug>\`, \`--after <slug>\`, and \`--position <n>\` (0-based, \`-1\` appends) — and \`--to\` is optional, so omitting it reorders within the task's current column. Anchors are the clearer interface: \`--before build-api\` states an intent, while a raw index depends on what the column looks like right now. Placement flags are mutually exclusive and cannot target the done column, which is always sorted by \`updated\` desc.

This is the only sanctioned way to reorder. \`layout.json\` stays off-limits to hand edits.

Ordering is a human judgment call, so reorder only when the user explicitly asks — never as a side effect of other board work, the same posture as \`task delete\`.

## File Naming

- Filenames are slugified from the title: lowercase, hyphens for non-slug characters, no special characters.
- If a slug already exists in either \`tasks/\` or \`tasks/archive/\`, append a numeric suffix: \`my-task-2.md\`. Archived slugs are never reused.

## Operations

Prefer the ShipBench CLI for task mutations when it is available. The CLI routes through core, so slug generation, validation, timestamps, collision handling, and layout updates stay consistent. Every \`task\` command accepts \`--json\`. A write with \`--json\` prints the resulting task in the \`task get\` shape, so you can confirm it without a second read.

Commands work from any subdirectory of the board: the CLI uses the nearest \`.shipbench/\` at or above the current directory. \`-C <path>\` names a board's directory exactly.

### Preferred CLI Operations

- **List available tasks**: \`shipbench task list --available --json\`
- **List blocked tasks**: \`shipbench task list --blocked --json\`
- **List flagged tasks**: \`shipbench task list --flagged --json\`
- **Filter by tags**: \`shipbench task list --available --tag backend,auth --json\` (\`--exclude-tag\` leaves out tasks carrying any listed tag)
- **Read one task**: \`shipbench task get <slug>\`
- **Search tasks**: \`shipbench task search "<query>" --json\`
- **Inspect dependencies**: \`shipbench task graph --json\`
- **Check the board's structure**: \`shipbench validate --json\` after hand edits, a merge, or a batch of changes (writes nothing; exits 1 when it finds an error, and \`--archived\` adds the archive)
- **Include descriptions in a list**: \`shipbench task list --json --include-body\`
- **Create a task**: \`shipbench task create "Task title"\` (lands in \`default_column\`; \`--status=<column>\` picks another)
- **Create a task with a description**: \`shipbench task create "Task title" --body-file=description.md\` (or \`--body "One-line description."\`)
- **Create a task from a template**: \`shipbench task create "Task title" --template=<name>\` (\`shipbench task templates\` lists them; \`--body\` or \`--body-file\` replaces the template's description, and any other flag wins over its starting value)
- **Rewrite a description**: \`shipbench task edit <slug> --body-file=description.md\` (replaces it whole; \`--body ""\` clears it)
- **Revise task metadata**: \`shipbench task edit <slug> --priority=<value> --assignee=agent --add-tag=urgent --remove-tag=stale\` (also \`--title\`, \`--tags\`, \`--clear-tags\`, \`--clear-assignee\`, \`--depends-on\`, \`--add-depends-on\`, \`--remove-depends-on\`, \`--clear-depends-on\`, \`--related\`, \`--add-related\`, \`--remove-related\`, \`--clear-related\`). Every flag is applied in one validated write, so a rejected value leaves the task untouched. The related flags edit only this task's own list; removing a link the other task's file records is rejected with the task to edit instead. A title edit keeps the existing slug and filename. Status and board placement stay with \`task move\`.
- **Create a dependent task**: \`shipbench task create "Task title" --depends-on=other-slug,another-slug\`
- **Create several dependent tasks at once**: \`shipbench task batch --file plan.md\` reads one Markdown file holding a \`---\` frontmatter block and a description per task. An entry's \`key\` lets \`depends_on\` and \`related\` name another entry before it has a slug; a key may not match an existing slug. Every entry is validated first, so one invalid entry rejects the whole file and nothing is written. \`--dry-run\` checks the file without writing. Write a thematic break in a description as \`***\`: a \`---\` line starts the next task.
- **Link related work**: \`shipbench task create "Task title" --related=spike-slug\` (or \`task edit <slug> --add-related=other-slug\`)
- **Add a time-anchored update**: \`shipbench task comment <slug> "What changed and why."\`
- **Add a multi-line update**: \`shipbench task comment <slug> --body-file update.md\`
- **Edit an update's text**: \`shipbench task comment edit <slug> <index> "Corrected text."\` (also takes \`--body-file\`)
- **Delete an update**: \`shipbench task comment delete <slug> <index>\`
- **Flag a task for attention**: \`shipbench task flag <slug> "Short reason"\` (\`shipbench task unflag <slug>\` clears it)
- **Move a task**: \`shipbench task move <slug> --to=<column>\`, where \`<column>\` is a \`columns[].id\`
- **Finish a task**: move it to the column \`done_column\` names in \`config.json\`
- **Reorder a task when explicitly asked**: \`shipbench task move <slug> --before=other-slug\` (also \`--top\`, \`--bottom\`, \`--after\`, \`--position <n>\`)
- **Archive a task**: \`shipbench task archive <slug>\`
- **Bulk archive done tasks when explicitly requested**: \`shipbench task archive --done\` (add \`--keep=N\` to retain a specific number)
- **List archived tasks**: \`shipbench task list --archived\`
- **Unarchive a task**: \`shipbench task unarchive <slug>\`
- **Delete a task**: \`shipbench task delete <slug>\`
- **Open the board**: \`shipbench board\`
- **Watch the board in the terminal**: \`shipbench board terminal\` (read-only; \`--status\`, \`--tag\`, \`--exclude-tag\`, \`--assignee\`, \`--priority\`, \`--flagged\` narrow it)

### Direct File Operations

Use direct edits only when the CLI is unavailable.

- **Create a task**: Add a new \`.md\` file in \`tasks/\` following the format above.
- **Move a task**: Change the \`status\` field and update the \`updated\` timestamp.
- **Edit a task**: Modify frontmatter fields and/or the description above \`## Task Updates\`. Always update \`updated\`. \`shipbench task edit\` reaches the description and the validated metadata fields (title, priority, assignee, tags, depends_on, related) — use it rather than rewriting a file by hand.
- **Add an Update without the CLI**: Append a \`### <ISO 8601 timestamp>\` heading and text below the trailing \`## Task Updates\` marker.
- **Edit an Update without the CLI**: Change only its text; preserve the \`###\` timestamp heading and update the frontmatter \`updated\` value.
- **Flag a task without the CLI**: Set \`flag\` to a one-line reason or \`true\`, remove the field to clear it, and update \`updated\`.
- **Delete an Update without the CLI**: Remove its heading and text, remove an empty \`## Task Updates\` section, and update the frontmatter \`updated\` value.
- **Delete a task**: Remove the \`.md\` file.

## Important

- Never invent status values not listed in \`config.json\`.
- Reorder tasks only when the user explicitly asks for it.
- Always update the \`updated\` timestamp when modifying a task by hand. Every CLI mutation maintains it for you.
- Do not modify \`config.json\` unless explicitly asked.
- Do not read \`layout.json\` as the visible order or modify it; the CLI and Board own this partial index.
- Do not read or modify \`tasks/archive/\` unless the user explicitly asks about archived work.
- Do not modify the \`created\` timestamp.
`;
}

function generateWelcomeTask(name: string): string {
  const now = new Date().toISOString();
  const status = DEFAULT_CONFIG.default_column;
  const priority = DEFAULT_CONFIG.priority.default;
  return `---
title: Welcome to ${name}
status: ${status}
priority: ${priority}
tags: [getting-started]
created: ${now}
updated: ${now}
---

Your ShipBench project board for **${name}** is set up and ready to go.

## Next Steps

- Create new tasks with \`shipbench task create "My first task"\`
- Open the board with \`shipbench board\`, or watch it in a terminal pane with \`shipbench board terminal\`
- Record a decision with \`shipbench task comment welcome-to-shipbench "What changed and why."\` It lands under Task Updates with a timestamp, like the entry below.
- Edit this file or delete it when you're ready

## Task Updates

### ${now}
Set up this board with \`shipbench init\`.
`;
}

export async function initProject(
  adapter: StorageAdapter,
  options: InitProjectOptions,
): Promise<InitProjectResult> {
  if (!/^[^\s:]+$/.test(options.version)) {
    throw new Error(
      `ShipBench version "${options.version}" can't be stamped into the scaffold: it must be non-empty, without spaces or colons.`,
    );
  }

  const initialState = await inspectProjectInitialization(adapter);
  if (initialState.kind === 'initialized') {
    return {
      created: false,
      config: initialState.config,
      warnings: initialState.warnings,
      scaffold: await readScaffoldStamps(adapter),
    };
  }
  if (initialState.kind !== 'missing') {
    throw new ProjectInitializationError(initialState);
  }

  const { layout: _layout, ...defaultConfig } = DEFAULT_CONFIG;
  const config = { ...defaultConfig, name: options.name };

  // Batched so an adapter that can write several files atomically scaffolds
  // the project in one step.
  await adapter.writeFiles(
    new Map([
      ['.shipbench/config.json', `${JSON.stringify(config, null, 2)}\n`],
      ['.shipbench/layout.json', '{}\n'],
      [README_PATH, generateReadme(options.name, options.version)],
      [AGENTS_PATH, generateAgentsMd(options.name, options.version)],
      [
        '.shipbench/tasks/welcome-to-shipbench.md',
        generateWelcomeTask(options.name),
      ],
    ]),
  );

  const createdState = await inspectProjectInitialization(adapter);
  if (createdState.kind !== 'initialized') {
    if (createdState.kind === 'missing') {
      throw new Error('ShipBench initialization did not create config.json.');
    }
    throw new ProjectInitializationError(createdState);
  }
  return {
    created: true,
    config: createdState.config,
    warnings: createdState.warnings,
    scaffold: SCAFFOLD_PATHS.map(path => ({ path, version: options.version })),
  };
}
