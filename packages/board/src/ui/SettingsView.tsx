import type { ConfigFile, Task } from '@shipbench/core';
import {
  DEFAULT_HANDOFF,
  HANDOFF_VARIABLES,
  type HandoffKind,
  handoffQuery,
  handoffTemplate,
  renderHandoff,
  taskHandoffValues,
  unknownHandoffPlaceholders,
} from '@shipbench/core/handoff';
import { useEffect, useId, useRef, useState } from 'react';
import { RxExclamationTriangle, RxGear } from 'react-icons/rx';
import { useBoardStore } from '../store/BoardStoreProvider.js';
import { useAutosizeTextarea } from './useAutosizeTextarea.js';
import { useDraft } from './useDraft.js';

const CONFIG_PATH = '.shipbench/config.json';

/**
 * Where a value comes from: the file, a default, or `null` when the host gave
 * no way to read the file.
 */
type ValueSource = 'file' | 'default' | null;

function sourceOf(file: ConfigFile | null, path: readonly string[]) {
  if (!file) return null;
  let node: unknown = file;
  for (const key of path) {
    if (typeof node !== 'object' || node === null || Array.isArray(node)) {
      return 'default';
    }
    if (!Object.hasOwn(node, key)) return 'default';
    node = (node as Record<string, unknown>)[key];
  }
  return 'file';
}

// Fills the `task` preview on a board with no tasks to borrow from.
const EXAMPLE_TASK = {
  slug: 'example-task',
  frontmatter: {
    title: 'Example task',
    status: 'todo',
    priority: 'medium',
  },
} as Pick<Task, 'slug' | 'frontmatter'>;

const HANDOFF_USES: Record<
  HandoffKind,
  { control: string; command: string; after: string }
> = {
  task: {
    control: '“Copy handoff” on a task',
    command: 'shipbench task handoff <slug>',
    after: '',
  },
  next: {
    control: '“Next handoff” in the header',
    command: 'shipbench task handoff',
    after: ' with no slug',
  },
};

export function SettingsView() {
  const config = useBoardStore(state => state.config);
  const configFile = useBoardStore(state => state.configFile);
  const canEdit = useBoardStore(state => state.canEditConfig);

  if (!config) return null;

  return (
    <section className="mx-auto max-w-5xl rounded-md border border-sb-iron bg-sb-canvas">
      <div className="border-b border-sb-iron px-4 py-4">
        <div className="flex items-center gap-2">
          <RxGear aria-hidden="true" className="h-4 w-4 text-sb-silver" />
          <h1 className="font-mono text-[11px] uppercase tracking-[0.18em] text-sb-frosted">
            Settings
          </h1>
        </div>
        <p className="mt-1.5 text-[13px] text-sb-silver">
          {canEdit
            ? `How this project is configured, from ${CONFIG_PATH}. A change here writes that file, ready for you to review and commit like any other edit.`
            : `How this project is configured, from ${CONFIG_PATH}. Change these settings in that file.`}
        </p>
      </div>

      <div className="space-y-10 px-4 py-6">
        <SettingsSection title="Handoffs">
          <HandoffTemplateSetting kind="task" />
          <HandoffTemplateSetting kind="next" />
        </SettingsSection>

        <SettingsSection title="Project">
          <NameSetting />
          <DoneDisplaySetting />
        </SettingsSection>

        <SettingsSection title="Board structure">
          <p className="text-[13px] leading-relaxed text-sb-silver">
            Task files name these values. Renaming or removing one can leave
            tasks uncategorized or failing validation, and can make AGENTS.md,
            recipes, and handoff templates wrong. Change them in{' '}
            <code className="font-mono text-[12px] text-sb-frosted">
              {CONFIG_PATH}
            </code>{' '}
            and update the tasks that use them.
          </p>
          <Setting label="columns" source={sourceOf(configFile, ['columns'])}>
            <ul className="divide-y divide-sb-divider rounded border border-sb-iron">
              {config.columns.map(column => (
                <li
                  key={column.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
                >
                  <span className="font-mono text-[12px] text-sb-frosted">
                    {column.id}
                  </span>
                  <span className="text-[13px] text-sb-silver">
                    {column.label}
                  </span>
                  {column.id === config.default_column ? (
                    <ColumnRole>new tasks</ColumnRole>
                  ) : null}
                  {column.id === config.done_column ? (
                    <ColumnRole>done</ColumnRole>
                  ) : null}
                </li>
              ))}
            </ul>
          </Setting>
          <Setting
            label="default_column"
            source={sourceOf(configFile, ['default_column'])}
            hint="Without it, new tasks land in the first column."
          >
            <ReadValue>{config.default_column}</ReadValue>
          </Setting>
          <Setting
            label="done_column"
            source={sourceOf(configFile, ['done_column'])}
          >
            <ReadValue>{config.done_column}</ReadValue>
          </Setting>
          <Setting
            label="priority.values"
            source={sourceOf(configFile, ['priority', 'values'])}
          >
            <ReadValue>{config.priority.values.join(', ')}</ReadValue>
          </Setting>
          <Setting
            label="priority.default"
            source={sourceOf(configFile, ['priority', 'default'])}
          >
            <ReadValue>{config.priority.default}</ReadValue>
          </Setting>
          <Setting
            label="schema.custom_fields"
            source={sourceOf(configFile, ['schema', 'custom_fields'])}
          >
            {Object.keys(config.schema.custom_fields).length > 0 ? (
              <pre className="overflow-x-auto rounded border border-sb-iron bg-sb-surface2 px-3 py-2 font-mono text-[12px] leading-5 text-sb-frosted">
                {JSON.stringify(config.schema.custom_fields, null, 2)}
              </pre>
            ) : (
              <ReadValue>None</ReadValue>
            )}
          </Setting>
          <Setting label="version" source={sourceOf(configFile, ['version'])}>
            <ReadValue>{String(config.version)}</ReadValue>
          </Setting>
        </SettingsSection>
      </div>
    </section>
  );
}

function HandoffTemplateSetting({ kind }: { kind: HandoffKind }) {
  const config = useBoardStore(state => state.config);
  const configFile = useBoardStore(state => state.configFile);
  const canEdit = useBoardStore(state => state.canEditConfig);
  const updateConfig = useBoardStore(state => state.updateConfig);
  const focusTemplate = useBoardStore(state => state.settingsTemplate);
  const searchQuery = useBoardStore(state => state.searchQuery);
  const flaggedOnly = useBoardStore(state => state.flaggedOnly);
  const previewTask = useBoardStore(
    state =>
      state.tasks.find(task => task.slug === state.settingsPreviewSlug) ??
      state.tasks[0] ??
      null,
  );
  const saved = handoffTemplate(config ?? {}, kind);
  const draft = useDraft(saved);
  const sectionRef = useRef<HTMLDivElement>(null);
  const textareaRef = useAutosizeTextarea(draft.value, canEdit);
  const noticeRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const captionId = useId();

  // A handoff control's link lands on its template, ready to edit.
  useEffect(() => {
    if (focusTemplate !== kind) return;
    sectionRef.current?.scrollIntoView?.({ block: 'start' });
    textareaRef.current?.focus({ preventScroll: true });
  }, [focusTemplate, kind, textareaRef]);

  const unknown = unknownHandoffPlaceholders(kind, draft.value);
  const preview =
    kind === 'task'
      ? renderHandoff(
          draft.value,
          taskHandoffValues(previewTask ?? EXAMPLE_TASK),
        )
      : renderHandoff(draft.value, {
          query: handoffQuery({ search: searchQuery, flagged: flaggedOnly }),
        });
  const previewSubject =
    kind === 'task'
      ? previewTask
        ? `Preview with ${previewTask.frontmatter.title}`
        : 'Preview with an example task'
      : searchQuery || flaggedOnly
        ? "Preview with the board's search and filters"
        : 'Preview';

  const save = (text: string) => {
    if (text === saved) return;
    void updateConfig({ handoff: { [kind]: text } });
  };

  return (
    <div ref={sectionRef} className="scroll-mt-[var(--sb-header-h)] grid gap-3">
      <SettingLabel
        htmlFor={canEdit ? inputId : undefined}
        label={`handoff.${kind}`}
        source={sourceOf(configFile, ['handoff', kind])}
      />
      <p className="text-[13px] leading-relaxed text-sb-silver">
        Copied by {HANDOFF_USES[kind].control} and by{' '}
        <code className="font-mono text-[12px] text-sb-frosted">
          {HANDOFF_USES[kind].command}
        </code>
        {HANDOFF_USES[kind].after}. Fills{' '}
        {HANDOFF_VARIABLES[kind].map((name, index) => (
          <span key={name}>
            {index > 0 ? ', ' : null}
            <code className="font-mono text-[12px] text-sb-frosted">{`{{${name}}}`}</code>
          </span>
        ))}
        .
      </p>

      {canEdit ? (
        <textarea
          ref={textareaRef}
          id={inputId}
          className="min-h-20 w-full resize-y rounded border border-sb-iron bg-sb-surface2 px-3 py-2 font-mono text-[12px] leading-5 text-sb-frosted outline-none transition-colors hover:border-sb-ironlit focus-visible:border-sb-accent"
          spellCheck={false}
          value={draft.value}
          onChange={event => draft.setValue(event.target.value)}
          onBlur={event => {
            // The notice's buttons decide what happens to the draft, so moving
            // to them must not save it first.
            if (
              event.relatedTarget instanceof Node &&
              noticeRef.current?.contains(event.relatedTarget)
            ) {
              return;
            }
            save(draft.value);
          }}
          onKeyDown={event => {
            if (event.key !== 'Escape') return;
            // Escape drops the edit instead of leaving settings.
            event.stopPropagation();
            draft.reset();
          }}
        />
      ) : (
        <pre className="whitespace-pre-wrap break-words rounded border border-sb-iron bg-sb-surface2 px-3 py-2 font-mono text-[12px] leading-5 text-sb-frosted">
          {saved}
        </pre>
      )}

      {draft.changedOnDisk ? (
        <div
          ref={noticeRef}
          role="alert"
          className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-md border border-sb-iron border-l-2 border-l-sb-warning bg-sb-surface2 px-3.5 py-3"
        >
          <p className="min-w-0 flex-1 font-mono text-[12px] leading-5 text-sb-frosted">
            This template changed in config.json while you were editing. Leaving
            the field saves yours.
          </p>
          <div className="flex shrink-0 gap-3">
            <NoticeButton
              onClick={() => {
                draft.reset();
                textareaRef.current?.focus();
              }}
            >
              Use the file's
            </NoticeButton>
            <NoticeButton
              onClick={() => {
                draft.keepDraft();
                textareaRef.current?.focus();
              }}
            >
              Keep mine
            </NoticeButton>
          </div>
        </div>
      ) : null}

      {unknown.length > 0 ? (
        <p className="flex items-start gap-2 font-mono text-[12px] leading-5 text-sb-frosted">
          <RxExclamationTriangle
            aria-hidden="true"
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sb-warning"
          />
          <span>
            {unknown.map(name => `{{${name}}}`).join(', ')}{' '}
            {unknown.length === 1 ? "isn't a variable" : "aren't variables"}{' '}
            this handoff fills, so {unknown.length === 1 ? 'it is' : 'they are'}{' '}
            copied as written.
          </span>
        </p>
      ) : null}

      <figure aria-labelledby={captionId} className="grid gap-1.5">
        <figcaption
          id={captionId}
          className="font-mono text-[11px] uppercase tracking-[0.14em] text-sb-silver"
        >
          {previewSubject}
        </figcaption>
        <pre className="whitespace-pre-wrap break-words rounded border border-dashed border-sb-iron px-3 py-2 font-mono text-[12px] leading-5 text-sb-silver">
          {preview}
        </pre>
      </figure>

      {canEdit && draft.value !== DEFAULT_HANDOFF[kind] ? (
        <button
          className="w-fit font-mono text-[12px] text-sb-silver transition-colors hover:text-sb-frosted focus-visible:text-sb-frosted"
          type="button"
          // Keeps the textarea's blur from saving the draft this replaces.
          onMouseDown={event => event.preventDefault()}
          onClick={() => {
            draft.setValue(DEFAULT_HANDOFF[kind] as string);
            save(DEFAULT_HANDOFF[kind] as string);
          }}
        >
          Use the default template
        </button>
      ) : null}
    </div>
  );
}

function NameSetting() {
  const name = useBoardStore(state => state.config?.name ?? '');
  const configFile = useBoardStore(state => state.configFile);
  const canEdit = useBoardStore(state => state.canEditConfig);
  const updateConfig = useBoardStore(state => state.updateConfig);

  return (
    <TextSetting
      label="name"
      source={sourceOf(configFile, ['name'])}
      hint="The project's display name, shown at the start of the breadcrumb."
      readOnly={!canEdit}
      value={name}
      onSave={async draft => {
        const next = draft.trim();
        return next === name ? true : updateConfig({ name: next });
      }}
    />
  );
}

function DoneDisplaySetting() {
  const max = useBoardStore(state => state.config?.done_display.max ?? 0);
  const doneLabel = useBoardStore(
    state =>
      state.config?.columns.find(
        column => column.id === state.config?.done_column,
      )?.label ?? 'done',
  );
  const configFile = useBoardStore(state => state.configFile);
  const canEdit = useBoardStore(state => state.canEditConfig);
  const updateConfig = useBoardStore(state => state.updateConfig);

  return (
    <TextSetting
      label="done_display.max"
      source={sourceOf(configFile, ['done_display', 'max'])}
      hint={`How many tasks the ${doneLabel} column shows before “Show more”, newest first. 0 or less shows them all.`}
      readOnly={!canEdit}
      inputMode="numeric"
      value={String(max)}
      onSave={async draft => {
        const text = draft.trim();
        // A blank field would otherwise read as 0, which shows every task.
        const next = text === '' ? Number.NaN : Number(text);
        if (next === max) return true;
        return updateConfig({ done_display: { max: next } });
      }}
    />
  );
}

/**
 * A one-line setting saved on blur. A save that fails, which the store reports
 * in a toast, puts the field back to the value on disk.
 */
function TextSetting({
  label,
  source,
  hint,
  readOnly,
  inputMode,
  value,
  onSave,
}: {
  label: string;
  source: ValueSource;
  hint: string;
  readOnly: boolean;
  inputMode?: 'numeric';
  value: string;
  onSave: (draft: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(value);
  const inputId = useId();

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div className="grid gap-1.5">
      <SettingLabel
        htmlFor={readOnly ? undefined : inputId}
        label={label}
        source={source}
      />
      {readOnly ? (
        <ReadValue>{value}</ReadValue>
      ) : (
        <input
          id={inputId}
          className="h-9 max-w-md rounded border border-sb-iron bg-sb-surface2 px-3 font-mono text-[12px] text-sb-frosted outline-none transition-colors hover:border-sb-ironlit focus:border-sb-accent"
          inputMode={inputMode}
          value={draft}
          onChange={event => setDraft(event.target.value)}
          onBlur={() => {
            void onSave(draft).then(saved => {
              if (!saved) setDraft(value);
            });
          }}
          onKeyDown={event => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              event.stopPropagation();
              setDraft(value);
            }
          }}
        />
      )}
      <p className="text-[12px] leading-relaxed text-sb-silver">{hint}</p>
    </div>
  );
}

function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="grid gap-6">
      <div className="flex items-baseline gap-3">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-sb-silver">
          {title}
        </h2>
        <span className="h-px flex-1 bg-sb-divider" />
      </div>
      {children}
    </section>
  );
}

function Setting({
  label,
  source,
  hint,
  children,
}: {
  label: string;
  source: ValueSource;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <SettingLabel label={label} source={source} />
      {children}
      {hint ? (
        <p className="text-[12px] leading-relaxed text-sb-silver">{hint}</p>
      ) : null}
    </div>
  );
}

function SettingLabel({
  label,
  source,
  htmlFor,
}: {
  label: string;
  source: ValueSource;
  htmlFor?: string;
}) {
  const Label = htmlFor ? 'label' : 'span';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label
        className="font-mono text-[12px] text-sb-frosted"
        htmlFor={htmlFor}
      >
        {label}
      </Label>
      {source ? (
        <span
          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
            source === 'file'
              ? 'border-sb-iron text-sb-frosted'
              : 'border-dashed border-sb-iron text-sb-silver'
          }`}
        >
          {source === 'file' ? 'set in config.json' : 'default'}
        </span>
      ) : null}
    </div>
  );
}

function ReadValue({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-mono text-[12px] text-sb-frosted">{children}</span>
  );
}

function ColumnRole({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded border border-sb-iron px-1.5 py-0.5 font-mono text-[10px] text-sb-silver">
      {children}
    </span>
  );
}

function NoticeButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      className="font-mono text-[12px] text-sb-silver transition-colors hover:text-sb-frosted focus-visible:text-sb-frosted"
      type="button"
      // Keeps focus in the textarea so its blur-to-save doesn't decide first.
      onMouseDown={event => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
