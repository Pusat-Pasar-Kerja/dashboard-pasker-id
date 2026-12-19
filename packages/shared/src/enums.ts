/** Codes stored in the database. The screens translate them (locale keys `codes.*`). */

export const LOCALES = ['id', 'en'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'id'

/** Type guard for one of the code lists below. */
export function isOneOf<T extends string>(values: readonly T[]) {
  return (value: unknown): value is T =>
    typeof value === 'string' && (values as readonly string[]).includes(value)
}

export const SYSTEM_ROLES = ['SUPER_ADMIN', 'ADMIN'] as const
export type SystemRole = (typeof SYSTEM_ROLES)[number]

/** EDITOR = Penyunting, VIEWER = Pembaca. */
export const WORKSPACE_ROLES = ['EDITOR', 'VIEWER'] as const
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number]

export const CONTENT_KINDS = ['WORKSHEET', 'DASHBOARD', 'STORY'] as const
export type ContentKind = (typeof CONTENT_KINDS)[number]

export const VISIBILITIES = ['PRIVATE', 'USER_ONLY', 'PUBLIC'] as const
export type Visibility = (typeof VISIBILITIES)[number]

export const CLASSIFICATIONS = ['TERBUKA', 'TERBATAS', 'TERTUTUP'] as const
export type Classification = (typeof CLASSIFICATIONS)[number]

export const ROW_ACCESS = ['NONE', 'MEMBERS', 'GRANTED'] as const
export type RowAccess = (typeof ROW_ACCESS)[number]

export const SOURCE_KINDS = ['FILE', 'TABLE', 'SQL'] as const
export type SourceKind = (typeof SOURCE_KINDS)[number]

export const FIELD_TYPES = ['TEXT', 'INTEGER', 'DECIMAL', 'DATE', 'DATETIME', 'BOOLEAN'] as const
export type FieldType = (typeof FIELD_TYPES)[number]

export const FIELD_ROLES = ['DIMENSION', 'MEASURE'] as const
export type FieldRole = (typeof FIELD_ROLES)[number]

export const AGGREGATIONS = [
  'SUM',
  'AVG',
  'MEDIAN',
  'MIN',
  'MAX',
  'COUNT',
  'COUNT_DISTINCT',
] as const
export type Aggregation = (typeof AGGREGATIONS)[number]

export const DATE_GRAINS = [
  'YEAR',
  'QUARTER',
  'MONTH',
  'WEEK',
  'DAY',
  'MONTH_OF_YEAR',
  'DAY_OF_WEEK',
] as const
export type DateGrain = (typeof DATE_GRAINS)[number]

export const CHART_TYPES = [
  'KPI',
  'BAR',
  'BAR_HORIZONTAL',
  'LINE',
  'AREA',
  'COMBO',
  'DONUT',
  'TABLE',
  'HEATMAP',
  'TREEMAP',
  'SCATTER',
  'MAP',
] as const
export type ChartType = (typeof CHART_TYPES)[number]

export const ITEM_TYPES = ['WORKSHEET', 'FILTER', 'TEXT', 'IMAGE', 'BUTTON'] as const
export type ItemType = (typeof ITEM_TYPES)[number]

export const FILTER_CONTROLS = ['SELECT', 'SEARCH', 'BUTTONS', 'SLIDER', 'DATE_RANGE'] as const
export type FilterControl = (typeof FILTER_CONTROLS)[number]

export const SNAPSHOT_STATUSES = ['RUNNING', 'READY', 'HELD', 'FAILED', 'EXPIRED'] as const
export type SnapshotStatus = (typeof SNAPSHOT_STATUSES)[number]

export const REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]

export const SIZING_CODES = ['AUTO', 'RATIO', 'FIXED'] as const
export type SizingCode = (typeof SIZING_CODES)[number]

export const COLOR_MODES = ['LIGHT', 'DARK', 'AUTO'] as const
export type ColorMode = (typeof COLOR_MODES)[number]

/** Buttons above a public dashboard; the admin or editor chooses which ones show. */
export const TOOLBAR_BUTTONS = [
  'UNDO',
  'REDO',
  'RESET',
  'PLAY',
  'REFRESH',
  'DOWNLOAD',
  'FULLSCREEN',
  'SHARE',
] as const
export type ToolbarButton = (typeof TOOLBAR_BUTTONS)[number]

/** Datasets about people never show a group smaller than this (docs/rancangan-database.md). */
export const MIN_PEOPLE_CELL = 10
