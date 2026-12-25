import { beforeEach, describe, expect, it } from 'vitest';
import { type Harness, harness } from './testing.js';

describe('shipbench task list text output', () => {
  let h: Harness;
  const list = async (...args: string[]) => {
    h.stdout.length = 0;
    await h.run('task', 'list', ...args);
    return h.stdout.join('\n').split('\n');
  };

  beforeEach(async () => {
    h = harness();
    await h.run('init');
    h.adapter.files.delete('.shipbench/tasks/welcome-to-shipbench.md');
    await h.run('task', 'create', 'Plan api', '--priority=low');
    await h.run('task', 'create', 'Build api', '--tags=api');
    await h.run('task', 'create', 'Shipped', '--status=done', '--tags=api');
    await h.run('task', 'flag', 'build-api', 'Needs a decision');
  });

  it('groups by column, keeps empty columns, and folds done to a count', async () => {
    expect(await list()).toEqual([
      'To Do (2)',
      '- Plan api',
      '- Build api — flagged: Needs a decision',
      '',
      'In Progress (0)',
      '',
      'Done (1, list with --status done)',
    ]);
  });

  it('lists only the columns --status names, done included', async () => {
    expect(await list('--status=in-progress,done')).toEqual([
      'In Progress (0)',
      '',
      'Done (1)',
      '- Shipped',
    ]);
  });

  it('lists done tasks that a filter matched', async () => {
    expect(await list('--tag=api')).toContain('- Shipped');
  });

  it('says how many tasks --limit left out', async () => {
    expect(await list('--limit=1')).toEqual([
      'To Do (1 of 2)',
      '- Plan api',
      '',
      'In Progress (0)',
      '',
      'Done (0 of 1)',
    ]);
  });

  it('keeps availability rank across columns in one list', async () => {
    await h.run(
      'task',
      'create',
      'Urgent',
      '--status=in-progress',
      '--priority=high',
    );
    expect(await list('--available')).toEqual([
      'Available (2)',
      '- Build api — flagged: Needs a decision',
      '- Plan api',
    ]);
    expect(await list('--available', '--status=todo,in-progress')).toEqual([
      'Available (3)',
      '- Urgent [In Progress]',
      '- Build api [To Do] — flagged: Needs a decision',
      '- Plan api [To Do]',
    ]);
    expect(await list('--blocked')).toEqual(['Blocked (0)']);
  });

  it('shows archived tasks under one heading', async () => {
    await h.run('task', 'archive', 'shipped');
    expect(await list('--archived')).toEqual(['Archived (1)', '- Shipped']);
  });

  it('never hides a task with an unknown status or an unreadable file', async () => {
    const task = h.adapter.files.get('.shipbench/tasks/plan-api.md')!;
    h.adapter.files.set(
      '.shipbench/tasks/plan-api.md',
      task.replace('status: todo', 'status: someday'),
    );
    h.adapter.files.set(
      '.shipbench/tasks/broken.md',
      '---\ntitle: [unclosed\n---\n',
    );
    const lines = await list();
    expect(lines).toContain('Uncategorized (1)');
    expect(lines).toContain('- Plan api [someday]');
    expect(lines).toContain('Unreadable (1)');
    expect(lines.at(-1)).toMatch(/^- \.shipbench\/tasks\/broken\.md: /);
  });

  it('rejects --oneline with --json', async () => {
    await expect(list('--oneline', '--json')).rejects.toThrow(
      /cannot be used with option/i,
    );
  });
});
