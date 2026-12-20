import { getTask, renderNextHandoff, renderTaskHandoff } from '@shipbench/core';
import { type Command, Option } from 'commander';
import type { CommandContext } from './context.js';
import { accumulateCommaList } from './options.js';
import { resolveTaskFilters } from './taskQuery.js';

/** Registers `task handoff`, which prints a project's handoff text. */
export function registerTaskHandoff(task: Command, ctx: CommandContext): void {
  const { adapter, data } = ctx;

  const handoffCommand = task
    .command('handoff [slug]')
    .description(
      'Print the handoff for a task, or with no slug the handoff for finding the next task',
    )
    .addOption(
      new Option(
        '-s, --status <statuses>',
        'Without a slug: look in these columns instead of the default one',
      ).argParser(accumulateCommaList),
    )
    .addOption(
      new Option(
        '-a, --assignee <assignees>',
        'Without a slug: narrow the query by assignee',
      ).argParser(accumulateCommaList),
    )
    .addOption(
      new Option(
        '-p, --priority <priorities>',
        'Without a slug: narrow the query by priority',
      ).argParser(accumulateCommaList),
    )
    .option(
      '--tag <tag>',
      'Without a slug: narrow the query by tag (AND semantics)',
      accumulateCommaList,
    )
    .option(
      '--exclude-tag <tag>',
      'Without a slug: leave out tasks carrying any of these tags',
      accumulateCommaList,
    )
    .option('--flagged', 'Without a slug: only flagged tasks')
    .option('--json', 'Emit machine-readable JSON instead of text');

  handoffCommand.action(async (slug: string | undefined, raw) => {
    const config = await ctx.loadConfig();
    const filterFlags = [
      ['--status', raw.status],
      ['--assignee', raw.assignee],
      ['--priority', raw.priority],
      ['--tag', raw.tag],
      ['--exclude-tag', raw.excludeTag],
      ['--flagged', raw.flagged],
    ] as const;

    if (slug !== undefined) {
      const passed = filterFlags
        .filter(([, value]) => value !== undefined)
        .map(([flag]) => flag);
      if (passed.length > 0) {
        handoffCommand.error(
          `${passed.join(', ')} ${passed.length === 1 ? 'shapes' : 'shape'} the query of the next-task handoff, so ${passed.length === 1 ? 'it does' : 'they do'} not apply with a slug.`,
        );
        return;
      }
      const found = await getTask(adapter, config, slug);
      if (!found) {
        const archived = await getTask(adapter, config, slug, {
          archived: true,
        });
        handoffCommand.error(
          archived
            ? `Task '${slug}' is archived. Unarchive it before handing it off.`
            : `Task '${slug}' not found.`,
        );
        return;
      }
      const text = renderTaskHandoff(config, found);
      data(
        raw.json
          ? JSON.stringify({ kind: 'task', slug: found.slug, text }, null, 2)
          : text,
      );
      return;
    }

    const filters = resolveTaskFilters(handoffCommand, raw, config);
    const text = renderNextHandoff(config, {
      statuses: filters.statuses,
      tags: filters.tags,
      excludedTags: filters.excludedTags,
      assignees: filters.assignees,
      priorities: filters.priorities,
      flagged: filters.flagged,
    });
    data(raw.json ? JSON.stringify({ kind: 'next', text }, null, 2) : text);
  });
}
