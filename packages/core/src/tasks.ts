import matter from 'gray-matter';
import { taskFlag } from './flag.js';
import { layoutAfterMove, layoutWithoutTask } from './layout.js';
import { relatedSlugs } from './related.js';
import { assertTaskSlug, resolveSlugCollision, slugify } from './slug.js';
import type {
  BoardLayout,
  ReadableStorageAdapter,
  ShipbenchConfig,
  StorageAdapter,
  Task,
  TaskComment,
  TaskFrontmatter,
  TaskReadResult,
  TaskValidationWarning,
  UnreadableTaskFile,
  UnreadableUpdates,
} from './types.js';

export const TASKS_DIR = '.shipbench/tasks';
export const ARCHIVE_DIR = `${TASKS_DIR}/archive`;
const CONFIG_PATH = '.shipbench/config.json';
const LAYOUT_PATH = '.shipbench/layout.json';
const UPDATES_HEADING = '## Task Updates';
const ISO_8601_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
/** A column-0 ATX heading, captured as (marker, text). */
const ATX_HEADING = /^(#{1,6})\s+(.+?)\s*$/;
/**
 * Distinguishes an entry heading from a heading in an entry's prose.
 *
 * Only the `### <ISO 8601 timestamp>` form opens an entry, but a hand-written
 * one at the wrong level still needs to be caught rather than silently folded
 * into the previous entry. A leading calendar date is what separates the two:
 * an update writing about `#### 2026-01-04T09:00:00Z` meant a heading; one
 * writing `#### Rollback plan` meant prose.
 */
const ENTRY_HEADING_TEXT = /^\d{4}-\d{2}-\d{2}/;
type Awaitable<T> = T | PromiseLike<T>;

/**
 * The storage path of a task file. Every exported function that turns a
 * caller's slug into a path goes through here, so a slug like `../../README`
 * is rejected before it reaches the adapter.
 */
export function taskPath(slug: string, directory = TASKS_DIR): string {
  assertTaskSlug(slug);
  return `${directory}/${slug}.md`;
}

export interface GetTaskOptions {
  archived?: boolean;
}

export interface ListTasksOptions {
  /** Already-read or concurrently-loading tasks from `tasks/archive/`. */
  archivedTasks?: Awaitable<readonly Task[]>;
  /** Archive file slugs, including files whose contents did not parse. */
  archivedSlugs?: Awaitable<Iterable<string>>;
}

export class ArchiveBlockedError extends Error {
  constructor(
    public readonly slug: string,
    public readonly dependentSlugs: string[],
  ) {
    super(
      `Cannot archive "${slug}" because live tasks depend on it: ${dependentSlugs.join(', ')}`,
    );
    this.name = 'ArchiveBlockedError';
  }
}

/**
 * Thrown by any read or write of a single task whose frontmatter does not
 * parse. `file` carries what a list read returns in `unreadable`, so a host
 * can show the file instead of only the message.
 */
export class UnreadableTaskError extends Error {
  constructor(public readonly file: UnreadableTaskFile) {
    super(
      `Cannot read task "${file.slug}": the frontmatter in ${file.path} does not parse. ${file.reason} Fix the file to restore the task.`,
    );
    this.name = 'UnreadableTaskError';
  }
}

const KNOWN_FRONTMATTER_FIELDS = new Set<string>([
  'title',
  'status',
  'priority',
  'assignee',
  'tags',
  'depends_on',
  'related',
  'flag',
  'created',
  'updated',
]);

function normalizeTimestamp(v: unknown): unknown {
  // js-yaml converts unquoted ISO timestamps into Date objects. The frontmatter
  // type promises strings, so coerce back.
  return v instanceof Date ? v.toISOString() : v;
}

interface ParsedTaskBody {
  body: string;
  comments: TaskComment[];
  unreadableUpdates?: UnreadableUpdates;
}

interface MarkdownFence {
  marker: '`' | '~';
  length: number;
}

export function updateFence(
  line: string,
  current: MarkdownFence | null,
): MarkdownFence | null {
  const match = line.match(/^\s{0,3}(`{3,}|~{3,})/);
  if (!match) return current;

  const sequence = match[1]!;
  const marker = sequence[0] as MarkdownFence['marker'];
  if (!current) return { marker, length: sequence.length };
  if (current.marker === marker && sequence.length >= current.length)
    return null;
  return current;
}

/** Names the line a parse failure happened on, trimmed and length-capped. */
function quoteLine(line: string): string {
  const text = line.trim();
  return text.length > 60 ? `"${text.slice(0, 57)}..."` : `"${text}"`;
}

function parseTaskBody(rawBody: string): ParsedTaskBody {
  const body = rawBody.trim();
  if (!body) return { body: '', comments: [] };

  const lines = body.split(/\r?\n/);
  const updatesHeadings: number[] = [];
  let fence: MarkdownFence | null = null;

  for (const [index, line] of lines.entries()) {
    if (!fence && line.trimEnd() === UPDATES_HEADING) {
      updatesHeadings.push(index);
    }
    fence = updateFence(line, fence);
  }

  if (updatesHeadings.length === 0) return { body, comments: [] };

  const updatesIndex = updatesHeadings[0]!;
  const description = lines.slice(0, updatesIndex).join('\n').trim();

  /**
   * Quarantines a section that will not parse, keeping the split computed
   * above. Folding it back into `body` is what let `updateTask` overwrite a
   * whole Updates section on a description edit, and what put the raw section
   * in front of readers as though it were the description. `body` stays the
   * description it claims to be; the section stays byte-identical until a
   * human fixes it.
   */
  const unreadable = (reason: string): ParsedTaskBody => ({
    body: description,
    comments: [],
    unreadableUpdates: {
      text: lines.slice(updatesIndex).join('\n').trim(),
      reason,
    },
  });

  if (updatesHeadings.length > 1) {
    return unreadable(`found more than one "${UPDATES_HEADING}" heading.`);
  }

  const updateLines = lines.slice(updatesIndex + 1);
  const comments: TaskComment[] = [];
  let timestamp: string | null = null;
  let textLines: string[] = [];
  let unclosedFenceLine: string | null = null;
  fence = null;

  const finishComment = (): string | null => {
    if (timestamp === null) return null;
    const text = textLines.join('\n').trim();
    if (!text) return `entry "${timestamp}" has no text.`;
    comments.push({ timestamp, text });
    return null;
  };

  for (const line of updateLines) {
    const outsideFence = fence === null;
    const fenceOnLine = /^\s{0,3}(`{3,}|~{3,})/.test(line);

    if (outsideFence && !fenceOnLine) {
      const heading = line.match(ATX_HEADING);
      // Everything else a heading can say belongs to the entry's prose. Only a
      // heading that was reaching for a timestamp is judged as an entry heading.
      if (heading && ENTRY_HEADING_TEXT.test(heading[2]!)) {
        if (heading[1]!.length !== 3) {
          return unreadable(
            `expected each entry heading to use "### <ISO 8601 timestamp>", saw ${quoteLine(line)}.`,
          );
        }

        const previousError = finishComment();
        if (previousError) return unreadable(previousError);

        const nextTimestamp = heading[2]!;
        if (
          !ISO_8601_TIMESTAMP.test(nextTimestamp) ||
          Number.isNaN(Date.parse(nextTimestamp))
        ) {
          return unreadable(
            `"${nextTimestamp}" is not an ISO 8601 timestamp, in ${quoteLine(line)}.`,
          );
        }
        timestamp = nextTimestamp;
        textLines = [];
        continue;
      }
    }

    if (timestamp === null) {
      if (line.trim()) {
        return unreadable(
          `expected "### <ISO 8601 timestamp>" before entry text, saw ${quoteLine(line)}.`,
        );
      }
    } else {
      textLines.push(line);
    }
    fence = updateFence(line, fence);
    if (fence) unclosedFenceLine ??= line;
    else unclosedFenceLine = null;
  }

  if (fence) {
    return unreadable(
      `an entry leaves the code fence opened by ${quoteLine(unclosedFenceLine ?? '')} unclosed.`,
    );
  }

  const finalError = finishComment();
  if (finalError) return unreadable(finalError);
  if (comments.length === 0) {
    return unreadable('the section contains no entries.');
  }

  return { body: description, comments };
}

/**
 * Rejects a description the next read would mis-file.
 *
 * `serializeTask` writes `task.body` verbatim above the Updates section, and
 * the next `parseTaskBody` splits at the first unfenced `## Task Updates`
 * heading. Two descriptions break that split:
 *
 * - One carrying the marker itself either turns part of itself into comments or
 *   reads back as a malformed Updates section.
 * - One leaving a code fence open swallows the real marker below it, so every
 *   entry silently disappears from `task get`, the board, and search while
 *   still sitting in the file.
 *
 * Neither is recoverable by the caller, so refuse the write instead. Fenced
 * occurrences of the marker are safe — the parser ignores those too.
 */
export function assertBodyWithoutUpdatesMarker(body: string): void {
  let fence: MarkdownFence | null = null;
  for (const line of body.split(/\r?\n/)) {
    if (!fence && line.trimEnd() === UPDATES_HEADING) {
      throw new Error(
        `Invalid task description: remove the "${UPDATES_HEADING}" heading — that section is written by \`task comment\`. Put the heading in a code fence if the description means it literally.`,
      );
    }
    fence = updateFence(line, fence);
  }
  if (fence) {
    throw new Error(
      'Invalid task description: close the code fence this description opens. An open fence runs past the end of the description and hides the Updates section from every read.',
    );
  }
}

/**
 * Rejects Updates entry text the next read would mis-file.
 *
 * `serializeTask` writes entry text verbatim under its `### <timestamp>`
 * heading, so text that reads as structure rather than prose writes cleanly and
 * then fails on the *next* read — and a task whose Updates section is malformed
 * refuses every `task comment` command, including the ones that would repair
 * it. Fail here, on the command that caused it, while the file is still good.
 *
 * The rules mirror the branches of `parseTaskBody`. A heading is prose unless it
 * reaches for a timestamp, which is why ordinary Markdown headings are fine in
 * an update.
 */
function assertCommentTextIsParsable(text: string): void {
  let fence: MarkdownFence | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (!fence) {
      if (line.trimEnd() === UPDATES_HEADING) {
        throw new Error(
          `Invalid task update: remove the "${UPDATES_HEADING}" heading — a second one would leave the section unreadable. Put it in a code fence if the update means it literally.`,
        );
      }
      const heading = line.match(ATX_HEADING);
      if (heading && ENTRY_HEADING_TEXT.test(heading[2]!)) {
        throw new Error(
          `Invalid task update: "${line.trim()}" reads as an entry heading and would split this update in two. Indent it, fence it, or drop the leading "#".`,
        );
      }
    }
    fence = updateFence(line, fence);
  }
  if (fence) {
    throw new Error(
      'Invalid task update: close the code fence this update opens. An open fence runs past the end of the update and swallows the entries below it.',
    );
  }
}

/**
 * `matter`, minus a cache that poisons itself.
 *
 * gray-matter memoizes by content, and it inserts the still-empty result into
 * that cache *before* parsing the front matter. A YAML error therefore leaves a
 * poisoned entry behind: parsing the same bytes again returns `{ data: {} }` and
 * succeeds, turning a loud failure into a task with no title and no status.
 *
 * A one-shot CLI command never notices — it parses each file once and exits.
 * Anything that re-reads does: a watcher firing twice on a file still being
 * written gets an error, then a phantom task whose `title` is `undefined`, which
 * is a crash in any consumer that measures it.
 */
export function parseFrontmatter(fileContent: string) {
  try {
    return matter(fileContent);
  } catch (error) {
    // `clearCache` is in gray-matter's README but not in its own `.d.ts`.
    (matter as unknown as { clearCache(): void }).clearCache();
    throw error;
  }
}

/**
 * One sentence on why frontmatter failed, for a reader who has the file open.
 *
 * js-yaml's own message repeats a snippet and a column, and the column is not
 * reliable once gray-matter has sliced the frontmatter out. Its `reason` and
 * line are: the line counts from the opening `---`, so it matches the file.
 */
export function frontmatterFailureReason(error: unknown): string {
  const yaml = error as { reason?: unknown; mark?: { line?: unknown } };
  if (typeof yaml.reason === 'string' && typeof yaml.mark?.line === 'number') {
    const reason = yaml.reason.charAt(0).toUpperCase() + yaml.reason.slice(1);
    return `${reason} at line ${yaml.mark.line + 1}.`;
  }
  return error instanceof Error ? error.message : String(error);
}

function parseTaskFile(slug: string, fileContent: string, path: string): Task {
  const unreadable = (reason: string) =>
    new UnreadableTaskError({ slug, path, content: fileContent, reason });

  let parsed: ReturnType<typeof parseFrontmatter>;
  try {
    parsed = parseFrontmatter(fileContent);
  } catch (error) {
    throw unreadable(frontmatterFailureReason(error));
  }
  const { data, content: bodyContent } = parsed;
  // YAML that parses to a list or a bare value is still not a task: spread
  // into frontmatter it would become fields named `0`, `1`, ...
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw unreadable(
      'The frontmatter is not a set of `key: value` fields, so it has no title or status.',
    );
  }
  const parsedBody = parseTaskBody(bodyContent);
  const frontmatter = {
    ...data,
    created: normalizeTimestamp(data.created),
    updated: normalizeTimestamp(data.updated),
  } as TaskFrontmatter;
  const task: Task = {
    slug,
    frontmatter,
    body: parsedBody.body,
    comments: parsedBody.comments,
  };
  if (parsedBody.unreadableUpdates) {
    task.unreadableUpdates = parsedBody.unreadableUpdates;
  }
  return task;
}

function stripUndefined<T extends object>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export function serializeTask(task: Task): string {
  const sections: string[] = [];
  if (task.body.trim()) sections.push(task.body.trim());

  // A section that would not parse is written back byte-identical. It already
  // carries its own `## Task Updates` line, and `comments` is empty beside it,
  // so a frontmatter or description write cannot quietly drop it.
  if (task.unreadableUpdates) {
    sections.push(task.unreadableUpdates.text.trim());
  } else if ((task.comments ?? []).length > 0) {
    const entries = task.comments
      .map(comment => `### ${comment.timestamp}\n${comment.text.trim()}`)
      .join('\n\n');
    sections.push(`${UPDATES_HEADING}\n\n${entries}`);
  }

  // gray-matter delegates to js-yaml, which throws on `undefined` values.
  // Cast to satisfy gray-matter's loose `object` typing.
  return matter.stringify(
    `\n${sections.join('\n\n')}\n`,
    stripUndefined(task.frontmatter) as unknown as Record<string, unknown>,
  );
}

function assertValidStatus(status: string, config: ShipbenchConfig): void {
  const valid = new Set(config.columns.map(c => c.id));
  if (!valid.has(status)) {
    throw new Error(
      `Invalid status "${status}". Valid: ${[...valid].join(', ')}`,
    );
  }
}

function assertValidPriority(priority: string, config: ShipbenchConfig): void {
  if (!config.priority.values.includes(priority)) {
    throw new Error(
      `Invalid priority "${priority}". Valid: ${config.priority.values.join(', ')}`,
    );
  }
}

/**
 * Normalizes a `depends_on` or `related` value to a deduped slug list. Absent, empty, and
 * all-blank values collapse to `undefined` so the field is omitted on write
 * rather than serialized as an empty array.
 */
export function normalizeDependsOn(
  value: string[] | undefined,
): string[] | undefined {
  if (!value) return undefined;
  const deduped = [...new Set(value.map(s => s.trim()).filter(Boolean))];
  return deduped.length > 0 ? deduped : undefined;
}

/**
 * Write-time flag validation. A flag is `true` or a one-line reason; `undefined`
 * clears it. A blank reason, a line break, or any other value is rejected
 * rather than written as something the next read would treat as unflagged.
 * Returns the reason trimmed.
 */
export function normalizeFlag(value: unknown): string | true | undefined {
  if (value === undefined || value === true) return value;
  if (typeof value !== 'string') {
    throw new Error(
      'Invalid flag: expected a short reason or `true`. Omit the field to clear the flag.',
    );
  }
  const reason = value.trim();
  if (!reason) {
    throw new Error(
      'Invalid flag: the reason is blank. Leave the reason out to flag without one.',
    );
  }
  if (/[\r\n]/.test(reason)) {
    throw new Error(
      'Invalid flag: keep the reason to one line. Put the detail in a Task Update.',
    );
  }
  return reason;
}

/**
 * Write-time `related` validation. Rejects self-reference and slugs matching no
 * live or archived task file. An archived target is valid, unlike for
 * `depends_on`: a finished prerequisite is already satisfied and rarely worth
 * writing, while pointing at finished work is the ordinary reason to link.
 *
 * Only slugs the write adds are checked against the files. One the task already
 * carries may have gone dangling since it was written, which is a read warning;
 * rejecting it here would make every edit to the field fail until someone also
 * removed a link they did not touch.
 */
async function assertValidRelated(
  adapter: ReadableStorageAdapter,
  slug: string,
  related: string[] | undefined,
  existing: readonly string[] = [],
): Promise<void> {
  if (!related || related.length === 0) return;

  if (related.includes(slug)) {
    throw new Error(`Task "${slug}" cannot be related to itself.`);
  }

  const added = related.filter(target => !existing.includes(target));
  if (added.length === 0) return;

  const [liveFiles, archivedFiles] = await Promise.all([
    adapter.listFiles(TASKS_DIR),
    adapter.listFiles(ARCHIVE_DIR),
  ]);
  const known = new Set(
    [...liveFiles, ...archivedFiles]
      .filter(file => file.endsWith('.md'))
      .map(file => file.replace(/\.md$/, '')),
  );
  for (const target of added) {
    if (!known.has(target)) {
      throw new Error(
        `Unknown related task "${target}" — no live or archived task file matches that slug.`,
      );
    }
  }
}

/**
 * Write-time dependency validation. Rejects self-reference, slugs with no task
 * file, and direct two-hop cycles. Deeper cycles are intentionally not walked —
 * `validateProject` reports those, on request rather than on every write.
 */
async function assertValidDependsOn(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  dependsOn: string[] | undefined,
): Promise<void> {
  if (!dependsOn || dependsOn.length === 0) return;

  if (dependsOn.includes(slug)) {
    throw new Error(`Task "${slug}" cannot depend on itself.`);
  }

  const { tasks } = await listTasks(adapter, config);
  const bySlug = new Map(tasks.map(t => [t.slug, t]));

  for (const dep of dependsOn) {
    const target = bySlug.get(dep);
    if (!target) {
      throw new Error(
        `Unknown dependency "${dep}" — no task file matches that slug.`,
      );
    }
    if (target.frontmatter.depends_on?.includes(slug)) {
      throw new Error(
        `Dependency cycle: "${dep}" already depends on "${slug}".`,
      );
    }
  }
}

/**
 * The read warning for a task whose Updates section could not be parsed.
 *
 * Exported so the single-task reads can report it too. `validateTask` only runs
 * over a whole directory, because `depends_on` warnings need every slug; this
 * one needs neither config nor slugs, and a caller that reads one task is
 * exactly the caller who should hear that its Updates section is unreadable.
 */
export function unreadableUpdatesWarning(
  task: Task,
): TaskValidationWarning | undefined {
  if (!task.unreadableUpdates) return undefined;
  return {
    slug: task.slug,
    field: 'updates',
    code: 'updates-unreadable',
    message: `Malformed Updates section: ${task.unreadableUpdates.reason} The section is preserved verbatim in the file and is not part of the description.`,
  };
}

function validateTask(
  task: Task,
  config: ShipbenchConfig,
  knownSlugs: Set<string>,
  knownRelatedSlugs: Set<string>,
  archiveConsulted: boolean,
): TaskValidationWarning[] {
  const warnings: TaskValidationWarning[] = [];
  const validStatuses = new Set(config.columns.map(c => c.id));
  const updatesWarning = unreadableUpdatesWarning(task);

  if (updatesWarning) {
    warnings.push(updatesWarning);
  }

  // Required fields a hand edit can drop or mistype. Nothing on the write path
  // can produce these, so they only ever come from a file edited outside core.
  const { title } = task.frontmatter as { title?: unknown };
  if (typeof title !== 'string' || !title.trim()) {
    warnings.push({
      slug: task.slug,
      field: 'title',
      code: 'title-invalid',
      message:
        title === undefined || title === null
          ? 'Missing title. Every task needs a non-empty `title`.'
          : typeof title === 'string'
            ? 'Blank title. Every task needs a non-empty `title`.'
            : `Expected title to be text (got ${JSON.stringify(title)}).`,
    });
  }

  if (!validStatuses.has(task.frontmatter.status)) {
    warnings.push({
      slug: task.slug,
      field: 'status',
      code: 'status-unknown',
      message:
        task.frontmatter.status === undefined ||
        task.frontmatter.status === null
          ? `Missing status. Valid: ${[...validStatuses].join(', ')}`
          : `Unknown status "${task.frontmatter.status}". Valid: ${[...validStatuses].join(', ')}`,
    });
  }

  if (
    task.frontmatter.priority &&
    !config.priority.values.includes(task.frontmatter.priority)
  ) {
    warnings.push({
      slug: task.slug,
      field: 'priority',
      code: 'priority-unknown',
      message: `Unknown priority "${task.frontmatter.priority}". Valid: ${config.priority.values.join(', ')}`,
    });
  }

  const { tags } = task.frontmatter as { tags?: unknown };
  if (
    tags !== undefined &&
    tags !== null &&
    (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string'))
  ) {
    warnings.push({
      slug: task.slug,
      field: 'tags',
      code: 'tags-invalid',
      message: 'Expected tags to be a list of text labels.',
    });
  }

  for (const field of ['created', 'updated'] as const) {
    const value = (task.frontmatter as unknown as Record<string, unknown>)[
      field
    ];
    if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
      warnings.push({
        slug: task.slug,
        field,
        code: 'timestamp-invalid',
        message:
          value === undefined || value === null
            ? `Missing ${field} timestamp. Core sets it on every write; restore it from Git history.`
            : `Expected ${field} to be an ISO 8601 timestamp (got ${JSON.stringify(value)}).`,
      });
    }
  }

  const dependsOn = task.frontmatter.depends_on;
  // Unlike an empty `related:`, an empty `depends_on:` is not a list, and
  // availability reads it as unmet, so it gets the warning too.
  if (
    dependsOn !== undefined &&
    (!Array.isArray(dependsOn) ||
      dependsOn.some(entry => typeof entry !== 'string'))
  ) {
    warnings.push({
      slug: task.slug,
      field: 'depends_on',
      code: 'depends-on-invalid',
      message: 'Expected depends_on to be a list of task slugs.',
    });
  } else if (dependsOn) {
    // A dep target can be deleted after the dependent task was written, so
    // dangling slugs are a read-time warning rather than a load failure.
    for (const dep of new Set(dependsOn)) {
      if (dep === task.slug) {
        warnings.push({
          slug: task.slug,
          field: 'depends_on',
          code: 'depends-on-self',
          message: `The task depends on itself, so it can never become available.`,
        });
      } else if (!knownSlugs.has(dep)) {
        warnings.push({
          slug: task.slug,
          field: 'depends_on',
          code: 'depends-on-dangling',
          message: archiveConsulted
            ? `Dangling dependency "${dep}" — no live or archived task file matches that slug, so the task can never become available.`
            : `Dangling dependency "${dep}" — no live task file matches that slug (it may be archived).`,
        });
      }
    }
  }

  // `related` resolves against the archive as well, because an archived target
  // is a valid one. Only a slug matching no file at all is dangling.
  const related = (task.frontmatter as { related?: unknown }).related;
  if (
    related !== undefined &&
    related !== null &&
    (!Array.isArray(related) ||
      related.some(entry => typeof entry !== 'string'))
  ) {
    warnings.push({
      slug: task.slug,
      field: 'related',
      code: 'related-invalid',
      message: 'Expected related to be a list of task slugs.',
    });
  }
  for (const target of relatedSlugs(task)) {
    if (target === task.slug) {
      warnings.push({
        slug: task.slug,
        field: 'related',
        code: 'related-self',
        message: 'The task lists itself in related. Reads ignore the entry.',
      });
    } else if (!knownRelatedSlugs.has(target)) {
      warnings.push({
        slug: task.slug,
        field: 'related',
        code: 'related-dangling',
        message: `Dangling related task "${target}" — no live or archived task file matches that slug.`,
      });
    }
  }

  // An empty `flag:` parses as null and means what an omitted field means, as
  // an empty `assignee:` does. Anything else that does not flag is a mistake.
  const flag = (task.frontmatter as { flag?: unknown }).flag;
  if (flag !== undefined && flag !== null && !taskFlag(task)) {
    warnings.push({
      slug: task.slug,
      field: 'flag',
      code: 'flag-invalid',
      message:
        'Expected flag to be `true` or a short reason. The task reads as unflagged.',
    });
  }

  for (const field of Object.keys(task.frontmatter)) {
    if (!KNOWN_FRONTMATTER_FIELDS.has(field)) {
      warnings.push({
        slug: task.slug,
        field,
        code: 'field-unknown',
        message: `Unknown frontmatter field "${field}" (preserved).`,
      });
    }
  }

  return warnings;
}

async function listTasksInDirectory(
  adapter: ReadableStorageAdapter,
  config: ShipbenchConfig,
  directory: string,
  additionalKnownSlugs: Awaitable<Iterable<string>> = [],
  otherDirectorySlugs: Awaitable<Iterable<string>> = [],
  /** Whether `additionalKnownSlugs` covers the archive, so a dangling slug is in neither. */
  archiveConsulted = false,
): Promise<Omit<TaskReadResult, 'archivedSlugs'>> {
  const files = await adapter.listFiles(directory);
  const mdFiles = files.filter(f => f.endsWith('.md'));

  if (mdFiles.length === 0) {
    return { tasks: [], warnings: [], unreadable: [] };
  }

  const paths = mdFiles.map(f => `${directory}/${f}`);
  const contents = await adapter.readFiles(paths);

  const tasks: Task[] = [];
  const warnings: TaskValidationWarning[] = [];
  const unreadable: UnreadableTaskFile[] = [];
  for (const [path, content] of contents) {
    const slug = path.replace(`${directory}/`, '').replace(/\.md$/, '');
    try {
      tasks.push(parseTaskFile(slug, content, path));
    } catch (error) {
      if (!(error instanceof UnreadableTaskError)) throw error;
      unreadable.push(error.file);
      warnings.push({
        slug,
        field: 'frontmatter',
        code: 'frontmatter-unparseable',
        message: `Could not parse frontmatter in "${path}": ${error.file.reason}`,
      });
    }
  }

  // Validation runs in a second pass because `depends_on` warnings need the
  // full set of task-file slugs to spot dangling references. Include files
  // whose frontmatter could not be parsed: the dependency target still exists,
  // even though this read cannot return it as a valid Task.
  const directorySlugs = mdFiles.map(file => file.replace(/\.md$/, ''));
  const knownSlugs = new Set([
    ...(await additionalKnownSlugs),
    ...directorySlugs,
  ]);
  const knownRelatedSlugs = new Set([
    ...(await otherDirectorySlugs),
    ...directorySlugs,
  ]);
  for (const task of tasks) {
    warnings.push(
      ...validateTask(
        task,
        config,
        knownSlugs,
        knownRelatedSlugs,
        archiveConsulted,
      ),
    );
  }

  return { tasks, warnings, unreadable };
}

export async function listTasks(
  adapter: ReadableStorageAdapter,
  config: ShipbenchConfig,
  options: ListTasksOptions = {},
): Promise<TaskReadResult> {
  const archivedSlugs = Promise.all([
    Promise.resolve(options.archivedTasks ?? []),
    Promise.resolve(options.archivedSlugs ?? []),
  ]).then(([tasks, fileSlugs]) => [
    ...tasks.map(task => task.slug),
    ...fileSlugs,
  ]);
  // Listed, never parsed: enough to resolve a `related` target as archived.
  const archiveFiles = adapter
    .listFiles(ARCHIVE_DIR)
    .then(files =>
      files
        .filter(file => file.endsWith('.md'))
        .map(file => file.replace(/\.md$/, '')),
    );
  const result = await listTasksInDirectory(
    adapter,
    config,
    TASKS_DIR,
    archivedSlugs,
    archiveFiles,
    options.archivedTasks !== undefined || options.archivedSlugs !== undefined,
  );
  return { ...result, archivedSlugs: await archiveFiles };
}

export async function getTask(
  adapter: ReadableStorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  options: GetTaskOptions = {},
): Promise<Task | null> {
  // Keep config in the public signature alongside the other task read
  // primitives. Parsing itself is intentionally config-independent.
  void config;
  const directory = options.archived ? ARCHIVE_DIR : TASKS_DIR;
  const path = taskPath(slug, directory);
  const content = await adapter.readFileIfExists(path);
  return content === null ? null : parseTaskFile(slug, content, path);
}

export async function listArchivedTasks(
  adapter: ReadableStorageAdapter,
  config: ShipbenchConfig,
): Promise<TaskReadResult> {
  const liveFiles = await adapter.listFiles(TASKS_DIR);
  const liveSlugs = liveFiles
    .filter(file => file.endsWith('.md'))
    .map(file => file.replace(/\.md$/, ''));
  return listTasksInDirectory(
    adapter,
    config,
    ARCHIVE_DIR,
    liveSlugs,
    liveSlugs,
    true,
  );
}

/**
 * Returns every task-file slug represented by a read, including malformed files
 * that produced a warning instead of a Task.
 */
export function taskFileSlugs(result: TaskReadResult): string[] {
  return [
    ...new Set([
      ...result.tasks.map(task => task.slug),
      ...result.warnings.map(warning => warning.slug),
    ]),
  ];
}

export async function createTask(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  title: string,
  fields?: Partial<TaskFrontmatter>,
  body?: string,
): Promise<Task> {
  if (body !== undefined) assertBodyWithoutUpdatesMarker(body);

  const [existingFiles, archivedFiles] = await Promise.all([
    adapter.listFiles(TASKS_DIR),
    adapter.listFiles(ARCHIVE_DIR),
  ]);
  const existingSlugs = new Set(
    [...existingFiles, ...archivedFiles]
      .filter(f => f.endsWith('.md'))
      .map(f => f.replace(/\.md$/, '')),
  );

  const baseSlug = slugify(title);
  if (!baseSlug) {
    throw new Error(
      'Task title must contain at least one slug-able character.',
    );
  }
  const slug = resolveSlugCollision(baseSlug, existingSlugs);
  const now = new Date().toISOString();

  const status = fields?.status ?? config.default_column;
  assertValidStatus(status, config);

  const priority = fields?.priority ?? config.priority.default;
  assertValidPriority(priority, config);

  const dependsOn = normalizeDependsOn(fields?.depends_on);
  await assertValidDependsOn(adapter, config, slug, dependsOn);

  const related = normalizeDependsOn(fields?.related);
  await assertValidRelated(adapter, slug, related);

  const flag = normalizeFlag(fields?.flag);

  const task: Task = {
    slug,
    frontmatter: {
      title,
      status,
      priority,
      assignee: fields?.assignee,
      tags: fields?.tags,
      depends_on: dependsOn,
      related,
      flag,
      created: now,
      updated: now,
    },
    body: body ?? '',
    comments: [],
  };

  await adapter.writeFile(taskPath(slug), serializeTask(task));

  // Append the new slug to layout[status] so a task created in a regular
  // column has a stable position from the moment it exists. The done column
  // is time-sorted and deliberately has no persisted manual order.
  const currentLayout = config.layout ?? {};
  const columnOrder = currentLayout[status] ?? [];
  const nextLayout: BoardLayout =
    status === config.done_column
      ? currentLayout
      : {
          ...currentLayout,
          [status]: [...columnOrder, slug],
        };
  await writeLayout(adapter, config, nextLayout);

  return task;
}

export async function updateTask(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  fields: Partial<TaskFrontmatter>,
  body?: string,
): Promise<{ task: Task; layout?: BoardLayout }> {
  if (body !== undefined) assertBodyWithoutUpdatesMarker(body);

  const path = taskPath(slug);
  const content = await adapter.readFile(path);
  const task = parseTaskFile(slug, content, path);

  if (fields.status) assertValidStatus(fields.status, config);
  if (fields.priority) assertValidPriority(fields.priority, config);

  // `title` is required and stays in sync with nothing — the slug and filename
  // are fixed at creation, so a title edit never renames the file. Reject a
  // value that could not have been a title in the first place, mirroring
  // `createTask`, rather than writing a task with an empty or missing title.
  if ('title' in fields && !slugify(fields.title ?? '')) {
    throw new Error(
      'Task title must contain at least one slug-able character.',
    );
  }

  // Distinguish "caller omitted depends_on" (leave as-is) from "caller passed
  // an empty list" (clear the field).
  const dependsOnProvided = 'depends_on' in fields;
  const dependsOn = dependsOnProvided
    ? normalizeDependsOn(fields.depends_on)
    : undefined;
  if (dependsOnProvided) {
    await assertValidDependsOn(adapter, config, slug, dependsOn);
  }

  const relatedProvided = 'related' in fields;
  const related = relatedProvided
    ? normalizeDependsOn(fields.related)
    : undefined;
  if (relatedProvided) {
    await assertValidRelated(adapter, slug, related, relatedSlugs(task));
  }

  // As with depends_on, a `flag` key set to undefined clears the flag.
  const flagProvided = 'flag' in fields;
  const flag = flagProvided ? normalizeFlag(fields.flag) : undefined;

  const statusChanged =
    fields.status !== undefined && fields.status !== task.frontmatter.status;

  task.frontmatter = {
    ...task.frontmatter,
    ...fields,
    ...(dependsOnProvided ? { depends_on: dependsOn } : {}),
    ...(relatedProvided ? { related } : {}),
    ...(flagProvided ? { flag } : {}),
    // `created` is set once at creation and is not user-modifiable.
    created: task.frontmatter.created,
    updated: new Date().toISOString(),
  };

  if (body !== undefined) {
    task.body = body;
  }

  await adapter.writeFile(path, serializeTask(task));

  // A status change is a column move: maintain layout.json exactly as
  // reorderTask does. The task file is already written above, so we only
  // recompute/persist layout here — a single detail-panel edit that changes
  // status (with or without other fields) is one task write, not two.
  if (statusChanged) {
    const layout = await reorderLayout(
      adapter,
      config,
      slug,
      task.frontmatter.status,
      -1,
    );
    return { task, layout };
  }

  return { task };
}

export async function addComment(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  text: string,
): Promise<Task> {
  void config;
  const normalizedText = text.trim();
  if (!normalizedText) {
    throw new Error('Task update text must not be blank.');
  }
  assertCommentTextIsParsable(normalizedText);

  const path = taskPath(slug);
  const content = await adapter.readFile(path);
  const task = parseTaskFile(slug, content, path);
  if (task.unreadableUpdates) {
    throw new Error(
      `Cannot add an update to "${slug}" because its Updates section is malformed. Fix the section in the task file first.`,
    );
  }

  const now = new Date().toISOString();
  task.comments.push({ timestamp: now, text: normalizedText });
  task.frontmatter.updated = now;
  await adapter.writeFile(path, serializeTask(task));
  return task;
}

function assertMutableComments(
  task: Task,
  slug: string,
  action: 'edit' | 'delete',
): void {
  if (task.unreadableUpdates) {
    throw new Error(
      `Cannot ${action} an update on "${slug}" because its Updates section is malformed. Fix the section in the task file first.`,
    );
  }
}

function assertCommentIndex(task: Task, slug: string, index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= task.comments.length) {
    const expected =
      task.comments.length === 0
        ? 'the task has no Updates entries'
        : `expected a zero-based index from 0 to ${task.comments.length - 1}`;
    throw new Error(
      `Invalid task update index ${index} for "${slug}": ${expected}.`,
    );
  }
}

export async function editComment(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  index: number,
  text: string,
): Promise<Task> {
  void config;
  const normalizedText = text.trim();
  if (!normalizedText) {
    throw new Error('Task update text must not be blank.');
  }
  assertCommentTextIsParsable(normalizedText);

  const path = taskPath(slug);
  const content = await adapter.readFile(path);
  const task = parseTaskFile(slug, content, path);
  assertMutableComments(task, slug, 'edit');
  assertCommentIndex(task, slug, index);

  const comment = task.comments[index]!;
  task.comments[index] = { ...comment, text: normalizedText };
  task.frontmatter.updated = new Date().toISOString();
  await adapter.writeFile(path, serializeTask(task));
  return task;
}

export async function deleteComment(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  index: number,
): Promise<Task> {
  void config;
  const path = taskPath(slug);
  const content = await adapter.readFile(path);
  const task = parseTaskFile(slug, content, path);
  assertMutableComments(task, slug, 'delete');
  assertCommentIndex(task, slug, index);

  task.comments.splice(index, 1);
  task.frontmatter.updated = new Date().toISOString();
  await adapter.writeFile(path, serializeTask(task));
  return task;
}

async function listExistingSlugs(
  adapter: StorageAdapter,
): Promise<Set<string>> {
  const files = await adapter.listFiles(TASKS_DIR);
  return new Set(
    files.filter(f => f.endsWith('.md')).map(f => f.replace(/\.md$/, '')),
  );
}

function layoutWithoutDoneColumn(
  layout: BoardLayout,
  doneColumn: string,
): BoardLayout {
  const next = { ...layout };
  delete next[doneColumn];
  return next;
}

export async function writeLayout(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  layout: BoardLayout,
): Promise<BoardLayout> {
  const persistedLayout = layoutWithoutDoneColumn(layout, config.done_column);
  const serializedLayout = `${JSON.stringify(persistedLayout, null, 2)}\n`;
  const rawConfig = await adapter.readFile(CONFIG_PATH);
  const userConfig = JSON.parse(rawConfig) as Record<string, unknown>;

  if (Object.hasOwn(userConfig, 'layout')) {
    delete userConfig.layout;
    await adapter.writeFiles(
      new Map([
        [LAYOUT_PATH, serializedLayout],
        [CONFIG_PATH, `${JSON.stringify(userConfig, null, 2)}\n`],
      ]),
    );
  } else {
    await adapter.writeFile(LAYOUT_PATH, serializedLayout);
  }
  return persistedLayout;
}

/**
 * Move a task to a (possibly different) column and position. `position` is a
 * 0-based index into the destination column's `layout` entry; `-1` appends.
 * Writes the task file only when status changes; always writes layout.json
 * with the updated order. Returns both the (possibly status-changed) task
 * and the authoritative new layout so callers can reconcile.
 */
export async function reorderTask(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  toStatus: string,
  position: number,
): Promise<{ task: Task; layout: BoardLayout }> {
  assertValidStatus(toStatus, config);

  const path = taskPath(slug);
  const content = await adapter.readFile(path);
  const task = parseTaskFile(slug, content, path);

  if (task.frontmatter.status !== toStatus) {
    task.frontmatter = {
      ...task.frontmatter,
      status: toStatus,
      updated: new Date().toISOString(),
    };
    await adapter.writeFile(path, serializeTask(task));
  }

  const layout = await reorderLayout(adapter, config, slug, toStatus, position);
  return { task, layout };
}

// Recompute and persist layout.json for `slug` now sitting in `toStatus`,
// placing it at `position` (`-1` appends). The task file itself must already be
// written — this only touches layout. Shared by reorderTask (drag/move) and
// updateTask (a status change is a column move too).
async function reorderLayout(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  toStatus: string,
  position: number,
): Promise<BoardLayout> {
  // Load all tasks so we can materialize any "leftovers" (tasks whose status
  // matches the destination column but whose slug isn't yet in
  // layout[toStatus]) into the layout before applying `position`. Callers
  // compute `position` against the *visible* column (layout order + leftovers
  // by created desc), so the layout array must be a superset of the visible
  // column for the position to line up. This also self-heals stale layouts
  // over time.
  const { tasks: allTasks } = await listTasks(adapter, config);

  return writeLayout(
    adapter,
    config,
    layoutAfterMove({
      layout: config.layout ?? {},
      tasks: allTasks,
      slug,
      toStatus,
      position,
      doneColumn: config.done_column,
    }),
  );
}

export async function moveTask(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  toStatus: string,
): Promise<Task> {
  const { task } = await reorderTask(adapter, config, slug, toStatus, -1);
  return task;
}

export async function deleteTask(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
): Promise<void> {
  await adapter.deleteFile(taskPath(slug));
  const existingSlugs = await listExistingSlugs(adapter);
  const layout = layoutWithoutTask(config.layout ?? {}, slug, existingSlugs);
  await writeLayout(adapter, config, layout);
}

export async function archiveTask(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
  options?: { force?: boolean },
): Promise<Task> {
  const livePath = taskPath(slug);
  const content = await adapter.readFile(livePath);
  const task = parseTaskFile(slug, content, livePath);

  if (task.frontmatter.status !== config.done_column && !options?.force) {
    const { tasks } = await listTasks(adapter, config);
    const dependentSlugs = tasks
      .filter(
        candidate =>
          candidate.slug !== slug &&
          candidate.frontmatter.depends_on?.includes(slug),
      )
      .map(candidate => candidate.slug)
      .sort();

    if (dependentSlugs.length > 0) {
      throw new ArchiveBlockedError(slug, dependentSlugs);
    }
  }

  await adapter.writeFile(taskPath(slug, ARCHIVE_DIR), content);
  await adapter.deleteFile(livePath);

  const existingSlugs = await listExistingSlugs(adapter);
  const layout = layoutWithoutTask(config.layout ?? {}, slug, existingSlugs);
  const currentPersistedLayout = layoutWithoutDoneColumn(
    config.layout ?? {},
    config.done_column,
  );
  if (JSON.stringify(layout) !== JSON.stringify(currentPersistedLayout)) {
    await writeLayout(adapter, config, layout);
  }

  return task;
}

export async function unarchiveTask(
  adapter: StorageAdapter,
  config: ShipbenchConfig,
  slug: string,
): Promise<Task> {
  const archivedPath = taskPath(slug, ARCHIVE_DIR);
  const content = await adapter.readFile(archivedPath);
  const task = parseTaskFile(slug, content, archivedPath);

  await adapter.writeFile(taskPath(slug), content);
  await adapter.deleteFile(archivedPath);

  const status = task.frontmatter.status;
  if (status !== config.done_column) {
    const existingSlugs = await listExistingSlugs(adapter);
    const currentLayout = layoutWithoutTask(
      config.layout ?? {},
      slug,
      existingSlugs,
    );
    const nextLayout: BoardLayout = {
      ...currentLayout,
      [status]: [...(currentLayout[status] ?? []), slug],
    };
    await writeLayout(adapter, config, nextLayout);
  }

  return task;
}
