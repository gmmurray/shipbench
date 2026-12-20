import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HANDOFF,
  handoffPlaceholders,
  handoffQuery,
  handoffTemplate,
  renderHandoff,
  renderNextHandoff,
  renderTaskHandoff,
  unknownHandoffPlaceholders,
} from './handoff.js';
import type { TaskFrontmatter } from './types.js';

function task(fields: Partial<TaskFrontmatter> = {}) {
  return {
    slug: 'build-api',
    frontmatter: {
      title: 'Build the API',
      status: 'todo',
      priority: 'high',
      created: '2026-01-01T00:00:00Z',
      updated: '2026-01-01T00:00:00Z',
      ...fields,
    } as TaskFrontmatter,
  };
}

describe('renderHandoff', () => {
  it('fills known placeholders, allowing spaces inside the braces', () => {
    expect(
      renderHandoff('Take {{slug}} / {{ title }}', { slug: 'a', title: 'A' }),
    ).toBe('Take a / A');
  });

  it('leaves an unknown placeholder as written', () => {
    expect(renderHandoff('Take {{slgu}} now', { slug: 'a' })).toBe(
      'Take {{slgu}} now',
    );
  });

  it('joins an array template with newlines', () => {
    expect(
      renderHandoff(['First {{slug}}.', '', 'Then more.'], { slug: 'a' }),
    ).toBe('First a.\n\nThen more.');
  });

  it('does not read inherited properties as values', () => {
    expect(renderHandoff('{{toString}}', {})).toBe('{{toString}}');
  });
});

describe('renderTaskHandoff', () => {
  it('renders the default with no handoff block', () => {
    expect(renderTaskHandoff({}, task())).toBe(
      'Take task build-api ("Build the API"). Read .shipbench/AGENTS.md first, then .shipbench/tasks/build-api.md.',
    );
  });

  it("renders a project's template with every task variable", () => {
    expect(
      renderTaskHandoff(
        {
          handoff: {
            task: '{{slug}}|{{title}}|{{path}}|{{status}}|{{priority}}',
          },
        },
        task(),
      ),
    ).toBe('build-api|Build the API|.shipbench/tasks/build-api.md|todo|high');
  });

  it('fills a missing priority with nothing', () => {
    expect(
      renderTaskHandoff(
        { handoff: { task: '[{{priority}}]' } },
        task({ priority: undefined }),
      ),
    ).toBe('[]');
  });

  it('leaves a next variable literal', () => {
    expect(renderTaskHandoff({ handoff: { task: '{{query}}' } }, task())).toBe(
      '{{query}}',
    );
  });

  it('falls back per kind when the block sets only the other one', () => {
    expect(handoffTemplate({ handoff: { next: 'x' } }, 'task')).toBe(
      DEFAULT_HANDOFF.task,
    );
  });
});

describe('handoffQuery', () => {
  it('is the plain available command without filters', () => {
    expect(handoffQuery()).toBe('shipbench task list --available --json');
  });

  it('adds each filter in task list syntax', () => {
    expect(
      handoffQuery({
        statuses: ['todo'],
        tags: ['backend', 'auth'],
        excludedTags: ['plan'],
        assignees: ['agent'],
        priorities: ['high', 'medium'],
        flagged: true,
      }),
    ).toBe(
      'shipbench task list --available --status todo --tag backend,auth --exclude-tag plan --assignee agent --priority high,medium --flagged --json',
    );
  });

  it('switches to task search and quotes the query', () => {
    expect(handoffQuery({ search: ' "exact phrase" auth ' })).toBe(
      `shipbench task search '"exact phrase" auth' --available --json`,
    );
    expect(handoffQuery({ search: 'auth' })).toBe(
      'shipbench task search auth --available --json',
    );
  });

  it('escapes a single quote the POSIX way', () => {
    expect(handoffQuery({ search: "owner's call" })).toBe(
      `shipbench task search 'owner'"'"'s call' --available --json`,
    );
  });

  it('ignores a blank search and empty lists', () => {
    expect(handoffQuery({ search: '  ', tags: [], flagged: false })).toBe(
      'shipbench task list --available --json',
    );
  });
});

describe('renderNextHandoff', () => {
  it('renders the default with the plain query', () => {
    expect(renderNextHandoff({})).toBe(
      'Find your next task with `shipbench task list --available --json` and follow .shipbench/AGENTS.md.',
    );
  });

  it('builds the query from filters', () => {
    expect(
      renderNextHandoff({ handoff: { next: '{{query}}' } }, { flagged: true }),
    ).toBe('shipbench task list --available --flagged --json');
  });
});

describe('placeholders', () => {
  it('lists each name once, in order', () => {
    expect(handoffPlaceholders(['{{b}} {{a}}', '{{ b }}'])).toEqual(['b', 'a']);
  });

  it("finds what a kind does not fill, including the other kind's variables", () => {
    expect(
      unknownHandoffPlaceholders('task', '{{slug}} {{query}} {{slgu}}'),
    ).toEqual(['query', 'slgu']);
    expect(unknownHandoffPlaceholders('next', '{{query}} {{slug}}')).toEqual([
      'slug',
    ]);
  });

  it('finds none in the defaults', () => {
    expect(unknownHandoffPlaceholders('task', DEFAULT_HANDOFF.task)).toEqual(
      [],
    );
    expect(unknownHandoffPlaceholders('next', DEFAULT_HANDOFF.next)).toEqual(
      [],
    );
  });
});
