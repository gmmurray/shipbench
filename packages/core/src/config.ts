import { DEFAULT_CONFIG } from './defaults.js';
import type {
  BoardLayout,
  ConfigChanges,
  ConfigFile,
  ConfigUpdateResult,
  LoadConfigOptions,
  ReadableStorageAdapter,
  ShipbenchConfig,
  StorageAdapter,
} from './types.js';

const CONFIG_PATH = '.shipbench/config.json';
const LAYOUT_PATH = '.shipbench/layout.json';

function assertLayoutShape(value: unknown): BoardLayout {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Layout must contain a JSON object.');
  }

  for (const [column, slugs] of Object.entries(value)) {
    if (!Array.isArray(slugs) || slugs.some(slug => typeof slug !== 'string')) {
      throw new Error(`Layout entry "${column}" must be an array of slugs.`);
    }
  }

  return value as BoardLayout;
}

/**
 * Resolves whichever layout source applies and reduces it to something safe
 * to hand to the rest of config loading: valid shape, and every key naming a
 * real column. Both problems are recoverable — manual ordering is a
 * convenience, so a bad shape or a stale key (e.g. a column renamed in
 * config.json without layout.json catching up) degrades to a warning and a
 * deterministic fallback instead of failing the whole config load.
 */
function resolveLayout(
  raw: string | null,
  legacyLayout: BoardLayout | undefined,
  columnIds: ReadonlySet<string>,
  options: LoadConfigOptions,
): BoardLayout {
  const source = raw === null ? CONFIG_PATH : LAYOUT_PATH;

  let shaped: BoardLayout;
  try {
    shaped =
      raw === null
        ? assertLayoutShape(legacyLayout ?? {})
        : assertLayoutShape(JSON.parse(raw));
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Invalid layout.';
    options.onWarning?.({
      path: source,
      code: 'layout-unparseable',
      message: `${detail} Manual ordering was ignored; using deterministic fallback order.`,
    });
    return {};
  }

  const unknownKeys = Object.keys(shaped).filter(key => !columnIds.has(key));
  if (unknownKeys.length === 0) return shaped;

  const pruned: BoardLayout = {};
  for (const [key, slugs] of Object.entries(shaped)) {
    if (columnIds.has(key)) pruned[key] = slugs;
  }
  options.onWarning?.({
    path: source,
    code: 'layout-column-unknown',
    message: `Layout key(s) ${unknownKeys.map(key => `"${key}"`).join(', ')} do not match any configured column. Manual ordering for ${unknownKeys.length === 1 ? 'that column' : 'those columns'} was ignored; using deterministic fallback order there.`,
  });
  return pruned;
}

function deepMerge<T extends object>(defaults: T, overrides: Partial<T>): T {
  const result = { ...defaults };

  for (const key of Object.keys(overrides) as Array<keyof T>) {
    const val = overrides[key];
    if (
      val !== undefined &&
      typeof val === 'object' &&
      val !== null &&
      !Array.isArray(val) &&
      typeof result[key] === 'object' &&
      result[key] !== null &&
      !Array.isArray(result[key])
    ) {
      result[key] = deepMerge(
        result[key] as Record<string, unknown>,
        val as Record<string, unknown>,
      ) as T[keyof T];
    } else if (val !== undefined) {
      result[key] = val as T[keyof T];
    }
  }

  return result;
}

/**
 * The user's config over `DEFAULT_CONFIG`, without layout: `layout` is left as
 * the default `{}` for the caller to resolve.
 */
function mergeWithDefaults(
  userConfig: Partial<ShipbenchConfig>,
): ShipbenchConfig {
  const { layout: _layout, ...configOverrides } = userConfig;
  // Clone defaults so callers can mutate the result without poisoning the
  // shared DEFAULT_CONFIG reference.
  const config = deepMerge(structuredClone(DEFAULT_CONFIG), configOverrides);

  if (!Object.hasOwn(userConfig, 'default_column')) {
    const firstColumn = Array.isArray(config.columns)
      ? config.columns[0]
      : null;
    config.default_column = firstColumn?.id ?? DEFAULT_CONFIG.default_column;
  }

  return config;
}

/**
 * How far config resolution got. `unreadable` means config.json is not a JSON
 * object; `invalid` means it is one, but the merged result fails
 * {@link validateConfig}, with one entry in `errors` per problem.
 */
export type ConfigResolution =
  | { kind: 'resolved'; config: ShipbenchConfig; userConfig: object }
  | { kind: 'unreadable'; errors: [Error] }
  | { kind: 'invalid'; errors: string[]; userConfig: object };

/**
 * `loadConfig` without the throw, for a caller that reports every problem
 * instead of stopping at the first. Missing config.json still throws, as a
 * read of any other missing file does.
 */
export async function resolveConfig(
  adapter: ReadableStorageAdapter,
  options: LoadConfigOptions = {},
): Promise<ConfigResolution> {
  const raw = await adapter.readFile(CONFIG_PATH);
  let parsedConfig: unknown;
  try {
    parsedConfig = JSON.parse(raw);
  } catch (error) {
    return {
      kind: 'unreadable',
      errors: [error instanceof Error ? error : new Error(String(error))],
    };
  }
  if (
    typeof parsedConfig !== 'object' ||
    parsedConfig === null ||
    Array.isArray(parsedConfig)
  ) {
    return {
      kind: 'unreadable',
      errors: [new Error('Config must contain a JSON object.')],
    };
  }
  const userConfig = parsedConfig as Partial<ShipbenchConfig>;
  const layoutRaw = await adapter.readFileIfExists(LAYOUT_PATH);
  const legacyLayout = userConfig.layout;
  const config = mergeWithDefaults(userConfig);

  // Layout is sanitized against the columns that just landed above, so a
  // column rename that leaves layout.json pointing at a dead id degrades
  // gracefully instead of tripping the strict checks below.
  const columnIds = new Set(
    Array.isArray(config.columns)
      ? config.columns
          .filter(
            (column): column is { id: string; label: string } =>
              typeof column === 'object' &&
              column !== null &&
              typeof (column as { id?: unknown }).id === 'string',
          )
          .map(column => column.id)
      : [],
  );
  config.layout = resolveLayout(layoutRaw, legacyLayout, columnIds, options);

  const errors = validateConfig(config);
  return errors.length > 0
    ? { kind: 'invalid', errors, userConfig }
    : { kind: 'resolved', config, userConfig };
}

export async function loadConfig(
  adapter: ReadableStorageAdapter,
  options: LoadConfigOptions = {},
): Promise<ShipbenchConfig> {
  const resolution = await resolveConfig(adapter, options);
  if (resolution.kind === 'unreadable') throw resolution.errors[0];
  if (resolution.kind === 'invalid') {
    throw new Error(`Invalid ShipBench config: ${resolution.errors.join(' ')}`);
  }
  return resolution.config;
}

export function validateConfig(config: ShipbenchConfig): string[] {
  const errors: string[] = [];
  const candidate = config as unknown as Record<string, unknown>;

  if (typeof candidate.name !== 'string' || !candidate.name.trim()) {
    errors.push('Config must define a non-empty name.');
  }

  const columns = Array.isArray(candidate.columns) ? candidate.columns : null;
  if (!columns) {
    errors.push('Config columns must be an array.');
  } else if (!columns.length) {
    errors.push('Config must define at least one column.');
  }

  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const [index, column] of (columns ?? []).entries()) {
    if (
      typeof column !== 'object' ||
      column === null ||
      Array.isArray(column)
    ) {
      errors.push(`Column ${index + 1} must be an object.`);
      continue;
    }
    const id = (column as Record<string, unknown>).id;
    const label = (column as Record<string, unknown>).label;
    if (typeof id !== 'string' || !id.trim()) {
      errors.push(`Column ${index + 1} must define a non-empty id.`);
      continue;
    }
    if (typeof label !== 'string' || !label.trim()) {
      errors.push(`Column "${id}" must define a non-empty label.`);
    }
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  for (const id of duplicates) {
    errors.push(`Duplicate column ID "${id}".`);
  }

  const columnIds = seen;
  const defaultColumn = candidate.default_column;
  const doneColumn = candidate.done_column;

  if (typeof defaultColumn !== 'string' || !columnIds.has(defaultColumn)) {
    errors.push(
      `default_column "${String(defaultColumn)}" does not match any column ID.`,
    );
  }

  if (typeof doneColumn !== 'string' || !columnIds.has(doneColumn)) {
    errors.push(
      `done_column "${String(doneColumn)}" does not match any column ID.`,
    );
  }

  const priority =
    typeof candidate.priority === 'object' &&
    candidate.priority !== null &&
    !Array.isArray(candidate.priority)
      ? (candidate.priority as Record<string, unknown>)
      : null;
  const priorityValues =
    priority && Array.isArray(priority.values)
      ? priority.values.filter(
          (value): value is string => typeof value === 'string',
        )
      : null;
  if (
    !priorityValues ||
    priorityValues.length !==
      (priority?.values as unknown[] | undefined)?.length
  ) {
    errors.push('priority.values must be an array of strings.');
  }
  if (
    !priority ||
    typeof priority.default !== 'string' ||
    !priorityValues?.includes(priority.default)
  ) {
    errors.push(
      `Default priority "${String(priority?.default)}" is not in the priority values list.`,
    );
  }

  const doneDisplay =
    typeof candidate.done_display === 'object' &&
    candidate.done_display !== null &&
    !Array.isArray(candidate.done_display)
      ? (candidate.done_display as Record<string, unknown>)
      : null;
  const doneMax = doneDisplay?.max;
  if (
    typeof doneMax !== 'number' ||
    !Number.isFinite(doneMax) ||
    !Number.isInteger(doneMax)
  ) {
    errors.push(
      `done_display.max must be an integer (got ${JSON.stringify(doneMax)}).`,
    );
  }

  if (candidate.handoff !== undefined) {
    const handoff = candidate.handoff;
    if (
      typeof handoff !== 'object' ||
      handoff === null ||
      Array.isArray(handoff)
    ) {
      errors.push('handoff must be an object.');
    } else {
      for (const kind of ['task', 'next'] as const) {
        const template = (handoff as Record<string, unknown>)[kind];
        if (template === undefined || typeof template === 'string') continue;
        if (
          Array.isArray(template) &&
          template.every(line => typeof line === 'string')
        ) {
          continue;
        }
        errors.push(`handoff.${kind} must be a string or an array of strings.`);
      }
    }
  }

  const layout =
    typeof candidate.layout === 'object' &&
    candidate.layout !== null &&
    !Array.isArray(candidate.layout)
      ? (candidate.layout as Record<string, unknown>)
      : null;
  if (!layout) {
    errors.push('Layout must contain a JSON object.');
  }
  for (const [layoutKey, slugs] of Object.entries(layout ?? {})) {
    if (!columnIds.has(layoutKey)) {
      errors.push(`Layout key "${layoutKey}" does not match any column ID.`);
    }
    if (!Array.isArray(slugs) || slugs.some(slug => typeof slug !== 'string')) {
      errors.push(`Layout entry "${layoutKey}" must be an array of slugs.`);
    }
  }

  return errors;
}

/** A config edit that core refused: a key it may not change, or an invalid result. */
export class ConfigUpdateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigUpdateError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The keys {@link updateConfig} may change, each mapped to the nested keys it
 * may change, or `null` for a plain value.
 */
const EDITABLE_CONFIG_KEYS: Readonly<Record<string, readonly string[] | null>> =
  {
    name: null,
    done_display: ['max'],
    handoff: ['task', 'next'],
  };

function assertEditableChanges(
  changes: unknown,
): asserts changes is ConfigChanges {
  if (!isRecord(changes)) {
    throw new ConfigUpdateError('Config changes must be an object.');
  }
  const refuse = (key: string) =>
    new ConfigUpdateError(
      `"${key}" can't be changed here, because tasks depend on it or it isn't a setting. Edit ${CONFIG_PATH} directly.`,
    );
  for (const [key, value] of Object.entries(changes)) {
    if (!Object.hasOwn(EDITABLE_CONFIG_KEYS, key)) throw refuse(key);
    const nested = EDITABLE_CONFIG_KEYS[key];
    if (nested === null || value === undefined) continue;
    if (!isRecord(value)) {
      throw new ConfigUpdateError(`"${key}" must be an object.`);
    }
    for (const innerKey of Object.keys(value)) {
      if (!nested.includes(innerKey)) throw refuse(`${key}.${innerKey}`);
    }
  }
}

/** `config.json` as written, before defaults merge in. */
export async function readConfigFile(
  adapter: ReadableStorageAdapter,
): Promise<ConfigFile> {
  const parsed = JSON.parse(await adapter.readFile(CONFIG_PATH)) as unknown;
  if (!isRecord(parsed)) {
    throw new ConfigUpdateError('Config must contain a JSON object.');
  }
  return parsed;
}

// A template given as text keeps the form the file already uses, so an edit
// never turns someone's readable array into one long escaped string.
function storedTemplate(current: unknown, next: unknown): unknown {
  if (typeof next !== 'string') return next;
  const asLines =
    Array.isArray(current) || (current === undefined && next.includes('\n'));
  return asLines ? next.split('\n') : next;
}

/**
 * Writes the settings no task depends on to `config.json`: `name`,
 * `done_display.max`, and the handoff templates. Any other key is rejected,
 * so a host can't use this to rename a column out from under its tasks.
 *
 * The file is read just before writing and only the given keys change, so a
 * partial config stays partial, unknown keys survive, and a hand edit made to
 * another block since the caller last read is kept. A value equal to its
 * default is written as given. The merged result must pass
 * {@link validateConfig}, or nothing is written.
 */
export async function updateConfig(
  adapter: StorageAdapter,
  changes: ConfigChanges,
): Promise<ConfigUpdateResult> {
  assertEditableChanges(changes);

  const file = await readConfigFile(adapter);
  const before = JSON.stringify(file);

  if (changes.name !== undefined) file.name = changes.name;
  for (const block of ['done_display', 'handoff'] as const) {
    const blockChanges = changes[block] as Record<string, unknown> | undefined;
    if (!blockChanges) continue;
    const current = isRecord(file[block]) ? file[block] : {};
    const next = { ...current };
    let changed = false;
    for (const [key, value] of Object.entries(blockChanges)) {
      if (value === undefined) continue;
      next[key] =
        block === 'handoff' ? storedTemplate(current[key], value) : value;
      changed = true;
    }
    if (changed) file[block] = next;
  }

  const errors = validateConfig({
    ...mergeWithDefaults(file as Partial<ShipbenchConfig>),
    layout: {},
  });
  if (errors.length > 0) {
    throw new ConfigUpdateError(
      `Invalid ShipBench config: ${errors.join(' ')}`,
    );
  }

  // An edit that changes nothing leaves the file's own formatting alone.
  if (JSON.stringify(file) !== before) {
    await adapter.writeFile(CONFIG_PATH, `${JSON.stringify(file, null, 2)}\n`);
  }

  return { config: await loadConfig(adapter), file };
}
