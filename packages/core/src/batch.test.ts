import matter from 'gray-matter';
import { describe, expect, it } from 'vitest';
import {
  createTasks,
  parseTaskBatch,
  TaskBatchError,
  type TaskDraft,
} from './batch.js';
import { DEFAULT_CONFIG } from './defaults.js';
import { getTask } from './tasks.js';
import type { ShipbenchConfig, StorageAdapter } from './types.js';

function memoryAdapter(seed: Record<string, string> = {}): StorageAdapter & {
  files: Map<string, string>;
} {
  const files = new Map([
    ['.shipbench/config.json', `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`],
    ...Object.entries(seed),
  ]);

  return {
    files,
    readFile: async path => {
      const v = files.get(path);
      if (v === undefined) throw new Error(`ENOENT: ${path}`);
      return v;
    },
    readFileIfExists: async path => files.get(path) ?? null,
    writeFile: async (path, content) => {
      files.set(path, content);
    },
    deleteFile: async path => {
      files.delete(path);
    },
    listFiles: async dir => {
      const prefix = dir.endsWith('/') ? dir : `${dir}/`;
      const out: string[] = [];
      for (const p of files.keys()) {
        if (!p.startsWith(prefix)) continue;
        const relativePath = p.slice(prefix.length);
        if (!relativePath.includes('/')) out.push(relativePath);
      }
      return out;
    },
    readFiles: async paths => {
      const out = new Map<string, string>();
      for (const p of paths) {
        const v = files.get(p);
        if (v !== undefined) out.set(p, v);
      }
      return out;
    },
    writeFiles: async batch => {
      for (const [p, c] of batch) files.set(p, c);
    },
  };
}

function taskFile(frontmatter: Record<string, unknown>, body = ''): string {
  return matter.stringify(`\n${body}\n`, {
    created: '2026-01-01T00:00:00.000Z',
    updated: '2026-01-01T00:00:00.000Z',
    ...frontmatter,
  });
}

const config: ShipbenchConfig = DEFAULT_CONFIG;

function taskPaths(adapter: { files: Map<string, string> }): string[] {
  return [...adapter.files.keys()]
    .filter(path => path.startsWith('.shipbench/tasks/'))
    .sort();
}

async function rejection(promise: Promise<unknown>): Promise<TaskBatchError> {
  const error = await promise.then(
    () => {
      throw new Error('expected the batch to be rejected');
    },
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(TaskBatchError);
  return error as TaskBatchError;
}

function parseRejection(text: string): TaskBatchError {
  try {
    parseTaskBatch(text);
  } catch (error) {
    expect(error).toBeInstanceOf(TaskBatchError);
    return error as TaskBatchError;
  }
  throw new Error('expected the file to be rejected');
}

describe('parseTaskBatch', () => {
  it('reads each frontmatter block and the description below it', () => {
    const drafts = parseTaskBatch(
      [
        '---',
        'key: schema',
        'title: Define the schema',
        'tags: [db]',
        '---',
        '',
        '## Goal',
        '',
        'Tables for users.',
        '',
        '---',
        'title: Build the API',
        'depends_on: [schema]',
        '---',
        'Uses the schema.',
        '',
      ].join('\r\n'),
    );

    expect(drafts).toEqual([
      {
        key: 'schema',
        title: 'Define the schema',
        tags: ['db'],
        body: '## Goal\n\nTables for users.',
        line: 1,
      },
      {
        title: 'Build the API',
        depends_on: ['schema'],
        body: 'Uses the schema.',
        line: 11,
      },
    ]);
  });

  it('keeps a "---" inside a code fence in the description', () => {
    const [draft] = parseTaskBatch(
      ['---', 'title: A', '---', '```yaml', '---', 'x: 1', '```'].join('\n'),
    );
    expect(draft!.body).toBe('```yaml\n---\nx: 1\n```');
  });

  it('allows blank lines before the first task and a BOM', () => {
    const drafts = parseTaskBatch('\uFEFF\n\n---\ntitle: A\n---\n');
    expect(drafts).toEqual([{ title: 'A', body: '', line: 3 }]);
  });

  it('rejects text before the first "---"', () => {
    const error = parseRejection('Notes\n---\ntitle: A\n---\n');
    expect(error.message).toMatch(/start with a "---" line/);
  });

  it('rejects a file with no tasks', () => {
    expect(parseRejection('\n\n').message).toMatch(/no tasks/);
  });

  it('rejects an unclosed frontmatter block', () => {
    const error = parseRejection('---\ntitle: A\n---\n\n---\ntitle: B\n');
    expect(error.problems).toEqual([
      expect.objectContaining({ entry: 2, line: 5 }),
    ]);
    expect(error.message).toMatch(/never closed/);
  });

  it('reports every entry whose frontmatter does not parse, with file lines', () => {
    const error = parseRejection(
      [
        '---',
        'title: A',
        'tags: [unclosed',
        '---',
        '---',
        'title: B',
        '---',
        '---',
        'title: C',
        'title: C again',
        '---',
      ].join('\n'),
    );
    expect(error.problems.map(problem => problem.entry)).toEqual([1, 3]);
    expect(error.problems[1]!.message).toMatch(/line 10/);
  });

  it('points at "***" when a description used "---" as a thematic break', () => {
    const error = parseRejection(
      '---\ntitle: A\n---\nIntro\n---\nJust prose here\n---\nMore\n',
    );
    expect(error.message).toMatch(/\*\*\*/);
  });

  it('rejects fields a batch entry cannot carry', () => {
    const error = parseRejection(
      '---\nkey: a\ntitle: A\ndepends-on: [b]\ncreated: 2026-01-01\n---\n',
    );
    expect(error.problems).toEqual([
      expect.objectContaining({ entry: 1, key: 'a' }),
    ]);
    expect(error.message).toMatch(/"depends-on", "created"/);
  });
});

describe('createTasks', () => {
  it('creates every task, resolving keys to the slugs they were created as', async () => {
    const adapter = memoryAdapter({
      '.shipbench/tasks/define-the-schema.md': taskFile({
        title: 'Define the schema',
        status: 'done',
      }),
    });

    const result = await createTasks(adapter, config, [
      { key: 'schema', title: 'Define the schema', priority: 'high' },
      { key: 'api', title: 'Build the API', depends_on: ['schema'] },
      {
        title: 'Write docs',
        depends_on: ['api', 'schema'],
        related: ['define-the-schema'],
        body: 'Cover every endpoint.',
      },
    ]);

    // The title collides with an existing file, so the key carries the suffix.
    expect(result.keys).toEqual({
      schema: 'define-the-schema-2',
      api: 'build-the-api',
    });
    expect(result.tasks.map(task => task.slug)).toEqual([
      'define-the-schema-2',
      'build-the-api',
      'write-docs',
    ]);

    const docs = await getTask(adapter, config, 'write-docs');
    expect(docs!.frontmatter.depends_on).toEqual([
      'build-the-api',
      'define-the-schema-2',
    ]);
    expect(docs!.frontmatter.related).toEqual(['define-the-schema']);
    expect(docs!.body).toBe('Cover every endpoint.');
    expect(docs!.frontmatter).not.toHaveProperty('key');

    const schema = await getTask(adapter, config, 'define-the-schema-2');
    expect(schema!.frontmatter).toMatchObject({
      status: config.default_column,
      priority: 'high',
    });
    expect(schema!.frontmatter.created).toBe(docs!.frontmatter.created);
  });

  it('appends the new tasks to their columns in batch order, skipping done', async () => {
    const adapter = memoryAdapter({
      '.shipbench/layout.json': `${JSON.stringify({ todo: ['existing'] })}\n`,
      '.shipbench/tasks/existing.md': taskFile({
        title: 'Existing',
        status: 'todo',
      }),
    });
    const withLayout = { ...config, layout: { todo: ['existing'] } };

    await createTasks(adapter, withLayout, [
      { title: 'One' },
      { title: 'Finished', status: 'done' },
      { title: 'Two', status: 'todo' },
    ]);

    expect(JSON.parse(adapter.files.get('.shipbench/layout.json')!)).toEqual({
      todo: ['existing', 'one', 'two'],
    });
  });

  it('gives two entries with the same title distinct slugs', async () => {
    const adapter = memoryAdapter();
    const { tasks } = await createTasks(adapter, config, [
      { key: 'a', title: 'Spike' },
      { key: 'b', title: 'Spike', depends_on: ['a'] },
    ]);
    expect(tasks.map(task => task.slug)).toEqual(['spike', 'spike-2']);
    expect(tasks[1]!.frontmatter.depends_on).toEqual(['spike']);
  });

  it('writes nothing when any entry is invalid, and reports every problem', async () => {
    const adapter = memoryAdapter();
    const error = await rejection(
      createTasks(adapter, config, [
        { key: 'a', title: 'Fine' },
        { key: 'b', title: 'Bad status', status: 'later' },
        { title: '!!!' },
        { title: 'Bad ref', depends_on: ['nope'], priority: 'urgent' },
      ]),
    );

    expect(taskPaths(adapter)).toEqual([]);
    expect(adapter.files.has('.shipbench/layout.json')).toBe(false);
    expect(error.problems.map(problem => problem.entry)).toEqual([2, 3, 4, 4]);
    expect(error.message).toMatch(/^Nothing was created: the batch has 4/);
    expect(error.message).toMatch(
      /Entry 2 \(key "b"\): Invalid status "later"/,
    );
    expect(error.message).toMatch(/Unknown dependency "nope"/);
  });

  it('rejects duplicate keys and a key that is also an existing slug', async () => {
    const adapter = memoryAdapter({
      '.shipbench/tasks/archive/old.md': taskFile({
        title: 'Old',
        status: 'done',
      }),
    });
    const error = await rejection(
      createTasks(adapter, config, [
        { key: 'a', title: 'One' },
        { key: 'a', title: 'Two' },
        { key: 'old', title: 'Three' },
      ]),
    );
    expect(error.problems.map(problem => problem.message)).toEqual([
      'Key "a" is already used by entry 1.',
      expect.stringMatching(/Key "old" is also an existing task's slug/),
    ]);
  });

  it('rejects a cycle among the new tasks', async () => {
    const adapter = memoryAdapter();
    const error = await rejection(
      createTasks(adapter, config, [
        { key: 'a', title: 'A', depends_on: ['c'] },
        { key: 'b', title: 'B', depends_on: ['a'] },
        { key: 'c', title: 'C', depends_on: ['b'] },
      ]),
    );
    expect(error.problems).toEqual([
      expect.objectContaining({
        entry: 1,
        message: expect.stringMatching(/Dependency cycle: a → c → b → a/),
      }),
    ]);
    expect(taskPaths(adapter)).toEqual([]);
  });

  it('rejects a cycle through an existing task that already names the new slug', async () => {
    const adapter = memoryAdapter({
      '.shipbench/tasks/existing.md': taskFile({
        title: 'Existing',
        status: 'todo',
        depends_on: ['future'],
      }),
    });
    const error = await rejection(
      createTasks(adapter, config, [
        { title: 'Future', depends_on: ['existing'] },
      ]),
    );
    expect(error.message).toMatch(/existing → future → existing/);
  });

  it('ignores a cycle the existing board already had', async () => {
    const adapter = memoryAdapter({
      '.shipbench/tasks/x.md': taskFile({
        title: 'X',
        status: 'todo',
        depends_on: ['y'],
      }),
      '.shipbench/tasks/y.md': taskFile({
        title: 'Y',
        status: 'todo',
        depends_on: ['x'],
      }),
    });
    const { tasks } = await createTasks(adapter, config, [
      { title: 'New', depends_on: ['x'] },
    ]);
    expect(tasks[0]!.frontmatter.depends_on).toEqual(['x']);
  });

  it('rejects self-references and an archived dependency, but accepts an archived related task', async () => {
    const adapter = memoryAdapter({
      '.shipbench/tasks/archive/old.md': taskFile({
        title: 'Old',
        status: 'done',
      }),
    });
    const error = await rejection(
      createTasks(adapter, config, [
        { key: 'a', title: 'A', depends_on: ['a'], related: ['a'] },
        { title: 'B', depends_on: ['old'], related: ['old'] },
      ]),
    );
    expect(error.problems.map(problem => problem.message)).toEqual([
      'The task cannot depend on itself.',
      'The task cannot be related to itself.',
      expect.stringMatching(/Dependency "old" is archived/),
    ]);
  });

  it('rejects values of the wrong shape, as YAML can produce them', async () => {
    const adapter = memoryAdapter();
    const error = await rejection(
      createTasks(adapter, config, [
        {
          title: 42,
          tags: 'db',
          depends_on: 'schema',
          flag: '',
          body: '## Task Updates\n',
        } as unknown as TaskDraft,
      ]),
    );
    expect(error.problems.map(problem => problem.message)).toEqual([
      expect.stringMatching(/Expected title to be text/),
      'Expected tags to be a list of text labels.',
      expect.stringMatching(/Expected depends_on to be a list/),
      expect.stringMatching(/Invalid flag: the reason is blank/),
      expect.stringMatching(/remove the "## Task Updates" heading/),
    ]);
  });

  it('treats an empty YAML value as an omitted field', async () => {
    const adapter = memoryAdapter();
    const { tasks } = await createTasks(adapter, config, [
      {
        title: 'A',
        assignee: null,
        tags: null,
        depends_on: null,
      } as unknown as TaskDraft,
    ]);
    expect(tasks[0]!.frontmatter.assignee).toBeUndefined();
    expect(tasks[0]!.frontmatter.depends_on).toBeUndefined();
  });

  it('rejects an empty batch', async () => {
    const error = await rejection(createTasks(memoryAdapter(), config, []));
    expect(error.message).toMatch(/no tasks/);
  });

  it('validates without writing on a dry run', async () => {
    const adapter = memoryAdapter();
    const result = await createTasks(
      adapter,
      config,
      [
        { key: 'a', title: 'A' },
        { title: 'B', depends_on: ['a'] },
      ],
      { dryRun: true },
    );
    expect(result.keys).toEqual({ a: 'a' });
    expect(result.tasks[1]!.frontmatter.depends_on).toEqual(['a']);
    expect(taskPaths(adapter)).toEqual([]);
    expect(adapter.files.has('.shipbench/layout.json')).toBe(false);
  });

  it('removes the files a failed batch write left behind', async () => {
    const adapter = memoryAdapter();
    adapter.writeFiles = async batch => {
      const [first] = batch;
      adapter.files.set(first![0], first![1]);
      throw new Error('disk full');
    };

    await expect(
      createTasks(adapter, config, [{ title: 'A' }, { title: 'B' }]),
    ).rejects.toThrow(/disk full\. Nothing was created\./);
    expect(taskPaths(adapter)).toEqual([]);
  });

  it('round-trips a parsed file', async () => {
    const adapter = memoryAdapter();
    const drafts = parseTaskBatch(
      '---\nkey: s\ntitle: Schema\n---\nBody one.\n\n---\ntitle: API\ndepends_on: [s]\nflag: Needs a decision\n---\nBody two.\n',
    );
    const { tasks } = await createTasks(adapter, config, drafts);
    const api = await getTask(adapter, config, tasks[1]!.slug);
    expect(api).toMatchObject({
      slug: 'api',
      body: 'Body two.',
      frontmatter: { depends_on: ['schema'], flag: 'Needs a decision' },
    });
  });
});
