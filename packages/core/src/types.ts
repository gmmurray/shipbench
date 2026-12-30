import type { HandoffConfig, HandoffTemplate } from './handoff.js';
import type { TaskTemplate } from './template.js';

// ── Storage Adapter ──────────────────────────────────────────────

/**
 * Read-only surface. Consumers that only display data (e.g. the CLI's
 * terminal views) hold this type so the compiler prevents accidental
 * write attempts.
 */
export interface ReadableStorageAdapter {
  readFile(path: string): Promise<string>;
  readFileIfExists(path: string): Promise<string | null>;
  listFiles(directory: string): Promise<string[]>;
  readFiles(paths: string[]): Promise<Map<string, string>>;
}

/**
 * Full read/write surface. Used by anything that mutates the `.shipbench/`
 * directory — the CLI and in-repo agents.
 */
export interface StorageAdapter extends ReadableStorageAdapter {
  writeFile(path: string, content: string): Promise<void>;
  writeFiles(files: Map<string, string>): Promise<void>;
  deleteFile(path: string): Promise<void>;
}

// ── Config ──────────────────────────────────────────────────────

export interface ColumnDef {
  id: string;
  label: string;
}

export interface PriorityConfig {
  values: string[];
  default: string;
}

/**
 * Per-column ordered list of task slugs. Tasks present in a column's array
 * render in that order; tasks whose slug isn't listed render below the
 * ordered set (sub-sorted by `created` desc for stable tiebreak). The
 * Uncategorized column ignores layout entirely.
 */
export type BoardLayout = Record<string, string[]>;

/**
 * Controls how the done column is rendered. Cap is applied only when no
 * search query is active — search always bypasses the cap so hidden matches
 * aren't invisible.
 */
export interface DoneDisplayConfig {
  /**
   * Max number of done tasks shown by default. `0` or negative disables the
   * cap entirely (show all).
   */
  max: number;
}

export interface ShipbenchConfig {
  version: number;
  name: string;
  columns: ColumnDef[];
  default_column: string;
  done_column: string;
  done_display: DoneDisplayConfig;
  priority: PriorityConfig;
  schema: {
    custom_fields: Record<string, unknown>;
  };
  /**
   * Handoff templates. `loadConfig` always fills this from the defaults; it is
   * optional so a host that builds a config by hand still type-checks, and
   * every reader falls back to `DEFAULT_HANDOFF`.
   */
  handoff?: HandoffConfig;
  layout: BoardLayout;
}

/**
 * `config.json` as written: the parsed object before defaults merge in. Lets a
 * reader tell a value the file sets from one it falls back to.
 */
export type ConfigFile = Record<string, unknown>;

/**
 * The settings `updateConfig` may change: the ones no task depends on. Columns,
 * priorities, and custom fields stay out, because changing them can leave task
 * files naming values that no longer exist. An omitted key is left as it is.
 */
export interface ConfigChanges {
  name?: string;
  done_display?: { max?: number };
  /**
   * A template given as one string is stored in the form the file already
   * uses: lines when the file holds an array, a string when it holds a string.
   * A template the file doesn't set yet is stored as lines when it spans more
   * than one.
   */
  handoff?: { task?: HandoffTemplate; next?: HandoffTemplate };
}

/** What a config edit leaves behind: the resolved config and the file as written. */
export interface ConfigUpdateResult {
  config: ShipbenchConfig;
  file: ConfigFile;
}

/**
 * What a configuration load warning is about, stable for scripts:
 *
 * - `layout-unparseable`: the layout source is not JSON, or not a record of
 *   slug arrays. Manual ordering was ignored.
 * - `layout-column-unknown`: a layout key names no configured column. Ordering
 *   under that key was ignored.
 */
export type ConfigWarningCode = 'layout-unparseable' | 'layout-column-unknown';

/** A non-fatal problem encountered while resolving project configuration. */
export interface ConfigLoadWarning {
  path: string;
  message: string;
  /** Always set by core. Optional so a host can build a warning without one. */
  code?: ConfigWarningCode;
}

export interface LoadConfigOptions {
  /** Receives recoverable diagnostics without coupling core to an output stream. */
  onWarning?: (warning: ConfigLoadWarning) => void;
}

// ── Task ────────────────────────────────────────────────────────

export interface TaskFrontmatter {
  title: string;
  status: string;
  priority?: string;
  assignee?: string;
  tags?: string[];
  /**
   * Slugs of tasks that must be finished first. Data only — nothing in core
   * gates mutations or moves a task's column based on this. An absent field
   * and an empty array mean the same thing: no dependencies.
   */
  depends_on?: string[];
  /**
   * Slugs of tasks this one is associated with: the spike behind a decision, a
   * sibling sharing a surface. Points at work without ordering it — nothing in
   * core gates, blocks, or moves a task based on this. Undirected: a read that
   * holds both tasks shows the association from either side. Unlike
   * `depends_on`, an archived target is valid.
   */
  related?: string[];
  /**
   * Marks the task for attention, independent of its column: a one-line reason,
   * or `true` when there is none to give. What a flag means is the project's
   * call. Informational only: nothing in core gates or clears it. Omit the field
   * to leave the task unflagged.
   */
  flag?: string | true;
  created: string;
  updated: string;
}

export interface TaskComment {
  timestamp: string;
  text: string;
}

/**
 * A trailing Updates section that could not be parsed, kept verbatim.
 *
 * Present only when the section is malformed, and mutually exclusive with
 * parsed `comments`. Readers should treat `text` as opaque Markdown to display
 * or preserve, never as content to merge into the description — the whole point
 * of the field is that `body` stays the description it claims to be.
 */
export interface UnreadableUpdates {
  /** The section verbatim, starting at its `## Task Updates` line. */
  text: string;
  /** Why the parse failed, as one sentence naming what was expected. */
  reason: string;
}

export interface Task {
  slug: string;
  frontmatter: TaskFrontmatter;
  /** Timeless task description, excluding the reserved trailing Task Updates section. */
  body: string;
  /** Time-anchored entries parsed from the trailing `## Task Updates` section. */
  comments: TaskComment[];
  /**
   * The trailing Updates section, verbatim, when it could not be parsed.
   * `comments` is empty whenever this is set. Writes preserve it unchanged.
   */
  unreadableUpdates?: UnreadableUpdates;
}

/**
 * What a task read warning is about, stable for scripts. `message` says the
 * same thing for a reader and may be reworded; the code is not.
 */
export type TaskWarningCode =
  | 'frontmatter-unparseable'
  | 'updates-unreadable'
  | 'title-invalid'
  | 'status-unknown'
  | 'priority-unknown'
  | 'tags-invalid'
  | 'timestamp-invalid'
  | 'depends-on-invalid'
  | 'depends-on-self'
  | 'depends-on-dangling'
  | 'related-invalid'
  | 'related-self'
  | 'related-dangling'
  | 'flag-invalid'
  | 'field-unknown';

export interface TaskValidationWarning {
  slug: string;
  field: string;
  message: string;
  /** Always set by core. Optional so a host can build a warning without one. */
  code?: TaskWarningCode;
}

/** Diagnostics an initialization check can surface without rejecting a project. */
export type ProjectWarning = ConfigLoadWarning | TaskValidationWarning;

/**
 * A task file whose frontmatter could not be parsed, kept verbatim.
 *
 * There is no `Task` to attach a warning to when the frontmatter itself fails,
 * so a read returns the file as this instead of leaving it out. It has no
 * title, status, or position; hosts render it on its own, read-only, until
 * someone fixes the file.
 */
export interface UnreadableTaskFile {
  /** The filename without `.md`, like any other task slug. */
  slug: string;
  /** Storage path of the file, e.g. `.shipbench/tasks/<slug>.md`. */
  path: string;
  /** The whole file, verbatim. */
  content: string;
  /** Why the frontmatter did not parse, naming the file line where it can. */
  reason: string;
}

export interface TaskReadResult {
  tasks: Task[];
  warnings: TaskValidationWarning[];
  /**
   * Files in the directory whose frontmatter did not parse. Each also has a
   * `frontmatter` entry in `warnings`, but only this carries the file itself.
   */
  unreadable: UnreadableTaskFile[];
  /**
   * Slugs of every file in `tasks/archive/`, set by live reads. The archive is
   * listed, not parsed, so a host can tell an archived `related` target from an
   * unresolved one without loading the archive.
   */
  archivedSlugs?: string[];
}

// ── Board API (consumed by @shipbench/board) ────────────────────

export interface BoardAPI {
  /** When true, the Board hides create/edit/drag affordances and renders a viewing experience only. */
  readonly readOnly?: boolean;

  getConfig(): Promise<ShipbenchConfig>;
  listTasks(): Promise<TaskReadResult>;
  listArchivedTasks(): Promise<TaskReadResult>;
  createTask(
    title: string,
    fields?: Partial<TaskFrontmatter>,
    body?: string,
  ): Promise<Task>;
  /**
   * The project's task templates, unusable ones included. The Board asks each
   * time its New task dialog opens. A host that omits this gets a dialog
   * without a template choice; one that provides it must pass `createTask`'s
   * `body` through.
   */
  listTemplates?(): Promise<TaskTemplate[]>;
  /**
   * Update a task's fields and/or body. When the update changes `status`, the
   * task moves columns, so implementations also maintain layout and return the
   * authoritative new `layout` (mirroring {@link BoardAPI.reorderTask}); `layout`
   * is omitted when the status did not change.
   */
  updateTask(
    slug: string,
    fields: Partial<TaskFrontmatter>,
    body?: string,
  ): Promise<{ task: Task; layout?: BoardLayout }>;
  /** Append a time-stamped entry to the task's trailing Task Updates section. */
  addComment(slug: string, text: string): Promise<Task>;
  /** Edit an entry's text by zero-based index while preserving its timestamp. */
  editComment(slug: string, index: number, text: string): Promise<Task>;
  /** Delete an entry by zero-based index. */
  deleteComment(slug: string, index: number): Promise<Task>;
  moveTask(slug: string, toStatus: string): Promise<Task>;
  /**
   * Move (and reorder) a task. `position` is a 0-based index into the
   * destination column's `layout` entry; `-1` means "append to end".
   * Implementations are expected to return both the (possibly status-changed)
   * task and the authoritative new layout so consumers can reconcile.
   */
  reorderTask(
    slug: string,
    toStatus: string,
    position: number,
  ): Promise<{ task: Task; layout: BoardLayout }>;
  archiveTask(slug: string, options?: { force?: boolean }): Promise<void>;
  unarchiveTask(slug: string): Promise<Task>;
  deleteTask(slug: string): Promise<void>;
  onTasksChanged?(callback: () => void): () => void;
  /**
   * Turn a repo-root-relative path (e.g. `docs/spec.md`) into a URL the host can
   * actually serve, so Markdown links to repo files in a task body resolve to
   * something real. Return `null` when the path has no reachable destination.
   *
   * Optional, like {@link BoardAPI.onTasksChanged}: hosts that cannot point at
   * repo files omit it, and the Board renders those links as plain, visible
   * paths rather than dead anchors.
   */
  resolveRepoLink?(repoRelativePath: string): string | null;
  /**
   * `config.json` as written, so the Board's settings view can mark each value
   * as set in the file or a default. Optional: without it the view shows the
   * effective values with no source.
   */
  getConfigFile?(): Promise<ConfigFile>;
  /**
   * Write the settings no task depends on (see {@link ConfigChanges}) to
   * `config.json`. Optional: a host without it, or a `readOnly` host, gets a
   * read-only settings view.
   */
  updateConfig?(changes: ConfigChanges): Promise<ConfigUpdateResult>;
}
