import type {
  DatasetDetail,
  DatasetFieldDto,
  DatasetListItem,
  DatasetSchemaDto,
  RelationDto,
  RowLevel,
  SnapshotStatus,
} from '@dashboard/shared'
import { iso, isoDate, select, selectOne, type Db } from '../db/tx.js'
import { AppError } from '../lib/errors.js'
import type { AuthContext, WorkspaceAccess } from '../types.js'
import { listSnapshots } from './refresh.js'
import type { DataService, DatasetMeta, FieldMeta } from './service.js'

interface ListRow {
  id: string
  name: string
  name_en: string | null
  description: string | null
  source_kind: DatasetListItem['source_kind']
  source_label: string
  classification_code: DatasetListItem['classification_code']
  is_people: number
  status_code: DatasetListItem['status_code']
  updated_at: Date
  row_count: string | null
  data_as_of: Date | string | null
  finished_at: Date | null
  latest_status: SnapshotStatus | null
  worksheet_count: number
}

const LIST = `
  SELECT d.id, d.name, d.name_en, d.description, d.source_kind, d.source_label,
         d.classification_code, d.is_people, d.status_code, d.updated_at,
         s.row_count, s.data_as_of, s.finished_at,
         (SELECT l.status_code FROM dataset_snapshots l
           WHERE l.dataset_id = d.id AND l.status_code <> 'EXPIRED'
           ORDER BY l.id DESC LIMIT 1) AS latest_status,
         (SELECT COUNT(*) FROM worksheets w
           WHERE w.dataset_id = d.id AND w.deleted_at IS NULL) AS worksheet_count
    FROM datasets d
    LEFT JOIN dataset_snapshots s ON s.current_dataset_id = d.id`

function toListItem(row: ListRow): DatasetListItem {
  return {
    id: String(row.id),
    name: row.name,
    name_en: row.name_en,
    description: row.description,
    source_kind: row.source_kind,
    source_label: row.source_label,
    classification_code: row.classification_code,
    is_people: Number(row.is_people) === 1,
    status_code: row.status_code,
    row_count: row.row_count === null ? null : Number(row.row_count),
    stamp: { as_of: isoDate(row.data_as_of), refreshed_at: iso(row.finished_at) },
    attention:
      row.latest_status === 'HELD' || row.latest_status === 'FAILED' ? row.latest_status : null,
    worksheet_count: Number(row.worksheet_count),
    updated_at: iso(row.updated_at) as string,
  }
}

export async function listDatasets(db: Db, workspaceId: string): Promise<DatasetListItem[]> {
  const rows = await select<ListRow>(
    db,
    `${LIST} WHERE d.workspace_id = ? AND d.deleted_at IS NULL ORDER BY d.name, d.id`,
    [workspaceId],
  )
  return rows.map(toListItem)
}

/** A dataset of this workspace, or "not found". */
export async function datasetOf(
  data: DataService,
  workspace: WorkspaceAccess,
  id: string,
): Promise<DatasetMeta> {
  const meta = await data.meta(id)
  if (!meta || meta.deleted || meta.workspace_id !== workspace.id) {
    throw new AppError(404, 'NOT_FOUND', 'Dataset not found.')
  }
  return meta
}

/** May this person open the detail rows right now? */
/**
 * How far this person may look into the rows. Administrators see everything (and what they
 * open is written down); others need the dataset to be open to members, or a permission of
 * their own that has not run out.
 */
export async function rowLevel(
  db: Db,
  meta: DatasetMeta,
  auth: Pick<AuthContext, 'userId' | 'isAdmin'>,
): Promise<RowLevel | 'NONE'> {
  if (auth.isAdmin) return 'FULL'
  if (meta.row_access === 'NONE') return 'NONE'
  const grant = await selectOne<{ row_level_code: RowLevel }>(
    db,
    `SELECT row_level_code FROM content_permissions
      WHERE dataset_id = ? AND user_id = ? AND can_view_rows = 1
        AND expires_at > UTC_TIMESTAMP(3)`,
    [meta.id, auth.userId],
  )
  if (grant) return grant.row_level_code === 'FULL' ? 'FULL' : 'MASKED'
  return meta.row_access === 'MEMBERS' ? 'MASKED' : 'NONE'
}

export async function canViewRows(db: Db, meta: DatasetMeta, auth: AuthContext): Promise<boolean> {
  return (await rowLevel(db, meta, auth)) !== 'NONE'
}

export async function listRelations(db: Db, datasetId: string): Promise<RelationDto[]> {
  const rows = await select<{
    id: string
    left_id: string
    left_name: string
    right_id: string
    right_name: string
    keys_json: string
  }>(
    db,
    `SELECT r.id, a.id AS left_id, a.name AS left_name, b.id AS right_id, b.name AS right_name,
            r.keys_json
       FROM dataset_relations r
       JOIN datasets a ON a.id = r.left_dataset_id
       JOIN datasets b ON b.id = r.right_dataset_id
      WHERE r.left_dataset_id = ? OR r.right_dataset_id = ? ORDER BY r.id`,
    [datasetId, datasetId],
  )
  return rows.map((row) => {
    const keys = (JSON.parse(row.keys_json) as { left: string; right: string }[])[0]
    return {
      id: String(row.id),
      left_dataset: { id: String(row.left_id), name: row.left_name },
      right_dataset: { id: String(row.right_id), name: row.right_name },
      left_field: keys?.left ?? '',
      right_field: keys?.right ?? '',
    }
  })
}

const toField = (field: FieldMeta, used: Map<string, number>): DatasetFieldDto => ({
  id: field.id,
  field_key: field.key,
  label: field.label,
  label_en: field.label_en,
  description: field.description,
  description_en: field.description_en,
  description_public: field.description_public,
  field_role: field.role,
  data_type: field.type,
  default_aggregation: field.aggregation,
  formula: field.formula_text,
  format: field.format,
  is_hidden: field.is_hidden,
  used_by: used.get(field.id) ?? 0,
})

/** How many charts and filters use each field; such a field cannot be removed. */
export async function fieldUses(db: Db, datasetId: string): Promise<Map<string, number>> {
  const rows = await select<{ id: string; n: number }>(
    db,
    `SELECT f.id, (SELECT COUNT(*) FROM worksheet_fields w WHERE w.field_id = f.id)
                + (SELECT COUNT(*) FROM dashboard_items i WHERE i.field_id = f.id)
                + (SELECT COUNT(*) FROM dataset_access_rules a WHERE a.field_id = f.id) AS n
       FROM dataset_fields f WHERE f.dataset_id = ?`,
    [datasetId],
  )
  return new Map(rows.map((r) => [String(r.id), Number(r.n)]))
}

export async function datasetDetail(
  db: Db,
  data: DataService,
  meta: DatasetMeta,
  auth: AuthContext,
): Promise<DatasetDetail> {
  const row = await selectOne<
    ListRow & {
      connection_name: string | null
      connection_kind: string
      file_name: string | null
      data_producer: string | null
      refresh_interval_minutes: number | null
      next_refresh_at: Date | null
    }
  >(
    db,
    `SELECT base.*, c.name AS connection_name, c.connection_kind, f.original_filename AS file_name,
            x.data_producer, x.refresh_interval_minutes, x.next_refresh_at
       FROM (${LIST} WHERE d.id = ?) base
       JOIN datasets x ON x.id = base.id
       JOIN data_connections c ON c.id = x.connection_id
       LEFT JOIN file_objects f ON f.id = x.source_file_id`,
    [meta.id],
  )
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Dataset not found.')
  const used = await fieldUses(db, meta.id)
  const level = await rowLevel(db, meta, auth)
  const fresh = (await data.meta(meta.id)) ?? meta
  return {
    ...toListItem(row),
    workspace_id: meta.workspace_id,
    connection:
      row.connection_kind === 'FILE'
        ? null
        : { id: meta.connection_id, name: row.connection_name ?? '' },
    source: fresh.source,
    source_file_name: row.file_name,
    prep_steps: fresh.prep_steps,
    data_producer: row.data_producer,
    source_label_en: fresh.source_label_en,
    people_field_key: fresh.people_field_key,
    min_cell_size: fresh.min_cell_size,
    exact_people: fresh.exact_people,
    row_access_code: fresh.row_access,
    mask_order: fresh.mask_order,
    live_rows: fresh.live,
    drop_alert_percent: fresh.drop_alert_percent,
    refresh_interval_minutes:
      row.refresh_interval_minutes === null ? null : Number(row.refresh_interval_minutes),
    next_refresh_at: iso(row.next_refresh_at),
    fields: [...fresh.fields.values()].map((field) => toField(field, used)),
    relations: await listRelations(db, meta.id),
    can_view_rows: level !== 'NONE',
    row_level: level,
    latest: (await listSnapshots(db, meta.id, 1))[0] ?? null,
  }
}

/** What the chart editor may pick from: visible fields, and those of related datasets. */
export async function datasetSchema(
  data: DataService,
  meta: DatasetMeta,
): Promise<DatasetSchemaDto> {
  const visible = (m: DatasetMeta) => [...m.fields.values()].filter((f) => !f.is_hidden)
  const related: DatasetSchemaDto['related'] = []
  for (const relation of meta.relations) {
    const right = await data.meta(relation.right_dataset_id)
    if (!right || right.deleted || right.is_people) continue
    related.push({
      dataset_id: right.id,
      dataset_name: right.name,
      fields: visible(right)
        .filter((f) => !f.formula_text)
        .map(toBundleField),
    })
  }
  return {
    ...toBundleDataset(meta),
    fields: Object.fromEntries(visible(meta).map((f) => [f.id, toBundleField(f)])),
    related,
    is_people: meta.is_people,
    min_cell_size: meta.min_cell_size,
    exact_people: meta.exact_people,
    stamp: await data.stampOf(meta.id),
  }
}

export const toBundleField = (field: FieldMeta) => ({
  id: field.id,
  dataset_id: field.dataset_id,
  key: field.key,
  label: field.label,
  label_en: field.label_en,
  type: field.type,
  role: field.role,
  aggregation: field.aggregation,
  format: field.format,
  description: field.description,
  description_en: field.description_en,
  description_public: field.description_public,
  formula_text: field.formula_text,
  ...(field.formula && { formula: field.formula }),
})

export const toBundleDataset = (meta: DatasetMeta) => ({
  id: meta.id,
  name: meta.name,
  name_en: meta.name_en,
  source_label: meta.source_label,
  source_label_en: meta.source_label_en,
  classification: meta.classification,
  fields: {},
})
