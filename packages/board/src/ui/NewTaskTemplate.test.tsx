// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import type {
  BoardAPI,
  ShipbenchConfig,
  Task,
  TaskFrontmatter,
  TaskTemplate,
} from '@shipbench/core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Board } from './Board.js';

const config: ShipbenchConfig = {
  version: 1,
  name: 'Test Project',
  columns: [
    { id: 'todo', label: 'To Do' },
    { id: 'doing', label: 'Doing' },
    { id: 'done', label: 'Done' },
  ],
  default_column: 'todo',
  done_column: 'done',
  done_display: { max: 20 },
  priority: { values: ['low', 'medium', 'high'], default: 'medium' },
  schema: { custom_fields: {} },
  layout: {},
};

const existing: Task = {
  slug: 'alpha',
  frontmatter: {
    title: 'Alpha',
    status: 'todo',
    created: '2026-06-01T00:00:00.000Z',
    updated: '2026-06-01T00:00:00.000Z',
  },
  body: 'Alpha body.',
  comments: [],
};

const bug: TaskTemplate = {
  name: 'bug',
  path: '.shipbench/templates/bug.md',
  fields: { status: 'doing', priority: 'high', tags: ['bug'] },
  body: '## What happens',
  usable: true,
  problems: [],
};

const broken: TaskTemplate = {
  name: 'broken',
  path: '.shipbench/templates/broken.md',
  fields: {},
  body: '',
  usable: false,
  problems: [
    {
      severity: 'error',
      code: 'template-invalid',
      field: 'status',
      message: 'Invalid status "nope".',
    },
  ],
};

function setup(overrides: Partial<BoardAPI> = {}) {
  const tasks = [existing];
  const createTask = vi.fn(
    async (
      title: string,
      fields?: Partial<TaskFrontmatter>,
      body?: string,
    ): Promise<Task> => {
      const task: Task = {
        slug: 'crash',
        frontmatter: {
          ...existing.frontmatter,
          ...fields,
          title,
        } as TaskFrontmatter,
        body: body ?? '',
        comments: [],
      };
      tasks.push(task);
      return task;
    },
  );
  const api: BoardAPI = {
    getConfig: async () => config,
    listTasks: async () => ({
      tasks: [...tasks],
      warnings: [],
      unreadable: [],
    }),
    listArchivedTasks: async () => ({
      tasks: [],
      warnings: [],
      unreadable: [],
    }),
    createTask,
    listTemplates: async () => [broken, bug],
    updateTask: async () => ({ task: existing }),
    addComment: async () => existing,
    editComment: async () => existing,
    deleteComment: async () => existing,
    moveTask: async () => existing,
    reorderTask: async () => ({ task: existing, layout: {} }),
    archiveTask: async () => undefined,
    unarchiveTask: async () => existing,
    deleteTask: async () => undefined,
    ...overrides,
  };
  render(<Board api={api} />);
  return { user: userEvent.setup(), createTask };
}

type User = ReturnType<typeof userEvent.setup>;

const select = (name: string) => screen.getByRole('combobox', { name });

async function pick(user: User, name: string, option: string) {
  await user.click(select(name));
  await user.click(await screen.findByRole('option', { name: option }));
}

async function openDialog(user: User, button = 'New task') {
  await user.click(await screen.findByRole('button', { name: button }));
}

beforeAll(() => {
  // Radix Select needs these, and jsdom has neither.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => undefined;
});

describe('New task from a template', () => {
  it('starts from the template and opens the description for editing', async () => {
    const { user, createTask } = setup();
    await openDialog(user);
    await screen.findByRole('combobox', { name: 'Template' });
    await pick(user, 'Template', 'bug');
    expect(select('Status')).toHaveTextContent('Doing');
    expect(select('Priority')).toHaveTextContent('high');

    await user.type(screen.getByLabelText('Title'), 'Crash');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    const editor = await screen.findByRole('textbox', {
      name: 'Task description',
    });
    expect(editor).toHaveValue('## What happens');
    expect(createTask).toHaveBeenCalledWith(
      'Crash',
      { status: 'doing', priority: 'high', tags: ['bug'] },
      '## What happens',
    );
  });

  it('opens for editing only the first time', async () => {
    const { user } = setup();
    await openDialog(user);
    await screen.findByRole('combobox', { name: 'Template' });
    await pick(user, 'Template', 'bug');
    await user.type(screen.getByLabelText('Title'), 'Crash');
    await user.click(screen.getByRole('button', { name: 'Create task' }));
    await screen.findByRole('textbox', { name: 'Task description' });

    await user.click(screen.getByRole('button', { name: 'Back to board' }));
    await user.click(await screen.findByText('Crash'));
    await screen.findByDisplayValue('Crash');
    expect(
      screen.queryByRole('textbox', { name: 'Task description' }),
    ).not.toBeInTheDocument();
  });

  it('keeps a status and priority the user already picked', async () => {
    const { user, createTask } = setup();
    await openDialog(user);
    await screen.findByRole('combobox', { name: 'Template' });
    await pick(user, 'Priority', 'low');
    await pick(user, 'Status', 'Done');
    await pick(user, 'Template', 'bug');
    await user.type(screen.getByLabelText('Title'), 'Crash');
    await user.click(screen.getByRole('button', { name: 'Create task' }));
    await waitFor(() =>
      expect(createTask).toHaveBeenCalledWith(
        'Crash',
        { status: 'done', priority: 'low', tags: ['bug'] },
        '## What happens',
      ),
    );
  });

  it('keeps the column whose own add button opened the dialog', async () => {
    const { user } = setup();
    await openDialog(user, 'Add task to To Do');
    await screen.findByRole('combobox', { name: 'Template' });
    await pick(user, 'Template', 'bug');
    expect(select('Status')).toHaveTextContent('To Do');
    expect(select('Priority')).toHaveTextContent('high');
  });

  it('stays in the dialog with the template kept when adding another', async () => {
    const { user, createTask } = setup();
    await openDialog(user);
    await screen.findByRole('combobox', { name: 'Template' });
    await pick(user, 'Template', 'bug');
    await user.click(screen.getByRole('checkbox', { name: 'Add another' }));
    await user.type(screen.getByLabelText('Title'), 'Crash');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => expect(createTask).toHaveBeenCalled());
    expect(screen.getByRole('dialog', { name: 'New task' })).toBeVisible();
    expect(select('Template')).toHaveTextContent('bug');
    expect(screen.getByLabelText('Title')).toHaveValue('');
  });

  it('shows why a template is unusable and does not offer it', async () => {
    const { user } = setup();
    await openDialog(user);
    expect(
      await screen.findByText(/broken\.md: Invalid status "nope"\./),
    ).toBeVisible();
    await user.click(select('Template'));
    expect(
      await screen.findByRole('option', { name: "broken (can't be used)" }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('opens nothing when the create fails', async () => {
    const { user } = setup({
      createTask: async () => {
        throw new Error('disk full');
      },
    });
    await openDialog(user);
    await screen.findByRole('combobox', { name: 'Template' });
    await pick(user, 'Template', 'bug');
    await user.type(screen.getByLabelText('Title'), 'Crash');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    expect(await screen.findByText(/Create failed: disk full/)).toBeVisible();
    expect(
      screen.queryByRole('textbox', { name: 'Task description' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Crash')).not.toBeInTheDocument();
  });

  it('does not pull the user away from a task they opened meanwhile', async () => {
    let finish: (task: Task) => void = () => undefined;
    const { user } = setup({
      createTask: () =>
        new Promise<Task>(resolve => {
          finish = resolve;
        }),
    });
    await openDialog(user);
    await screen.findByRole('combobox', { name: 'Template' });
    await pick(user, 'Template', 'bug');
    await user.type(screen.getByLabelText('Title'), 'Crash');
    await user.click(screen.getByRole('button', { name: 'Create task' }));
    await user.click(await screen.findByText('Alpha'));
    await screen.findByDisplayValue('Alpha');

    finish({ ...existing, slug: 'crash', body: '## What happens' });
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(screen.getByDisplayValue('Alpha')).toBeVisible();
    expect(screen.getByText('Alpha body.')).toBeVisible();
  });

  it.each([
    ['the project has no templates', { listTemplates: async () => [] }],
    ['the host does not list them', { listTemplates: undefined }],
  ])('has no template choice when %s', async (_label, overrides) => {
    const { user, createTask } = setup(overrides);
    await openDialog(user);
    await user.type(screen.getByLabelText('Title'), 'Plain');
    expect(
      screen.queryByRole('combobox', { name: 'Template' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create task' }));
    await waitFor(() =>
      expect(createTask).toHaveBeenCalledWith('Plain', {
        status: 'todo',
        priority: undefined,
      }),
    );
    expect(
      screen.queryByRole('textbox', { name: 'Task description' }),
    ).not.toBeInTheDocument();
  });

  it('says so when templates cannot be loaded, and still creates tasks', async () => {
    const { user, createTask } = setup({
      listTemplates: async () => {
        throw new Error('offline');
      },
    });
    await openDialog(user);
    expect(
      await screen.findByText('Templates could not be loaded: offline'),
    ).toBeVisible();
    await user.type(screen.getByLabelText('Title'), 'Plain');
    await user.click(screen.getByRole('button', { name: 'Create task' }));
    await waitFor(() => expect(createTask).toHaveBeenCalled());
  });
});
