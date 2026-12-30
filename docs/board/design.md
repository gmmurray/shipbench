# Board UI — Design

The Board UI (`@shipbench/board`) is the kanban surface. It is consumed by:

- the CLI (`shipbench board`), which serves it as a static bundle pointed at a local HTTP server, and
- any other host, which embeds it as a React component with its own `BoardAPI`.

The Board never imports adapters or business logic from `@shipbench/core` — only types (`BoardAPI`, `Task`, `ShipbenchConfig`).

## Stack

| Concern | Choice |
|---|---|
| Framework | React 19 |
| Bundler | Vite |
| Styling | Tailwind, dark-only tokens per [docs/design-doctrine.md](../design-doctrine.md) (CSS variables as the seam for a future theme toggle) |
| State | Zustand (single store) |
| Drag and drop | `@dnd-kit/core` + `@dnd-kit/sortable` (manual within-column ordering; see "Task ordering" below) |
| Markdown view | `react-markdown` |
| Markdown edit | Hand-rolled `<textarea>` — monospace, comfortable line-height, tab inserts spaces, auto-expanding height |
| Icons | Radix Icons (`react-icons/rx`) for semantic actions; the doctrine's chevron primitive (local `#sb-chev` symbol) for pointing/gauge marks. The Board has no fold/unfold toggles, so it declares no `#disc`. |
| Toasts | `sonner` |
| Primitives | `@radix-ui/react-*` (dialog, dropdown, tooltip — added as needed) |
| Tests | Vitest + `@testing-library/react` |

No router. No global state library beyond Zustand. No CSS-in-JS.

## Mount API

The Board ships two entry points:

```tsx
// React component — what an embedding host consumes
import { Board } from '@shipbench/board';
<Board api={api} />

// Imperative wrapper — what the CLI's static bundle uses
import { createBoard } from '@shipbench/board';
createBoard(rootElement, { api });
```

`createBoard` is a thin wrapper around `createRoot(rootElement).render(<Board api={api} />)`. Both paths feed the same component and take the same options: `themeControl`, `documentTitle`, and `navigation` (see [Detail mode](#detail-mode)). Each one is for a host that owns the page, so each defaults off.

The package's two entry files split along the same line. `index.tsx` is the library other apps embed, and it touches nothing outside the board. `standalone.tsx` is the page the CLI serves. The board is the whole page there, so it bundles the fonts, applies the stored theme, names the tab, and keeps the open task in the URL. Nothing at runtime tells an embed from a whole page (`window.top === window` holds for any single-page app), so the entry file decides.

### Embedding: sizing the board

By default the Board assumes it owns the browser window: it fills `100vh` and its sticky parts (the header, and the metadata panel in detail mode) stop at the top of the viewport. A host that puts it under its own app bar or inside a panel sets two CSS custom properties instead of overriding the Board's classes:

| Variable | Default | Meaning |
|---|---|---|
| `--sb-viewport-h` | `100vh` | The height the Board treats as its viewport. The root, the canvas, the column area, and the detail panel's maximum height are sized from it. |
| `--sb-sticky-top` | `0px` | How far from the top of the scroll container the Board's sticky parts stop. |

Set them on the element passed to `createBoard`, or on any ancestor of the `<Board>`. The Board declares neither variable itself; the defaults are `var()` fallbacks where each is used, so a value the host sets is never shadowed.

A host with a 56px fixed app bar that scrolls the window:

```css
#board-mount {
  --sb-viewport-h: calc(100dvh - 56px);
  --sb-sticky-top: 56px;
}
```

A host that puts the Board in its own scrolling panel sets `--sb-viewport-h` to the panel's height and leaves `--sb-sticky-top` at `0px`.

Dialogs and toasts still use `position: fixed` against the window: a modal over the whole page and a corner toast both work inside a host.

## State model

A single Zustand store. The API is the writer of truth, but the store is the read surface for the entire UI — search, filters, and selection all operate against the store, never via fresh API calls.

Store shape (sketch):

```ts
{
  config: ShipbenchConfig | null,
  tasks: Task[],
  warnings: TaskValidationWarning[],
  unreadable: UnreadableTaskFile[],
  selectedTaskSlug: string | null,
  taskTrail: string[],              // where the in-app back goes
  searchQuery: string,
  lastSyncedAt: number | null,
  isSyncing: boolean,

  refresh: () => Promise<void>,
  moveTask: (slug, toStatus) => Promise<void>,   // optimistic
  updateTask: (slug, fields, body?) => Promise<void>,  // optimistic
  createTask: (title, fields?, { body?, openForEditing? }) => Promise<void>,  // optimistic
  deleteTask: (slug) => Promise<void>,            // optimistic
  selectTask: (slug | null) => void,   // a card, or the board; new trail
  followTaskLink: (slug) => void,      // pushes the open task
  stepToTask: (slug) => void,          // j/k; keeps the trail
  goBack: () => void,
  setSearchQuery: (q: string) => void,
}
```

### Optimistic updates

Every mutation that goes through `BoardAPI` is optimistic. The GitHub adapter has real network latency; the CLI is local but still async. UX cannot wait.

Pattern for every mutation:

1. Snapshot the slice of state about to change.
2. Apply the change to the store immediately (rendering updates).
3. Fire the API call.
4. On success: reconcile the store with the server response (slugs may have collision suffixes, timestamps will be authoritative).
5. On failure: restore the snapshot, fire a `sonner` toast (`toast.error(...)`), and trigger a transient "errorAt" timestamp on the affected card so its element can run a CSS shake animation.

### Search

Search filters tasks **client-side from the store**, not by re-querying the API. Search input is debounced ~200ms before updating `searchQuery` to avoid re-rendering on every keystroke.

Matching is core's `searchTasks`, imported from the pure `@shipbench/core/search` subpath, so a query means the same thing on the board as in `shipbench task search`: every whitespace-separated term (or double-quoted phrase) must occur, case-insensitively, in the title, a tag, the description, or a Task Updates entry. The board adds the slug, assignee, and flag reason to that corpus because cards print them. The contract itself is in [the spec](../spec.md) under the CLI's **Search** heading; `searchBoardTasks` in `store/boardSearch.ts` is the board side.

Search hides cards and never reorders them. Columns keep their layout order, and the done column keeps its time sort, but its display cap is lifted while a query or the flagged filter is active.

**Match context.** A card that matched only because of its content says so. When any term is missing from what the card already shows (title, slug, flag reason, assignee, tags), the card adds a "Found in" block below its chips: the description snippet, or else the first matching Update's excerpt with its timestamp, then "Also in N Task Updates" for the rest. Updates show a timestamp and never a "current" label. The card's column is the task's present state, and an Update records what was said at the time.

**Search never reaches the archive.** Archived tasks (`tasks/archive/`) are not loaded on the board's hot path, so they cannot match. The zero-results state names what search covers, says archived tasks aren't searched, and links into the archive view. The archive view's own client-side filter runs the same search over the archive it has already fetched, with the saved status added to the corpus, and shows the same match context. The archive view fetches `listArchivedTasks` lazily on first open and lists by `updated` desc — the same sort key as the done column, so the capped done column and the archive read as one continuous timeline (deliberately no `archived_at` field; Git records filing time).

## Sync model

Three triggers, one effect — all converge on `store.refresh()`:

- **Polling**: every 60s when the tab is visible. Pause when hidden.
- **On-focus**: `visibilitychange` → "visible" immediately calls `refresh()`. This handles the case where the developer leaves the board to edit a task via CLI or agent, then returns.
- **Manual**: a "Sync" button in the header. Shows `Synced 2m ago` (relative time), click forces `refresh()`.

If `BoardAPI.onTasksChanged` is defined (the CLI's local-server case), it **replaces** the 60s polling — file watcher events drive `refresh()` directly. Focus and manual still apply.

`lastSyncedAt` is updated on every successful refresh and is the only "freshness" indicator.

## Layout

### Header (always present)

A single sticky row across the top of the Board. Breadcrumb on the left, toolbar on the right:

```
┌─────────────────────────────────────────────────────────────────┐
│ {project-name} › Tasks   [search] [Settings] [Synced 2m] [+ New]│
└─────────────────────────────────────────────────────────────────┘
```

The toolbar's full order is search, Flagged, Next handoff, Archive (or the Read only badge), Settings, Sync, New task, and the theme toggle.

- `{project-name}` is `config.name` — every project has one (required field in `ShipbenchConfig`). Clicking it has no effect (it's the root identity, not a navigation step).
- "Tasks" is the only intermediate segment. When detail mode, the archive view, or the settings view is open it's clickable and returns to the board.
- No ShipBench-branded chrome inside the Board — host (the CLI's tab title, or an embedding page) carries the umbrella identity. Keeps the Board embed-friendly without theming conflicts.

### Board mode (default)

```
┌─────────────────────────────────────────────────────────────────┐
│ Header (above)                                                  │
├─────────────────────────────────────────────────────────────────┤
│ ┌──── To Do ───┐ ┌── In Progress ─┐ ┌──── Done ───┐ ┌── Uncat ─┐│
│ │              │ │                │ │             │ │ (only if││
│ │              │ │                │ │             │ │ needed) ││
│ └──────────────┘ └────────────────┘ └─────────────┘ └─────────┘│
└─────────────────────────────────────────────────────────────────┘
```

Columns are rendered from `config.columns`. The Uncategorized column appears at the trailing edge **only when** at least one task has an unrecognized status — never empty.

An Unreadable column appears at the **leading** edge only when a task file's frontmatter did not parse (`TaskReadResult.unreadable`). Such a file has no title, status, or position, so it renders as a read-only card, not a `Task`: the slug and path, the reason in `warning`, and the frontmatter verbatim in a `pre` — not through `Markdown`, which would hide the markup that broke the parse. It leads rather than trails because the file is otherwise absent from the board, and a column past the fold would leave it just as unseen. It is not a drop target. The archive view lists unreadable archived files the same way. Repair happens in the file; the next read turns the card back into a task.

### New task dialog

Title, status, and priority. When the host provides `BoardAPI.listTemplates` and the project has templates, a Template select appears above status, defaulting to None. The dialog asks for the list each time it opens, so a new file shows up without a reload or a file watcher.

- **Picking a template** fills in status and priority. A value the user picked stays, and so does the column whose own add button opened the dialog. The template's assignee and tags are applied on create. The precedence is core's `withTemplateFields`, from the pure `@shipbench/core/template` subpath.
- **After creating from a template**, the new task opens with its description in edit mode. That waits for the saved task, because the optimistic one has a temporary slug. It's skipped if the create fails, or if the user has opened something else or has unsaved text by then.
- **Add another** keeps the dialog and the template, and opens nothing.
- **A template that can't be used** is listed but disabled, with its path and the reason below the select.

### Flags

A task's `flag` (see [the spec](../spec.md), **Flags**) asks for attention without moving the task, so the board has to make it hard to miss in any column. Every reading of the field goes through `taskFlag` from the pure `@shipbench/core/flag` subpath, the same function behind `task list --flagged`.

- **Card.** A flagged card takes the doctrine's semantic carriers for `warning` (needs attention): a left border and an `RxExclamationTriangle` glyph, with the reason as secondary text under the slug (`Flagged` when there is none). On a card in `done_column` the flag is most likely one nobody cleared, so it stays visible but neutral: silver glyph, no border.
- **Column header.** A non-done column with flagged cards shows a warning-glyph count beside its task count, so a flag scrolled below the fold is still noticed.
- **Header toggle.** A `Flagged N` toggle (live, non-done flags) narrows the board to flagged tasks on top of any search. It appears only while something is flagged or the filter is on, and is hidden in the archive view. Filtering lifts the done cap just as search does.
- **Detail.** The meta pane's Flag field flags a task in one click without asking for a reason, edits the reason in place (saved on blur, like the other metadata inputs), and clears it with an explicit Clear. A blank reason saves as a bare flag rather than clearing, because clearing is its own action. Read-only hosts show the flag with no controls, and hide the field when there is no flag.

Clearing goes over the wire as `null`: `JSON.stringify` drops an `undefined` key, which would leave the field untouched, so the standalone client sends `null` and the CLI's board server turns it back into `undefined`. The same applies to clearing priority and assignee.

### Handoffs

The Board copies a project's handoff text (see [the spec](../spec.md), **`handoff`**) with the same renderer `shipbench task handoff` uses, imported from the pure `@shipbench/core/handoff` subpath. It reads the templates from `getConfig()`, so a host needs no extra method, and falls back to the defaults when a hand-built config has no `handoff` block.

- **Detail.** "Copy handoff" sits at the end of the detail view's top row and renders the `task` template for the open task. It shows in read-only hosts too, since copying writes nothing.
- **Header.** "Next handoff" renders the `next` template. Its `{{query}}` carries what narrows the board: the search query (which makes it a `task search` command) and the Flagged toggle (`--flagged`). It is hidden in detail mode, the archive view, and the settings view, so only one handoff control shows at a time.
- **Template link.** Each copy control carries a pencil button joined to it that opens the settings view at its template, focused for editing. That is where "how do I change this text?" comes up.
- **Feedback.** Both copy to the clipboard and confirm with a `success` toast, or an `error` toast when the clipboard refuses.

Cards carry no handoff action. A card's face is for reading the board, and one more hover control there would crowd the drag handle and the open-on-click target. The detail view is one click away.

The board's search also matches the slug, flag reason, and assignee that a card prints, which `task search` does not, so a query that only matched one of those returns fewer tasks from the CLI than the board showed.

### Settings

The settings view shows how the project is configured and edits the settings that can't break tasks. "Settings" in the header opens it, in read-only hosts too; it swaps into the canvas like the archive view, extends the breadcrumb with "Settings", and closes on Escape or the "Tasks" segment. Like the archive, it has no history entry of its own. Search, the Flagged toggle, and Next handoff hide while it is open.

Every value is labeled with its config key and whether `config.json` sets it or it is a default. That needs the file as written, which `getConfig()` can't give, so it comes from the optional `BoardAPI.getConfigFile()`, re-read on every `refresh()`. A host without it gets the values with no source label. Because `refresh()` runs on the change feed, a hand edit to `config.json` shows up while the view is open.

Three sections:

- **Handoffs.** `handoff.task` and `handoff.next`, each edited as plain text in a textarea, with the variables its kind fills, a warning naming any placeholder it doesn't fill (`unknownHandoffPlaceholders`), and a live preview rendered by `@shipbench/core/handoff`. The `task` preview fills from the task open when settings opened, or the first task, or an example; the `next` preview uses the board's current search and Flagged filter. The preview is the same render "Copy handoff" and `shipbench task handoff` produce. "Use the default template" restores the default text and saves it as given.
- **Project.** `name` and `done_display.max` as plain inputs.
- **Board structure.** Columns (marking the new-task and done columns), `default_column`, `done_column`, priorities, custom fields, and `version`, read-only, with a line saying what changing them affects and that `config.json` is where to do it.

Editable fields follow the metadata save model: they save on blur (Enter commits a one-line input, Escape drops the edit), and a refused write shows an `error` toast and puts the field back. A template whose value changes on disk while it holds unsaved text shows the same changed-on-disk notice as the title editor. Writes go through the optional `BoardAPI.updateConfig()`, whose result replaces both the config and the file the view reads. A host without it, or a `readOnly` host, gets every field as read-only text. Core decides what may change: see [the spec](../spec.md), **Who edits it**.

### Detail mode

A Linear-style in-place swap. The header stays; the board area becomes the detail surface. The breadcrumb in the header extends with the task title:

```
┌─────────────────────────────────────────────────────────────────┐
│ {project-name} › Tasks › Setup Auth   [search] [+ New] [Synced] │
├──────────────────────────────────────────┬──────────────────────┤
│ Left ~70% — Markdown working area        │ Right ~30% — Meta    │
│                                          │                      │
│   [View: rendered]                       │ Status:   [dropdown] │
│                                          │ Flag:     [reason]   │
│      or                                  │ Priority: [dropdown] │
│   [Edit: monospaced textarea]            │ Assignee: [input]    │
│                                          │ Tags:     [chips]    │
│                                          │                      │
│                                          │ Created: 2 days ago  │
└──────────────────────────────────────────┴──────────────────────┘
```

Detail mode is driven by `selectedTaskSlug` — there is no internal route.

**The trail.** Following a link from one task to another (in a description, a Task Update, or the Related list) pushes the open task onto `taskTrail`. While the trail holds a live task, a "Back to *<that task's title>*" button sits beside "Back to board" and returns to it. The trail follows these rules:

- Opening a card starts a new trail. "Back to board", ESC, the breadcrumb, and opening the archive clear it.
- j/k replaces the open task and keeps the trail, so back doesn't retrace j presses.
- A link to a task already in the trail goes back to it, so A → B → A doesn't grow the trail.
- Back skips a task in the trail that has since been archived or deleted, so it never lands on "Task no longer exists".
- Every move passes the same unsaved-text guard as any other way out of a task.

**The host hook.** `navigation` (`BoardNavigation`) lets a host keep the open task in its own URL. By default a library host passes nothing, and the board never reads or writes `window.history` or the URL. A test checks this. A host that passes `navigation` can supply any of these:

- `initialTaskSlug` and `initialTrail`: where to start. If no live task has that slug once tasks load, the board opens instead and reports it as a replace, so a stale deep link doesn't open on "Task no longer exists".
- `onSelectedTaskChange(slug, { push, trail })`: called after the board's own navigation. `push` is true for a new place (a card, a link, the board) and false for a replacement (j/k, or the open task archived or deleted). It is never called for a change the host asked for.
- `subscribe(select)`: the host calls `select(slug, trail?)` when its location changes, such as on `popstate`.
- `back(steps)`: when present, the in-app back calls it instead of walking the trail itself, and the host answers through `subscribe`. Both backs read one trail, so they can't disagree.

`standalone.tsx` connects all four to `history` through `historyNavigation.ts`. The open task is `?task=<slug>`, so a reload or a copied local link reopens it. Each entry stores its trail in `history.state`, so browser back and forward restore the in-app back too. The URL has already changed by the time `popstate` fires, so declining the unsaved-text prompt pushes the open task's entry back; otherwise the URL and the screen would disagree. The archive view gets no history entry of its own: opening it from a task is reported as going to the board.

The left pane renders parsed Task Updates below the editable description as a separate chronological timeline. Each entry shows a locally formatted timestamp in mono, exposes the exact ISO 8601 value on hover, and renders its Markdown text in the normal reading face. The Board does not merge Task Updates back into the description editor. In writable mode, a compact composer appends through `BoardAPI.addComment`, and per-entry controls edit text or confirm deletion through zero-based indices. Core supplies and preserves the authoritative timestamp. Read-only hosts render no mutation controls.

When core reports the section as unreadable (`Task.unreadableUpdates`), the pane shows that instead of an empty timeline: the count reads `unreadable`, the reason is announced as an alert, and the preserved text is displayed verbatim in a `pre` — not through `Markdown`, because rendering it would hide the markup that broke the parse. The composer is hidden, matching core's refusal to mutate the section until it parses, and the read-only shortcut that hides an empty section does not apply. Repair happens in the task file; the Board's job here is to make sure someone knows to open it.

**Closing the detail:** ESC, or clicking the "Tasks" segment in the header breadcrumb. No outside-click — there is no "outside" since the detail fills the board area. No close X in a corner either; the breadcrumb is the discoverable back affordance.

### Markdown links

Descriptions and Task Updates render through one `Markdown` component (`ui/Markdown.tsx`), so both surfaces behave identically. `urlTransform` stays at react-markdown's default — task bodies are whatever a repository holds, so that sanitization matters — and every decision happens in the `a` override, after it.

Task bodies mostly link to files in the same repo, written relative for someone reading the raw Markdown next to a checkout. `utils/links.ts` resolves those to repo-root-relative paths. The convention fixes the base: task files live at `.shipbench/tasks/<slug>.md`. Bare paths (`apps/site/index.astro`) are the one ambiguity — Markdown says file-relative, authors mean repo root, and repo root is what the Board uses. The exception is a bare `<slug>.md` or `archive/<slug>.md`, the form task bodies use to link to each other: it is read as a task slug first and falls back to the repo-root path when no task has that slug.

A link to a task names a slug, not a location. Slugs are unique across `tasks/` and `tasks/archive/`, and archiving moves a file without rewriting anyone's links, so the Board checks the slug against the live tasks and the response's `archivedSlugs` rather than trusting the directory in the href.

Five outcomes:

| Link | Behaviour |
|---|---|
| A live task, in any task-link form | Opens that task in place via `followTaskLink`, which pushes the open one onto the trail — no host involvement |
| An archived task | Treated as a repo file at `.shipbench/tasks/archive/<slug>.md`, where the file is now. The Board does not open archived tasks |
| Repo file | `BoardAPI.resolveRepoLink(path)` names the destination; opens in a new tab |
| External `http(s)` | New tab, `rel="noopener noreferrer"`, href untouched |
| In-page anchor | Default behaviour |

`resolveRepoLink` is optional, like `onTasksChanged`. A host with a web view of the repository can return a URL there. The CLI board omits it — the files are on disk, but an editor deep link assumes an editor and serving them would turn the board server into an arbitrary-repo-file server. Without it, repo links render as plain visible paths, which is honest and still readable.

## Error model

| Failure | UX |
|---|---|
| Optimistic mutation rejected by API | Revert store, toast (`sonner`), shake the affected card or field |
| `refresh()` fails | Toast, leave `lastSyncedAt` untouched, show stale data |
| Initial `getConfig` / `listTasks` fails | Full-screen retry state, not a toast |

## Accessibility

- dnd-kit's keyboard sensor is enabled (space to pick up, arrows to move, space to drop).
- All Radix primitives keep their default focus behavior.
- ESC closes the detail view.
- Color contrast on dark tokens must meet AA at minimum.

## Non-goals (for now)

- URL routing inside Board. The Board never touches the URL or history itself. A host that owns the page may, through `navigation`, and the CLI's page does.
- Filter UI beyond search. Status filter via column visibility, no priority/assignee filters in v1.
- A rich-text editor for the body — `react-markdown` + plain textarea suffices.
- Bulk operations (multi-select, mass move).
- Realtime collaboration. Solo-developer scope.

## Task ordering

Tasks are manually orderable within each column. Order is stored centrally in the machine-managed `.shipbench/layout.json` file — not in human-owned config or per-task frontmatter — so the column's order can be read from a single place and dragging never requires rewriting N task files.

```jsonc
{
  "todo": ["setup-auth", "build-landing"],
  "in-progress": ["design-board"]
}
```

Core reads `layout.json` when present, falls back to the legacy `config.layout` field, then to `{}`. A missing file is valid: unlisted tasks use the deterministic fallback order. The first layout write migrates a legacy config by creating `layout.json` and removing only the old `layout` key. Users may gitignore the file for machine-local ordering, accepting that fresh clones will use fallback order.

**Render rules:**

- Tasks whose status matches a column AND whose slug appears in `layout[columnId]` render in that order.
- Tasks with that status but no layout entry render below, sub-sorted by `created` desc (stable tiebreak).
- The Uncategorized column ignores `layout` entirely; tasks render by `created` desc (inbox semantic).
- Slugs in `layout` that don't correspond to any task on disk are ignored at render time and pruned on the next write that touches that column.
- The configured done column is time-sorted by `updated` desc and never records manual order. Drops into done still update task status, while every layout write eagerly removes any existing `layout[done_column]` entry.

**Why centralized in `layout.json` instead of config or per-task frontmatter:**

- One write per reorder, not N.
- A column's order can be inspected and edited as one structure.
- Layout is board-level metadata, not task-level — it travels with the board, not the task.

**Trade-off — non-atomic cross-column moves.** A cross-column drag both flips the task's `status` (a task-file write) AND updates `layout.json`. The two are sequential, not atomic. If the second write fails after the first succeeds, the on-disk state is partial; the store rolls back its optimistic state and toasts an error, but the user will need to manually correct the partial write. For solo dev with `FsAdapter`, this is exceedingly rare.

**Why this came out of the "must resolve before launch" question.** An earlier draft of this doc deferred the ordering decision, noting that adding a model later (manual order vs. `blocked_by` semantic dependencies) is destructive — boards populated before the change would need migration. The decision was made: manual order via `layout`, with `blocked_by` deferred. Two tasks with identical status + priority that have a meaningful ordering (e.g. dependent work) need *some* way to express it, and a manual order is simpler to implement and reason about than auto-derived dependency order.

## Known UX limitations (deferred, not blockers)

These are deliberate gaps in the first cut. Worth revisiting once we've used the board against real projects for a few weeks.

- **Assignee field is a freeform text input.** Per spec, assignee is "useful for distinguishing human vs. agent work" — a label, not an account reference. Freeform is technically correct, but the lack of any guidance or autocomplete makes it feel unexpected when users land on the detail view. A small helper line and autocomplete from values already used on the board would close the gap.
- **Tags are a comma-separated text input.** Works, but offers no visual affordance that commas are the delimiter. Options: a labeled hint, or a proper chip input (type, press comma/Tab/Enter to commit, backspace to remove).
- **Horizontal scroll on the board only via scrollbar.** Users will likely expect click-and-drag to pan across columns. Easy add via a wheel/pointer handler that pans when the drag isn't over a card.

## Build plan

1. **Scaffold**: Tailwind config with dark tokens, install runtime deps.
2. **Zustand store**: state shape, `refresh()`, optimistic mutation helpers, snapshot/rollback utility.
3. **Board view**: column layout from config, card components, dnd-kit wired to optimistic `moveTask`.
4. **Detail view**: in-place swap on `selectedTaskSlug`, breadcrumbs, 70/30 layout, markdown view/edit toggle, metadata sidebar wired to optimistic `updateTask`.
5. **Header**: search input (debounced), sync button + relative time, "+ New task" affordance.
6. **Sync wiring**: polling + visibilitychange + manual, `onTasksChanged` short-circuit when available.
7. **Toast + shake error path**: shared mutation wrapper, sonner setup, CSS shake animation.
8. **`createBoard` wrapper**: imperative entry for the CLI's static bundle.
9. **CLI integration**: `shipbench board` serves the static bundle, runs a local HTTP server over the `BoardAPI` contract, watches `.shipbench/tasks/` for `onTasksChanged`.
