import {
  assertBodyWithoutUpdatesMarker,
  frontmatterFailureReason,
  parseFrontmatter,
} from './tasks.js';
import type {
  TaskTemplate,
  TaskTemplateFields,
  TaskTemplateProblem,
} from './template.js';
import type { ReadableStorageAdapter, ShipbenchConfig } from './types.js';

export const TEMPLATES_DIR = '.shipbench/templates';

function parseTemplate(
  name: string,
  content: string,
  config: ShipbenchConfig,
): TaskTemplate {
  const path = `${TEMPLATES_DIR}/${name}.md`;
  const problems: TaskTemplateProblem[] = [];
  const invalid = (message: string, field?: string) =>
    problems.push({
      severity: 'error',
      code: 'template-invalid',
      field,
      message,
    });
  const unparseable = (message: string): TaskTemplate => ({
    name,
    path,
    fields: {},
    body: '',
    usable: false,
    problems: [{ severity: 'error', code: 'template-unparseable', message }],
  });

  let parsed: ReturnType<typeof parseFrontmatter>;
  try {
    parsed = parseFrontmatter(content);
  } catch (error) {
    return unparseable(
      `The frontmatter does not parse. ${frontmatterFailureReason(error)}`,
    );
  }
  const data: unknown = parsed.data;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return unparseable('The frontmatter is not a set of `key: value` fields.');
  }

  const fields: TaskTemplateFields = {};
  const statuses = config.columns.map(column => column.id);
  for (const [field, value] of Object.entries(data)) {
    // `assignee:` with nothing after it is how a task file leaves a field unset.
    const unset = value === null || value === undefined;
    switch (field) {
      case 'status':
        if (unset) break;
        if (typeof value === 'string' && statuses.includes(value)) {
          fields.status = value;
        } else {
          invalid(
            `Invalid status ${JSON.stringify(value)}. Valid: ${statuses.join(', ')}`,
            field,
          );
        }
        break;
      case 'priority':
        if (unset) break;
        if (
          typeof value === 'string' &&
          config.priority.values.includes(value)
        ) {
          fields.priority = value;
        } else {
          invalid(
            `Invalid priority ${JSON.stringify(value)}. Valid: ${config.priority.values.join(', ')}`,
            field,
          );
        }
        break;
      case 'assignee':
        if (unset) break;
        if (typeof value === 'string') fields.assignee = value;
        else invalid('Invalid assignee: expected text.', field);
        break;
      case 'tags':
        if (unset) break;
        if (
          Array.isArray(value) &&
          value.every((tag): tag is string => typeof tag === 'string')
        ) {
          if (value.length > 0) fields.tags = [...value];
        } else {
          invalid('Invalid tags: expected a list of text values.', field);
        }
        break;
      default:
        problems.push({
          severity: 'warning',
          code: 'template-field-unknown',
          field,
          message: `"${field}" is ignored. A template can set status, priority, assignee, and tags.`,
        });
    }
  }

  // Trimmed and LF-only, which is what reading the created task gives back.
  const body = parsed.content.replace(/\r\n/g, '\n').trim();
  try {
    assertBodyWithoutUpdatesMarker(body);
  } catch (error) {
    invalid(error instanceof Error ? error.message : String(error));
  }

  return {
    name,
    path,
    fields,
    body,
    usable: problems.every(problem => problem.severity !== 'error'),
    problems,
  };
}

/**
 * Every template in `.shipbench/templates/`, sorted by name. A file that can't
 * be used is returned with its problems, never left out. A project without the
 * directory has no templates.
 */
export async function listTaskTemplates(
  adapter: ReadableStorageAdapter,
  config: ShipbenchConfig,
): Promise<TaskTemplate[]> {
  const files = (await adapter.listFiles(TEMPLATES_DIR))
    .filter(file => file.endsWith('.md'))
    .sort();
  if (files.length === 0) return [];
  const contents = await adapter.readFiles(
    files.map(file => `${TEMPLATES_DIR}/${file}`),
  );
  return files.flatMap(file => {
    const content = contents.get(`${TEMPLATES_DIR}/${file}`);
    return content === undefined
      ? []
      : [parseTemplate(file.replace(/\.md$/, ''), content, config)];
  });
}

/**
 * The template to create a task from. Throws when no template has the name, or
 * when the one that does can't be used.
 *
 * The name is matched against the directory listing and never becomes a path,
 * so it can't reach a file outside `.shipbench/templates/`.
 */
export async function getTaskTemplate(
  adapter: ReadableStorageAdapter,
  config: ShipbenchConfig,
  name: string,
): Promise<TaskTemplate> {
  const templates = await listTaskTemplates(adapter, config);
  const template = templates.find(candidate => candidate.name === name);
  if (!template) {
    throw new Error(
      templates.length === 0
        ? `Unknown template "${name}": this project has no templates in ${TEMPLATES_DIR}/.`
        : `Unknown template "${name}". Available: ${templates.map(candidate => candidate.name).join(', ')}`,
    );
  }
  if (!template.usable) {
    const reasons = template.problems
      .filter(problem => problem.severity === 'error')
      .map(problem => problem.message);
    throw new Error(
      `Invalid template "${name}" (${template.path}): ${reasons.join(' ')}`,
    );
  }
  return template;
}
