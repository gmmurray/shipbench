// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BoardAPI, ShipbenchConfig, Task } from '@shipbench/core';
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
import { createBoard } from '../index.js';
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
  priority: {
    values: ['low', 'medium', 'high'],
    default: 'medium',
  },
  schema: {
    custom_fields: {},
  },
  layout: {
    todo: ['setup-auth', 'write-tests'],
  },
};

const tasks: Task[] = [
  {
    slug: 'setup-auth',
    frontmatter: {
      title: 'Setup auth',
      status: 'todo',
      priority: 'high',
      assignee: 'Trinity',
      tags: ['auth'],
      created: '2026-06-01T00:00:00.000Z',
      updated: '2026-06-01T00:00:00.000Z',
    },
    body: '## Notes\n\nUse OAuth.',
    comments: [
      {
        timestamp: '2026-06-01T12:30:00.000Z',
        text: 'Switched to PKCE after the security review.',
      },
    ],
  },
  {
    slug: 'lost-task',
    frontmatter: {
      title: 'Lost task',
      status: 'missing',
      created: '2026-06-01T00:00:00.000Z',
      updated: '2026-06-01T00:00:00.000Z',
    },
    body: '',
    comments: [],
  },
  {
    slug: 'write-tests',
    frontmatter: {
      title: 'Write tests',
      status: 'todo',
      priority: 'medium',
      created: '2026-06-02T00:00:00.000Z',
      updated: '2026-06-02T00:00:00.000Z',
    },
    body: 'Cover the detail nav.',
    comments: [],
  },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: undefined,
  });
});

function api(overrides: Partial<BoardAPI> = {}): BoardAPI {
  return {
    getConfig: vi.fn(async () => config),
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
    reorderTask: vi.fn(async () => ({
      task: tasks[0] as Task,
      layout: {},
    })),
    archiveTask: vi.fn(async () => undefined),
    unarchiveTask: vi.fn(async () => tasks[0] as Task),
    deleteTask: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe('Board document title', () => {
  it('names the tab after the project once config loads', async () => {
    render(<Board api={api()} documentTitle />);

    await waitFor(() => {
      expect(document.title).toBe('Test Project — ShipBench Board');
    });
  });

  it('takes the name from the same config the breadcrumb renders', async () => {
    render(<Board api={api()} documentTitle />);

    // One source of truth: a tab and a breadcrumb that disagree would mean the
    // name had been supplied twice.
    const breadcrumbName = await screen.findByText('Test Project');
    expect(document.title).toBe(
      `${breadcrumbName.textContent} — ShipBench Board`,
    );
  });

  it('falls back to the bare product title when config carries no name', async () => {
    render(
      <Board
        api={api({
          getConfig: vi.fn(async () => ({ ...config, name: '   ' })),
        })}
        documentTitle
      />,
    );

    await screen.findByText('To Do');
    expect(document.title).toBe('ShipBench Board');
  });

  it('leaves the tab title alone for embedded hosts that own their routing', async () => {
    document.title = 'Host App';
    render(<Board api={api()} />);

    await screen.findByText('Setup auth');
    expect(document.title).toBe('Host App');
  });

  it('restores the host title when the board unmounts', async () => {
    document.title = 'Host App';
    const { unmount } = render(<Board api={api()} documentTitle />);

    await waitFor(() => {
      expect(document.title).toBe('Test Project — ShipBench Board');
    });
    unmount();
    expect(document.title).toBe('Host App');
  });
});

describe('Board', () => {
  it('renders configured columns and an Uncategorized column only when needed', async () => {
    render(<Board api={api()} />);

    expect(await screen.findByText('To Do')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.getByText('Uncategorized')).toBeInTheDocument();
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
    expect(screen.getByText('Lost task')).toBeInTheDocument();
  });

  it('debounces search against store-backed task data', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await screen.findByText('Setup auth');
    await user.type(screen.getByPlaceholderText('Search tasks'), 'lost');

    await waitFor(() => {
      expect(screen.queryByText('Setup auth')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Lost task')).toBeInTheDocument();
  });

  it('finds a task by its description and shows where the term was found', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await screen.findByText('Setup auth');
    await user.type(screen.getByPlaceholderText('Search tasks'), 'oauth');

    await waitFor(() => {
      expect(screen.queryByText('Write tests')).not.toBeInTheDocument();
    });
    const card = screen.getByText('Setup auth').closest('article');
    expect(card).toHaveTextContent('Found in description');
    expect(card).toHaveTextContent('## Notes Use OAuth.');
  });

  it('finds a task by a Task Update and shows the Update’s timestamp', async () => {
    const user = userEvent.setup();
    const { container } = render(<Board api={api()} />);

    await screen.findByText('Setup auth');
    await user.type(screen.getByPlaceholderText('Search tasks'), 'pkce');

    await waitFor(() => {
      expect(screen.queryByText('Write tests')).not.toBeInTheDocument();
    });
    const card = screen.getByText('Setup auth').closest('article');
    expect(card).toHaveTextContent('Found in Update ·');
    expect(card).toHaveTextContent(
      'Switched to PKCE after the security review.',
    );
    expect(
      container.querySelector('time[datetime="2026-06-01T12:30:00.000Z"]'),
    ).not.toBeNull();
  });

  it('shows no match context when the card already shows the term', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await screen.findByText('Setup auth');
    await user.type(screen.getByPlaceholderText('Search tasks'), 'trinity');

    await waitFor(() => {
      expect(screen.queryByText('Write tests')).not.toBeInTheDocument();
    });
    expect(screen.queryByText(/Found in/)).not.toBeInTheDocument();
  });

  it('says what search covers when nothing matches', async () => {
    const user = userEvent.setup();
    render(<Board api={api({ readOnly: true })} />);

    await screen.findByText('Setup auth');
    await user.type(screen.getByPlaceholderText('Search tasks'), 'nowhere');

    expect(
      await screen.findByText(
        'Search looks in titles, descriptions, Task Updates, tags, slugs, assignees, and flags.',
      ),
    ).toBeInTheDocument();
  });

  it('shows a clear search button only while the search has text', async () => {
    const user = userEvent.setup();
    render(<Board api={api({ readOnly: true })} />);

    await screen.findByText('Setup auth');
    const input = screen.getByRole('textbox', { name: 'Search tasks' });
    expect(
      screen.queryByRole('button', { name: 'Clear search' }),
    ).not.toBeInTheDocument();

    await user.type(input, 'lost');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Clear search' })).toHaveFocus();

    await user.clear(input);
    expect(
      screen.queryByRole('button', { name: 'Clear search' }),
    ).not.toBeInTheDocument();
  });

  it('clears search immediately from the clear button and keeps focus in the input', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await screen.findByText('Setup auth');
    const input = screen.getByRole('textbox', { name: 'Search tasks' });
    await user.type(input, 'nowhere');
    await screen.findByText(
      'Search looks in titles, descriptions, Task Updates, tags, slugs, assignees, and flags.',
    );

    await user.click(screen.getByRole('button', { name: 'Clear search' }));

    // No waitFor: the clear must not wait out the debounce.
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
    expect(screen.getByText('Lost task')).toBeInTheDocument();
    expect(
      screen.queryByText(
        'Search looks in titles, descriptions, Task Updates, tags, slugs, assignees, and flags.',
      ),
    ).not.toBeInTheDocument();
  });

  it('clears a non-empty search with Escape before closing detail mode', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    expect(screen.getByText('Description')).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: 'Search tasks' });
    await user.type(input, 'lost');
    await user.keyboard('{Escape}');

    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    expect(screen.getByText('Description')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByText('Description')).not.toBeInTheDocument();
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
    expect(screen.getByText('Lost task')).toBeInTheDocument();
  });

  it('lazily opens, filters, and restores tasks from the archive view', async () => {
    const user = userEvent.setup();
    const archivedTask: Task = {
      ...tasks[0]!,
      slug: 'filed-task',
      frontmatter: {
        ...tasks[0]!.frontmatter,
        title: 'Filed task',
        status: 'done',
        updated: '2026-07-01T00:00:00.000Z',
      },
    };
    const listArchivedTasks = vi.fn(async () => ({
      tasks: [archivedTask],
      warnings: [],
      unreadable: [],
    }));
    const unarchiveTask = vi.fn(async () => archivedTask);
    render(<Board api={api({ listArchivedTasks, unarchiveTask })} />);

    await screen.findByText('Setup auth');
    expect(listArchivedTasks).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText('Filed task')).toBeInTheDocument();
    expect(listArchivedTasks).toHaveBeenCalledTimes(1);

    const filter = screen.getByRole('textbox', {
      name: 'Filter archived tasks',
    });
    await user.type(filter, 'missing');
    expect(screen.queryByText('Filed task')).not.toBeInTheDocument();
    expect(
      screen.getByText('No archived tasks match this filter.'),
    ).toBeInTheDocument();
    await user.clear(filter);

    await user.click(
      screen.getByRole('button', { name: 'Unarchive Filed task' }),
    );
    await waitFor(() => {
      expect(unarchiveTask).toHaveBeenCalledWith('filed-task');
      expect(
        screen.queryByRole('button', { name: 'Unarchive Filed task' }),
      ).not.toBeInTheDocument();
      expect(screen.getByText('Archive is empty.')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Tasks' }));
    await waitFor(() => {
      expect(
        screen.getAllByRole('button', { name: /Filed task/ }).length,
      ).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    expect(listArchivedTasks).toHaveBeenCalledTimes(1);
  });

  it('hands a zero-result live search into the archive filter', async () => {
    const user = userEvent.setup();
    const archivedTask: Task = {
      ...tasks[0]!,
      slug: 'buried-task',
      frontmatter: {
        ...tasks[0]!.frontmatter,
        title: 'Buried task',
        status: 'done',
      },
    };
    const listArchivedTasks = vi.fn(async () => ({
      tasks: [archivedTask],
      warnings: [],
      unreadable: [],
    }));
    render(<Board api={api({ listArchivedTasks })} />);

    await screen.findByText('Setup auth');
    await user.type(screen.getByPlaceholderText('Search tasks'), 'buried');
    expect(
      await screen.findByText('Archived tasks aren’t searched.'),
    ).toBeInTheDocument();
    expect(listArchivedTasks).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Search archive' }));
    expect(await screen.findByText('Buried task')).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: 'Filter archived tasks' }),
    ).toHaveValue('buried');
    expect(listArchivedTasks).toHaveBeenCalledTimes(1);
  });

  it('filters the archive by description text the same way', async () => {
    const user = userEvent.setup();
    const archivedTask: Task = {
      ...tasks[0]!,
      slug: 'filed-task',
      frontmatter: {
        ...tasks[0]!.frontmatter,
        title: 'Filed task',
        status: 'done',
      },
      body: 'Dropped because the copy was never concise enough.',
      comments: [],
    };
    const listArchivedTasks = vi.fn(async () => ({
      tasks: [archivedTask],
      warnings: [],
      unreadable: [],
    }));
    render(<Board api={api({ listArchivedTasks })} />);

    await screen.findByText('Setup auth');
    await user.click(screen.getByRole('button', { name: 'Archive' }));
    await screen.findByText('Filed task');

    await user.type(
      screen.getByRole('textbox', { name: 'Filter archived tasks' }),
      'concise',
    );
    const row = screen.getByRole('list', { name: 'Archived tasks' });
    expect(row).toHaveTextContent('Filed task');
    expect(row).toHaveTextContent('Found in description');
  });

  const unreadableSection = [
    '## Task Updates',
    '',
    '### 2026-06-01T12:30:00.000Z',
    'Kept.',
    '',
    '#### 2026-06-02T09:00:00.000Z',
    'Wrong level.',
  ].join('\n');

  const withUnreadableUpdates: Task = {
    slug: 'setup-auth',
    frontmatter: {
      title: 'Setup auth',
      status: 'todo',
      priority: 'high',
      created: '2026-06-01T00:00:00.000Z',
      updated: '2026-06-01T00:00:00.000Z',
    },
    body: 'Use OAuth.',
    comments: [],
    unreadableUpdates: {
      text: unreadableSection,
      reason:
        'expected each entry heading to use "### <ISO 8601 timestamp>", saw "#### 2026-06-02T09:00:00.000Z".',
    },
  };

  it('shows an unreadable Updates section verbatim with the reason it broke', async () => {
    const user = userEvent.setup();
    render(
      <Board
        api={api({
          listTasks: vi.fn(async () => ({
            tasks: [withUnreadableUpdates],
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    await user.click(await screen.findByText('Setup auth'));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('saw "#### 2026-06-02T09:00:00.000Z"');
    // Verbatim, not rendered: the `####` that broke the parse has to stay
    // visible as text rather than becoming a heading.
    const section = screen.getByRole('region', { name: 'Task Updates' });
    expect(section.querySelector('pre')).toHaveTextContent(
      '#### 2026-06-02T09:00:00.000Z',
    );
    expect(section.querySelector('h4')).toBeNull();
    expect(screen.getByText('unreadable')).toBeInTheDocument();
  });

  it('hides the add-update form while the section is unreadable', async () => {
    const user = userEvent.setup();
    render(
      <Board
        api={api({
          listTasks: vi.fn(async () => ({
            tasks: [withUnreadableUpdates],
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    await user.click(await screen.findByText('Setup auth'));

    expect(
      screen.queryByRole('button', { name: 'Add task update' }),
    ).not.toBeInTheDocument();
  });

  it('keeps an unreadable section visible in a read-only board', async () => {
    const user = userEvent.setup();
    render(
      <Board
        api={api({
          readOnly: true,
          listTasks: vi.fn(async () => ({
            tasks: [withUnreadableUpdates],
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    await user.click(await screen.findByText('Setup auth'));

    expect(
      screen.getByRole('region', { name: 'Task Updates' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('edits the description of a task whose Updates section is unreadable', async () => {
    const user = userEvent.setup();
    const updateTask = vi.fn(async () => ({ task: withUnreadableUpdates }));
    render(
      <Board
        api={api({
          updateTask,
          listTasks: vi.fn(async () => ({
            tasks: [withUnreadableUpdates],
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const textarea = screen.getByRole('textbox', {
      name: 'Task description',
    });
    // The description is the description again — the broken section is not in
    // the editor, so saving cannot overwrite it.
    expect(textarea).toHaveValue('Use OAuth.');
    await user.clear(textarea);
    await user.type(textarea, 'Rewritten.');
    await user.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() => {
      expect(updateTask).toHaveBeenCalledWith('setup-auth', {}, 'Rewritten.');
    });
  });

  it('opens detail mode from a card and closes via breadcrumb', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(screen.getByText('Use OAuth.')).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Task Updates' }),
    ).toBeInTheDocument();
    const timestamp = screen.getByTitle('2026-06-01T12:30:00.000Z');
    expect(timestamp).toHaveAttribute('datetime', '2026-06-01T12:30:00.000Z');
    expect(timestamp).not.toHaveTextContent('2026-06-01T12:30:00.000Z');
    expect(
      screen.getByText('Switched to PKCE after the security review.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add task update' }),
    ).toBeDisabled();

    // Header breadcrumb "Tasks" segment is a button in detail mode.
    await user.click(screen.getByRole('button', { name: 'Tasks' }));
    expect(screen.queryByText('Description')).not.toBeInTheDocument();
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
  });

  it('adds a task update from writable detail mode', async () => {
    let resolveAddComment: ((task: Task) => void) | undefined;
    const addComment = vi.fn(
      () =>
        new Promise<Task>(resolve => {
          resolveAddComment = resolve;
        }),
    );
    const user = userEvent.setup();
    render(<Board api={api({ addComment })} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.type(
      screen.getByRole('textbox', { name: 'Task update text' }),
      'Scope changed after review.',
    );
    await user.click(screen.getByRole('button', { name: 'Add task update' }));

    expect(addComment).toHaveBeenCalledWith(
      'setup-auth',
      'Scope changed after review.',
    );
    expect(screen.getByText('Scope changed after review.')).toBeInTheDocument();

    resolveAddComment?.({
      ...tasks[0]!,
      frontmatter: {
        ...tasks[0]!.frontmatter,
        updated: '2026-06-01T13:00:00.000Z',
      },
      comments: [
        ...tasks[0]!.comments,
        {
          timestamp: '2026-06-01T13:00:00.000Z',
          text: 'Scope changed after review.',
        },
      ],
    });

    await waitFor(() => {
      expect(
        screen.getByRole('textbox', { name: 'Task update text' }),
      ).toBeEnabled();
    });
  });

  it('edits a task update inline and preserves the authoritative timestamp', async () => {
    let resolveEditComment: ((task: Task) => void) | undefined;
    const editComment = vi.fn(
      () =>
        new Promise<Task>(resolve => {
          resolveEditComment = resolve;
        }),
    );
    const user = userEvent.setup();
    render(<Board api={api({ editComment })} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Edit task update 1' }),
    );
    const editor = screen.getByRole('textbox', {
      name: 'Task update 1 text',
    });
    await user.clear(editor);
    await user.type(editor, 'Corrected the PKCE decision.');
    await user.click(screen.getByRole('button', { name: 'Save update' }));

    expect(editComment).toHaveBeenCalledWith(
      'setup-auth',
      0,
      'Corrected the PKCE decision.',
    );

    resolveEditComment?.({
      ...tasks[0]!,
      frontmatter: {
        ...tasks[0]!.frontmatter,
        updated: '2026-06-01T13:00:00.000Z',
      },
      comments: [
        {
          timestamp: '2026-06-01T12:30:00.000Z',
          text: 'Corrected the PKCE decision.',
        },
      ],
    });

    await waitFor(() => {
      expect(
        screen.getByText('Corrected the PKCE decision.'),
      ).toBeInTheDocument();
    });
    expect(screen.getByTitle('2026-06-01T12:30:00.000Z')).toBeInTheDocument();
  });

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Cmd', { metaKey: true }],
  ])('%s+Enter adds a task update once, even when pressed again in flight', async (_label, modifier) => {
    const addComment = vi.fn(() => new Promise<Task>(() => {}));
    const user = userEvent.setup();
    render(<Board api={api({ addComment })} />);

    await user.click(await screen.findByText('Setup auth'));
    const composer = screen.getByRole('textbox', { name: 'Task update text' });
    await user.type(composer, 'Scope changed after review.');

    fireEvent.keyDown(composer, { key: 'Enter', ...modifier });
    fireEvent.keyDown(composer, { key: 'Enter', ...modifier });

    expect(addComment).toHaveBeenCalledTimes(1);
    expect(addComment).toHaveBeenCalledWith(
      'setup-auth',
      'Scope changed after review.',
    );
  });

  it('keeps plain Enter as a newline and ignores Ctrl+Enter on an empty task update', async () => {
    const addComment = vi.fn(async () => tasks[0] as Task);
    const user = userEvent.setup();
    render(<Board api={api({ addComment })} />);

    await user.click(await screen.findByText('Setup auth'));
    const composer = screen.getByRole('textbox', { name: 'Task update text' });

    fireEvent.keyDown(composer, { key: 'Enter', ctrlKey: true });
    await user.type(composer, '   ');
    fireEvent.keyDown(composer, { key: 'Enter', ctrlKey: true });
    await user.clear(composer);
    await user.type(composer, 'First line{Enter}second line');

    expect(composer).toHaveValue('First line\nsecond line');
    expect(addComment).not.toHaveBeenCalled();
  });

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Cmd', { metaKey: true }],
  ])('%s+Enter saves an edited task update once, even when pressed again in flight', async (_label, modifier) => {
    const editComment = vi.fn(() => new Promise<Task>(() => {}));
    const user = userEvent.setup();
    render(<Board api={api({ editComment })} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Edit task update 1' }),
    );
    const editor = screen.getByRole('textbox', { name: 'Task update 1 text' });
    await user.clear(editor);
    await user.type(editor, 'Corrected the PKCE decision.');

    fireEvent.keyDown(editor, { key: 'Enter', ...modifier });
    fireEvent.keyDown(editor, { key: 'Enter', ...modifier });

    expect(editComment).toHaveBeenCalledTimes(1);
    expect(editComment).toHaveBeenCalledWith(
      'setup-auth',
      0,
      'Corrected the PKCE decision.',
    );
  });

  it('keeps plain Enter as a newline and ignores Ctrl+Enter on an emptied task update edit', async () => {
    const editComment = vi.fn(async () => tasks[0] as Task);
    const user = userEvent.setup();
    render(<Board api={api({ editComment })} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Edit task update 1' }),
    );
    const editor = screen.getByRole('textbox', { name: 'Task update 1 text' });
    await user.clear(editor);

    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true });
    await user.type(editor, 'First line{Enter}second line');

    expect(editor).toHaveValue('First line\nsecond line');
    expect(editComment).not.toHaveBeenCalled();
  });

  it('confirms and optimistically deletes a task update', async () => {
    let resolveDeleteComment: ((task: Task) => void) | undefined;
    const deleteComment = vi.fn(
      () =>
        new Promise<Task>(resolve => {
          resolveDeleteComment = resolve;
        }),
    );
    const user = userEvent.setup();
    render(<Board api={api({ deleteComment })} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Delete task update 1' }),
    );
    expect(deleteComment).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: 'Confirm delete task update 1' }),
    );
    expect(deleteComment).toHaveBeenCalledWith('setup-auth', 0);
    expect(
      screen.queryByText('Switched to PKCE after the security review.'),
    ).not.toBeInTheDocument();

    resolveDeleteComment?.({ ...tasks[0]!, comments: [] });
    await waitFor(() => {
      expect(screen.getByText('No task updates yet.')).toBeInTheDocument();
    });
  });

  it('keeps detail metadata sticky and internally scrollable on large screens', async () => {
    const user = userEvent.setup();
    const { container } = render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));

    expect(container.querySelector('.sb-board-root')).toBeInTheDocument();
    // With no host variables set, the fallbacks reproduce the full-window
    // layout: 100vh for the viewport and 0px for the sticky offset.
    expect(container.querySelector('main')).toHaveClass(
      'min-h-[calc(var(--sb-viewport-h,100vh)-var(--sb-header-h))]',
    );
    expect(container.querySelector('header')).toHaveClass(
      'sticky',
      'top-[var(--sb-sticky-top,0px)]',
    );
    expect(container.querySelector('aside')).toHaveClass(
      'lg:sticky',
      'lg:top-[calc(var(--sb-sticky-top,0px)+var(--sb-header-h)+1.25rem)]',
      'lg:max-h-[calc(var(--sb-viewport-h,100vh)-var(--sb-header-h)-2.5rem)]',
      'lg:self-start',
      'lg:overflow-y-auto',
    );
  });

  it('measures the header into the shared layout variable', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      height: 72,
    } as DOMRect);
    const { container } = render(<Board api={api()} />);

    expect(
      (
        container.querySelector('.sb-board-root') as HTMLElement
      ).style.getPropertyValue('--sb-header-h'),
    ).toBe('72px');
  });

  it('autosizes description edits without losing scroll or resizing on unrelated renders', async () => {
    vi.stubGlobal('CSS', { supports: vi.fn(() => false) });
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(640);
    vi.spyOn(window, 'scrollX', 'get').mockReturnValue(0);
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(320);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const user = userEvent.setup();
    const boardApi = api();
    const { rerender } = render(<Board api={boardApi} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Edit' }));

    const editor = screen.getByRole('textbox', { name: 'Task description' });
    expect(editor).toHaveStyle({ height: '640px' });
    expect(editor).toHaveClass('field-sizing-content');
    expect(scrollTo).toHaveBeenCalledWith(0, 320);

    editor.style.height = '777px';
    rerender(<Board api={boardApi} />);
    expect(editor).toHaveStyle({ height: '777px' });

    scrollTo.mockClear();
    await user.type(editor, 'x');
    expect(editor).toHaveStyle({ height: '640px' });
    expect(scrollTo).toHaveBeenCalledWith(0, 320);
  });

  it('closes detail mode from the detail back action', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    expect(screen.getByText('Description')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to board' }));
    expect(screen.queryByText('Description')).not.toBeInTheDocument();
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
  });

  it('closes detail mode with Escape', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    expect(screen.getByText('Description')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByText('Description')).not.toBeInTheDocument();
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
  });

  it('navigates between adjacent tasks in the current column', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));

    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Previous task in column' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Next task in column' }),
    ).toBeEnabled();

    await user.click(
      screen.getByRole('button', { name: 'Next task in column' }),
    );

    expect(screen.getByDisplayValue('Write tests')).toBeInTheDocument();
    expect(screen.getByText('2/2')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Previous task in column' }),
    ).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'Next task in column' }),
    ).toBeDisabled();
  });

  it('navigates adjacent tasks with J and K shortcuts', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.keyboard('j');

    expect(screen.getByDisplayValue('Write tests')).toBeInTheDocument();

    await user.keyboard('k');

    expect(screen.getByDisplayValue('Setup auth')).toBeInTheDocument();
  });

  it('navigates the done column in the board’s own updated-desc order', async () => {
    // Regression: DetailView used to call the ordering helper without
    // `done_column`, so the done column fell back to layout + created desc while
    // the board showed updated desc. Pressing j walked a different order than
    // the column you were looking at. `done_column` is now a required argument.
    const doneTasks: Task[] = [
      {
        slug: 'older-touch',
        frontmatter: {
          title: 'Older touch',
          status: 'done',
          created: '2026-01-01T00:00:00.000Z',
          updated: '2026-05-01T00:00:00.000Z',
        },
        body: '',
        comments: [],
      },
      {
        slug: 'newer-touch',
        frontmatter: {
          title: 'Newer touch',
          status: 'done',
          created: '2026-02-01T00:00:00.000Z',
          updated: '2026-06-01T00:00:00.000Z',
        },
        body: '',
        comments: [],
      },
    ];
    const user = userEvent.setup();
    render(
      <Board
        api={api({
          // Layout deliberately disagrees with updated desc, and `created` desc
          // would put newer-touch first too — only the done-column time sort
          // yields newer-touch → older-touch.
          getConfig: vi.fn(async () => ({
            ...config,
            layout: { done: ['older-touch', 'newer-touch'] },
          })),
          listTasks: vi.fn(async () => ({
            tasks: doneTasks,
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    await user.click(await screen.findByText('Newer touch'));
    expect(screen.getByText('1/2')).toBeInTheDocument();

    await user.keyboard('j');
    expect(screen.getByDisplayValue('Older touch')).toBeInTheDocument();
    expect(screen.getByText('2/2')).toBeInTheDocument();
  });

  it('copies the task slug from detail mode', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Copy task slug setup-auth' }),
    );

    expect(writeText).toHaveBeenCalledWith('setup-auth');
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('copies the default task handoff when config has no handoff block', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Copy handoff' }));

    expect(writeText).toHaveBeenCalledWith(
      'Take task setup-auth ("Setup auth"). Read .shipbench/AGENTS.md first, then .shipbench/tasks/setup-auth.md.',
    );
    expect(await screen.findByText('Handoff copied')).toBeInTheDocument();
    // One handoff control at a time: the board-level one hides in detail.
    expect(
      screen.queryByRole('button', { name: 'Next handoff' }),
    ).not.toBeInTheDocument();
  });

  it("copies the project's next handoff with the board's search and flag filter", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(
      <Board
        api={api({
          getConfig: vi.fn(async () => ({
            ...config,
            handoff: { task: '{{slug}}', next: ['Run:', '{{query}}'] },
          })),
          listTasks: vi.fn(async () => ({
            tasks: [
              {
                ...tasks[0]!,
                frontmatter: { ...tasks[0]!.frontmatter, flag: 'Decide' },
              },
              ...tasks.slice(1),
            ],
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: 'Next handoff' }),
    );
    expect(writeText).toHaveBeenLastCalledWith(
      'Run:\nshipbench task list --available --json',
    );

    await user.type(screen.getByLabelText('Search tasks'), 'auth');
    await waitFor(() => {
      expect(screen.queryByText('Write tests')).not.toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /^Flagged\s*1$/ }));
    await user.click(screen.getByRole('button', { name: 'Next handoff' }));
    expect(writeText).toHaveBeenLastCalledWith(
      'Run:\nshipbench task search auth --available --flagged --json',
    );
  });

  it('says when the clipboard cannot take the handoff', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn(async () => {
          throw new Error('denied');
        }),
      },
    });
    render(<Board api={api()} />);

    await user.click(
      await screen.findByRole('button', { name: 'Next handoff' }),
    );

    expect(
      await screen.findByText('Could not copy the handoff to the clipboard'),
    ).toBeInTheDocument();
  });

  it('renders the project name as the breadcrumb root', async () => {
    render(<Board api={api()} />);
    expect(await screen.findByText('Test Project')).toBeInTheDocument();
  });

  it('renders a viewing-only experience when readOnly is true', async () => {
    const user = userEvent.setup();
    const listArchivedTasks = vi.fn(async () => ({
      tasks: [],
      warnings: [],
      unreadable: [],
    }));
    const readOnlyTasks: Task[] = [
      {
        ...tasks[0]!,
        frontmatter: {
          ...tasks[0]!.frontmatter,
          depends_on: ['write-tests'],
        },
      },
      tasks[1]!,
      tasks[2]!,
    ];
    const { container } = render(
      <Board
        api={api({
          readOnly: true,
          listArchivedTasks,
          listTasks: vi.fn(async () => ({
            tasks: readOnlyTasks,
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    expect(await screen.findByText('Setup auth')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'New task' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: 'Add task to To Do from column bottom',
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Read only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull();
    expect(listArchivedTasks).not.toHaveBeenCalled();
    expect(container.querySelector('[aria-roledescription]')).toBeNull();

    await user.click(screen.getByText('Setup auth'));

    expect(screen.getByRole('heading', { name: 'Setup auth' })).toBeVisible();
    expect(screen.getByText('Use OAuth.')).toBeInTheDocument();
    expect(screen.getByText('To Do')).toBeInTheDocument();
    expect(screen.getByText('high')).toBeInTheDocument();
    expect(screen.getByText('Trinity')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Task tags' })).toHaveTextContent(
      'auth',
    );
    expect(
      screen.getByRole('list', { name: 'Selected dependencies' }),
    ).toHaveTextContent('write-testsStill gating');
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Archive task' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete task' })).toBeNull();
    expect(screen.queryByLabelText('Task update text')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Add task update' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Edit task update 1' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Delete task update 1' }),
    ).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Status' })).toBeNull();
    expect(screen.queryByLabelText('Assignee')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Tags' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Depends on' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Remove tag auth' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: 'Remove dependency write-tests',
      }),
    ).toBeNull();
  });

  it('keeps edit affordances when readOnly is false', async () => {
    const user = userEvent.setup();
    const { container } = render(<Board api={api({ readOnly: false })} />);

    expect(
      await screen.findByRole('button', { name: 'New task' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Read only')).not.toBeInTheDocument();
    expect(container.querySelector('[aria-roledescription]')).not.toBeNull();

    const toolbarButtons = screen
      .getByRole('button', { name: 'Archive' })
      .parentElement?.querySelectorAll(
        ':scope > button, :scope > div > button',
      );
    expect(
      Array.from(toolbarButtons ?? []).map(button => {
        const label =
          button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '';
        return label.startsWith('Sync') ? 'Sync' : label;
      }),
    ).toEqual([
      'Next handoff',
      'Next handoff template',
      'Archive',
      'Settings',
      'Sync',
      'New task',
    ]);

    await user.click(screen.getByText('Setup auth'));

    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Archive task' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete task' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Edit task update 1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete task update 1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Status' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Assignee')).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Tags' }),
    ).toHaveAccessibleDescription('Enter, comma, or Tab adds a tag.');
    expect(
      screen.getByRole('combobox', { name: 'Depends on' }),
    ).toHaveAccessibleDescription(
      'Search tasks, then use arrow keys and Enter to select.',
    );
  });

  it('archives from detail and restores the task through the Undo toast', async () => {
    const user = userEvent.setup();
    const archiveTask = vi.fn(async () => undefined);
    const unarchiveTask = vi.fn(async () => tasks[0] as Task);
    render(<Board api={api({ archiveTask, unarchiveTask })} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Archive task' }));

    await waitFor(() => {
      expect(archiveTask).toHaveBeenCalledWith('setup-auth', undefined);
      expect(screen.queryByText('Description')).not.toBeInTheDocument();
      expect(
        screen.queryAllByRole('button', { name: /Setup auth/ }),
      ).toHaveLength(0);
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));

    await waitFor(() => {
      expect(unarchiveTask).toHaveBeenCalledWith('setup-auth');
      expect(
        screen.getAllByRole('button', { name: /Setup auth/ }).length,
      ).toBeGreaterThan(0);
    });
  });

  it('confirms a non-done archive with live dependents and cancel is inert', async () => {
    const user = userEvent.setup();
    const archiveTask = vi.fn(async () => undefined);
    const dependentTasks: Task[] = [
      tasks[0]!,
      {
        ...tasks[2]!,
        frontmatter: {
          ...tasks[2]!.frontmatter,
          depends_on: ['setup-auth'],
        },
      },
      {
        ...tasks[1]!,
        slug: 'deploy-app',
        frontmatter: {
          ...tasks[1]!.frontmatter,
          title: 'Deploy app',
          status: 'todo',
          depends_on: ['setup-auth'],
        },
      },
    ];
    render(
      <Board
        api={api({
          archiveTask,
          listTasks: vi.fn(async () => ({
            tasks: dependentTasks,
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Archive task' }));

    const dialog = screen.getByRole('dialog', { name: 'Archive task?' });
    expect(dialog).toHaveTextContent('Write tests');
    expect(dialog).toHaveTextContent('write-tests');
    expect(dialog).toHaveTextContent('Deploy app');
    expect(dialog).toHaveTextContent('deploy-app');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(archiveTask).not.toHaveBeenCalled();
    expect(screen.getByText('Description')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Archive task' }));
    await user.click(screen.getByRole('button', { name: 'Archive anyway' }));

    await waitFor(() => {
      expect(archiveTask).toHaveBeenCalledWith('setup-auth', { force: true });
    });
  });

  it('archives a done task with dependents without confirmation', async () => {
    const user = userEvent.setup();
    const archiveTask = vi.fn(async () => undefined);
    const doneTask: Task = {
      ...tasks[0]!,
      slug: 'finished-task',
      frontmatter: {
        ...tasks[0]!.frontmatter,
        title: 'Finished task',
        status: 'done',
      },
    };
    const dependent: Task = {
      ...tasks[2]!,
      frontmatter: {
        ...tasks[2]!.frontmatter,
        depends_on: ['finished-task'],
      },
    };
    render(
      <Board
        api={api({
          archiveTask,
          listTasks: vi.fn(async () => ({
            tasks: [doneTask, dependent],
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    await user.click(await screen.findByText('Finished task'));
    await user.click(screen.getByRole('button', { name: 'Archive task' }));

    await waitFor(() => {
      expect(archiveTask).toHaveBeenCalledWith('finished-task', undefined);
    });
    expect(
      screen.queryByRole('dialog', { name: 'Archive task?' }),
    ).not.toBeInTheDocument();
  });

  it('displays dependency readiness and dangling warnings in detail view', async () => {
    const dependencyTasks: Task[] = [
      {
        ...tasks[0]!,
        frontmatter: {
          ...tasks[0]!.frontmatter,
          depends_on: ['finished-task', 'write-tests', 'missing-task'],
        },
      },
      tasks[2]!,
      {
        slug: 'finished-task',
        frontmatter: {
          title: 'Finished task',
          status: 'done',
          created: '2026-05-01T00:00:00.000Z',
          updated: '2026-05-02T00:00:00.000Z',
        },
        body: '',
        comments: [],
      },
    ];
    render(
      <Board
        api={api({
          listTasks: vi.fn(async () => ({
            tasks: dependencyTasks,
            warnings: [
              {
                slug: 'setup-auth',
                field: 'depends_on',
                message:
                  'Dangling dependency "missing-task" — no task file matches that slug.',
              },
            ],
            unreadable: [],
          })),
        })}
      />,
    );

    expect(
      await screen.findByLabelText('2 unfinished dependencies'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByText('Setup auth'));

    const statuses = screen.getByRole('list', {
      name: 'Selected dependencies',
    });
    expect(statuses).toHaveTextContent('finished-taskReady');
    expect(statuses).toHaveTextContent('write-testsStill gating');
    expect(statuses).toHaveTextContent('missing-taskMissing');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Dangling dependency "missing-task"',
    );
  });

  it('adds and removes tags with chip-input keyboard controls', async () => {
    const user = userEvent.setup();
    const taggedTask: Task = {
      ...tasks[2]!,
      frontmatter: {
        ...tasks[2]!.frontmatter,
        tags: ['backend'],
      },
    };
    const updateTask = vi.fn(async (_slug, fields) => ({
      task: {
        ...tasks[0]!,
        frontmatter: { ...tasks[0]!.frontmatter, ...fields },
      },
    }));
    render(
      <Board
        api={api({
          listTasks: vi.fn(async () => ({
            tasks: [tasks[0]!, taggedTask],
            warnings: [],
            unreadable: [],
          })),
          updateTask,
        })}
      />,
    );

    await user.click(await screen.findByText('Setup auth'));
    const input = screen.getByRole('combobox', { name: 'Tags' });

    await user.click(input);
    expect(screen.getByRole('option', { name: 'backend' })).toBeInTheDocument();
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() =>
      expect(updateTask).toHaveBeenLastCalledWith(
        'setup-auth',
        { tags: ['auth', 'backend'] },
        undefined,
      ),
    );

    await user.type(input, 'frontend{Enter}');
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Remove tag frontend' }),
      ).toBeInTheDocument(),
    );

    await user.type(input, 'docs,');
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Remove tag docs' }),
      ).toBeInTheDocument(),
    );

    await user.click(input);
    await user.keyboard('{Backspace}');
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Remove tag docs' }),
      ).toBeNull(),
    );

    await user.type(input, 'ux');
    await user.tab();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Remove tag ux' }),
      ).toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole('button', { name: 'Remove tag backend' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Remove tag backend' }),
      ).toBeNull(),
    );

    for (const tag of ['auth', 'frontend', 'ux']) {
      await user.click(
        screen.getByRole('button', { name: `Remove tag ${tag}` }),
      );
    }
    await waitFor(() => {
      expect(updateTask).toHaveBeenLastCalledWith(
        'setup-auth',
        { tags: [] },
        undefined,
      );
    });
  });

  it('searches, selects, and removes dependency tasks', async () => {
    const user = userEvent.setup();
    const dependentTask: Task = {
      ...tasks[0]!,
      frontmatter: {
        ...tasks[0]!.frontmatter,
        depends_on: ['write-tests'],
      },
    };
    const finishedTask: Task = {
      slug: 'finished-task',
      frontmatter: {
        title: 'Finished task',
        status: 'done',
        created: '2026-05-01T00:00:00.000Z',
        updated: '2026-05-02T00:00:00.000Z',
      },
      body: '',
      comments: [],
    };
    const updateTask = vi.fn(async (_slug, fields) => ({
      task: {
        ...dependentTask,
        frontmatter: { ...dependentTask.frontmatter, ...fields },
      },
    }));
    render(
      <Board
        api={api({
          listTasks: vi.fn(async () => ({
            tasks: [dependentTask, tasks[2]!, finishedTask],
            warnings: [],
            unreadable: [],
          })),
          updateTask,
        })}
      />,
    );

    await user.click(await screen.findByText('Setup auth'));
    const input = screen.getByRole('combobox', { name: 'Depends on' });
    await user.click(input);
    expect(
      screen.queryByRole('listbox', { name: 'Task suggestions' }),
    ).toBeNull();

    await user.type(input, 'finished');

    const option = screen.getByRole('option');
    expect(option).toHaveTextContent('finished-task');
    expect(option).toHaveTextContent('Finished task');
    expect(option).toHaveTextContent('Ready');
    expect(screen.queryByRole('option', { name: /setup-auth/ })).toBeNull();

    await user.keyboard('{ArrowDown}{Enter}');

    await waitFor(() => {
      expect(updateTask).toHaveBeenCalledWith(
        'setup-auth',
        {
          depends_on: ['write-tests', 'finished-task'],
        },
        undefined,
      );
    });

    expect(
      screen.getByRole('list', { name: 'Selected dependencies' }),
    ).toHaveTextContent('finished-taskReady');

    await user.click(
      screen.getByRole('button', { name: 'Remove dependency write-tests' }),
    );
    await waitFor(() => {
      expect(updateTask).toHaveBeenLastCalledWith(
        'setup-auth',
        { depends_on: ['finished-task'] },
        undefined,
      );
    });

    await user.click(
      screen.getByRole('button', { name: 'Remove dependency finished-task' }),
    );
    await waitFor(() => {
      expect(updateTask).toHaveBeenLastCalledWith(
        'setup-auth',
        {
          depends_on: [],
        },
        undefined,
      );
    });
  });

  it('shows related tasks in both directions with their column or archive state', async () => {
    const relatedTask: Task = {
      ...tasks[0]!,
      frontmatter: {
        ...tasks[0]!.frontmatter,
        related: ['spike', 'gone-task'],
      },
    };
    const pointsBack: Task = {
      ...tasks[2]!,
      frontmatter: { ...tasks[2]!.frontmatter, related: ['setup-auth'] },
    };
    render(
      <Board
        api={api({
          listTasks: vi.fn(async () => ({
            tasks: [relatedTask, pointsBack],
            warnings: [
              {
                slug: 'setup-auth',
                field: 'related',
                message:
                  'Dangling related task "gone-task" — no live or archived task file matches that slug.',
              },
            ],
            unreadable: [],
            archivedSlugs: ['spike'],
          })),
        })}
      />,
    );

    await userEvent.click(await screen.findByText('Setup auth'));

    const related = screen.getByRole('list', { name: 'Related tasks' });
    const items = within(related).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('spikeArchived');
    expect(items[1]).toHaveTextContent('gone-taskUnresolved');
    expect(items[2]).toHaveTextContent(
      'Write testswrite-tests · To Do · recorded on write-tests',
    );
    expect(
      screen.getByRole('button', { name: 'Remove related task spike' }),
    ).toBeInTheDocument();
    // The incoming link lives in write-tests' file, which saving this task
    // never writes.
    expect(
      screen.queryByRole('button', { name: 'Remove related task write-tests' }),
    ).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Dangling related task "gone-task"',
    );
  });

  it('keeps unresolved related targets when another one is removed', async () => {
    const user = userEvent.setup();
    const relatedTask: Task = {
      ...tasks[0]!,
      frontmatter: {
        ...tasks[0]!.frontmatter,
        related: ['spike', 'write-tests', 'gone-task'],
      },
    };
    const updateTask = vi.fn(async (_slug, fields) => ({
      task: {
        ...relatedTask,
        frontmatter: { ...relatedTask.frontmatter, ...fields },
      },
    }));
    render(
      <Board
        api={api({
          listTasks: vi.fn(async () => ({
            tasks: [relatedTask, tasks[2]!],
            warnings: [],
            unreadable: [],
            archivedSlugs: ['spike'],
          })),
          updateTask,
        })}
      />,
    );

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Remove related task write-tests' }),
    );

    await waitFor(() => {
      expect(updateTask).toHaveBeenLastCalledWith(
        'setup-auth',
        { related: ['spike', 'gone-task'] },
        undefined,
      );
    });
  });

  it('adds a related task from search and opens a live one', async () => {
    const user = userEvent.setup();
    const updateTask = vi.fn(async (_slug, fields) => ({
      task: {
        ...tasks[0]!,
        frontmatter: { ...tasks[0]!.frontmatter, ...fields },
      },
    }));
    render(<Board api={api({ updateTask })} />);

    await user.click(await screen.findByText('Setup auth'));
    const input = screen.getByRole('combobox', { name: 'Related' });
    await user.type(input, 'write');
    expect(screen.getByRole('option')).toHaveTextContent('To Do');
    await user.keyboard('{ArrowDown}{Enter}');

    await waitFor(() => {
      expect(updateTask).toHaveBeenCalledWith(
        'setup-auth',
        { related: ['write-tests'] },
        undefined,
      );
    });

    await user.click(
      within(screen.getByRole('list', { name: 'Related tasks' })).getByRole(
        'button',
        { name: 'Write tests' },
      ),
    );
    expect(await screen.findByDisplayValue('Write tests')).toBeInTheDocument();
  });

  it('treats omitted readOnly as writable', async () => {
    render(<Board api={api()} />);

    expect(
      await screen.findByRole('button', { name: 'New task' }),
    ).toBeInTheDocument();
  });

  it('caps the done column and reveals hidden tasks via Show more', async () => {
    const user = userEvent.setup();
    // 25 done tasks. Updated timestamps are staggered so we get a stable
    // "newest first" order in the visible slice.
    const doneTasks: Task[] = Array.from({ length: 25 }, (_, i) => ({
      slug: `done-${i}`,
      frontmatter: {
        title: `Done task ${i}`,
        status: 'done',
        created: '2026-01-01T00:00:00.000Z',
        // Higher index → newer.
        updated: new Date(2026, 0, 1 + i).toISOString(),
      },
      body: '',
      comments: [],
    }));
    render(
      <Board
        api={api({
          getConfig: vi.fn(async () => ({
            ...config,
            done_display: { max: 20 },
          })),
          listTasks: vi.fn(async () => ({
            tasks: doneTasks,
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    // Default view: 20 most recent (24 down through 5). Task 4 and below are hidden.
    expect(await screen.findByText('Done task 24')).toBeInTheDocument();
    expect(screen.getByText('Done task 5')).toBeInTheDocument();
    expect(screen.queryByText('Done task 4')).not.toBeInTheDocument();
    expect(screen.queryByText('Done task 0')).not.toBeInTheDocument();

    const showMore = screen.getByRole('button', { name: 'Show 5 more' });
    await user.click(showMore);

    expect(screen.getByText('Done task 0')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Show recent' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show recent' }));
    expect(screen.queryByText('Done task 0')).not.toBeInTheDocument();
  });

  it('shows all done tasks when done_display.max is 0', async () => {
    const doneTasks: Task[] = Array.from({ length: 3 }, (_, i) => ({
      slug: `done-${i}`,
      frontmatter: {
        title: `Done task ${i}`,
        status: 'done',
        created: '2026-01-01T00:00:00.000Z',
        updated: new Date(2026, 0, 1 + i).toISOString(),
      },
      body: '',
      comments: [],
    }));
    render(
      <Board
        api={api({
          getConfig: vi.fn(async () => ({
            ...config,
            done_display: { max: 0 },
          })),
          listTasks: vi.fn(async () => ({
            tasks: doneTasks,
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    expect(await screen.findByText('Done task 0')).toBeInTheDocument();
    expect(screen.getByText('Done task 1')).toBeInTheDocument();
    expect(screen.getByText('Done task 2')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Show \d+ more/ }),
    ).not.toBeInTheDocument();
  });

  it('bypasses the done column cap when searching', async () => {
    const user = userEvent.setup();
    const doneTasks: Task[] = Array.from({ length: 25 }, (_, i) => ({
      slug: `done-${i}`,
      frontmatter: {
        title: `Task ${i} findme-${i}`,
        status: 'done',
        created: '2026-01-01T00:00:00.000Z',
        updated: new Date(2026, 0, 1 + i).toISOString(),
      },
      body: '',
      comments: [],
    }));
    render(
      <Board
        api={api({
          getConfig: vi.fn(async () => ({
            ...config,
            done_display: { max: 20 },
          })),
          listTasks: vi.fn(async () => ({
            tasks: doneTasks,
            warnings: [],
            unreadable: [],
          })),
        })}
      />,
    );

    await screen.findByText(/findme-24/);
    // Without search, task 0 is past the cap.
    expect(screen.queryByText(/findme-0\b/)).not.toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Search tasks'), 'findme-0');

    await waitFor(() => {
      expect(screen.getByText(/findme-0\b/)).toBeInTheDocument();
    });
    // Cap toggle should not render when search is active.
    expect(
      screen.queryByRole('button', { name: /Show \d+ more/ }),
    ).not.toBeInTheDocument();
  });

  it('uses the configured default column when creating from the dialog', async () => {
    const user = userEvent.setup();
    const createTask = vi.fn(async () => tasks[0] as Task);
    render(
      <Board
        api={api({
          createTask,
          getConfig: vi.fn(async () => ({
            ...config,
            columns: [
              { id: 'blocked', label: 'Blocked' },
              { id: 'todo', label: 'To Do' },
              { id: 'done', label: 'Done' },
            ],
            default_column: 'todo',
          })),
        })}
      />,
    );

    await user.click(await screen.findByRole('button', { name: 'New task' }));
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent(
      'To Do',
    );

    await user.type(screen.getByLabelText('Title'), 'Dialog default');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => {
      expect(createTask).toHaveBeenCalledWith('Dialog default', {
        status: 'todo',
        priority: undefined,
      });
    });
  });

  it('keeps the dialog open for back-to-back creation when Add another is checked', async () => {
    const user = userEvent.setup();
    const createTask = vi.fn(async () => tasks[0] as Task);
    render(<Board api={api({ createTask })} />);

    await user.click(await screen.findByRole('button', { name: 'New task' }));
    await user.click(screen.getByLabelText('Add another'));
    await user.type(screen.getByLabelText('Title'), 'First task');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => {
      expect(createTask).toHaveBeenCalledWith('First task', {
        status: 'todo',
        priority: undefined,
      });
    });
    expect(screen.getByLabelText('Title')).toHaveValue('');
    expect(screen.getByLabelText('Add another')).toBeChecked();

    await user.type(screen.getByLabelText('Title'), 'Second task');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => {
      expect(createTask).toHaveBeenLastCalledWith('Second task', {
        status: 'todo',
        priority: undefined,
      });
    });
    expect(createTask).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Cmd', { metaKey: true }],
  ])('%s+Enter submits from a non-title field through the Add another path', async (_label, modifier) => {
    const user = userEvent.setup();
    const createTask = vi.fn(async () => tasks[0] as Task);
    render(<Board api={api({ createTask })} />);

    await user.click(await screen.findByRole('button', { name: 'New task' }));
    await user.type(screen.getByLabelText('Title'), 'Shortcut task');
    await user.click(screen.getByLabelText('Add another'));

    fireEvent.keyDown(screen.getByLabelText('Add another'), {
      key: 'Enter',
      ...modifier,
    });

    await waitFor(() => {
      expect(createTask).toHaveBeenCalledWith('Shortcut task', {
        status: 'todo',
        priority: undefined,
      });
    });
    await waitFor(() => {
      expect(screen.getByLabelText('Title')).toHaveFocus();
    });
    expect(screen.getByLabelText('Title')).toHaveValue('');
    expect(screen.getByLabelText('Add another')).toBeChecked();
    expect(screen.getByRole('dialog', { name: 'New task' })).toBeVisible();
  });

  it('keeps the dialog open without creating when Ctrl+Enter has a blank title', async () => {
    const user = userEvent.setup();
    const createTask = vi.fn(async () => tasks[0] as Task);
    render(<Board api={api({ createTask })} />);

    await user.click(await screen.findByRole('button', { name: 'New task' }));
    const addAnother = screen.getByLabelText('Add another');
    addAnother.focus();
    fireEvent.keyDown(addAnother, { key: 'Enter', ctrlKey: true });

    expect(createTask).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'New task' })).toBeVisible();
  });

  it('uses the clicked column as the initial status from a column header button', async () => {
    const user = userEvent.setup();
    const createTask = vi.fn(async () => tasks[0] as Task);
    render(
      <Board
        api={api({
          createTask,
          getConfig: vi.fn(async () => ({
            ...config,
            columns: [
              { id: 'blocked', label: 'Blocked' },
              { id: 'todo', label: 'To Do' },
              { id: 'done', label: 'Done' },
            ],
            default_column: 'todo',
            layout: { todo: ['setup-auth', 'write-tests'] },
          })),
        })}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: 'Add task to Blocked' }),
    );
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent(
      'Blocked',
    );

    await user.type(screen.getByLabelText('Title'), 'Column task');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => {
      expect(createTask).toHaveBeenCalledWith('Column task', {
        status: 'blocked',
        priority: undefined,
      });
    });
  });

  it('creates in the selected column from its bottom add tile', async () => {
    const user = userEvent.setup();
    const createTask = vi.fn(async () => tasks[0] as Task);
    render(<Board api={api({ createTask })} />);

    await user.click(
      await screen.findByRole('button', {
        name: 'Add task to To Do from column bottom',
      }),
    );
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent(
      'To Do',
    );

    await user.type(screen.getByLabelText('Title'), 'Bottom tile task');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => {
      expect(createTask).toHaveBeenCalledWith('Bottom tile task', {
        status: 'todo',
        priority: undefined,
      });
    });
  });

  it('turns an empty writable column state into a create affordance', async () => {
    const user = userEvent.setup();
    const createTask = vi.fn(async () => tasks[0] as Task);
    render(
      <Board
        api={api({
          createTask,
          getConfig: vi.fn(async () => ({
            ...config,
            columns: [
              { id: 'blocked', label: 'Blocked' },
              { id: 'todo', label: 'To Do' },
              { id: 'done', label: 'Done' },
            ],
            default_column: 'todo',
            layout: { todo: ['setup-auth', 'write-tests'] },
          })),
        })}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: 'Add first task to Blocked' }),
    );
    expect(
      screen.queryByRole('button', {
        name: 'Add task to Blocked from column bottom',
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent(
      'Blocked',
    );

    await user.type(screen.getByLabelText('Title'), 'Empty column task');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    await waitFor(() => {
      expect(createTask).toHaveBeenCalledWith('Empty column task', {
        status: 'blocked',
        priority: undefined,
      });
    });
  });

  it('does not offer manual create actions in done or uncategorized columns', async () => {
    render(<Board api={api()} />);

    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(screen.getByText('Uncategorized')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add task to Done' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add first task to Done' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: 'Add task to Done from column bottom',
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add task to Uncategorized' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add first task to Uncategorized' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: 'Add task to Uncategorized from column bottom',
      }),
    ).not.toBeInTheDocument();
  });
});

describe('Board detail drafts when the task changes on disk', () => {
  const threeUpdates: Task = {
    ...tasks[0]!,
    comments: [
      { timestamp: '2026-06-01T12:00:00.000Z', text: 'First update.' },
      { timestamp: '2026-06-01T13:00:00.000Z', text: 'Second update.' },
      { timestamp: '2026-06-01T14:00:00.000Z', text: 'Third update.' },
    ],
  };

  /** A board whose task files can change "on disk" mid-test. */
  function liveBoard(initial: Task[], overrides: Partial<BoardAPI> = {}) {
    let current = initial;
    let notify: (() => void) | undefined;
    const boardApi = api({
      listTasks: vi.fn(async () => ({
        tasks: current,
        warnings: [],
        unreadable: [],
      })),
      onTasksChanged: callback => {
        notify = callback;
        return () => {
          notify = undefined;
        };
      },
      ...overrides,
    });

    return {
      api: boardApi,
      async changeOnDisk(slug: string, change: (task: Task) => Task) {
        current = current.map(task =>
          task.slug === slug ? change(task) : task,
        );
        await act(async () => {
          notify?.();
        });
      },
    };
  }

  const withBody = (body: string) => (task: Task) => ({ ...task, body });
  const withoutUpdate = (index: number) => (task: Task) => ({
    ...task,
    comments: task.comments.filter((_, i) => i !== index),
  });

  it('keeps an unsaved description draft and says the task changed', async () => {
    const user = userEvent.setup();
    const updateTask = vi.fn(async () => ({ task: tasks[0] as Task }));
    const board = liveBoard(tasks, { updateTask });
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = screen.getByRole('textbox', { name: 'Task description' });
    await user.clear(editor);
    await user.type(editor, 'My rewrite.');

    await board.changeOnDisk('setup-auth', withBody('An agent rewrite.'));

    expect(editor).toHaveValue('My rewrite.');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The description changed on disk since you started editing.',
    );

    await user.click(screen.getByRole('button', { name: 'Load new version' }));
    expect(editor).toHaveValue('An agent rewrite.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(updateTask).not.toHaveBeenCalled();
  });

  it('saves the kept draft once the user chooses to keep it', async () => {
    const user = userEvent.setup();
    const updateTask = vi.fn(async () => ({ task: tasks[0] as Task }));
    const board = liveBoard(tasks, { updateTask });
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = screen.getByRole('textbox', { name: 'Task description' });
    await user.clear(editor);
    await user.type(editor, 'My rewrite.');
    await board.changeOnDisk('setup-auth', withBody('An agent rewrite.'));

    await user.click(screen.getByRole('button', { name: 'Keep mine' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(editor).toHaveValue('My rewrite.');

    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(updateTask).toHaveBeenCalledWith('setup-auth', {}, 'My rewrite.');
  });

  it('shows the new description when the draft has no unsaved changes', async () => {
    const user = userEvent.setup();
    const board = liveBoard(tasks);
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await board.changeOnDisk('setup-auth', withBody('An agent rewrite.'));

    expect(
      screen.getByRole('textbox', { name: 'Task description' }),
    ).toHaveValue('An agent rewrite.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not carry a description draft to the next task', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Task description' }),
      ' More.',
    );
    await user.click(
      screen.getByRole('button', { name: 'Next task in column' }),
    );
    await user.click(screen.getByRole('button', { name: 'Discard' }));

    expect(screen.getByDisplayValue('Write tests')).toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Task description' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Cover the detail nav.')).toBeInTheDocument();
  });

  it('keeps editing the same update when an earlier one is deleted on disk', async () => {
    const user = userEvent.setup();
    const editComment = vi.fn(async () => threeUpdates);
    const board = liveBoard([threeUpdates], { editComment });
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Edit task update 2' }),
    );
    const editor = screen.getByRole('textbox', { name: 'Task update 2 text' });
    await user.clear(editor);
    await user.type(editor, 'Corrected second update.');

    await board.changeOnDisk('setup-auth', withoutUpdate(0));

    // The entry is #1 now, and the draft moved with it.
    expect(
      screen.getByRole('textbox', { name: 'Task update 1 text' }),
    ).toHaveValue('Corrected second update.');
    expect(screen.getByText('Third update.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save update' }));
    expect(editComment).toHaveBeenCalledWith(
      'setup-auth',
      0,
      'Corrected second update.',
    );
  });

  it('keeps the draft and refuses to save when the edited update is deleted on disk', async () => {
    const user = userEvent.setup();
    const editComment = vi.fn(async () => threeUpdates);
    const board = liveBoard([threeUpdates], { editComment });
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Edit task update 2' }),
    );
    const editor = screen.getByRole('textbox', { name: 'Task update 2 text' });
    await user.clear(editor);
    await user.type(editor, 'Corrected second update.');

    await board.changeOnDisk('setup-auth', withoutUpdate(1));

    expect(
      screen.getByRole('textbox', { name: 'Deleted task update text' }),
    ).toHaveValue('Corrected second update.');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The update you were editing was deleted on disk',
    );
    expect(
      screen.queryByRole('button', { name: 'Save update' }),
    ).not.toBeInTheDocument();
    // No surviving entry picked up the editor.
    expect(
      screen.queryByRole('textbox', { name: /^Task update \d text$/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Third update.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(
      screen.queryByRole('textbox', { name: 'Deleted task update text' }),
    ).not.toBeInTheDocument();
    expect(editComment).not.toHaveBeenCalled();
  });

  it('closes an untouched update editor when its entry is deleted on disk', async () => {
    const user = userEvent.setup();
    const board = liveBoard([threeUpdates]);
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Edit task update 2' }),
    );
    await board.changeOnDisk('setup-auth', withoutUpdate(1));

    expect(
      screen.queryByRole('textbox', { name: /^Task update \d text$/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Deleted task update text' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps an unsaved update edit when that entry changes on disk', async () => {
    const user = userEvent.setup();
    const board = liveBoard([threeUpdates]);
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Edit task update 2' }),
    );
    const editor = screen.getByRole('textbox', { name: 'Task update 2 text' });
    await user.type(editor, ' Mine.');

    await board.changeOnDisk('setup-auth', task => ({
      ...task,
      comments: task.comments.map((comment, i) =>
        i === 1 ? { ...comment, text: 'Agent correction.' } : comment,
      ),
    }));

    expect(editor).toHaveValue('Second update. Mine.');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This update changed on disk since you started editing.',
    );
    await user.click(screen.getByRole('button', { name: 'Load new version' }));
    expect(editor).toHaveValue('Agent correction.');
  });

  it('confirms deleting the entry the user picked after an earlier one is deleted on disk', async () => {
    const user = userEvent.setup();
    const deleteComment = vi.fn(async () => threeUpdates);
    const board = liveBoard([threeUpdates], { deleteComment });
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Delete task update 2' }),
    );
    await board.changeOnDisk('setup-auth', withoutUpdate(0));

    // Still offered on "Second update.", which is #1 now.
    await user.click(
      screen.getByRole('button', { name: 'Confirm delete task update 1' }),
    );
    expect(deleteComment).toHaveBeenCalledWith('setup-auth', 0);
  });

  it('keeps a title being typed when the title changes on disk', async () => {
    const user = userEvent.setup();
    const updateTask = vi.fn(async () => ({ task: tasks[0] as Task }));
    const board = liveBoard(tasks, { updateTask });
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    const title = screen.getByRole('textbox', { name: 'Task title' });
    await user.clear(title);
    await user.type(title, 'Set up OAuth');

    await board.changeOnDisk('setup-auth', task => ({
      ...task,
      frontmatter: { ...task.frontmatter, title: 'Setup GitHub auth' },
    }));

    expect(title).toHaveValue('Set up OAuth');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The title changed on disk to “Setup GitHub auth”',
    );

    await user.click(screen.getByRole('button', { name: 'Use new title' }));
    expect(title).toHaveValue('Setup GitHub auth');
    expect(title).toHaveFocus();
    expect(updateTask).not.toHaveBeenCalled();
  });

  it('does not save a title by tabbing to the changed-on-disk notice', async () => {
    const user = userEvent.setup();
    const updateTask = vi.fn(async () => ({ task: tasks[0] as Task }));
    const board = liveBoard(tasks, { updateTask });
    render(<Board api={board.api} />);

    await user.click(await screen.findByText('Setup auth'));
    const title = screen.getByRole('textbox', { name: 'Task title' });
    await user.type(title, ' flow');
    await board.changeOnDisk('setup-auth', task => ({
      ...task,
      frontmatter: { ...task.frontmatter, title: 'Setup GitHub auth' },
    }));

    await user.tab();
    expect(screen.getByRole('button', { name: 'Use new title' })).toHaveFocus();
    expect(updateTask).not.toHaveBeenCalled();

    // Either choice hands focus back to the title.
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(title).toHaveValue('Setup auth flow');
    expect(title).toHaveFocus();

    await user.tab();
    expect(updateTask).toHaveBeenCalledWith(
      'setup-auth',
      { title: 'Setup auth flow' },
      undefined,
    );
  });
});

describe('Board unreadable task files', () => {
  const broken = {
    slug: 'hand-edited',
    path: '.shipbench/tasks/hand-edited.md',
    content: [
      '---',
      'title: Hand edited',
      'depends_on: [a]',
      'depends_on: [b]',
      '---',
      '',
      'The body is not the problem.',
    ].join('\n'),
    reason: 'Duplicated mapping key at line 4.',
  };
  const withBroken = () =>
    vi.fn(async () => ({ tasks, warnings: [], unreadable: [broken] }));

  it.each([
    ['writable', false],
    ['read-only', true],
  ])('shows the file as a broken card on a %s board', async (_, readOnly) => {
    render(<Board api={api({ readOnly, listTasks: withBroken() })} />);

    const column = await screen.findByRole('region', {
      name: 'Unreadable task files',
    });
    expect(column).toHaveTextContent('Unreadable');
    expect(column).toHaveTextContent('.shipbench/tasks/hand-edited.md');
    expect(column).toHaveTextContent(
      'Frontmatter does not parse: Duplicated mapping key at line 4.',
    );
    // The frontmatter verbatim, not the body.
    const raw = column.querySelector('pre');
    expect(raw?.textContent).toBe(
      broken.content.split('\n').slice(0, 5).join('\n'),
    );
    expect(column).not.toHaveTextContent('The body is not the problem.');
    // The rest of the board still renders.
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
  });

  it('shows no Unreadable column when every file parses', async () => {
    render(<Board api={api()} />);

    await screen.findByText('Setup auth');
    expect(
      screen.queryByRole('region', { name: 'Unreadable task files' }),
    ).not.toBeInTheDocument();
  });

  it('shows unreadable archived files in the archive view', async () => {
    const user = userEvent.setup();
    const archived = {
      ...broken,
      path: '.shipbench/tasks/archive/hand-edited.md',
    };
    render(
      <Board
        api={api({
          listArchivedTasks: vi.fn(async () => ({
            tasks: [],
            warnings: [],
            unreadable: [archived],
          })),
        })}
      />,
    );

    await screen.findByText('Setup auth');
    await user.click(screen.getByRole('button', { name: 'Archive' }));

    const list = await screen.findByRole('list', {
      name: 'Unreadable archived task files',
    });
    expect(list).toHaveTextContent('.shipbench/tasks/archive/hand-edited.md');
  });
});

describe('Board window shortcuts', () => {
  function renderTwoBoards() {
    // The hidden board mounts first, so its window listener runs first.
    render(
      <>
        <div data-testid="hidden-host" hidden>
          <Board api={api()} />
        </div>
        <div data-testid="visible-host">
          <Board api={api()} />
        </div>
      </>,
    );

    return {
      hidden: within(screen.getByTestId('hidden-host')),
      visible: within(screen.getByTestId('visible-host')),
    };
  }

  it('leaves a hidden board alone when Escape closes the visible one', async () => {
    const user = userEvent.setup();
    const { hidden, visible } = renderTwoBoards();

    fireEvent.click(await hidden.findByText('Setup auth'));
    await user.click(await visible.findByText('Setup auth'));

    await user.keyboard('{Escape}');

    expect(visible.queryByText('Description')).not.toBeInTheDocument();
    expect(hidden.getByText('Description')).toBeInTheDocument();
  });

  it('keeps j/k working on the visible board when a hidden board mounted first', async () => {
    const user = userEvent.setup();
    const { hidden, visible } = renderTwoBoards();

    fireEvent.click(await hidden.findByText('Setup auth'));
    await user.click(await visible.findByText('Setup auth'));

    await user.keyboard('j');

    expect(visible.getByDisplayValue('Write tests')).toBeInTheDocument();
    expect(hidden.getByDisplayValue('Setup auth')).toBeInTheDocument();
  });

  it('never calls preventDefault from a hidden board', async () => {
    const { hidden, visible } = renderTwoBoards();

    fireEvent.click(await hidden.findByText('Setup auth'));
    await visible.findByText('Setup auth');

    // fireEvent returns false when a listener called preventDefault.
    expect(fireEvent.keyDown(document.body, { key: 'ArrowDown' })).toBe(true);
    expect(hidden.getByDisplayValue('Setup auth')).toBeInTheDocument();
  });

  it('checks visibility when the key is pressed, not when the board mounts', async () => {
    const user = userEvent.setup();
    render(
      <>
        <div data-testid="first-host">
          <Board api={api()} />
        </div>
        <div data-testid="second-host">
          <Board api={api()} />
        </div>
      </>,
    );
    const firstHost = screen.getByTestId('first-host');
    const first = within(firstHost);
    const second = within(screen.getByTestId('second-host'));

    await user.click(await first.findByText('Setup auth'));
    await user.click(await second.findByText('Setup auth'));
    firstHost.style.display = 'none';

    await user.keyboard('{Escape}');

    expect(first.getByText('Description')).toBeInTheDocument();
    expect(second.queryByText('Description')).not.toBeInTheDocument();
  });

  it('keeps a description draft when Escape is pressed in the editor', async () => {
    const user = userEvent.setup();
    const updateTask = vi.fn(async () => ({ task: tasks[0] as Task }));
    render(<Board api={api({ updateTask })} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = screen.getByRole('textbox', { name: 'Task description' });
    await user.type(editor, ' Draft.');
    await user.keyboard('{Escape}');

    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(editor).toHaveValue('## Notes\n\nUse OAuth. Draft.');
    expect(updateTask).not.toHaveBeenCalled();
  });

  it('keeps a half-written update when Escape is pressed in the composer', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    const composer = screen.getByRole('textbox', { name: 'Task update text' });
    await user.type(composer, 'Half an update');
    await user.keyboard('{Escape}');

    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(composer).toHaveValue('Half an update');
  });

  it('keeps an update edit when Escape is pressed in its editor', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await user.click(await screen.findByText('Setup auth'));
    await user.click(
      screen.getByRole('button', { name: 'Edit task update 1' }),
    );
    const editor = screen.getByRole('textbox', {
      name: 'Task update 1 text',
    });
    await user.type(editor, ' Revised.');
    await user.keyboard('{Escape}');

    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(editor).toHaveValue(
      'Switched to PKCE after the security review. Revised.',
    );
  });

  it('closes the archive view with Escape when focus is outside a text field', async () => {
    const user = userEvent.setup();
    render(<Board api={api()} />);

    await screen.findByText('Setup auth');
    await user.click(screen.getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText('Archive is empty.')).toBeInTheDocument();

    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard('{Escape}');

    expect(screen.queryByText('Archive is empty.')).not.toBeInTheDocument();
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
  });
});

describe('Board unsaved changes guard', () => {
  const linkedTasks: Task[] = tasks.map(task =>
    task.slug === 'setup-auth'
      ? {
          ...task,
          comments: [
            ...task.comments,
            {
              timestamp: '2026-06-01T13:00:00.000Z',
              text: 'Waiting on [Write tests](./write-tests.md).',
            },
          ],
        }
      : task,
  );

  function guardedApi(overrides: Partial<BoardAPI> = {}) {
    return api({
      listTasks: vi.fn(async () => ({
        tasks: linkedTasks,
        warnings: [],
        unreadable: [],
      })),
      ...overrides,
    });
  }

  type User = ReturnType<typeof userEvent.setup>;

  const drafts: {
    name: string;
    named: string;
    write: (user: User) => Promise<HTMLElement>;
  }[] = [
    {
      name: 'description',
      named: 'the description',
      write: async user => {
        await user.click(screen.getByRole('button', { name: 'Edit' }));
        const editor = screen.getByRole('textbox', {
          name: 'Task description',
        });
        await user.type(editor, ' Draft.');
        return editor;
      },
    },
    {
      name: 'new update',
      named: 'a new task update',
      write: async user => {
        const composer = screen.getByRole('textbox', {
          name: 'Task update text',
        });
        await user.type(composer, 'Half an update');
        return composer;
      },
    },
    {
      name: 'edited update',
      named: 'an edited task update',
      write: async user => {
        await user.click(
          screen.getByRole('button', { name: 'Edit task update 1' }),
        );
        const editor = screen.getByRole('textbox', {
          name: 'Task update 1 text',
        });
        await user.type(editor, ' Revised.');
        return editor;
      },
    },
  ];

  it.each(
    drafts,
  )('asks before leaving an unsaved $name and keeps it on Keep editing', async ({
    named,
    write,
  }) => {
    const user = userEvent.setup();
    render(<Board api={guardedApi()} />);

    await user.click(await screen.findByText('Setup auth'));
    const editor = await write(user);
    const typed = (editor as HTMLTextAreaElement).value;

    await user.click(screen.getByRole('button', { name: 'Back to board' }));

    const dialog = screen.getByRole('dialog', {
      name: 'Discard unsaved changes?',
    });
    expect(dialog).toHaveTextContent(`unsaved changes to ${named}.`);
    expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Keep editing' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(editor).toHaveValue(typed);
  });

  it('names every kind of unsaved text at once', async () => {
    const user = userEvent.setup();
    render(<Board api={guardedApi()} />);

    await user.click(await screen.findByText('Setup auth'));
    for (const draft of drafts) await draft.write(user);
    await user.click(screen.getByRole('button', { name: 'Back to board' }));

    expect(screen.getByRole('dialog')).toHaveTextContent(
      'unsaved changes to the description, a new task update and an edited task update.',
    );
  });

  it('keeps editing when Escape is pressed in the dialog', async () => {
    const user = userEvent.setup();
    render(<Board api={guardedApi()} />);

    await user.click(await screen.findByText('Setup auth'));
    const composer = await drafts[1]!.write(user);
    await user.click(screen.getByRole('button', { name: 'Back to board' }));
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(composer).toHaveValue('Half an update');
  });

  const onBoard = () => {
    expect(screen.queryByText('Description')).not.toBeInTheDocument();
    expect(screen.getByText('Write tests')).toBeInTheDocument();
  };
  const onWriteTests = () => {
    expect(screen.getByDisplayValue('Write tests')).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: 'Task update text' }),
    ).toHaveValue('');
  };
  const onArchive = async () => {
    expect(await screen.findByText('Archive is empty.')).toBeInTheDocument();
  };
  const blur = () => (document.activeElement as HTMLElement | null)?.blur();

  const exits: {
    name: string;
    leave: (user: User) => Promise<void>;
    arrived: () => void | Promise<void>;
  }[] = [
    {
      name: 'the back button',
      leave: user =>
        user.click(screen.getByRole('button', { name: 'Back to board' })),
      arrived: onBoard,
    },
    {
      name: 'the breadcrumb',
      leave: user => user.click(screen.getByRole('button', { name: 'Tasks' })),
      arrived: onBoard,
    },
    {
      name: 'Next',
      leave: user =>
        user.click(screen.getByRole('button', { name: 'Next task in column' })),
      arrived: onWriteTests,
    },
    {
      name: 'j',
      leave: async user => {
        blur();
        await user.keyboard('j');
      },
      arrived: onWriteTests,
    },
    {
      name: 'a Markdown task link',
      leave: user =>
        user.click(screen.getByRole('link', { name: 'Write tests' })),
      arrived: onWriteTests,
    },
    {
      name: 'the archive button',
      leave: user =>
        user.click(screen.getByRole('button', { name: 'Archive' })),
      arrived: onArchive,
    },
    {
      name: 'Escape outside a text field',
      leave: async user => {
        blur();
        await user.keyboard('{Escape}');
      },
      arrived: onBoard,
    },
  ];

  it.each(
    exits,
  )('asks on $name and completes that navigation on Discard', async ({
    leave,
    arrived,
  }) => {
    const user = userEvent.setup();
    const addComment = vi.fn(async () => tasks[0] as Task);
    render(<Board api={guardedApi({ addComment })} />);

    await user.click(await screen.findByText('Setup auth'));
    await drafts[1]!.write(user);
    await leave(user);

    expect(
      screen.getByRole('dialog', { name: 'Discard unsaved changes?' }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue('Setup auth')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Discard' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await arrived();
    expect(addComment).not.toHaveBeenCalled();
  });

  it.each(exits)('leaves at once on $name with no unsaved text', async ({
    leave,
    arrived,
  }) => {
    const user = userEvent.setup();
    render(<Board api={guardedApi()} />);

    await user.click(await screen.findByText('Setup auth'));
    // An editor opened but left unchanged holds nothing to lose.
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await leave(user);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await arrived();
  });

  it('arms the browser leave prompt only while text is unsaved', async () => {
    const user = userEvent.setup();
    render(<Board api={guardedApi()} />);
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };

    await user.click(await screen.findByText('Setup auth'));
    expect(unload()).toBe(false);

    const composer = await drafts[1]!.write(user);
    expect(unload()).toBe(true);

    await user.clear(composer);
    expect(unload()).toBe(false);
  });
});

describe('Board host sizing variables', () => {
  // Vitest doesn't load the board's stylesheet, so the test adds it. jsdom
  // cascades custom properties, which makes a default declared anywhere in
  // styles.css visible here as a shadowed host value.
  function mountInHost(variables: Record<string, string>) {
    const style = document.createElement('style');
    style.textContent = readFileSync(join(__dirname, '../styles.css'), 'utf8');
    document.head.append(style);

    const host = document.createElement('div');
    for (const [name, value] of Object.entries(variables)) {
      host.style.setProperty(name, value);
    }
    document.body.append(host);

    let board: ReturnType<typeof createBoard> | undefined;
    act(() => {
      board = createBoard(host, { api: api() });
    });

    return {
      host,
      unmount: () => {
        act(() => board?.unmount());
        host.remove();
        style.remove();
      },
    };
  }

  const resolved = (element: Element, name: string) =>
    getComputedStyle(element).getPropertyValue(name).trim();

  it('reads both variables set on the element passed to createBoard', async () => {
    const user = userEvent.setup();
    const { host, unmount } = mountInHost({
      '--sb-viewport-h': '480px',
      '--sb-sticky-top': '56px',
    });

    try {
      await within(host).findByText('Setup auth');
      const root = host.querySelector('.sb-board-root') as HTMLElement;
      // Proves the stylesheet parsed: its own default for the measured
      // header height applies, since jsdom has no layout to measure.
      expect(resolved(root, '--sb-header-h')).toBe('65px');

      // The root, the canvas, and the column container.
      const viewportSized = [
        ...host.querySelectorAll('[class*="var(--sb-viewport-h,100vh)"]'),
      ];
      expect(viewportSized).toContain(root);
      expect(viewportSized).toContain(host.querySelector('main'));
      expect(viewportSized).toHaveLength(3);
      for (const element of viewportSized) {
        expect(resolved(element, '--sb-viewport-h')).toBe('480px');
      }

      const header = host.querySelector('header') as HTMLElement;
      expect(header.className).toContain('top-[var(--sb-sticky-top,0px)]');
      expect(resolved(header, '--sb-sticky-top')).toBe('56px');

      await user.click(within(host).getByText('Setup auth'));
      const aside = host.querySelector('aside') as HTMLElement;
      expect(aside.className).toContain(
        'lg:top-[calc(var(--sb-sticky-top,0px)+var(--sb-header-h)+1.25rem)]',
      );
      expect(aside.className).toContain(
        'lg:max-h-[calc(var(--sb-viewport-h,100vh)-var(--sb-header-h)-2.5rem)]',
      );
      expect(resolved(aside, '--sb-sticky-top')).toBe('56px');
      expect(resolved(aside, '--sb-viewport-h')).toBe('480px');
    } finally {
      unmount();
    }
  });

  it('declares no default that would hide an unset variable’s fallback', async () => {
    const { host, unmount } = mountInHost({});

    try {
      await within(host).findByText('Setup auth');
      const root = host.querySelector('.sb-board-root') as HTMLElement;

      // Empty means unset, so each `var()` falls back to 100vh and 0px.
      expect(resolved(root, '--sb-viewport-h')).toBe('');
      expect(resolved(root, '--sb-sticky-top')).toBe('');
    } finally {
      unmount();
    }
  });
});

describe('Board flags', () => {
  const setupAuth = tasks[0] as Task;
  const writeTests = tasks[2] as Task;
  const flaggedTasks: Task[] = [
    {
      ...setupAuth,
      frontmatter: { ...setupAuth.frontmatter, flag: 'Waiting on credentials' },
    },
    writeTests,
    {
      slug: 'shipped',
      frontmatter: {
        title: 'Shipped',
        status: 'done',
        flag: true,
        created: '2026-06-03T00:00:00.000Z',
        updated: '2026-06-03T00:00:00.000Z',
      },
      body: '',
      comments: [],
    },
  ];

  function flagApi(overrides: Partial<BoardAPI> = {}): BoardAPI {
    return api({
      listTasks: vi.fn(async () => ({
        tasks: flaggedTasks,
        warnings: [],
        unreadable: [],
      })),
      ...overrides,
    });
  }

  it('shows the reason on the card and counts live flags per column', async () => {
    render(<Board api={flagApi()} />);

    expect(
      await screen.findByText('Waiting on credentials'),
    ).toBeInTheDocument();
    // The done column's leftover flag still shows on its card, but is not
    // counted as a live request.
    expect(screen.getAllByLabelText(/^\d+ flagged$/)).toEqual([
      screen.getByLabelText('1 flagged'),
    ]);
    expect(screen.getByRole('button', { name: /Shipped/ })).toHaveTextContent(
      'Flagged',
    );
  });

  it('narrows the board to flagged tasks from the header toggle', async () => {
    const user = userEvent.setup();
    render(<Board api={flagApi()} />);
    await screen.findByText('Setup auth');

    const toggle = screen.getByRole('button', { name: /^Flagged\s*1$/ });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Write tests')).toBeNull();
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
    expect(screen.getByText('Shipped')).toBeInTheDocument();
  });

  it('offers no toggle while no live task is flagged', async () => {
    render(<Board api={api()} />);
    await screen.findByText('Setup auth');

    expect(screen.queryByRole('button', { name: /^Flagged/ })).toBeNull();
  });

  it('finds a task by its flag reason', async () => {
    const user = userEvent.setup();
    render(<Board api={flagApi({ readOnly: true })} />);
    await screen.findByText('Setup auth');

    await user.type(screen.getByPlaceholderText('Search tasks'), 'credentials');

    await waitFor(() => expect(screen.queryByText('Write tests')).toBeNull());
    expect(screen.getByText('Setup auth')).toBeInTheDocument();
  });

  it('flags, rewords, and clears a task from the detail view', async () => {
    const user = userEvent.setup();
    const updateTask = vi.fn(
      async (_slug: string, fields: Partial<Task['frontmatter']>) => ({
        task: {
          ...writeTests,
          frontmatter: { ...writeTests.frontmatter, ...fields },
        },
      }),
    );
    render(<Board api={api({ updateTask })} />);

    await user.click(await screen.findByText('Write tests'));
    await user.click(
      screen.getByRole('button', { name: 'Flag for attention' }),
    );
    expect(updateTask).toHaveBeenCalledWith(
      'write-tests',
      { flag: true },
      undefined,
    );

    const reason = await screen.findByRole('textbox', { name: 'Flag' });
    await waitFor(() => expect(reason).toHaveFocus());
    await user.type(reason, 'Needs a decision');
    await user.tab();
    expect(updateTask).toHaveBeenLastCalledWith(
      'write-tests',
      { flag: 'Needs a decision' },
      undefined,
    );

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(updateTask).toHaveBeenLastCalledWith(
      'write-tests',
      { flag: undefined },
      undefined,
    );
    expect(
      await screen.findByRole('button', { name: 'Flag for attention' }),
    ).toBeInTheDocument();
  });

  it('shows a flag without controls in a read-only host', async () => {
    const user = userEvent.setup();
    render(<Board api={flagApi({ readOnly: true })} />);

    await user.click(await screen.findByText('Setup auth'));

    expect(screen.getByText('Waiting on credentials')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Flag for attention' }),
    ).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Flag' })).toBeNull();
  });
});
