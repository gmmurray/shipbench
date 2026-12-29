import matter from 'gray-matter';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Harness, harness } from './testing.js';

const BUG =
  '---\npriority: high\nassignee: greg\ntags: [bug]\n---\n\n## What happens\n\n## Done when\n';

let h: Harness;
beforeEach(async () => {
  h = harness(undefined, {
    readTextFile: async () => 'Written already.',
  });
  await h.run('init');
  h.stdout.length = 0;
  h.stderr.length = 0;
});

const template = (name: string, content: string) =>
  h.adapter.files.set(`.shipbench/templates/${name}.md`, content);

function created(slug: string) {
  const raw = h.adapter.files.get(`.shipbench/tasks/${slug}.md`);
  if (raw === undefined) throw new Error(`No task ${slug}`);
  const { data, content } = matter(raw);
  return { data, body: content.trim() };
}

describe('shipbench task create --template', () => {
  it('starts from the description and starting values', async () => {
    template('bug', BUG);
    await h.run('task', 'create', 'Crash', '--template', 'bug');
    const { data, body } = created('crash');
    expect(data).toMatchObject({
      title: 'Crash',
      status: 'todo',
      priority: 'high',
      assignee: 'greg',
      tags: ['bug'],
    });
    expect(body).toBe('## What happens\n\n## Done when');
  });

  it('lets a passed option win over the template', async () => {
    template('bug', BUG);
    await h.run(
      'task',
      'create',
      'Crash',
      '--template=bug',
      '--priority=low',
      '--tags=ui',
      '--status=in-progress',
    );
    expect(created('crash').data).toMatchObject({
      status: 'in-progress',
      priority: 'low',
      assignee: 'greg',
      tags: ['ui'],
    });
  });

  it.each([
    [['--body', 'Short.'], 'Short.'],
    [['--body', ''], ''],
    [['--body-file', 'x.md'], 'Written already.'],
  ])('replaces only the description with %j', async (flags, body) => {
    template('bug', BUG);
    await h.run('task', 'create', 'Crash', '--template', 'bug', ...flags);
    expect(created('crash')).toMatchObject({ data: { tags: ['bug'] }, body });
  });

  it.each([
    ['an unknown name', 'spike', 'Unknown template "spike". Available: bug'],
    ['a path', '../tasks/welcome-to-shipbench', 'Unknown template'],
  ])('rejects %s and writes nothing', async (_label, name, message) => {
    template('bug', BUG);
    const before = [...h.adapter.files.keys()];
    await expect(
      h.run('task', 'create', 'Crash', '--template', name),
    ).rejects.toThrow(message);
    expect([...h.adapter.files.keys()]).toEqual(before);
  });

  it('rejects an unusable template and writes nothing', async () => {
    template('bug', '---\nstatus: nope\n---\nX');
    await expect(
      h.run('task', 'create', 'Crash', '--template', 'bug'),
    ).rejects.toThrow('Invalid template "bug"');
    expect(h.adapter.files.has('.shipbench/tasks/crash.md')).toBe(false);
  });
});

describe('shipbench task templates', () => {
  it('says when there are none', async () => {
    await h.run('task', 'templates');
    expect(h.stdout).toEqual([]);
    expect(h.stderr.join('\n')).toContain('No task templates.');
  });

  it('lists names, starting values, and problems', async () => {
    template('bug', BUG);
    template('chore', 'X');
    template('spike', '---\npriority: nope\n---\nX');
    await h.run('task', 'templates');
    expect(h.stdout).toEqual([
      'bug  (priority: high; assignee: greg; tags: bug)',
      'chore',
      'spike  [unusable]',
      '  error: Invalid priority "nope". Valid: low, medium, high',
    ]);
  });

  it('prints everything as JSON', async () => {
    template('bug', BUG);
    await h.run('task', 'templates', '--json');
    expect(JSON.parse(h.stdout.join('\n'))).toEqual({
      templates: [
        {
          name: 'bug',
          path: '.shipbench/templates/bug.md',
          fields: { priority: 'high', assignee: 'greg', tags: ['bug'] },
          body: '## What happens\n\n## Done when',
          usable: true,
          problems: [],
        },
      ],
    });
  });
});
