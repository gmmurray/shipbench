// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import type {
  BoardAPI,
  ConfigChanges,
  ConfigFile,
  ShipbenchConfig,
  Task,
} from '@shipbench/core';
import { renderTaskHandoff } from '@shipbench/core/handoff';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Board } from './Board.js';

const config: ShipbenchConfig = {
  version: 1,
  name: 'Test Project',
  columns: [
    { id: 'todo', label: 'To Do' },
    { id: 'done', label: 'Done' },
  ],
  default_column: 'todo',
  done_column: 'done',
  done_display: { max: 20 },
  priority: { values: ['low', 'medium', 'high'], default: 'medium' },
  schema: { custom_fields: {} },
  layout: {},
};

// A partial config.json: everything else on `config` is a default.
const configFile: ConfigFile = {
  name: 'Test Project',
  columns: config.columns,
};

const tasks: Task[] = [
  {
    slug: 'setup-auth',
    frontmatter: {
      title: 'Setup auth',
      status: 'todo',
      priority: 'high',
      created: '2026-06-01T00:00:00.000Z',
      updated: '2026-06-01T00:00:00.000Z',
    },
    body: '',
    comments: [],
  },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: undefined,
  });
});

/**
 * A host over one in-memory config, so a write shows up in the next read the
 * way it does through the CLI server.
 */
function api(overrides: Partial<BoardAPI> = {}) {
  let current = structuredClone(config);
  let file = structuredClone(configFile);
  const host: BoardAPI = {
    getConfig: vi.fn(async () => current),
    getConfigFile: vi.fn(async () => file),
    updateConfig: vi.fn(async (changes: ConfigChanges) => {
      file = {
        ...file,
        ...(changes.name !== undefined ? { name: changes.name } : {}),
        ...(changes.handoff
          ? {
              handoff: {
                ...(file.handoff as object | undefined),
                ...changes.handoff,
              },
            }
          : {}),
        ...(changes.done_display ? { done_display: changes.done_display } : {}),
      };
      current = {
        ...current,
        ...(changes.name !== undefined ? { name: changes.name } : {}),
        handoff: { ...current.handoff, ...changes.handoff } as never,
        done_display: { ...current.done_display, ...changes.done_display },
      };
      return { config: current, file };
    }),
    listTasks: vi.fn(async () => ({ tasks, warnings: [], unreadable: [] })),
    listArchivedTasks: vi.fn(async () => ({
      tasks: [],
      warnings: [],
      unreadable: [],
    })),
    createTask: vi.fn(async () => tasks[0] as Task),
    updateTask: vi.fn(async () => ({ task: tasks[0] as Task })),
    addComment: vi.fn(async () => tasks[0] as Task),
    editComment: vi.fn(async () => tasks[0] as Task),
    deleteComment: vi.fn(async () => tasks[0] as Task),
    moveTask: vi.fn(async () => tasks[0] as Task),
    reorderTask: vi.fn(async () => ({ task: tasks[0] as Task, layout: {} })),
    archiveTask: vi.fn(async () => undefined),
    unarchiveTask: vi.fn(async () => tasks[0] as Task),
    deleteTask: vi.fn(async () => undefined),
    ...overrides,
  };
  return {
    host,
    editByHand(next: Partial<ShipbenchConfig>) {
      current = { ...current, ...next };
      file = { ...file, ...next };
    },
  };
}

async function openSettings() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Settings' }));
  return user;
}

/** The row for one setting, found by its key. */
function setting(key: string): HTMLElement {
  const label = screen.getByText(key, { selector: 'label, span' });
  return label.closest('.grid') as HTMLElement;
}

describe('Settings view', () => {
  it('shows every value with whether config.json sets it', async () => {
    render(<Board api={api().host} />);
    await openSettings();

    expect(
      screen.getByRole('navigation', { name: 'Breadcrumb' }),
    ).toHaveTextContent('Settings');
    expect(within(setting('name')).getByText('set in config.json'));
    expect(within(setting('columns')).getByText('set in config.json'));
    for (const key of [
      'handoff.task',
      'handoff.next',
      'done_display.max',
      'default_column',
      'done_column',
      'priority.values',
      'priority.default',
      'schema.custom_fields',
      'version',
    ]) {
      expect(within(setting(key)).getByText('default')).toBeInTheDocument();
    }
    expect(within(setting('priority.values')).getByText('low, medium, high'));
    expect(within(setting('columns')).getByText('To Do'));
  });

  it('is read-only, with sources, in a read-only host', async () => {
    const { host } = api({ readOnly: true });
    render(<Board api={host} />);
    await openSettings();

    expect(within(setting('name')).getByText('set in config.json'));
    expect(within(setting('handoff.task')).getByText('default'));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Change these settings in that file/),
    ).toBeInTheDocument();
    expect(host.updateConfig).not.toHaveBeenCalled();
  });

  it('is read-only in a host without updateConfig', async () => {
    render(<Board api={api({ updateConfig: undefined }).host} />);
    await openSettings();

    expect(screen.getByText('Test Project', { selector: 'span.font-mono' }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows values without a source when the host cannot read the file', async () => {
    render(<Board api={api({ getConfigFile: undefined }).host} />);
    await openSettings();

    expect(screen.getByLabelText('name')).toHaveValue('Test Project');
    expect(screen.queryByText('set in config.json')).not.toBeInTheDocument();
    expect(screen.queryByText('default')).not.toBeInTheDocument();
  });

  it('saves only the edited template, and previews what Copy handoff copies', async () => {
    // userEvent installs its own clipboard, so the stub goes in after it.
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const { host } = api();
    render(<Board api={host} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Task handoff template' }),
    );

    const template = screen.getByLabelText('handoff.task');
    expect(template).toHaveFocus();
    fireEvent.change(template, {
      target: { value: 'Take {{slug}} ({{priority}}).\nThen {{path}}.' },
    });
    const preview = screen.getByRole('figure', {
      name: 'Preview with Setup auth',
    });
    expect(preview).toHaveTextContent(
      'Take setup-auth (high). Then .shipbench/tasks/setup-auth.md.',
    );

    fireEvent.blur(template);
    await waitFor(() => {
      expect(host.updateConfig).toHaveBeenCalledWith({
        handoff: { task: 'Take {{slug}} ({{priority}}).\nThen {{path}}.' },
      });
    });
    expect(within(setting('handoff.task')).getByText('set in config.json'));
    const previewed = preview.querySelector('pre')?.textContent;

    await user.click(screen.getByRole('button', { name: 'Tasks' }));
    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Copy handoff' }));
    const copied = renderTaskHandoff(
      { handoff: { task: 'Take {{slug}} ({{priority}}).\nThen {{path}}.' } },
      tasks[0] as Task,
    );
    expect(writeText).toHaveBeenCalledWith(copied);
    expect(previewed).toBe(copied);
  });

  it('flags placeholders the handoff does not fill while typing', async () => {
    render(<Board api={api().host} />);
    await openSettings();

    fireEvent.change(screen.getByLabelText('handoff.next'), {
      target: { value: 'Run {{query}} for {{slug}}' },
    });

    expect(
      screen.getByText(/\{\{slug\}\} isn't a variable this handoff fills/),
    ).toBeInTheDocument();
    expect(screen.getByRole('figure', { name: 'Preview' })).toHaveTextContent(
      'Run shipbench task list --available --json for {{slug}}',
    );
  });

  it('opens the next template from the header link', async () => {
    const user = userEvent.setup();
    render(<Board api={api().host} />);

    await user.click(
      await screen.findByRole('button', { name: 'Next handoff template' }),
    );

    expect(screen.getByLabelText('handoff.next')).toHaveFocus();
  });

  it('saves name and done_display.max on blur', async () => {
    const { host } = api();
    render(<Board api={host} />);
    const user = await openSettings();

    const name = screen.getByLabelText('name');
    await user.clear(name);
    await user.type(name, 'Renamed{Enter}');
    await waitFor(() => {
      expect(host.updateConfig).toHaveBeenCalledWith({ name: 'Renamed' });
    });
    expect(
      screen.getByRole('navigation', { name: 'Breadcrumb' }),
    ).toHaveTextContent('Renamed');

    const max = screen.getByLabelText('done_display.max');
    await user.clear(max);
    await user.type(max, '5');
    fireEvent.blur(max);
    await waitFor(() => {
      expect(host.updateConfig).toHaveBeenLastCalledWith({
        done_display: { max: 5 },
      });
    });
  });

  it('puts a field back and says why when the host refuses the write', async () => {
    const { host } = api({
      updateConfig: vi.fn(async () => {
        throw new Error('done_display.max must be an integer (got null).');
      }),
    });
    render(<Board api={host} />);
    const user = await openSettings();

    const max = screen.getByLabelText('done_display.max');
    await user.clear(max);
    fireEvent.blur(max);

    expect(
      await screen.findByText(
        'Settings not saved: done_display.max must be an integer (got null).',
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(max).toHaveValue('20'));
  });

  it('shows a hand edit to config.json through the change feed', async () => {
    let notify: () => void = () => {};
    const fake = api({
      onTasksChanged: callback => {
        notify = callback;
        return () => {};
      },
    });
    render(<Board api={fake.host} />);
    await openSettings();
    expect(within(setting('done_display.max')).getByText('default'));

    fake.editByHand({ done_display: { max: 7 } });
    await act(async () => notify());

    await waitFor(() => {
      expect(screen.getByLabelText('done_display.max')).toHaveValue('7');
    });
    expect(within(setting('done_display.max')).getByText('set in config.json'));
  });

  it('closes on Escape outside a field', async () => {
    render(<Board api={api().host} />);
    const user = await openSettings();

    await user.keyboard('{Escape}');

    expect(screen.queryByText('Board structure')).not.toBeInTheDocument();
  });
});
