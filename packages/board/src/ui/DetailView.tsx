import type {
  TaskComment,
  TaskFrontmatter,
  UnreadableUpdates,
} from '@shipbench/core';
import { type TaskFlag, taskFlag } from '@shipbench/core/flag';
import { renderTaskHandoff } from '@shipbench/core/handoff';
import { orderedTasksForColumn } from '@shipbench/core/layout';
import {
  createRelatedIndex,
  relatedSlugs as relatedSlugsOf,
} from '@shipbench/core/related';
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  RxArchive,
  RxArrowLeft,
  RxCheck,
  RxCopy,
  RxExclamationTriangle,
  RxEyeOpen,
  RxPencil1,
  RxPlus,
  RxTrash,
} from 'react-icons/rx';
import { useBoardStore } from '../store/BoardStoreProvider.js';
import { backTargetIndex, UNCATEGORIZED_STATUS } from '../store/boardStore.js';
import { localDateTime, relativeTime } from '../utils/time.js';
import { ArchiveTaskDialog } from './ArchiveTaskDialog.js';
import { Chevron } from './Chevron.js';
import { copyHandoff } from './copyHandoff.js';
import { Markdown } from './Markdown.js';
import {
  DependencyMultiSelect,
  RelatedMultiSelect,
  TagInput,
} from './MetadataInputs.js';
import { Select, type SelectOption } from './Select.js';
import { submitOnModEnter } from './submitOnModEnter.js';
import { useAutosizeTextarea } from './useAutosizeTextarea.js';
import { useBoardKeydown } from './useBoardKeydown.js';
import { useDraft } from './useDraft.js';
import { useUnsavedDraft } from './useUnsavedDraft.js';

export function DetailView({ slug }: { slug: string }) {
  const config = useBoardStore(state => state.config);
  const task = useBoardStore(state =>
    state.tasks.find(candidate => candidate.slug === slug),
  );
  const selectTask = useBoardStore(state => state.selectTask);
  const followTaskLink = useBoardStore(state => state.followTaskLink);
  const stepToTask = useBoardStore(state => state.stepToTask);
  const goBack = useBoardStore(state => state.goBack);
  const openSettings = useBoardStore(state => state.openSettings);
  const backTask = useBoardStore(state => {
    const index = backTargetIndex(state);
    return index < 0
      ? undefined
      : state.tasks.find(
          candidate => candidate.slug === state.taskTrail[index],
        );
  });
  const updateTask = useBoardStore(state => state.updateTask);
  const addComment = useBoardStore(state => state.addComment);
  const editComment = useBoardStore(state => state.editComment);
  const deleteComment = useBoardStore(state => state.deleteComment);
  const archiveTask = useBoardStore(state => state.archiveTask);
  const deleteTask = useBoardStore(state => state.deleteTask);
  const readOnly = useBoardStore(state => state.readOnly);
  const editDescriptionSlug = useBoardStore(state => state.editDescriptionSlug);
  const descriptionEditOpened = useBoardStore(
    state => state.descriptionEditOpened,
  );
  const tasks = useBoardStore(state => state.tasks);
  const warnings = useBoardStore(state => state.warnings);
  const archivedTasks = useBoardStore(state => state.archivedTasks);
  const archivedSlugs = useBoardStore(state => state.archivedSlugs);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);

  const tagSuggestions = useMemo(
    () => tasks.flatMap(candidate => candidate.frontmatter.tags ?? []),
    [tasks],
  );

  const dependentTasks = useMemo(
    () =>
      task
        ? tasks.filter(
            candidate =>
              candidate.slug !== task.slug &&
              candidate.frontmatter.depends_on?.includes(task.slug),
          )
        : [],
    [task, tasks],
  );

  const archivedSlugSet = useMemo(
    () => new Set(archivedSlugs),
    [archivedSlugs],
  );
  const relatedEntries = useMemo(
    () =>
      task
        ? createRelatedIndex({
            tasks,
            archivedTasks: archivedTasks ?? [],
            archivedSlugs,
          })(task)
        : [],
    [archivedSlugs, archivedTasks, task, tasks],
  );
  const relatedCandidates = useMemo(
    () => [...tasks, ...(archivedTasks ?? [])],
    [archivedTasks, tasks],
  );

  const columnNavigation = useMemo(() => {
    if (!task || !config) {
      return null;
    }

    const validStatuses = new Set(config.columns.map(column => column.id));
    const columnId = validStatuses.has(task.frontmatter.status)
      ? task.frontmatter.status
      : UNCATEGORIZED_STATUS;
    // `done_column` is required, so this can no longer silently disagree with
    // the board's ordering — it used to be omitted here, making j/k navigation
    // through the done column run in a different order than the column shown.
    const siblings = orderedTasksForColumn(
      tasks,
      config.layout,
      columnId,
      validStatuses,
      config.done_column,
    );
    const currentIndex = siblings.findIndex(
      sibling => sibling.slug === task.slug,
    );

    if (siblings.length <= 1 || currentIndex === -1) {
      return null;
    }

    return {
      currentIndex,
      total: siblings.length,
      previousSlug: siblings[currentIndex - 1]?.slug ?? null,
      nextSlug: siblings[currentIndex + 1]?.slug ?? null,
    };
  }, [config, task, tasks]);

  useBoardKeydown(event => {
    if (!columnNavigation || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    const key = event.key.toLowerCase();
    if (
      (key === 'k' || event.key === 'ArrowUp') &&
      columnNavigation.previousSlug
    ) {
      event.preventDefault();
      stepToTask(columnNavigation.previousSlug);
    }
    if (
      (key === 'j' || event.key === 'ArrowDown') &&
      columnNavigation.nextSlug
    ) {
      event.preventDefault();
      stepToTask(columnNavigation.nextSlug);
    }
  });

  if (!task || !config) {
    return (
      <div className="rounded-md border border-sb-iron bg-sb-surface p-6">
        <button
          className="font-mono text-[12px] text-sb-silver transition-colors hover:text-sb-frosted"
          type="button"
          onClick={() => selectTask(null)}
        >
          Tasks
        </button>
        <p className="mt-4 font-mono text-[12px] text-sb-silver">
          Task no longer exists.
        </p>
      </div>
    );
  }

  const statusLabel =
    config.columns.find(column => column.id === task.frontmatter.status)
      ?.label ?? task.frontmatter.status;

  return (
    <section className="mx-auto max-w-7xl">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)]">
        <article className="min-w-0 rounded-md border border-sb-iron bg-sb-surface">
          <div className="border-b border-sb-iron p-5">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <button
                className="inline-flex h-8 items-center gap-2 rounded border border-sb-iron px-3 text-[13px] font-medium text-sb-silver transition-colors hover:border-sb-silver hover:text-sb-frosted focus-visible:border-sb-silver focus-visible:text-sb-frosted"
                type="button"
                onClick={() => selectTask(null)}
              >
                <RxArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                Back to board
              </button>
              {backTask ? (
                <button
                  className="inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded border border-sb-iron px-3 text-[13px] font-medium text-sb-silver transition-colors hover:border-sb-silver hover:text-sb-frosted focus-visible:border-sb-silver focus-visible:text-sb-frosted"
                  type="button"
                  onClick={goBack}
                >
                  <RxArrowLeft
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0"
                  />
                  <span className="truncate">
                    Back to {backTask.frontmatter.title}
                  </span>
                </button>
              ) : null}
              {columnNavigation ? (
                <ColumnTaskNavigation
                  currentIndex={columnNavigation.currentIndex}
                  total={columnNavigation.total}
                  previousSlug={columnNavigation.previousSlug}
                  nextSlug={columnNavigation.nextSlug}
                  onSelect={stepToTask}
                />
              ) : null}
              <div className="ml-auto inline-flex h-8">
                <button
                  className="inline-flex items-center gap-2 rounded-l border border-sb-iron px-3 text-[13px] font-medium text-sb-silver transition-colors hover:border-sb-silver hover:text-sb-frosted focus-visible:border-sb-silver focus-visible:text-sb-frosted"
                  type="button"
                  title="Copy this project's handoff text for the task"
                  onClick={() =>
                    void copyHandoff(renderTaskHandoff(config, task))
                  }
                >
                  <RxCopy aria-hidden="true" className="h-3.5 w-3.5" />
                  Copy handoff
                </button>
                <button
                  aria-label="Task handoff template"
                  className="-ml-px inline-flex items-center rounded-r border border-sb-iron px-2.5 text-sb-silver transition-colors hover:border-sb-silver hover:text-sb-frosted focus-visible:border-sb-silver focus-visible:text-sb-frosted"
                  type="button"
                  title="See or change the template this handoff copies"
                  onClick={() => openSettings('task')}
                >
                  <RxPencil1 aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            {/* The editors are keyed by slug so no draft carries over to
                another task. */}
            <TitleInput
              key={task.slug}
              readOnly={readOnly}
              value={task.frontmatter.title}
              onChange={value => void updateTask(task.slug, { title: value })}
            />
            <SlugCopyButton slug={task.slug} />
          </div>

          <TaskBodySection
            key={`body:${task.slug}`}
            readOnly={readOnly}
            body={task.body}
            startEditing={editDescriptionSlug === task.slug}
            onEditingStarted={descriptionEditOpened}
            onSave={next => void updateTask(task.slug, {}, next)}
          />
          <TaskUpdatesSection
            key={`updates:${task.slug}`}
            readOnly={readOnly}
            comments={task.comments ?? []}
            unreadableUpdates={task.unreadableUpdates}
            onAddComment={text => addComment(task.slug, text)}
            onEditComment={(index, text) => editComment(task.slug, index, text)}
            onDeleteComment={index => deleteComment(task.slug, index)}
          />
        </article>

        <aside className="h-fit rounded-md border border-sb-iron bg-sb-surface p-4 lg:sticky lg:top-[calc(var(--sb-sticky-top,0px)+var(--sb-header-h)+1.25rem)] lg:max-h-[calc(var(--sb-viewport-h,100vh)-var(--sb-header-h)-2.5rem)] lg:self-start lg:overflow-y-auto">
          <div className="space-y-4">
            <Field label="Status">
              <SelectField
                readOnly={readOnly}
                value={task.frontmatter.status}
                ariaLabel="Status"
                statusMarker
                options={config.columns.map(column => ({
                  value: column.id,
                  label: column.label,
                }))}
                readValue={statusLabel}
                onValueChange={value =>
                  void updateTask(task.slug, { status: value })
                }
              />
            </Field>
            <FlagField
              key={`flag:${task.slug}`}
              readOnly={readOnly}
              flag={taskFlag(task)}
              raised={task.frontmatter.status !== config.done_column}
              onChange={flag => void updateTask(task.slug, { flag })}
            />
            <Field label="Priority">
              <SelectField
                readOnly={readOnly}
                value={task.frontmatter.priority ?? ''}
                ariaLabel="Priority"
                emptyOption={{ label: 'None' }}
                options={config.priority.values.map(priority => ({
                  value: priority,
                  label: priority,
                }))}
                readValue={task.frontmatter.priority ?? 'None'}
                onValueChange={value =>
                  void updateTask(task.slug, { priority: value || undefined })
                }
              />
            </Field>
            <MetaInput
              label="Assignee"
              readOnly={readOnly}
              value={task.frontmatter.assignee ?? ''}
              readValue={task.frontmatter.assignee ?? 'Unassigned'}
              onChange={value =>
                void updateTask(task.slug, { assignee: value || undefined })
              }
            />
            <TagInput
              readOnly={readOnly}
              tags={task.frontmatter.tags ?? []}
              suggestions={tagSuggestions}
              onChange={tags => void updateTask(task.slug, { tags })}
            />
            <DependencyMultiSelect
              readOnly={readOnly}
              currentTaskSlug={task.slug}
              dependencies={task.frontmatter.depends_on ?? []}
              tasks={tasks}
              doneColumn={config.done_column}
              warnings={warnings
                .filter(
                  warning =>
                    warning.slug === task.slug &&
                    warning.field === 'depends_on',
                )
                .map(warning => warning.message)}
              onChange={depends_on =>
                void updateTask(task.slug, { depends_on })
              }
            />
            <RelatedMultiSelect
              readOnly={readOnly}
              currentTaskSlug={task.slug}
              related={relatedSlugsOf(task)}
              entries={relatedEntries}
              tasks={relatedCandidates}
              archivedSlugs={archivedSlugSet}
              columns={config.columns}
              warnings={warnings
                .filter(
                  warning =>
                    warning.slug === task.slug && warning.field === 'related',
                )
                .map(warning => warning.message)}
              onChange={related => void updateTask(task.slug, { related })}
              onOpenTask={followTaskLink}
            />

            <dl className="space-y-1.5 border-t border-sb-iron pt-4 font-mono text-[11px] text-sb-silver">
              <div className="flex justify-between gap-3">
                <dt>created</dt>
                <dd className="text-right text-sb-frosted">
                  {relativeTime(task.frontmatter.created)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>updated</dt>
                <dd className="text-right text-sb-frosted">
                  {relativeTime(task.frontmatter.updated)}
                </dd>
              </div>
            </dl>

            {readOnly ? null : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  className="inline-flex h-9 items-center justify-center gap-2 rounded border border-sb-iron text-[13px] font-medium text-sb-silver transition-colors hover:border-sb-silver hover:bg-sb-surface2 hover:text-sb-frosted"
                  type="button"
                  onClick={() => {
                    if (
                      task.frontmatter.status !== config.done_column &&
                      dependentTasks.length > 0
                    ) {
                      setArchiveDialogOpen(true);
                      return;
                    }
                    void archiveTask(task.slug);
                  }}
                >
                  <RxArchive aria-hidden="true" className="h-3.5 w-3.5" />
                  Archive task
                </button>
                <button
                  className="inline-flex h-9 items-center justify-center gap-2 rounded border border-sb-iron text-[13px] font-medium text-sb-silver transition-colors hover:border-sb-silver hover:bg-sb-surface2 hover:text-sb-frosted"
                  type="button"
                  onClick={() => {
                    if (window.confirm('Delete this task?')) {
                      void deleteTask(task.slug);
                    }
                  }}
                >
                  <RxTrash aria-hidden="true" className="h-3.5 w-3.5" />
                  Delete task
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
      {readOnly ? null : (
        <ArchiveTaskDialog
          open={archiveDialogOpen}
          taskTitle={task.frontmatter.title}
          dependents={dependentTasks}
          onOpenChange={setArchiveDialogOpen}
          onConfirm={() => void archiveTask(task.slug, true)}
        />
      )}
    </section>
  );
}

function ColumnTaskNavigation({
  currentIndex,
  total,
  previousSlug,
  nextSlug,
  onSelect,
}: {
  currentIndex: number;
  total: number;
  previousSlug: string | null;
  nextSlug: string | null;
  onSelect: (slug: string) => void;
}) {
  return (
    <div className="ml-auto inline-flex items-center gap-2">
      <span className="min-w-10 text-right font-mono text-[11px] tabular-nums text-sb-silver">
        {currentIndex + 1}/{total}
      </span>
      <div className="inline-flex overflow-hidden rounded border border-sb-iron">
        <button
          className="inline-flex h-8 w-8 items-center justify-center text-sb-silver transition-colors hover:bg-sb-surface2 hover:text-sb-frosted focus-visible:bg-sb-surface2 focus-visible:text-sb-frosted disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          type="button"
          aria-label="Previous task in column"
          disabled={!previousSlug}
          onClick={() => {
            if (previousSlug) {
              onSelect(previousSlug);
            }
          }}
        >
          <Chevron className="h-2.5 w-2.5 -rotate-90" />
        </button>
        <button
          className="inline-flex h-8 w-8 items-center justify-center border-l border-sb-iron text-sb-silver transition-colors hover:bg-sb-surface2 hover:text-sb-frosted focus-visible:bg-sb-surface2 focus-visible:text-sb-frosted disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          type="button"
          aria-label="Next task in column"
          disabled={!nextSlug}
          onClick={() => {
            if (nextSlug) {
              onSelect(nextSlug);
            }
          }}
        >
          <Chevron className="h-2.5 w-2.5 rotate-90" />
        </button>
      </div>
    </div>
  );
}

function SlugCopyButton({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) {
        window.clearTimeout(resetTimer.current);
      }
    };
  }, []);

  const copySlug = async () => {
    if (!navigator.clipboard?.writeText) return;

    try {
      await navigator.clipboard.writeText(slug);
      setCopied(true);
      if (resetTimer.current !== null) {
        window.clearTimeout(resetTimer.current);
      }
      resetTimer.current = window.setTimeout(() => {
        setCopied(false);
        resetTimer.current = null;
      }, 1000);
    } catch {
      // Clipboard access can fail in older browsers or insecure contexts.
    }
  };

  return (
    <button
      className="group mt-2 inline-flex max-w-full cursor-copy items-center gap-1.5 rounded border border-transparent py-0.5 pr-2 font-mono text-[11px] text-sb-silver transition-colors hover:border-sb-iron hover:bg-sb-surface2 hover:text-sb-frosted focus-visible:border-sb-silver focus-visible:text-sb-frosted"
      type="button"
      aria-label={copied ? 'Copied task slug' : `Copy task slug ${slug}`}
      aria-live="polite"
      onClick={() => void copySlug()}
    >
      {copied ? (
        <RxCheck aria-hidden="true" className="h-3.5 w-3.5 text-sb-frosted" />
      ) : (
        <RxCopy
          aria-hidden="true"
          className="h-3.5 w-3.5 opacity-60 transition-opacity group-hover:opacity-100"
        />
      )}
      <span className="truncate">{copied ? 'Copied' : slug}</span>
    </button>
  );
}

function TaskBodySection({
  readOnly,
  body,
  startEditing,
  onEditingStarted,
  onSave,
}: {
  readOnly: boolean;
  body: string;
  /** Read once, on mount: the task was just created from a template. */
  startEditing: boolean;
  onEditingStarted: () => void;
  onSave: (next: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(startEditing);
  const {
    value: draft,
    setValue: setDraft,
    dirty,
    changedOnDisk,
    reset,
    keepDraft,
  } = useDraft(body);
  const showTextarea = isEditing && !readOnly;
  useUnsavedDraft('description', showTextarea && dirty);
  const textareaRef = useAutosizeTextarea(draft, showTextarea);

  useEffect(() => {
    if (!startEditing) return;
    textareaRef.current?.focus();
    onEditingStarted();
  }, [startEditing, onEditingStarted, textareaRef]);

  const exitEditMode = () => {
    onSave(draft);
    setIsEditing(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Tab') return;

    event.preventDefault();
    const target = event.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const nextValue = `${draft.slice(0, start)}  ${draft.slice(end)}`;
    setDraft(nextValue);

    window.requestAnimationFrame(() => {
      target.selectionStart = start + 2;
      target.selectionEnd = start + 2;
    });
  };

  return (
    <div className="p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-sb-silver">
          Description
        </h2>
        {readOnly ? null : (
          <button
            className="inline-flex h-8 items-center gap-2 rounded border border-sb-iron px-3 text-[13px] font-medium text-sb-silver transition-colors hover:border-sb-silver hover:text-sb-frosted"
            type="button"
            onClick={() => (isEditing ? exitEditMode() : setIsEditing(true))}
          >
            {isEditing ? (
              <RxEyeOpen aria-hidden="true" className="h-3.5 w-3.5" />
            ) : (
              <RxPencil1 aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            {isEditing ? 'Done' : 'Edit'}
          </button>
        )}
      </div>

      {showTextarea && changedOnDisk ? (
        <ChangedOnDiskNotice
          message="The description changed on disk since you started editing. Saving replaces that change with your text."
          loadLabel="Load new version"
          onLoad={() => reset()}
          onKeep={keepDraft}
        />
      ) : null}

      {showTextarea ? (
        <textarea
          aria-label="Task description"
          className="sb-editor min-h-80 w-full resize-none bg-transparent font-sans text-[13px] leading-relaxed text-sb-silver outline-none field-sizing-content placeholder:text-sb-silver"
          spellCheck={false}
          ref={textareaRef}
          value={draft}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
      ) : (
        <div className="sb-markdown max-w-none">
          {body.trim() ? (
            <Markdown>{body}</Markdown>
          ) : (
            <p className="font-mono text-[12px] text-sb-silver">
              No description yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function TaskUpdatesSection({
  readOnly,
  comments,
  unreadableUpdates,
  onAddComment,
  onEditComment,
  onDeleteComment,
}: {
  readOnly: boolean;
  comments: TaskComment[];
  unreadableUpdates?: UnreadableUpdates;
  onAddComment: (text: string) => Promise<boolean>;
  onEditComment: (index: number, text: string) => Promise<boolean>;
  onDeleteComment: (index: number) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Entries are held by identity, not index: a refresh that removes an earlier
  // entry shifts every index after it.
  const [editing, setEditing] = useState<UpdateRef | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<UpdateRef | null>(null);
  const canSubmit = draft.trim().length > 0 && !isSubmitting;

  const editingIndex = editing ? findUpdate(comments, editing) : -1;
  const editDraft = useDraft(
    editingIndex === -1 ? '' : (comments[editingIndex]?.text ?? ''),
  );
  const editedEntryGone = editing !== null && editingIndex === -1;
  // With nothing typed, there is nothing to keep once the entry is gone.
  if (editedEntryGone && !editDraft.dirty) setEditing(null);
  const confirmDeleteIndex = confirmDelete
    ? findUpdate(comments, confirmDelete)
    : -1;
  // Whitespace alone can't be submitted, so there is nothing to lose.
  useUnsavedDraft('new-update', !readOnly && draft.trim() !== '');
  useUnsavedDraft('edited-update', !readOnly && editDraft.dirty);

  // A section that would not parse has no entries, so the read-only shortcut
  // would hide the one thing worth saying about this task. A host that is
  // read-only everywhere is the one that most needs to keep this visible.
  if (comments.length === 0 && readOnly && !unreadableUpdates) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    const submittedText = draft;
    setDraft('');
    setIsSubmitting(true);
    const saved = await onAddComment(submittedText);
    if (!saved) setDraft(submittedText);
    setIsSubmitting(false);
  };

  const beginEdit = (index: number) => {
    setConfirmDelete(null);
    setEditing(updateRef(comments, index));
    editDraft.reset(comments[index]?.text ?? '');
  };

  const cancelEdit = () => {
    setEditing(null);
    editDraft.reset('');
  };

  const handleEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Resolved from the entries as they are now, so the save lands on the
    // entry the user opened even if others moved around it.
    if (editingIndex === -1 || !editDraft.value.trim() || isEditing) return;

    setIsEditing(true);
    const saved = await onEditComment(editingIndex, editDraft.value);
    if (saved) cancelEdit();
    setIsEditing(false);
  };

  const handleDelete = async (index: number) => {
    setConfirmDelete(null);
    await onDeleteComment(index);
  };

  const editForm = (label: string) => (
    <form
      className="mt-2"
      onKeyDown={submitOnModEnter}
      onSubmit={event => void handleEdit(event)}
    >
      {editedEntryGone ? (
        <p
          className="mb-2 font-mono text-[11px] leading-5 text-sb-warning"
          role="alert"
        >
          The update you were editing was deleted on disk, so this text can no
          longer be saved to it. Copy anything you want to keep before you
          discard it.
        </p>
      ) : editDraft.changedOnDisk && !isEditing ? (
        <ChangedOnDiskNotice
          message="This update changed on disk since you started editing. Saving replaces that change with your text."
          loadLabel="Load new version"
          onLoad={() => editDraft.reset()}
          onKeep={editDraft.keepDraft}
        />
      ) : null}
      <textarea
        aria-label={label}
        className="min-h-24 w-full resize-y rounded border border-sb-iron bg-sb-surface2 px-3 py-2 font-sans text-[13px] leading-relaxed text-sb-frosted outline-none transition-colors hover:border-sb-ironlit focus-visible:border-sb-accent disabled:cursor-not-allowed disabled:opacity-40"
        disabled={isEditing}
        value={editDraft.value}
        onChange={event => editDraft.setValue(event.target.value)}
      />
      <div className="mt-2 flex justify-end gap-2">
        <button
          className="inline-flex min-h-9 items-center rounded border border-sb-iron px-3 text-[13px] font-medium text-sb-frosted transition-colors hover:border-sb-ironlit hover:bg-sb-surface2 disabled:cursor-not-allowed disabled:opacity-40"
          type="button"
          disabled={isEditing}
          onClick={cancelEdit}
        >
          {editedEntryGone ? 'Discard' : 'Cancel'}
        </button>
        {editedEntryGone ? null : (
          <button
            className="inline-flex min-h-9 items-center gap-2 rounded bg-sb-accent px-3 text-[13px] font-semibold text-sb-canvas transition-colors hover:bg-sb-accent-hover active:bg-sb-accent-pressed disabled:cursor-not-allowed disabled:opacity-40"
            type="submit"
            disabled={!editDraft.value.trim() || isEditing}
          >
            <RxCheck aria-hidden="true" className="h-3.5 w-3.5" />
            {isEditing ? 'Saving…' : 'Save update'}
          </button>
        )}
      </div>
    </form>
  );

  return (
    <section
      className="border-t border-sb-divider p-5"
      aria-label="Task Updates"
    >
      <div className="mb-4 flex items-baseline gap-3">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-sb-silver">
          Task Updates
        </h2>
        <span className="h-px flex-1 bg-sb-divider" aria-hidden="true" />
        <span
          className={`font-mono text-[11px] ${
            unreadableUpdates ? 'text-sb-warning' : 'text-sb-silver'
          }`}
        >
          {unreadableUpdates ? 'unreadable' : comments.length}
        </span>
      </div>
      {editedEntryGone ? (
        <div className="mb-5">{editForm('Deleted task update text')}</div>
      ) : null}
      {unreadableUpdates ? (
        <div className="grid gap-3">
          <p
            className="font-mono text-[11px] leading-5 text-sb-warning"
            role="alert"
          >
            This section could not be read: {unreadableUpdates.reason} It is
            kept exactly as written and is not part of the description. Fix it
            in the task file — updates cannot be added, edited, or deleted until
            it parses.
          </p>
          {/* Deliberately not Markdown. The point of showing this is the
              literal text, and rendering it would hide the very markup that
              broke the parse. */}
          <pre className="overflow-x-auto rounded border border-sb-iron bg-sb-surface2 px-3 py-2 font-mono text-[12px] leading-relaxed text-sb-silver">
            {unreadableUpdates.text}
          </pre>
        </div>
      ) : comments.length > 0 ? (
        <ol className="grid gap-5">
          {comments.map((comment, index) => (
            <li
              className="border-t border-sb-divider pt-5 first:border-t-0 first:pt-0"
              key={updateKey(updateRef(comments, index))}
            >
              <div className="flex min-h-9 items-center justify-between gap-3">
                <time
                  className="font-mono text-[11px] uppercase tracking-[0.14em] text-sb-frosted"
                  dateTime={comment.timestamp}
                  title={comment.timestamp}
                >
                  {localDateTime(comment.timestamp)}
                </time>
                {readOnly || editingIndex === index ? null : (
                  <div className="flex shrink-0 items-center gap-2">
                    {confirmDeleteIndex === index ? (
                      <>
                        <button
                          className="inline-flex min-h-9 items-center rounded px-2 text-[13px] font-medium text-sb-silver transition-colors hover:text-sb-frosted"
                          type="button"
                          onClick={() => setConfirmDelete(null)}
                        >
                          Cancel
                        </button>
                        <button
                          aria-label={`Confirm delete task update ${index + 1}`}
                          className="inline-flex min-h-9 items-center gap-2 rounded border border-sb-danger px-2 text-[13px] font-medium text-sb-danger transition-colors hover:bg-sb-danger/10"
                          type="button"
                          onClick={() => void handleDelete(index)}
                        >
                          <RxTrash aria-hidden="true" className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          aria-label={`Edit task update ${index + 1}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded text-sb-silver transition-colors hover:bg-sb-surface2 hover:text-sb-frosted"
                          type="button"
                          onClick={() => beginEdit(index)}
                        >
                          <RxPencil1
                            aria-hidden="true"
                            className="h-3.5 w-3.5"
                          />
                        </button>
                        <button
                          aria-label={`Delete task update ${index + 1}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded text-sb-silver transition-colors hover:bg-sb-surface2 hover:text-sb-danger"
                          type="button"
                          onClick={() => {
                            cancelEdit();
                            setConfirmDelete(updateRef(comments, index));
                          }}
                        >
                          <RxTrash aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
              {editingIndex === index ? (
                editForm(`Task update ${index + 1} text`)
              ) : (
                <div className="sb-markdown mt-2 max-w-none">
                  <Markdown>{comment.text}</Markdown>
                </div>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="font-mono text-[12px] text-sb-silver">
          No task updates yet.
        </p>
      )}

      {readOnly || unreadableUpdates ? null : (
        <form
          className="mt-5 border-t border-sb-iron pt-5"
          onKeyDown={submitOnModEnter}
          onSubmit={event => void handleSubmit(event)}
        >
          <label
            className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-sb-silver"
            htmlFor="task-update-text"
          >
            Add a task update
          </label>
          <textarea
            id="task-update-text"
            aria-label="Task update text"
            className="min-h-20 w-full resize-y rounded border border-sb-iron bg-sb-surface2 px-3 py-2 font-sans text-[13px] leading-relaxed text-sb-frosted outline-none transition-colors placeholder:text-sb-silver/60 hover:border-sb-ironlit focus-visible:border-sb-accent disabled:cursor-not-allowed disabled:opacity-40"
            disabled={isSubmitting}
            placeholder="A decision, scope change, or why something changed"
            value={draft}
            onChange={event => setDraft(event.target.value)}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-[13px] text-sb-silver">
              Time-stamped by ShipBench. Keep timeless details in the
              description. Ctrl+Enter (⌘+Enter on Mac) adds it.
            </p>
            <button
              className="inline-flex h-9 items-center gap-2 rounded bg-sb-accent px-3 text-[13px] font-semibold text-sb-canvas transition-colors hover:bg-sb-accent-hover active:bg-sb-accent-pressed disabled:cursor-not-allowed disabled:opacity-40"
              type="submit"
              disabled={!canSubmit}
            >
              <RxPlus aria-hidden="true" className="h-3.5 w-3.5" />
              {isSubmitting ? 'Adding…' : 'Add task update'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/**
 * A Task Update's identity. Core keeps an entry's timestamp across edits, so it
 * outlives index shifts. `occurrence` separates entries that share a timestamp,
 * which only a hand-written file produces.
 */
interface UpdateRef {
  timestamp: string;
  occurrence: number;
}

function updateRef(comments: TaskComment[], index: number): UpdateRef {
  const timestamp = comments[index]?.timestamp ?? '';
  const occurrence = comments
    .slice(0, index)
    .filter(comment => comment.timestamp === timestamp).length;
  return { timestamp, occurrence };
}

function findUpdate(comments: TaskComment[], ref: UpdateRef): number {
  let seen = 0;
  return comments.findIndex(
    comment => comment.timestamp === ref.timestamp && seen++ === ref.occurrence,
  );
}

function updateKey(ref: UpdateRef): string {
  return `${ref.timestamp}#${ref.occurrence}`;
}

function SelectField({
  readOnly,
  value,
  ariaLabel,
  options,
  emptyOption,
  statusMarker,
  readValue,
  onValueChange,
}: {
  readOnly: boolean;
  value: string;
  ariaLabel: string;
  options: SelectOption[];
  emptyOption?: { label: string };
  statusMarker?: boolean;
  readValue: string;
  onValueChange: (value: string) => void;
}) {
  if (readOnly) {
    return <ReadonlyValue>{readValue}</ReadonlyValue>;
  }
  return (
    <Select
      value={value}
      ariaLabel={ariaLabel}
      options={options}
      emptyOption={emptyOption}
      statusMarker={statusMarker}
      onValueChange={onValueChange}
    />
  );
}

function ReadonlyValue({ children }: { children: React.ReactNode }) {
  return (
    <span className="min-h-9 rounded border border-sb-iron bg-sb-surface2 px-3 py-2 font-mono text-[12px] text-sb-frosted">
      {children}
    </span>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-sb-silver">
        {label}
      </span>
      {children}
    </div>
  );
}

function TitleInput({
  readOnly,
  value,
  onChange,
}: {
  readOnly: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  const {
    value: draft,
    setValue: setDraft,
    changedOnDisk,
    reset,
    keepDraft,
  } = useDraft(value);
  const noticeRef = useRef<HTMLDivElement>(null);

  if (readOnly) {
    return (
      <h1 className="font-sans text-xl font-semibold text-sb-frosted">
        {value}
      </h1>
    );
  }

  return (
    <>
      <input
        className="sb-editor w-full bg-transparent font-sans text-xl font-semibold text-sb-frosted outline-none placeholder:text-sb-silver"
        aria-label="Task title"
        value={draft}
        onBlur={event => {
          // The title saves on blur, so tabbing to the notice's buttons must
          // not save the draft they are about to decide on.
          if (
            event.relatedTarget instanceof Node &&
            noticeRef.current?.contains(event.relatedTarget)
          ) {
            return;
          }
          const next = draft.trim();
          if (next && draft !== value) {
            onChange(next);
            reset(next);
          }
        }}
        onChange={event => setDraft(event.target.value)}
      />
      {changedOnDisk ? (
        <ChangedOnDiskNotice
          ref={noticeRef}
          className="mt-3"
          message={`The title changed on disk to “${value}” while you were typing. Leaving the field saves yours.`}
          loadLabel="Use new title"
          onLoad={() => reset()}
          onKeep={keepDraft}
        />
      ) : null}
    </>
  );
}

function ChangedOnDiskNotice({
  ref,
  className = 'mb-3',
  message,
  loadLabel,
  onLoad,
  onKeep,
}: {
  ref?: React.Ref<HTMLDivElement>;
  className?: string;
  message: string;
  loadLabel: string;
  onLoad: () => void;
  onKeep: () => void;
}) {
  const buttonClass =
    'font-mono text-[12px] text-sb-silver transition-colors hover:text-sb-frosted focus-visible:text-sb-frosted';
  // Keeps focus in the editor on click, so the title input's blur-to-save
  // doesn't fire before the choice is made.
  const keepFocus = (event: React.MouseEvent) => event.preventDefault();
  // Either choice removes the notice, so a keyboard user who tabbed here goes
  // back to the editor they came from rather than to the page body.
  const editor = useRef<HTMLElement | null>(null);
  const choose = (action: () => void) => () => {
    action();
    editor.current?.focus();
  };

  return (
    <div
      ref={ref}
      role="alert"
      onFocus={event => {
        const from = event.relatedTarget;
        if (
          from instanceof HTMLElement &&
          !event.currentTarget.contains(from)
        ) {
          editor.current = from;
        }
      }}
      className={`${className} flex flex-wrap items-start gap-x-3 gap-y-2 rounded-md border border-sb-iron border-l-2 border-l-sb-warning bg-sb-surface2 px-3.5 py-3`}
    >
      <RxExclamationTriangle
        aria-hidden="true"
        className="mt-0.5 h-4 w-4 shrink-0 text-sb-warning"
      />
      <p className="min-w-0 flex-1 font-mono text-[12px] leading-5 text-sb-frosted">
        {message}
      </p>
      <div className="flex shrink-0 gap-3">
        <button
          className={buttonClass}
          type="button"
          onMouseDown={keepFocus}
          onClick={choose(onLoad)}
        >
          {loadLabel}
        </button>
        <button
          className={buttonClass}
          type="button"
          onMouseDown={keepFocus}
          onClick={choose(onKeep)}
        >
          Keep mine
        </button>
      </div>
    </div>
  );
}

/**
 * Sets, rewords, and clears a task's flag. Flagging takes one click and needs
 * no reason; the reason is edited in place afterwards and saved on blur, like
 * the other metadata inputs. A blank reason saves as a bare flag rather than
 * clearing it, because clearing is its own explicit action.
 */
function FlagField({
  readOnly,
  flag,
  raised,
  onChange,
}: {
  readOnly: boolean;
  flag: TaskFlag | null;
  /** False on a done task, where a flag is most likely one nobody cleared. */
  raised: boolean;
  onChange: (flag: TaskFrontmatter['flag']) => void;
}) {
  const reason = flag?.reason ?? '';
  const [draft, setDraft] = useState(reason);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusOnFlag = useRef(false);
  const inputId = useId();

  useEffect(() => {
    setDraft(reason);
  }, [reason]);

  useEffect(() => {
    if (flag && focusOnFlag.current) {
      focusOnFlag.current = false;
      inputRef.current?.focus();
    }
  }, [flag]);

  if (readOnly) {
    if (!flag) return null;
    return (
      <Field label="Flag">
        <FlagBox raised={raised}>
          <span className="min-w-0 break-words px-3 py-2 text-[13px] text-sb-frosted">
            {flag.reason ?? 'Flagged'}
          </span>
        </FlagBox>
      </Field>
    );
  }

  if (!flag) {
    return (
      <Field label="Flag">
        <button
          className="inline-flex h-9 items-center justify-center gap-2 rounded border border-sb-iron text-[13px] font-medium text-sb-silver transition-colors hover:border-sb-silver hover:bg-sb-surface2 hover:text-sb-frosted"
          type="button"
          onClick={() => {
            focusOnFlag.current = true;
            onChange(true);
          }}
        >
          <RxExclamationTriangle aria-hidden="true" className="h-3.5 w-3.5" />
          Flag for attention
        </button>
      </Field>
    );
  }

  const commit = () => {
    const next = draft.trim();
    if (next === reason) return;
    onChange(next || true);
  };

  return (
    <div className="grid gap-1.5">
      <label
        className="font-mono text-[11px] uppercase tracking-[0.14em] text-sb-silver"
        htmlFor={inputId}
      >
        Flag
      </label>
      <FlagBox raised={raised}>
        <input
          ref={inputRef}
          id={inputId}
          className="h-9 min-w-0 flex-1 bg-transparent px-3 text-[13px] text-sb-frosted outline-none placeholder:text-sb-silver"
          placeholder="Reason (optional)"
          value={draft}
          onBlur={commit}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              event.stopPropagation();
              setDraft(reason);
            }
          }}
        />
        <button
          className="shrink-0 px-3 font-mono text-[12px] text-sb-silver transition-colors hover:text-sb-frosted focus-visible:text-sb-frosted"
          type="button"
          // Keeps the input's blur from saving a draft the clear is about to drop.
          onMouseDown={event => event.preventDefault()}
          onClick={() => onChange(undefined)}
        >
          Clear
        </button>
      </FlagBox>
    </div>
  );
}

function FlagBox({
  raised,
  children,
}: {
  raised: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex min-h-9 items-center rounded border border-sb-iron bg-sb-surface2 transition-colors focus-within:border-sb-silver ${
        raised
          ? 'border-l-2 border-l-sb-warning focus-within:border-l-sb-warning'
          : ''
      }`}
    >
      <RxExclamationTriangle
        aria-hidden="true"
        className={`ml-3 h-3.5 w-3.5 shrink-0 ${raised ? 'text-sb-warning' : 'text-sb-silver'}`}
      />
      {children}
    </div>
  );
}

function MetaInput({
  label,
  readOnly,
  value,
  readValue,
  onChange,
}: {
  label: string;
  readOnly: boolean;
  value: string;
  readValue: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const inputId = useId();

  useEffect(() => {
    setDraft(value);
  }, [value]);

  if (readOnly) {
    return (
      <Field label={label}>
        <ReadonlyValue>{readValue}</ReadonlyValue>
      </Field>
    );
  }

  return (
    <div className="grid gap-1.5">
      <label
        className="font-mono text-[11px] uppercase tracking-[0.14em] text-sb-silver"
        htmlFor={inputId}
      >
        {label}
      </label>
      <input
        id={inputId}
        className="h-9 rounded border border-sb-iron bg-sb-surface2 px-3 font-mono text-[12px] text-sb-frosted outline-none transition-colors hover:border-sb-silver focus:border-sb-silver"
        value={draft}
        onBlur={() => onChange(draft)}
        onChange={event => setDraft(event.target.value)}
      />
    </div>
  );
}
