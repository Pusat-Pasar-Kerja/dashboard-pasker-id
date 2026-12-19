import type { IdString } from './api.js'
import type {
  BundleDataset,
  BundleField,
  ContentBundle,
  DashboardState,
  DashboardTheme,
} from './content.js'
import type {
  Aggregation,
  ChartType,
  Classification,
  ColorMode,
  ContentKind,
  FieldRole,
  FieldType,
  Locale,
  RequestStatus,
  RowAccess,
  SizingCode,
  SnapshotStatus,
  SourceKind,
  SystemRole,
  ToolbarButton,
  Visibility,
  WorkspaceRole,
} from './enums.js'
import type { NumberFormat } from './format.js'
import type { DataStamp, QueryResult } from './query.js'
import type { DatasetSource, MariadbConfig, PrepStep } from './schemas.js'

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
  is_active: boolean
  last_checked_at: string | null
  last_check_status: 'OK' | 'FAILED' | null
  last_check_message: string | null
  dataset_count: number
}

/** The part of a connection editors need to pick one. */
export interface ConnectionChoice {
  id: IdString
  name: string
  database: string
  allow_sql: boolean
}

export interface SnapshotDto {
  id: IdString
  trigger_code: 'SCHEDULE' | 'MANUAL' | 'IMPORT'
  status_code: SnapshotStatus
  is_current: boolean
  data_as_of: string | null
  row_count: number | null
  row_change_percent: number | null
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
  row_access_code: RowAccess
  mask_order: string[]
  drop_alert_percent: number
  refresh_interval_minutes: number | null
  next_refresh_at: string | null
  fields: DatasetFieldDto[]
  relations: RelationDto[]
  can_view_rows: boolean
  latest: SnapshotDto | null
}

/** Answer after creating or refreshing: what happened to the data. */
export interface RefreshAnswer {
  dataset_id: IdString
  snapshot: SnapshotDto
  /** Headings left out because they hold personal data. */
  dropped: string[]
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

/** Everything the chart editor needs to know about one dataset. */
export interface DatasetSchemaDto extends BundleDataset {
  /** Fields reachable through a relation, with the name of their dataset. */
  related: { dataset_id: IdString; dataset_name: string; fields: BundleField[] }[]
  is_people: boolean
  min_cell_size: number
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
}
