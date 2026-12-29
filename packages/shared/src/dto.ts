import type { IdString } from './api.js'
import type {
  BundleDataset,
  BundleField,
  ContentBundle,
  DashboardState,
  DashboardTheme,
  RowOrder,
} from './content.js'
import type {
  Aggregation,
  ChartType,
  Classification,
  ColorMode,
  ContentKind,
  FieldRole,
  FitCode,
  FieldType,
  Locale,
  RequestStatus,
  RowAccess,
  RowLevel,
  RowRequestStatus,
  SizingCode,
  SnapshotStatus,
  SourceKind,
  SystemRole,
  ToolbarButton,
  Visibility,
  WorkspaceRole,
} from './enums.js'
import type { NumberFormat } from './format.js'
import type { ChartList, DataStamp, QueryFilter, QueryResult } from './query.js'
import type { DatasetSource, LiveRows, MariadbConfig, PrepStep } from './schemas.js'
import type { AccountTwoFactor, TwoFactorStatus } from './two-factor.js'

export interface UserRef {
  id: IdString
  display_name: string
}

export interface CurrentUser extends UserRef {
  email: string
  preferred_locale: Locale
  /** null = the role comes from the workspaces. */
  system_role: SystemRole | null
  is_admin: boolean
  is_super_admin: boolean
  workspaces: { id: IdString; workspace_code: string; name: string; role_code: WorkspaceRole }[]
  two_factor: TwoFactorStatus
}

export interface SessionDeviceDto {
  /** Short, non-secret handle (prefix of the stored token hash). */
  key: string
  current: boolean
  remembered: boolean
  user_agent: string
  ip_address: string | null
  created_at: string
  last_seen_at: string
  expires_at: string
}

export interface AdminUserDto extends UserRef {
  email: string
  preferred_locale: Locale
  is_active: boolean
  system_role: SystemRole | null
  is_super_admin: boolean
  has_password: boolean
  /** Owner account (set on the server only): cannot be revoked or deactivated. */
  is_permanent: boolean
  created_at: string
  last_seen_at: string | null
  workspaces: { workspace_code: string; role_code: WorkspaceRole }[]
  /** Active password reset link; the link itself is never shown again. */
  reset_link: { issued_at: string; expires_at: string } | null
  /** Two-step verification; null while it is off. */
  two_factor: AccountTwoFactor | null
}

/** What an account has done, shown before it is deleted. */
export interface AccountHistory {
  worksheets: number
  dashboards: number
  stories: number
  datasets: number
  requests: number
  /** Nothing points to the account: it can be removed completely. */
  erasable: boolean
}

export interface WorkspaceDto {
  id: IdString
  workspace_code: string
  name: string
  name_en: string | null
  description: string | null
  is_archived: boolean
  /** The caller's role; administrators act as EDITOR everywhere. */
  role_code: WorkspaceRole
  counts: {
    dashboards: number
    worksheets: number
    stories: number
    datasets: number
    members: number
  }
  created_at: string
}

export interface WorkspaceMemberDto {
  user: UserRef & { email: string; is_active: boolean; system_role: SystemRole | null }
  role_code: WorkspaceRole
  joined_at: string
}

export interface ConnectionDto {
  id: IdString
  name: string
  workspace_id: IdString | null
  connection_kind: 'MARIADB' | 'POSTGRESQL' | 'API' | 'FILE'
  config: MariadbConfig | null
  secret_name: string | null
  /** Whether the server knows a password under that name (never the password). */
  secret_ready: boolean
  /** A password was typed on the website and is kept encrypted; it is never sent back. */
  has_password: boolean
  /** When that password was typed (UTC); null without one. */
  password_set_at: string | null
  is_active: boolean
  last_checked_at: string | null
  last_check_status: 'OK' | 'FAILED' | null
  last_check_message: string | null
  dataset_count: number
}

/** A dataset as the list of databases shows it ("Database dan Akun", admins only). */
export interface DatabaseMapDataset {
  id: IdString
  name: string
  workspace_code: string
  workspace_name: string
  source_kind: SourceKind
  /** TABLE: the table or view it reads; null for an SQL query or a file. */
  table: string | null
  status_code: 'DRAFT' | 'READY' | 'ARCHIVED'
}

/**
 * Where the application and its datasets keep their data, with the account names, for
 * administrators. A password never leaves the server; only where it is kept does.
 */
export interface DatabaseMapDto {
  /** This application's own database as the server's settings name it; null without one. */
  app: { host: string; port: number; database: string; user: string } | null
  connections: (ConnectionDto & { datasets: DatabaseMapDataset[] })[]
  /** Datasets of uploaded files, whose rows the application database keeps. */
  files: DatabaseMapDataset[]
}

/** The part of a connection editors need to pick one. */
export interface ConnectionChoice {
  id: IdString
  name: string
  database: string
  allow_sql: boolean
}

/** Cells of one column that could not be read as its type when the data came in. */
export interface LostCells {
  field_key: string
  label: string
  cells: number
  /** A few of the texts that did not fit; none for data about people. */
  examples: string[]
}

export interface SnapshotDto {
  id: IdString
  trigger_code: 'SCHEDULE' | 'MANUAL' | 'IMPORT'
  status_code: SnapshotStatus
  is_current: boolean
  data_as_of: string | null
  row_count: number | null
  row_change_percent: number | null
  /** Empty when every cell fit; null for copies made before this was recorded. */
  lost_cells: LostCells[] | null
  file_bytes: number | null
  error_message: string | null
  started_by: UserRef | null
  approved_by: UserRef | null
  started_at: string
  finished_at: string | null
}

export interface DatasetListItem {
  id: IdString
  name: string
  name_en: string | null
  description: string | null
  source_kind: SourceKind
  source_label: string
  classification_code: Classification
  is_people: boolean
  status_code: 'DRAFT' | 'READY' | 'ARCHIVED'
  row_count: number | null
  stamp: DataStamp
  /** A refresh that waits for a person or went wrong. */
  attention: 'HELD' | 'FAILED' | null
  worksheet_count: number
  updated_at: string
}

export interface DatasetFieldDto {
  id: IdString
  field_key: string
  label: string
  label_en: string | null
  description: string | null
  description_en: string | null
  /** Visitors read the description behind the (i) of public pages too. */
  description_public: boolean
  field_role: FieldRole
  data_type: FieldType
  default_aggregation: Aggregation | 'NONE'
  formula: string | null
  format: NumberFormat
  is_hidden: boolean
  /** Charts that use it; such a field cannot be removed. */
  used_by: number
}

export interface RelationDto {
  id: IdString
  left_dataset: { id: IdString; name: string }
  right_dataset: { id: IdString; name: string }
  left_field: string
  right_field: string
}

export interface DatasetDetail extends DatasetListItem {
  workspace_id: IdString
  connection: { id: IdString; name: string } | null
  source: DatasetSource
  source_file_name: string | null
  prep_steps: PrepStep[]
  data_producer: string | null
  source_label_en: string | null
  people_field_key: string | null
  min_cell_size: number
  /** About people, yet every group is shown with its exact figure (an admin's call). */
  exact_people: boolean
  row_access_code: RowAccess
  mask_order: string[]
  live_rows: LiveRows | null
  drop_alert_percent: number
  refresh_interval_minutes: number | null
  next_refresh_at: string | null
  fields: DatasetFieldDto[]
  relations: RelationDto[]
  can_view_rows: boolean
  /** How far this person may look into the rows; NONE = closed. */
  row_level: RowLevel | 'NONE'
  latest: SnapshotDto | null
}

/** Answer after creating or refreshing: what happened to the data. */
export interface RefreshAnswer {
  dataset_id: IdString
  snapshot: SnapshotDto
  /** Headings left out because they hold personal data. */
  dropped: string[]
}

/** One value of a text column and the number of rows that hold it. */
export interface FieldValue {
  value: string
  rows: number
}

/**
 * The choices a formula that is not saved yet would give a filter, from the data in use.
 * Editors only; small groups of people stay hidden as among the choices of a filter.
 */
export interface FormulaValuesDto {
  /** Most rows first; at most fifty. */
  values: FieldValue[]
  /** Values there are, before that limit. */
  total: number
  /** Values left out because too few people stand behind them. */
  hidden: number
  /** Rows for which the formula gives nothing. */
  blank: number
}

/**
 * The values of one text column in the data in use, after the clean-up steps, for merging
 * spellings of one name ("Gabungkan Nilai"). Editors only.
 */
export interface FieldValuesDto {
  field_key: string
  /** Most rows first; at most a few thousand. */
  values: FieldValue[]
  /** Values there are to show, before that limit. */
  total: number
  /** Values left out because too few people stand behind them. */
  hidden: number
  /** Values too long to be merged. */
  long: number
}

export interface SourceTable {
  name: string
  comment: string | null
  rows: number | null
  columns: { name: string; type: string; comment: string | null }[]
}

/** One page of figures: per item its answer, or why there is none. */
export interface ItemsAnswer {
  results: Record<string, QueryResult | { error: 'NO_DATA_YET' | 'NOT_ALLOWED' | 'BROKEN' }>
}

/** A page of the whole list behind a chart ("Lihat Semua"), or why there is none. */
export type ListAnswer = ChartList | { error: 'NO_DATA_YET' | 'NOT_ALLOWED' | 'BROKEN' }

/** Everything the chart editor needs to know about one dataset. */
export interface DatasetSchemaDto extends BundleDataset {
  /** Fields reachable through a relation, with the name of their dataset. */
  related: { dataset_id: IdString; dataset_name: string; fields: BundleField[] }[]
  is_people: boolean
  min_cell_size: number
  exact_people: boolean
  stamp: DataStamp
}

/** Rows of a file by what they are called: at most six names, "…" for the rest, '' for none. */
export interface LeftOut {
  rows: number
  labels: string[]
}

export interface UploadPreview {
  upload_id: string
  filename: string
  sheets: { name: string; rows: number }[]
  sheet: string | null
  header_row: number
  columns: { key: string; label: string; type: FieldType; samples: string[] }[]
  row_count: number
  /** Rows that are no data and stay behind: totals, column numbers, notes, a signature. */
  skipped: LeftOut
  /** Rows that are stored, although they may only sum up the others. */
  summaries: LeftOut
  /** How often the rows add up to their own total: 2 when totals of groups hide among them. */
  times_counted: number
  /** Columns that will not be stored: their name or content is personal data. */
  personal: string[]
  /** Columns a person should look at before storing them. */
  doubtful: string[]
  /** The columns speak about people (age, sex, job seekers). */
  looks_like_people: boolean
}

/** Which rows one person may see in this dataset's charts. */
export interface RuleDto {
  id: IdString
  user: UserRef
  field: { id: IdString; label: string }
  operator_code: 'IN' | 'NOT_IN'
  values: (string | null)[]
}

export interface GrantDto {
  id: IdString
  user: UserRef & { email: string }
  purpose: string
  expires_at: string
  expired: boolean
  granted_by: UserRef | null
  granted_at: string
  level: RowLevel
}

export interface RowsPage {
  columns: {
    id: IdString
    label: string
    label_en: string | null
    type: FieldType
    format: NumberFormat
  }[]
  rows: (string | number | null)[][]
  total: number
  page: number
  page_size: number
  /** Rows about groups that stay too small even after masking. */
  withheld: number
  masked: boolean
  stamp: DataStamp
  /** Level the rows were shown at. */
  level: RowLevel
  /** Columns with names or NIK that stay hidden until opened (level 2). */
  hidden_identity: IdString[]
  /** Names and NIK are shown (and this was written down). */
  revealed: boolean
  /** Read straight from the source table, which keeps its own order: no sorting. */
  sortable: boolean
  /** Filters of the page that this table cannot follow, by their label. */
  ignored: string[]
  /** Rows about people: masked below level 2, and every look at them is written down. */
  people: boolean
  /**
   * Read straight from a source table that has NIK or name columns, also ones the table leaves
   * out: only then can a file of the rows include them. Never true for visitors.
   */
  has_identity?: boolean
  /** On a dashboard: the filters and clicks of the page that reached the table. */
  page_filters?: QueryFilter[]
  /**
   * On a public page: how many rows from the top a visitor may page through. The total still
   * counts every row, so the page can tell how many more there are.
   */
  reach?: number
  /** The table's own order, by one of the columns above, while the reader has chosen none. */
  order?: RowOrder | null
  /** The column above whose web addresses are shown as a link to the original ad. */
  link?: string | null
}

/** A request for a file of detail rows, as the requester and the administrators see it. */
export interface RowRequestDto {
  id: IdString
  dataset: { id: IdString; name: string; is_people: boolean }
  workspace: { id: IdString; name: string }
  requester: UserRef & { email: string }
  purpose: string
  origin: string | null
  /** The filters in words. */
  filters_text: string | null
  filters: QueryFilter[]
  level: RowLevel
  rows: number
  status: RowRequestStatus
  real_identity: boolean
  /**
   * Only in the administrators' list, for a waiting request: its rows are read straight from a
   * source table with NIK or name columns, so approving can include them.
   */
  has_identity?: boolean
  decided_by: UserRef | null
  decided_at: string | null
  note: string | null
  /** Why the file could not be made: a code the screens put in words; null unless FAILED. */
  failure: string | null
  file_bytes: number | null
  ready_at: string | null
  expires_at: string | null
  downloads: number
  created_at: string
  /** Only the requester downloads, and only while the file is there. */
  can_download: boolean
}

export interface ContentState {
  visibility_code: Visibility
  current_version: number
  published_version: number | null
  published_at: string | null
  /** A request that waits for an administrator. */
  pending: { id: IdString; version_number: number; requested_at: string } | null
  /** The last answer, when it was a rejection that still matters. */
  rejected: { decision_note: string | null; decided_at: string } | null
}

export interface ContentListItem extends ContentState {
  id: IdString
  kind: ContentKind
  title: string
  title_en: string | null
  description: string | null
  chart_type: ChartType | null
  /** The data of a chart. Names are not unique, so compare the id. */
  dataset_id: IdString | null
  dataset_name: string | null
  /** Pages of a dashboard, slides of a story, uses of a chart. */
  parts: number
  updated_at: string
  updated_by: UserRef | null
  share: { slug: string; short_code: string; is_active: boolean } | null
  /** Enough to draw a small picture of a dashboard. */
  sketch: { type: string; chart: ChartType | null; x: number; y: number; w: number; h: number }[]
}

export interface ContentDetail<B extends ContentBundle = ContentBundle> extends ContentState {
  id: IdString
  kind: ContentKind
  workspace_id: IdString
  /**
   * Editors only: a column of the data changed after the newest version was saved, for example
   * its description, so publishing makes a new version first.
   */
  changed_since_version?: boolean
  bundle: B
  created_at: string
  updated_at: string
  updated_by: UserRef | null
  can_edit: boolean
  share: ShareLinkDto | null
  /** How old the figures of each dataset are. */
  stamps: Record<IdString, DataStamp>
}

export interface RevisionDto {
  version_number: number
  change_note: string | null
  created_at: string
  created_by: UserRef | null
  is_current: boolean
  is_public: boolean
}

export interface ShareLinkDto {
  id: IdString
  slug: string
  short_code: string
  content: { kind: ContentKind; id: IdString; title: string }
  workspace_code: string
  sizing_code: SizingCode
  ratio_width: number | null
  ratio_height: number | null
  height_px: number | null
  min_height_px: number
  max_height_px: number | null
  /** Content taller than the frame: scrolled, or shrunk until all of it shows. */
  fit_code: FitCode
  toolbar: ToolbarButton[]
  allowed_origins: string[] | null
  locale: Locale | null
  color_mode: ColorMode
  is_listed: boolean
  is_active: boolean
  expires_at: string | null
  views_30_days: number
  downloads_30_days: number
}

export interface PublishRequestDto {
  id: IdString
  content: { kind: ContentKind; id: IdString; title: string; workspace_code: string }
  version_number: number
  status_code: RequestStatus
  request_note: string | null
  decision_note: string | null
  requested_by: UserRef
  requested_at: string
  decided_by: UserRef | null
  decided_at: string | null
  /** Already public with another version. */
  replaces_public: boolean
  /** Data that is not marked open: approval is refused until it is. */
  blocked_by: { dataset_id: IdString; name: string; classification: Classification }[]
}

export interface GalleryItem {
  slug: string
  short_code: string
  kind: ContentKind
  title: string
  title_en: string | null
  description: string | null
  description_en: string | null
  sources: string[]
  stamp: DataStamp
  published_at: string | null
  views: number
  palette: DashboardTheme['palette'] | null
  sketch: ContentListItem['sketch']
}

/** The page in its workspace behind a public page, for a member who signed in. */
export interface ShareInside {
  path: string
}

export interface PublicShareDto {
  slug: string
  short_code: string
  kind: ContentKind
  bundle: ContentBundle
  toolbar: ToolbarButton[]
  sizing: {
    code: SizingCode
    ratio: [number, number] | null
    height: number | null
    min: number
    max: number | null
    fit: FitCode
  }
  locale: Locale | null
  color_mode: ColorMode
  published_at: string | null
  /** Newest figures behind it. */
  stamps: Record<IdString, DataStamp>
  short_url: string
}

export interface BookmarkDto {
  id: IdString
  name: string
  state: DashboardState
  is_default: boolean
}

export interface SavedQueryDto {
  id: IdString
  connection_id: IdString
  title: string
  description: string | null
  sql: string
  is_shared: boolean
  is_mine: boolean
  updated_at: string
}

export interface SqlResult {
  /** `hidden`: the column holds personal data, so its values stay on the server. */
  columns: { name: string; type: FieldType; hidden?: boolean }[]
  rows: (string | number | null)[][]
  row_count: number
  truncated: boolean
  duration_ms: number
}

export interface TrashItem {
  id: IdString
  kind: ContentKind | 'DATASET'
  title: string
  deleted_at: string
  purge_at: string
}

export interface FileDto {
  id: IdString
  file_kind: 'BANNER' | 'LOGO' | 'IMAGE' | 'THUMBNAIL' | 'DATA'
  original_filename: string
  mime_type: string
  file_bytes: number
  alt_text: string | null
  alt_text_en: string | null
}

/** What an administrator approves: the version, and what is public now. */
export interface ContentTarget {
  kind: ContentKind
  id: IdString
  version: number
}

export interface AdminSummary {
  pending_requests: number
  held_snapshots: number
  open_recovery: number
  /** Requests for files of detail rows that wait for an administrator. */
  waiting_row_requests: number
}
