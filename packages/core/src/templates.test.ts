import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FsAdapter } from './adapters/fs.js';
import { DEFAULT_CONFIG } from './defaults.js';
import { createTask, getTask } from './tasks.js';
import { withTemplateFields } from './template.js';
import { getTaskTemplate, listTaskTemplates } from './templates.js';
import { validateProject } from './validate.js';

let root: string;
let adapter: FsAdapter;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'shipbench-templates-'));
  adapter = new FsAdapter(root);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const write = (name: string, content: string) =>
  adapter.writeFile(`.shipbench/templates/${name}.md`, content);
const list = () => listTaskTemplates(adapter, DEFAULT_CONFIG);
const get = (name: string) => getTaskTemplate(adapter, DEFAULT_CONFIG, name);

describe('listTaskTemplates', () => {
  it('returns nothing when the project has no templates directory', async () => {
    expect(await list()).toEqual([]);
  });

  it('reads starting values and the description, sorted by name', async () => {
    await write('spike', '## Question\n');
    await write(
      'bug',
      '---\nstatus: in-progress\npriority: high\nassignee: greg\ntags: [bug]\n---\n\n## What happens\n',
    );
    await adapter.writeFile('.shipbench/templates/notes.txt', 'not a template');

    expect(await list()).toEqual([
      {
        name: 'bug',
        path: '.shipbench/templates/bug.md',
        fields: {
          status: 'in-progress',
          priority: 'high',
          assignee: 'greg',
          tags: ['bug'],
        },
        body: '## What happens',
        usable: true,
        problems: [],
      },
      {
        name: 'spike',
        path: '.shipbench/templates/spike.md',
        fields: {},
        body: '## Question',
        usable: true,
        problems: [],
      },
    ]);
  });

  it('treats a field with no value as unset', async () => {
    await write('bug', '---\nstatus:\npriority:\nassignee:\ntags: []\n---\nX');
    expect((await list())[0]).toMatchObject({ fields: {}, usable: true });
  });

  it('returns a file whose frontmatter does not parse, with the reason', async () => {
    await write('bug', '---\npriority: low\npriority: high\n---\nX');
    // Read twice: gray-matter's cache must not turn the second into a success.
    await list();
    expect((await list())[0]).toMatchObject({
      name: 'bug',
      usable: false,
      problems: [
        {
          severity: 'error',
          code: 'template-unparseable',
          message: expect.stringContaining('Duplicated mapping key at line'),
        },
      ],
    });
  });

  it('warns about a field a template cannot set, and stays usable', async () => {
    await write('bug', '---\ntitle: Bug\n---\nX');
    expect((await list())[0]).toMatchObject({
      fields: {},
      usable: true,
      problems: [
        {
          severity: 'warning',
          code: 'template-field-unknown',
          field: 'title',
        },
      ],
    });
  });

  it.each([
    ['status: nope', 'status'],
    ['priority: urgent', 'priority'],
    ['priority: 3', 'priority'],
    ['assignee: [a]', 'assignee'],
    ['tags: bug', 'tags'],
    ['tags: [1]', 'tags'],
  ])('marks %s as unusable', async (line, field) => {
    await write('bug', `---\n${line}\n---\nX`);
    const [template] = await list();
    expect(template).toMatchObject({
      fields: {},
      usable: false,
      problems: [{ severity: 'error', code: 'template-invalid', field }],
    });
  });

  it.each([
    ['an Updates heading', '## Goal\n\n## Task Updates\n'],
    ['an open code fence', '## Goal\n\n```\ncode\n'],
  ])('marks a description with %s as unusable', async (_name, body) => {
    await write('bug', body);
    expect((await list())[0]).toMatchObject({
      usable: false,
      problems: [{ code: 'template-invalid' }],
    });
  });

  it('gives a CRLF template the description its created task reads back', async () => {
    await adapter.writeFile('.shipbench/config.json', '{}');
    await write(
      'bug',
      '---\r\npriority: high\r\n---\r\n\r\n## One\r\n\r\n## Two\r\n',
    );
    const template = await get('bug');
    expect(template.body).toBe('## One\n\n## Two');
    expect(template.fields).toEqual({ priority: 'high' });

    const { slug } = await createTask(
      adapter,
      DEFAULT_CONFIG,
      'From CRLF',
      template.fields,
      template.body,
    );
    const saved = await getTask(adapter, DEFAULT_CONFIG, slug);
    expect(saved?.body).toBe(template.body);
  });
});

describe('getTaskTemplate', () => {
  it('names the available templates when the name is unknown', async () => {
    await expect(get('bug')).rejects.toThrow('this project has no templates');
    await write('spike', 'X');
    await write('chore', 'X');
    await expect(get('bug')).rejects.toThrow(
      'Unknown template "bug". Available: chore, spike',
    );
  });

  it('names an unusable template and why', async () => {
    await write('bug', '---\nstatus: nope\n---\nX');
    await expect(get('bug')).rejects.toThrow(
      /^Invalid template "bug" \(\.shipbench\/templates\/bug\.md\): Invalid status "nope"/,
    );
  });

  it.each([
    '../tasks/secret',
    '../../outside',
    'sub/bug',
    '..',
  ])('cannot reach %s', async name => {
    await adapter.writeFile('.shipbench/tasks/secret.md', 'X');
    await adapter.writeFile('.shipbench/templates/sub/bug.md', 'X');
    await adapter.writeFile('outside.md', 'X');
    await expect(get(name)).rejects.toThrow('Unknown template');
  });
});

describe('withTemplateFields', () => {
  const template = { fields: { priority: 'high', tags: ['bug'] } };

  it('lets a given value win, and fills in the rest', () => {
    expect(
      withTemplateFields({ priority: 'low', status: undefined }, template),
    ).toEqual({ priority: 'low', tags: ['bug'] });
  });

  it('ignores a given field that is present but undefined', () => {
    expect(withTemplateFields({ priority: undefined }, template)).toEqual({
      priority: 'high',
      tags: ['bug'],
    });
  });
});

describe('validateProject with templates', () => {
  it('reports unusable templates as errors and ignored fields as warnings', async () => {
    await adapter.writeFile('.shipbench/config.json', '{}');
    await write('bug', '---\nstatus: nope\ntitle: Bug\n---\nX');
    await write('broken', '---\na: [\n---\nX');
    await write('fine', 'X');

    const report = await validateProject(adapter);
    expect(report.valid).toBe(false);
    expect(
      report.problems.map(({ path, code, severity }) => [path, code, severity]),
    ).toEqual([
      ['.shipbench/templates/broken.md', 'template-unparseable', 'error'],
      ['.shipbench/templates/bug.md', 'template-invalid', 'error'],
      ['.shipbench/templates/bug.md', 'template-field-unknown', 'warning'],
    ]);
  });
});
