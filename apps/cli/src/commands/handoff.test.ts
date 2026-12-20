import { describe, expect, it } from 'vitest';
import { type Harness, harness } from './testing.js';

describe('shipbench task handoff', () => {
  async function initialized(handoff?: object): Promise<Harness> {
    const h = harness();
    await h.run('init');
    if (handoff) {
      const config = JSON.parse(h.adapter.files.get('.shipbench/config.json')!);
      h.adapter.files.set(
        '.shipbench/config.json',
        JSON.stringify({ ...config, handoff }),
      );
    }
    await h.run('task', 'create', 'Build the API', '--priority', 'high');
    h.stdout.length = 0;
    h.stderr.length = 0;
    return h;
  }

  it('scaffolds the default templates into config.json', async () => {
    const h = await initialized();
    const config = JSON.parse(h.adapter.files.get('.shipbench/config.json')!);
    expect(Object.keys(config.handoff)).toEqual(['task', 'next']);
  });

  it('prints the default task handoff', async () => {
    const h = await initialized();
    await h.run('task', 'handoff', 'build-the-api');
    expect(h.stdout).toEqual([
      'Take task build-the-api ("Build the API"). Read .shipbench/AGENTS.md first, then .shipbench/tasks/build-the-api.md.',
    ]);
  });

  it('prints the default next handoff with no slug', async () => {
    const h = await initialized();
    await h.run('task', 'handoff');
    expect(h.stdout).toEqual([
      'Find your next task with `shipbench task list --available --json` and follow .shipbench/AGENTS.md.',
    ]);
  });

  it('works with no handoff block in config.json', async () => {
    const h = await initialized();
    const config = JSON.parse(h.adapter.files.get('.shipbench/config.json')!);
    delete config.handoff;
    h.adapter.files.set('.shipbench/config.json', JSON.stringify(config));
    await h.run('task', 'handoff', 'build-the-api');
    await h.run('task', 'handoff');
    expect(h.stdout).toEqual([
      expect.stringMatching(/^Take task build-the-api /),
      expect.stringMatching(/^Find your next task with /),
    ]);
  });

  it("renders a project's templates", async () => {
    const h = await initialized({
      task: ['Work on {{slug}} [{{status}}/{{priority}}].', '{{tpyo}}'],
      next: 'Run {{query}}.',
    });
    await h.run('task', 'handoff', 'build-the-api');
    await h.run(
      'task',
      'handoff',
      '--tag',
      'api',
      '--exclude-tag',
      'plan',
      '--flagged',
    );
    expect(h.stdout).toEqual([
      'Work on build-the-api [todo/high].\n{{tpyo}}',
      'Run shipbench task list --available --tag api --exclude-tag plan --flagged --json.',
    ]);
  });

  it('emits JSON for both kinds', async () => {
    const h = await initialized({ task: '{{slug}}', next: '{{query}}' });
    await h.run('task', 'handoff', 'build-the-api', '--json');
    await h.run('task', 'handoff', '--json');
    expect(h.stdout.map(line => JSON.parse(line))).toEqual([
      { kind: 'task', slug: 'build-the-api', text: 'build-the-api' },
      { kind: 'next', text: 'shipbench task list --available --json' },
    ]);
  });

  it('validates filter values like task list', async () => {
    const h = await initialized();
    await expect(
      h.run('task', 'handoff', '--priority', 'urgent'),
    ).rejects.toThrow('Unknown priority "urgent". Valid: low, medium, high');
  });

  it('rejects filter flags with a slug', async () => {
    const h = await initialized();
    await expect(
      h.run('task', 'handoff', 'build-the-api', '--tag', 'api'),
    ).rejects.toThrow('--tag shapes the query of the next-task handoff');
  });

  it('names a missing or archived task', async () => {
    const h = await initialized();
    await expect(h.run('task', 'handoff', 'nope')).rejects.toThrow(
      "Task 'nope' not found.",
    );
    await h.run('task', 'archive', 'build-the-api');
    await expect(h.run('task', 'handoff', 'build-the-api')).rejects.toThrow(
      "Task 'build-the-api' is archived.",
    );
  });
});
