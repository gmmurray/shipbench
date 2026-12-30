import { isTaskFlagged } from '@shipbench/core/flag';
import { renderNextHandoff } from '@shipbench/core/handoff';
import {
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  RxArchive,
  RxCopy,
  RxCross2,
  RxExclamationTriangle,
  RxGear,
  RxLockClosed,
  RxMagnifyingGlass,
  RxPencil1,
  RxUpdate,
} from 'react-icons/rx';
import { useBoardStore } from '../store/BoardStoreProvider.js';
import { relativeTime } from '../utils/time.js';
import { BoardThemeToggle } from './BoardThemeToggle.js';
import { Chevron } from './Chevron.js';
import { copyHandoff } from './copyHandoff.js';
import { NewTaskDialog } from './NewTaskDialog.js';

const SEARCH_DEBOUNCE_MS = 200;

export function BoardHeader({
  themeControl = false,
}: {
  themeControl?: boolean;
}) {
  const headerRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const config = useBoardStore(state => state.config);
  const selectedTaskSlug = useBoardStore(state => state.selectedTaskSlug);
  const archiveViewOpen = useBoardStore(state => state.archiveViewOpen);
  const selectedTask = useBoardStore(state =>
    state.selectedTaskSlug
      ? state.tasks.find(t => t.slug === state.selectedTaskSlug)
      : null,
  );
  const selectTask = useBoardStore(state => state.selectTask);
  const openArchive = useBoardStore(state => state.openArchive);
  const closeArchive = useBoardStore(state => state.closeArchive);
  const settingsViewOpen = useBoardStore(state => state.settingsViewOpen);
  const openSettings = useBoardStore(state => state.openSettings);
  const closeSettings = useBoardStore(state => state.closeSettings);
  const refresh = useBoardStore(state => state.refresh);
  const isSyncing = useBoardStore(state => state.isSyncing);
  const lastSyncedAt = useBoardStore(state => state.lastSyncedAt);
  const setSearchQuery = useBoardStore(state => state.setSearchQuery);
  const searchQuery = useBoardStore(state => state.searchQuery);
  const readOnly = useBoardStore(state => state.readOnly);
  const flaggedOnly = useBoardStore(state => state.flaggedOnly);
  const setFlaggedOnly = useBoardStore(state => state.setFlaggedOnly);
  // Live flags only: a flag left on a done task is not asking for anyone.
  const flaggedCount = useBoardStore(
    state =>
      state.tasks.filter(
        task =>
          task.frontmatter.status !== state.config?.done_column &&
          isTaskFlagged(task),
      ).length,
  );
  const [draftSearch, setDraftSearch] = useState('');

  useLayoutEffect(() => {
    const header = headerRef.current;
    const boardRoot = header?.parentElement;
    if (!header || !boardRoot) return;

    const updateHeaderHeight = () => {
      const height = header.getBoundingClientRect().height;
      if (height > 0) {
        boardRoot.style.setProperty('--sb-header-h', `${height}px`);
      }
    };

    updateHeaderHeight();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(updateHeaderHeight);
    observer?.observe(header);
    window.addEventListener('resize', updateHeaderHeight);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateHeaderHeight);
      boardRoot.style.removeProperty('--sb-header-h');
    };
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearchQuery(draftSearch);
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timeout);
  }, [draftSearch, setSearchQuery]);

  // Clearing skips the debounce: the draft stays the only source of the query,
  // and the pending effect re-applies the same empty string harmlessly.
  const clearSearch = () => {
    setDraftSearch('');
    setSearchQuery('');
    searchInputRef.current?.focus();
  };

  // The board's window shortcuts skip text fields, so the search field handles
  // its own Escape: the first clears the query, the next closes the open task.
  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape') return;
    if (draftSearch !== '') clearSearch();
    else selectTask(null);
  };

  const projectName = config?.name ?? '';
  // Search and the board's filters narrow tasks, which neither the archive nor
  // settings shows.
  const boardControls = !archiveViewOpen && !settingsViewOpen;

  return (
    <header
      ref={headerRef}
      className="sticky top-[var(--sb-sticky-top,0px)] z-10 border-b border-sb-iron bg-sb-canvas/95 px-5 py-3"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-2 font-mono text-[12px]"
        >
          {projectName ? (
            <>
              <span className="truncate text-sb-silver">{projectName}</span>
              <Separator />
            </>
          ) : null}
          <BreadcrumbSegment
            label="Tasks"
            isCurrent={!selectedTaskSlug && boardControls}
            onClick={() => {
              closeArchive();
              closeSettings();
              selectTask(null);
            }}
          />
          {archiveViewOpen || settingsViewOpen ? (
            <>
              <Separator />
              <span aria-current="page" className="truncate text-sb-frosted">
                {archiveViewOpen ? 'Archive' : 'Settings'}
              </span>
            </>
          ) : selectedTaskSlug ? (
            <>
              <Separator />
              <span className="truncate text-sb-frosted">
                {selectedTask?.frontmatter.title ?? selectedTaskSlug}
              </span>
            </>
          ) : null}
        </nav>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {boardControls ? (
            <div className="relative min-w-0 sm:w-80">
              <RxMagnifyingGlass
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sb-silver"
              />
              <input
                ref={searchInputRef}
                aria-label="Search tasks"
                className="h-9 w-full rounded border border-sb-iron bg-sb-surface2 pl-9 pr-9 font-mono text-[12px] text-sb-frosted outline-none transition-colors placeholder:text-sb-silver hover:border-sb-silver focus:border-sb-silver"
                placeholder="Search tasks"
                value={draftSearch}
                onChange={event => setDraftSearch(event.target.value)}
                onKeyDown={onSearchKeyDown}
              />
              {draftSearch ? (
                <button
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-sb-silver transition-colors hover:text-sb-frosted focus-visible:text-sb-frosted"
                  type="button"
                  onClick={clearSearch}
                >
                  <RxCross2 aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          ) : null}

          {!boardControls || (flaggedCount === 0 && !flaggedOnly) ? null : (
            <button
              aria-pressed={flaggedOnly}
              className={`inline-flex h-9 items-center justify-center gap-2 rounded border px-3 font-mono text-[11px] transition-colors hover:border-sb-silver hover:bg-sb-surface2 hover:text-sb-frosted ${
                flaggedOnly
                  ? 'border-sb-silver bg-sb-surface2 text-sb-frosted'
                  : 'border-sb-iron bg-transparent text-sb-silver'
              }`}
              type="button"
              onClick={() => setFlaggedOnly(!flaggedOnly)}
            >
              <RxExclamationTriangle
                aria-hidden="true"
                className={`h-3.5 w-3.5 ${flaggedCount > 0 ? 'text-sb-warning' : ''}`}
              />
              Flagged
              <span className="tabular-nums">{flaggedCount}</span>
            </button>
          )}

          {!boardControls || selectedTaskSlug || !config ? null : (
            <div className="inline-flex h-9">
              <button
                className="inline-flex items-center justify-center gap-2 rounded-l border border-sb-iron bg-transparent px-3 font-mono text-[11px] text-sb-silver transition-colors hover:border-sb-silver hover:bg-sb-surface2 hover:text-sb-frosted"
                type="button"
                title="Copy this project's handoff for finding the next task, narrowed by the search and filters shown"
                onClick={() =>
                  void copyHandoff(
                    renderNextHandoff(config, {
                      search: searchQuery,
                      flagged: flaggedOnly,
                    }),
                  )
                }
              >
                <RxCopy aria-hidden="true" className="h-3.5 w-3.5" />
                Next handoff
              </button>
              <button
                aria-label="Next handoff template"
                className="-ml-px inline-flex items-center justify-center rounded-r border border-sb-iron bg-transparent px-2.5 text-sb-silver transition-colors hover:border-sb-silver hover:bg-sb-surface2 hover:text-sb-frosted"
                type="button"
                title="See or change the template this handoff copies"
                onClick={() => openSettings('next')}
              >
                <RxPencil1 aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {readOnly ? (
            <span className="inline-flex h-9 items-center justify-center gap-2 rounded border border-sb-iron bg-sb-surface2 px-3 font-mono text-[11px] uppercase tracking-[0.12em] text-sb-silver">
              <RxLockClosed aria-hidden="true" className="h-3.5 w-3.5" />
              Read only
            </span>
          ) : (
            <button
              aria-pressed={archiveViewOpen}
              className={`inline-flex h-9 items-center justify-center gap-2 rounded border px-3 font-mono text-[11px] transition-colors hover:border-sb-silver hover:bg-sb-surface2 hover:text-sb-frosted ${
                archiveViewOpen
                  ? 'border-sb-silver bg-sb-surface2 text-sb-frosted'
                  : 'border-sb-iron bg-transparent text-sb-silver'
              }`}
              type="button"
              onClick={openArchive}
            >
              <RxArchive aria-hidden="true" className="h-3.5 w-3.5" />
              Archive
            </button>
          )}

          <button
            aria-pressed={settingsViewOpen}
            className={`inline-flex h-9 items-center justify-center gap-2 rounded border px-3 font-mono text-[11px] transition-colors hover:border-sb-silver hover:bg-sb-surface2 hover:text-sb-frosted ${
              settingsViewOpen
                ? 'border-sb-silver bg-sb-surface2 text-sb-frosted'
                : 'border-sb-iron bg-transparent text-sb-silver'
            }`}
            type="button"
            onClick={() => openSettings()}
          >
            <RxGear aria-hidden="true" className="h-3.5 w-3.5" />
            Settings
          </button>

          <button
            className="inline-flex h-9 items-center justify-center gap-2 rounded border border-sb-iron bg-transparent px-3 font-mono text-[11px] text-sb-silver transition-colors hover:border-sb-silver hover:bg-sb-surface2 hover:text-sb-frosted disabled:cursor-not-allowed disabled:opacity-40"
            type="button"
            disabled={isSyncing}
            onClick={() => void refresh()}
          >
            <RxUpdate
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
            />
            {lastSyncedAt ? `Synced ${relativeTime(lastSyncedAt)}` : 'Sync'}
          </button>

          {readOnly ? null : <NewTaskDialog />}

          {themeControl ? <BoardThemeToggle /> : null}
        </div>
      </div>
    </header>
  );
}

function BreadcrumbSegment({
  label,
  isCurrent,
  onClick,
}: {
  label: string;
  isCurrent: boolean;
  onClick: () => void;
}) {
  if (isCurrent) {
    return (
      <span aria-current="page" className="text-sb-frosted">
        {label}
      </span>
    );
  }
  return (
    <button
      className="text-sb-silver transition-colors hover:text-sb-frosted"
      type="button"
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function Separator() {
  return <Chevron className="h-2.5 w-2.5 shrink-0 text-sb-iron" />;
}
