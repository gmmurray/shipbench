import {
  type ShipbenchConfig,
  type Task,
  taskFlag,
  type UnreadableTaskFile,
} from '@shipbench/core';

/** Appended to a task's one-line text form, so a flag is never missed in a list. */
export function flagSuffix(task: Task): string {
  const flag = taskFlag(task);
  if (!flag) return '';
  return flag.reason ? ` — flagged: ${flag.reason}` : ' — flagged';
}

export interface TaskListTextOptions {
  config: ShipbenchConfig;
  /** Every task the filters matched, in list order. */
  matched: Task[];
  /** The leading part of `matched` that `--limit` keeps. */
  shown: Task[];
  unreadable: UnreadableTaskFile[];
  /** Columns named by `--status`. Empty means every configured column. */
  statuses: string[];
  /**
   * Heading for a list whose order runs across columns, such as availability
   * rank. Grouping it by column would lose that order.
   */
  flatHeading?: string;
  /** Print the done column as a count only. */
  foldDone: boolean;
}

function heading(label: string, shown: number, matched: number): string {
  return shown === matched
    ? `${label} (${matched})`
    : `${label} (${shown} of ${matched})`;
}

/**
 * The text `task list` prints for a person: a heading per column with its
 * tasks as a Markdown list, so it also reads well pasted into a chat.
 */
export function formatTaskList(options: TaskListTextOptions): string[] {
  const { config, matched, shown, statuses } = options;
  const labels = new Map(config.columns.map(c => [c.id, c.label]));
  const sections: string[][] = [];

  if (options.flatHeading !== undefined) {
    const mixed = new Set(matched.map(t => t.frontmatter.status)).size > 1;
    sections.push([
      heading(options.flatHeading, shown.length, matched.length),
      ...shown.map(task => {
        const { title, status } = task.frontmatter;
        const column = mixed ? ` [${labels.get(status) ?? status}]` : '';
        return `- ${title}${column}${flagSuffix(task)}`;
      }),
    ]);
  } else {
    for (const { id, label } of config.columns) {
      if (statuses.length > 0 && !statuses.includes(id)) continue;
      const inColumn = (task: Task) => task.frontmatter.status === id;
      const all = matched.filter(inColumn);
      if (options.foldDone && id === config.done_column && all.length > 0) {
        sections.push([`${label} (${all.length}, list with --status ${id})`]);
        continue;
      }
      const kept = shown.filter(inColumn);
      sections.push([
        heading(label, kept.length, all.length),
        ...kept.map(task => `- ${task.frontmatter.title}${flagSuffix(task)}`),
      ]);
    }

    const unknown = (task: Task) => !labels.has(task.frontmatter.status);
    const all = matched.filter(unknown);
    if (all.length > 0) {
      const kept = shown.filter(unknown);
      sections.push([
        heading('Uncategorized', kept.length, all.length),
        ...kept.map(
          task =>
            `- ${task.frontmatter.title} [${task.frontmatter.status}]${flagSuffix(task)}`,
        ),
      ]);
    }
  }

  if (options.unreadable.length > 0) {
    sections.push([
      heading(
        'Unreadable',
        options.unreadable.length,
        options.unreadable.length,
      ),
      ...options.unreadable.map(file => `- ${file.path}: ${file.reason}`),
    ]);
  }

  return sections.flatMap((section, index) =>
    index === 0 ? section : ['', ...section],
  );
}
