import type { Task } from './types.js';

/**
 * The two handoffs a project configures: `task` hands over one task, `next`
 * sends someone to find their next one.
 */
export type HandoffKind = 'task' | 'next';

/** A handoff template. An array is joined with newlines, for multi-line text in JSON. */
export type HandoffTemplate = string | string[];

/** The `handoff` block of `config.json`. */
export interface HandoffConfig {
  task: HandoffTemplate;
  next: HandoffTemplate;
}

/**
 * The defaults point at `.shipbench/AGENTS.md` and the task file rather than
 * restating them, so no config edit can make them wrong.
 */
export const DEFAULT_HANDOFF: HandoffConfig = {
  task: 'Take task {{slug}} ("{{title}}"). Read .shipbench/AGENTS.md first, then {{path}}.',
  next: 'Find your next task with `{{query}}` and follow .shipbench/AGENTS.md.',
};

/** The placeholders each kind fills. Anything else renders as literal text. */
export const HANDOFF_VARIABLES: Readonly<
  Record<HandoffKind, readonly string[]>
> = {
  task: ['slug', 'title', 'path', 'status', 'priority'],
  next: ['query'],
};

/** The filters a `next` handoff's `{{query}}` narrows `--available` with. */
export interface HandoffQueryFilters {
  /** Candidate columns, when not the configured default. */
  statuses?: readonly string[];
  tags?: readonly string[];
  excludedTags?: readonly string[];
  assignees?: readonly string[];
  priorities?: readonly string[];
  flagged?: boolean;
  /** A search query. Switches the command to `task search`. */
  search?: string;
}

const PLACEHOLDER = /\{\{\s*([^{}]*?)\s*\}\}/g;

/** The text of a template, joining an array form with newlines. */
export function handoffTemplateText(template: HandoffTemplate): string {
  return Array.isArray(template) ? template.join('\n') : template;
}

/** A project's template for `kind`, or the default when the config has none. */
export function handoffTemplate(
  config: { handoff?: Partial<HandoffConfig> },
  kind: HandoffKind,
): string {
  return handoffTemplateText(config.handoff?.[kind] ?? DEFAULT_HANDOFF[kind]);
}

/** Every placeholder name a template uses, in order of first use. */
export function handoffPlaceholders(template: HandoffTemplate): string[] {
  const names = new Set<string>();
  for (const match of handoffTemplateText(template).matchAll(PLACEHOLDER)) {
    names.add(match[1]!);
  }
  return [...names];
}

/** The placeholders in a template that `kind` does not fill. */
export function unknownHandoffPlaceholders(
  kind: HandoffKind,
  template: HandoffTemplate,
): string[] {
  const known = new Set(HANDOFF_VARIABLES[kind]);
  return handoffPlaceholders(template).filter(name => !known.has(name));
}

/**
 * Fills a template's placeholders from `values`. A placeholder `values` does
 * not name stays as written, so a typo shows up in the copied text instead of
 * failing the copy.
 */
export function renderHandoff(
  template: HandoffTemplate,
  values: Readonly<Record<string, string>>,
): string {
  return handoffTemplateText(template).replace(
    PLACEHOLDER,
    (placeholder, name: string) =>
      Object.hasOwn(values, name) ? values[name]! : placeholder,
  );
}

/** The `task` variables for one task. A task without a priority fills it with nothing. */
export function taskHandoffValues(
  task: Pick<Task, 'slug' | 'frontmatter'>,
): Record<(typeof HANDOFF_VARIABLES)['task'][number], string> {
  return {
    slug: task.slug,
    title: task.frontmatter.title,
    path: `.shipbench/tasks/${task.slug}.md`,
    status: task.frontmatter.status,
    priority: task.frontmatter.priority ?? '',
  };
}

// Bare words stay bare so the common command reads cleanly; anything a shell
// could split or expand is single-quoted. A value with no single quote of its
// own reads the same in POSIX shells and PowerShell; one with a quote is
// escaped the POSIX way.
function shellArgument(value: string): string {
  if (/^[\w.,/:@+=-]+$/.test(value)) return value;
  return `'${value.replaceAll("'", `'"'"'`)}'`;
}

function listFlag(flag: string, values: readonly string[] | undefined) {
  return values && values.length > 0
    ? [`${flag} ${shellArgument(values.join(','))}`]
    : [];
}

/**
 * The `--available` command a `next` handoff gives as `{{query}}`. Without
 * filters it is the plain `shipbench task list --available --json`; a search
 * makes it `task search`, which takes the same filters.
 */
export function handoffQuery(filters: HandoffQueryFilters = {}): string {
  const search = filters.search?.trim();
  return [
    'shipbench',
    ...(search ? ['task search', shellArgument(search)] : ['task list']),
    '--available',
    ...listFlag('--status', filters.statuses),
    ...listFlag('--tag', filters.tags),
    ...listFlag('--exclude-tag', filters.excludedTags),
    ...listFlag('--assignee', filters.assignees),
    ...listFlag('--priority', filters.priorities),
    ...(filters.flagged ? ['--flagged'] : []),
    '--json',
  ].join(' ');
}

/** The `task` handoff for one task, from the project's template or the default. */
export function renderTaskHandoff(
  config: { handoff?: Partial<HandoffConfig> },
  task: Pick<Task, 'slug' | 'frontmatter'>,
): string {
  return renderHandoff(
    handoffTemplate(config, 'task'),
    taskHandoffValues(task),
  );
}

/** The `next` handoff, with `{{query}}` built from `filters`. */
export function renderNextHandoff(
  config: { handoff?: Partial<HandoffConfig> },
  filters: HandoffQueryFilters = {},
): string {
  return renderHandoff(handoffTemplate(config, 'next'), {
    query: handoffQuery(filters),
  });
}
