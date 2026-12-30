import type { TaskFrontmatter } from './types.js';

/** The frontmatter fields a template may set starting values for. */
export type TaskTemplateFields = Pick<
  TaskFrontmatter,
  'priority' | 'assignee' | 'tags'
> & { status?: string };

export interface TaskTemplateProblem {
  /** An `error` makes the template unusable; a `warning` does not. */
  severity: 'error' | 'warning';
  code: 'template-unparseable' | 'template-invalid' | 'template-field-unknown';
  /** The frontmatter field at fault, when there is one. */
  field?: string;
  message: string;
}

/** A file in `.shipbench/templates/`, including one that cannot be used. */
export interface TaskTemplate {
  /** The file name without `.md`. */
  name: string;
  path: string;
  /** Starting values. Only valid ones are present. */
  fields: TaskTemplateFields;
  /** The description a task created from this template starts with. */
  body: string;
  /** False when any problem is an error. */
  usable: boolean;
  problems: TaskTemplateProblem[];
}

/**
 * Fills in a template's starting values wherever `given` has none. Config
 * defaults apply later, on create, so they lose to both.
 *
 * Pure and free of runtime imports so the Board can call it from the
 * `@shipbench/core/template` subpath: a task started from a template has to
 * come out the same there as from `task create --template`.
 */
export function withTemplateFields(
  given: Partial<TaskFrontmatter>,
  template: Pick<TaskTemplate, 'fields'>,
): Partial<TaskFrontmatter> {
  const merged: Partial<TaskFrontmatter> = { ...template.fields };
  for (const [key, value] of Object.entries(given)) {
    if (value !== undefined) Object.assign(merged, { [key]: value });
  }
  return merged;
}
