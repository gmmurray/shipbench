// Types

// Adapters
export { FsAdapter } from './adapters/fs.js';
export type { TaskAvailabilityOptions } from './availability.js';
// Availability
export {
  listAvailableTasks,
  listBlockedTasks,
} from './availability.js';
// Batch creation
export type {
  CreateTasksOptions,
  CreateTasksResult,
  TaskBatchProblem,
  TaskDraft,
} from './batch.js';
export { createTasks, parseTaskBatch, TaskBatchError } from './batch.js';
export type { ConfigResolution } from './config.js';
export {
  ConfigUpdateError,
  loadConfig,
  readConfigFile,
  resolveConfig,
  updateConfig,
  validateConfig,
} from './config.js';
// Config
export { DEFAULT_CONFIG } from './defaults.js';
// Dependencies
export type {
  TaskDependencyDirection,
  TaskDependencyGraph,
  TaskDependencyGraphNode,
  TaskDependencyGraphOptions,
  TaskDependencyIndex,
  TaskDependencyQuery,
  TaskDependencyQueryNode,
  TaskDependencyQueryOptions,
  TaskDependencyResolution,
} from './dependencies.js';
export {
  buildTaskDependencyGraph,
  createTaskDependencyIndex,
  dependencyStatus,
  queryTaskDependencies,
  resolveTaskDependency,
  taskDependenciesAreSatisfied,
} from './dependencies.js';
// Flag
export type { TaskFlag } from './flag.js';
export { isTaskFlagged, taskFlag } from './flag.js';
// GitHub URLs
export type { GithubRepositoryParts } from './github-url.js';
export { parseGithubRemoteUrl } from './github-url.js';
// Handoff
export type {
  HandoffConfig,
  HandoffKind,
  HandoffQueryFilters,
  HandoffTemplate,
} from './handoff.js';
export {
  DEFAULT_HANDOFF,
  HANDOFF_VARIABLES,
  handoffPlaceholders,
  handoffQuery,
  handoffTemplate,
  handoffTemplateText,
  renderHandoff,
  renderNextHandoff,
  renderTaskHandoff,
  taskHandoffValues,
  unknownHandoffPlaceholders,
} from './handoff.js';
// Init
export type {
  InitProjectOptions,
  InitProjectResult,
  ProjectInitializationState,
  ScaffoldFileStamp,
} from './init.js';
export {
  initProject,
  inspectProjectInitialization,
  ProjectInitializationError,
  readScaffoldStamp,
} from './init.js';
// Layout — the single definition of manual task ordering, shared by core's
// writes and the Board's optimistic updates.
export {
  byCreatedDesc,
  byUpdatedDesc,
  layoutAfterMove,
  layoutWithoutTask,
  orderedTasksForColumn,
} from './layout.js';

// Links between task files
export { taskLinkTargets, tasksLinkingTo } from './links.js';

// Related
export type {
  RelatedDirection,
  RelatedIndexInput,
  RelatedTask,
} from './related.js';
export { createRelatedIndex, relatedSlugs } from './related.js';

// Search
export type {
  TaskSearchField,
  TaskSearchMatch,
  TaskSearchOptions,
  TaskUpdateMatch,
} from './search.js';
export { searchTasks } from './search.js';

// Slug
export { resolveSlugCollision, slugify } from './slug.js';
export type { GetTaskOptions, ListTasksOptions } from './tasks.js';
// Tasks
export {
  ArchiveBlockedError,
  addComment,
  archiveTask,
  createTask,
  deleteComment,
  deleteTask,
  editComment,
  getTask,
  listArchivedTasks,
  listTasks,
  moveTask,
  reorderTask,
  taskFileSlugs,
  UnreadableTaskError,
  unarchiveTask,
  unreadableUpdatesWarning,
  updateTask,
} from './tasks.js';
// Templates
export type {
  TaskTemplate,
  TaskTemplateFields,
  TaskTemplateProblem,
} from './template.js';
export { withTemplateFields } from './template.js';
export { getTaskTemplate, listTaskTemplates } from './templates.js';
export type {
  BoardAPI,
  BoardLayout,
  ColumnDef,
  ConfigChanges,
  ConfigFile,
  ConfigLoadWarning,
  ConfigUpdateResult,
  ConfigWarningCode,
  DoneDisplayConfig,
  LoadConfigOptions,
  PriorityConfig,
  ProjectWarning,
  ReadableStorageAdapter,
  ShipbenchConfig,
  StorageAdapter,
  Task,
  TaskComment,
  TaskFrontmatter,
  TaskReadResult,
  TaskValidationWarning,
  TaskWarningCode,
  UnreadableTaskFile,
  UnreadableUpdates,
} from './types.js';
// Validation
export type {
  ProjectProblem,
  ProjectProblemCode,
  ProjectProblemSeverity,
  ProjectValidationReport,
  ValidateProjectOptions,
} from './validate.js';
export { validateProject } from './validate.js';
