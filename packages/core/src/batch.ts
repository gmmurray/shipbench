import { resolveSlugCollision, slugify } from './slug.js';
import {
  ARCHIVE_DIR,
  assertBodyWithoutUpdatesMarker,
  listTasks,
  normalizeDependsOn,
  normalizeFlag,
  parseFrontmatter,
  serializeTask,
  TASKS_DIR,
  taskPath,
  updateFence,
  writeLayout,
} from './tasks.js';
import type {
  BoardLayout,
  ShipbenchConfig,
  StorageAdapter,
  Task,
} from './types.js';
import { dependencyCycles } from './validate.js';

/**
 * One task to create in a batch: the fields `createTask` takes, plus a `key`
 * that other entries in the same batch can reference before the task has a
 * slug.
 */
export interface TaskDraft {
  /**
   * A local name for this entry. `depends_on` and `related` in the same batch
   * can name it, and it resolves to the slug the task is created as. It must
   * not match an existing task's slug, so a reference is never ambiguous.
   * Never written to the task file.
   */
  key?: string;
  title: string;
  status?: string;
  priority?: string;
  assignee?: string;
  tags?: string[];
  /** Keys of entries in this batch, or slugs of live tasks. */
  depends_on?: string[];
  /** Keys of entries in this batch, or slugs of live or archived tasks. */
  related?: string[];
  flag?: string | true;
  body?: string;
  /** Where the entry starts in the file it was parsed from, 1-based. Only used to place a problem. */
  line?: number;
}

export interface TaskBatchProblem {
  /** The entry's 1-based position in the batch. Absent for a problem with the batch as a whole. */
  entry?: number;
  /** The file line the entry starts on, when it was parsed from a file. */
  line?: number;
  key?: string;
  message: string;
}

/**
 * Thrown when a batch is rejected. Nothing has been written. `problems` lists
 * every problem found, so one run reports all of them.
 */
export class TaskBatchError extends Error {
  constructor(public readonly problems: TaskBatchProblem[]) {
    const count =
      problems.length === 1 ? '1 problem' : `${problems.length} problems`;
    super(
      [
        `Nothing was created: the batch has ${count}.`,
        ...problems.map(problem => `  ${describeProblem(problem)}`),
      ].join('\n'),
    );
    this.name = 'TaskBatchError';
  }
}

function describeProblem(problem: TaskBatchProblem): string {
  if (problem.entry === undefined) return problem.message;
  const where = [
    problem.key !== undefined ? `key "${problem.key}"` : undefined,
    problem.line !== undefined ? `line ${problem.line}` : undefined,
  ].filter(Boolean);
  return `Entry ${problem.entry}${where.length > 0 ? ` (${where.join(', ')})` : ''}: ${problem.message}`;
}

export interface CreateTasksOptions {
  /** Validate the batch and return the tasks it would create, without writing. */
  dryRun?: boolean;
}

export interface CreateTasksResult {
  /** The created tasks, in batch order. */
  tasks: Task[];
  /** Each entry's key, mapped to the slug its task was created as. */
  keys: Record<string, string>;
}

const DRAFT_FIELDS = new Set([
  'key',
  'title',
  'status',
  'priority',
  'assignee',
  'tags',
  'depends_on',
  'related',
  'flag',
]);
const DELIMITER = '---';

/**
 * Parses a batch file: one or more tasks, each a `---` frontmatter block
 * followed by its Markdown description, written the way a task file is. A
 * `---` line outside a code fence starts the next task, so a description
 * writes a thematic break as `***`.
 *
 * Only the file's structure is checked here. Throws a `TaskBatchError` naming
 * every entry whose frontmatter does not parse or holds a field a draft cannot
 * carry; `createTasks` checks the values.
 */
export function parseTaskBatch(text: string): TaskDraft[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const problems: TaskBatchProblem[] = [];
  const entries: Array<{ line: number; yaml: string[]; body: string[] }> = [];
  let state: 'before' | 'frontmatter' | 'body' = 'before';
  let fence: ReturnType<typeof updateFence> = null;

  for (const [index, line] of lines.entries()) {
    const isDelimiter = line.trimEnd() === DELIMITER;
    if (state === 'before') {
      if (isDelimiter) {
        entries.push({ line: index + 1, yaml: [], body: [] });
        state = 'frontmatter';
      } else if (line.trim()) {
        problems.push({
          line: index + 1,
          message: `Expected the file to start with a "${DELIMITER}" line opening the first task's frontmatter (line ${index + 1}).`,
        });
        throw new TaskBatchError(problems);
      }
      continue;
    }

    const entry = entries[entries.length - 1]!;
    if (state === 'frontmatter') {
      if (isDelimiter) state = 'body';
      else entry.yaml.push(line);
      continue;
    }

    if (!fence && isDelimiter) {
      entries.push({ line: index + 1, yaml: [], body: [] });
      state = 'frontmatter';
      continue;
    }
    entry.body.push(line);
    fence = updateFence(line, fence);
  }

  if (entries.length === 0) {
    throw new TaskBatchError([{ message: 'The batch has no tasks.' }]);
  }
  if (state === 'frontmatter') {
    const last = entries.length;
    problems.push({
      entry: last,
      line: entries[last - 1]!.line,
      message: `The frontmatter is never closed. End it with a "${DELIMITER}" line.`,
    });
  }

  const drafts: TaskDraft[] = [];
  for (const [index, entry] of entries.entries()) {
    if (state === 'frontmatter' && index === entries.length - 1) break;
    const at = { entry: index + 1, line: entry.line };

    let data: unknown;
    try {
      data = parseFrontmatter(
        `${DELIMITER}\n${entry.yaml.join('\n')}\n${DELIMITER}\n`,
      ).data;
    } catch (error) {
      problems.push({
        ...at,
        message: `The frontmatter does not parse: ${yamlFailureReason(error, entry.line)}`,
      });
      continue;
    }
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      problems.push({
        ...at,
        message:
          'The frontmatter is not a set of `key: value` fields. If the previous description uses "---" as a thematic break, write it as "***".',
      });
      continue;
    }

    const fields = { ...(data as Record<string, unknown>) };
    const unknown = Object.keys(fields).filter(
      field => !DRAFT_FIELDS.has(field),
    );
    if (unknown.length > 0) {
      problems.push({
        ...at,
        key: typeof fields.key === 'string' ? fields.key : undefined,
        message: `Unknown field${unknown.length === 1 ? '' : 's'} ${unknown.map(f => `"${f}"`).join(', ')}. A batch entry takes ${[...DRAFT_FIELDS].join(', ')}; created and updated are set for you.`,
      });
      continue;
    }

    drafts.push({
      ...(fields as unknown as TaskDraft),
      body: entry.body.join('\n').trim(),
      line: entry.line,
    });
  }

  if (problems.length > 0) throw new TaskBatchError(problems);
  return drafts;
}

/** js-yaml's reason and line, with the line counted from the top of the batch file. */
function yamlFailureReason(error: unknown, entryLine: number): string {
  const yaml = error as { reason?: unknown; mark?: { line?: unknown } };
  if (typeof yaml.reason === 'string' && typeof yaml.mark?.line === 'number') {
    return `${yaml.reason} at line ${entryLine + yaml.mark.line}.`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** Treats YAML's empty value (`assignee:`) as an omitted field. */
function present<T>(value: T | null | undefined): value is T {
  return value !== undefined && value !== null;
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

/**
 * Creates several tasks in one validated write.
 *
 * Every entry is checked before anything is written: its fields, its
 * references, and the dependency cycles the new tasks would form with each
 * other and the existing board. Any problem rejects the whole batch with a
 * `TaskBatchError` listing all of them, and nothing is written.
 *
 * References in `depends_on` and `related` name another entry's `key` or an
 * existing slug. Slugs are assigned in batch order, so two entries with the
 * same title get `title` and `title-2`, and a key resolves to whichever the
 * collision produced.
 *
 * The task files go to the adapter in one `writeFiles` call. If it fails
 * partway, the files it already wrote are removed before the error is
 * rethrown; how much of that call is atomic is the adapter's to say.
 */
export async function createTasks(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  drafts: readonly TaskDraft[],
  options: CreateTasksOptions = {},
): Promise<CreateTasksResult> {
  if (drafts.length === 0) {
    throw new TaskBatchError([{ message: 'The batch has no tasks.' }]);
  }

  const [liveFiles, archivedFiles, live] = await Promise.all([
    adapter.listFiles(TASKS_DIR),
    adapter.listFiles(ARCHIVE_DIR),
    listTasks(adapter, config),
  ]);
  const slugsOf = (files: string[]) =>
    files.filter(f => f.endsWith('.md')).map(f => f.replace(/\.md$/, ''));
  const liveFileSlugs = new Set(slugsOf(liveFiles));
  const archivedSlugs = new Set(slugsOf(archivedFiles));
  const liveTaskSlugs = new Set(live.tasks.map(task => task.slug));
  const takenSlugs = new Set([...liveFileSlugs, ...archivedSlugs]);
  const statuses = new Set(config.columns.map(column => column.id));

  const problems: TaskBatchProblem[] = [];
  const slugs: Array<string | undefined> = [];
  const keys = new Map<string, number>();

  // First pass: everything an entry can get wrong on its own, plus its key and
  // slug, which the second pass needs to resolve references.
  for (const [index, draft] of drafts.entries()) {
    const at = (message: string) =>
      problems.push({
        entry: index + 1,
        line: draft.line,
        key: typeof draft.key === 'string' ? draft.key : undefined,
        message,
      });

    if (present(draft.key)) {
      const key = typeof draft.key === 'string' ? draft.key.trim() : '';
      if (!key) {
        at('Expected key to be a non-empty name.');
      } else if (keys.has(key)) {
        at(`Key "${key}" is already used by entry ${keys.get(key)! + 1}.`);
      } else if (takenSlugs.has(key)) {
        at(
          `Key "${key}" is also an existing task's slug, so a reference to it would be ambiguous. Choose another key.`,
        );
      } else {
        keys.set(key, index);
      }
    }

    const title = typeof draft.title === 'string' ? draft.title.trim() : '';
    const baseSlug = slugify(title);
    if (!present(draft.title)) {
      at('Missing title.');
    } else if (typeof draft.title !== 'string') {
      at(
        'Expected title to be text. Quote it if YAML reads it as a number or date.',
      );
    } else if (!baseSlug) {
      at('The title must contain at least one slug-able character.');
    }
    if (baseSlug) {
      const slug = resolveSlugCollision(baseSlug, takenSlugs);
      takenSlugs.add(slug);
      slugs[index] = slug;
    }

    if (present(draft.status) && !statuses.has(draft.status)) {
      at(
        `Invalid status "${draft.status}". Valid: ${[...statuses].join(', ')}`,
      );
    }
    if (
      present(draft.priority) &&
      !config.priority.values.includes(draft.priority)
    ) {
      at(
        `Invalid priority "${draft.priority}". Valid: ${config.priority.values.join(', ')}`,
      );
    }
    if (present(draft.assignee) && typeof draft.assignee !== 'string') {
      at('Expected assignee to be a text label.');
    }
    if (present(draft.tags) && !isStringList(draft.tags)) {
      at('Expected tags to be a list of text labels.');
    }
    for (const field of ['depends_on', 'related'] as const) {
      if (present(draft[field]) && !isStringList(draft[field])) {
        at(
          `Expected ${field} to be a list of keys or task slugs, like [schema, build-api].`,
        );
      }
    }
    try {
      normalizeFlag(present(draft.flag) ? draft.flag : undefined);
    } catch (error) {
      at((error as Error).message);
    }
    if (present(draft.body)) {
      if (typeof draft.body !== 'string') {
        at('Expected the description to be Markdown text.');
      } else {
        try {
          assertBodyWithoutUpdatesMarker(draft.body);
        } catch (error) {
          at((error as Error).message);
        }
      }
    }
  }

  // Second pass: references. A key wins over a slug, which is safe because a
  // key may not equal an existing slug.
  const resolved: Array<{ dependsOn?: string[]; related?: string[] }> = [];
  for (const [index, draft] of drafts.entries()) {
    const at = (message: string) =>
      problems.push({
        entry: index + 1,
        line: draft.line,
        key: typeof draft.key === 'string' ? draft.key : undefined,
        message,
      });
    const own = slugs[index];
    const resolveReference = (reference: string) => {
      const keyed = keys.get(reference);
      return keyed !== undefined
        ? { slug: slugs[keyed], keyed: true }
        : { slug: reference, keyed: false };
    };

    const dependsOn: string[] = [];
    if (isStringList(draft.depends_on)) {
      for (const reference of normalizeDependsOn(draft.depends_on) ?? []) {
        const { slug, keyed } = resolveReference(reference);
        if (slug === undefined) continue; // that entry's title already failed
        if (slug === own) {
          at('The task cannot depend on itself.');
        } else if (keyed || liveTaskSlugs.has(slug)) {
          dependsOn.push(slug);
        } else if (archivedSlugs.has(slug)) {
          at(
            `Dependency "${reference}" is archived, and an archived dependency already counts as finished. Leave it out.`,
          );
        } else {
          at(
            `Unknown dependency "${reference}" — no key in this batch or live task matches it.`,
          );
        }
      }
    }

    const related: string[] = [];
    if (isStringList(draft.related)) {
      for (const reference of normalizeDependsOn(draft.related) ?? []) {
        const { slug, keyed } = resolveReference(reference);
        if (slug === undefined) continue;
        if (slug === own) {
          at('The task cannot be related to itself.');
        } else if (
          keyed ||
          liveFileSlugs.has(slug) ||
          archivedSlugs.has(slug)
        ) {
          related.push(slug);
        } else {
          at(
            `Unknown related task "${reference}" — no key in this batch or live or archived task matches it.`,
          );
        }
      }
    }

    resolved[index] = {
      dependsOn: normalizeDependsOn(dependsOn),
      related: normalizeDependsOn(related),
    };
  }

  // A cycle needs at least one new task to be this batch's problem: an existing
  // board's own cycle is `validate`'s to report.
  const newSlugs = new Map<string, number>();
  for (const [index, slug] of slugs.entries()) {
    if (slug !== undefined) newSlugs.set(slug, index);
  }
  const graph = [
    ...live.tasks,
    ...[...newSlugs].map(
      ([slug, index]) =>
        ({
          slug,
          frontmatter: { depends_on: resolved[index]?.dependsOn },
        }) as Task,
    ),
  ];
  for (const cycle of dependencyCycles(graph)) {
    const first = cycle.find(slug => newSlugs.has(slug));
    if (first === undefined) continue;
    const index = newSlugs.get(first)!;
    const draft = drafts[index]!;
    problems.push({
      entry: index + 1,
      line: draft.line,
      key: typeof draft.key === 'string' ? draft.key : undefined,
      message: `Dependency cycle: ${cycle.join(' → ')}. None of these tasks could become available.`,
    });
  }

  if (problems.length > 0) {
    problems.sort((a, b) => (a.entry ?? 0) - (b.entry ?? 0));
    throw new TaskBatchError(problems);
  }

  const now = new Date().toISOString();
  const tasks: Task[] = drafts.map((draft, index) => ({
    slug: slugs[index]!,
    frontmatter: {
      title: draft.title.trim(),
      status: present(draft.status) ? draft.status : config.default_column,
      priority: present(draft.priority)
        ? draft.priority
        : config.priority.default,
      assignee: present(draft.assignee) ? draft.assignee : undefined,
      tags: present(draft.tags) ? [...new Set(draft.tags)] : undefined,
      depends_on: resolved[index]!.dependsOn,
      related: resolved[index]!.related,
      flag: normalizeFlag(present(draft.flag) ? draft.flag : undefined),
      created: now,
      updated: now,
    },
    body: present(draft.body) ? draft.body : '',
    comments: [],
  }));
  const keyMap: Record<string, string> = {};
  for (const [key, index] of keys) keyMap[key] = slugs[index]!;

  if (options.dryRun) return { tasks, keys: keyMap };

  const files = new Map(
    tasks.map(task => [taskPath(task.slug), serializeTask(task)]),
  );
  try {
    await adapter.writeFiles(files);
  } catch (error) {
    await removeWritten(adapter, [...files.keys()], error);
  }

  // Append each new task to its column in batch order, as `createTask` does
  // for one. The done column is time-sorted and keeps no manual order.
  const layout: BoardLayout = { ...(config.layout ?? {}) };
  for (const task of tasks) {
    const { status } = task.frontmatter;
    if (status === config.done_column) continue;
    layout[status] = [...(layout[status] ?? []), task.slug];
  }
  await writeLayout(adapter, config, layout);

  return { tasks, keys: keyMap };
}

/**
 * Removes the task files a failed `writeFiles` left behind, then rethrows. The
 * paths did not exist before the batch, so removing them loses nothing.
 */
async function removeWritten(
  adapter: StorageAdapter,
  paths: string[],
  cause: unknown,
): Promise<never> {
  const left: string[] = [];
  for (const path of paths) {
    try {
      if ((await adapter.readFileIfExists(path)) !== null) {
        await adapter.deleteFile(path);
      }
    } catch {
      left.push(path);
    }
  }
  const reason = cause instanceof Error ? cause.message : String(cause);
  throw new Error(
    left.length === 0
      ? `Could not write the batch: ${reason}. Nothing was created.`
      : `Could not write the batch: ${reason}. These files were written and could not be removed: ${left.join(', ')}`,
    { cause },
  );
}
