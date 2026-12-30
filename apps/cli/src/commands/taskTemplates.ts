import { listTaskTemplates, type TaskTemplate } from '@shipbench/core';
import type { Command } from 'commander';
import type { CommandContext } from './context.js';

function describe(template: TaskTemplate): string {
  if (!template.usable) return `${template.name}  [unusable]`;
  const values = Object.entries(template.fields).map(
    ([field, value]) =>
      `${field}: ${Array.isArray(value) ? value.join(', ') : value}`,
  );
  return values.length === 0
    ? template.name
    : `${template.name}  (${values.join('; ')})`;
}

/** Registers `task templates`, which lists the project's task templates. */
export function registerTaskTemplates(
  task: Command,
  ctx: CommandContext,
): void {
  task
    .command('templates')
    .description('List the task templates in .shipbench/templates/')
    .option(
      '--json',
      'Emit each template with its starting values, description, and problems as JSON',
    )
    .action(async (raw: { json?: boolean }) => {
      const config = await ctx.loadConfig();
      const templates = await listTaskTemplates(ctx.adapter, config);
      if (raw.json) {
        ctx.data(JSON.stringify({ templates }, null, 2));
        return;
      }
      if (templates.length === 0) {
        ctx.chrome(
          'No task templates. Add a Markdown file to .shipbench/templates/ to create one.',
        );
        return;
      }
      for (const template of templates) {
        ctx.data(describe(template));
        for (const problem of template.problems) {
          ctx.data(`  ${problem.severity}: ${problem.message}`);
        }
      }
    });
}
