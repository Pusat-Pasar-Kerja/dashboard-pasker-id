import {
  TOOLBAR_BUTTONS,
  type ChartType,
  type ContentBundle,
  type ContentKind,
  type ContentListItem,
  type ContentState,
  type ColorMode,
  type DashboardBundle,
  type Locale,
  type RevisionDto,
  type ShareLinkDto,
  type FitCode,
  type SizingCode,
  type ToolbarButton,
  type UserRef,
  type Visibility,
} from '@dashboard/shared'
import { execute, iso, parseJson, select, selectOne, type Db } from '../db/tx.js'
import type { DataService } from '../data/service.js'
import { AppError } from '../lib/errors.js'
import type { WorkspaceAccess } from '../types.js'
import { liveBundle, showsTheSame } from './bundle.js'
import { figureUses } from './in-use.js'

/** Table and foreign key of each kind. Only these constants ever reach an SQL text. */
export const KIND = {
  WORKSHEET: { table: 'worksheets', column: 'worksheet_id', entity: 'worksheet' },
  DASHBOARD: { table: 'dashboards', column: 'dashboard_id', entity: 'dashboard' },
  STORY: { table: 'stories', column: 'story_id', entity: 'story' },
} as const satisfies Record<ContentKind, { table: string; column: string; entity: string }>

export const KIND_OF_PATH: Record<string, ContentKind> = {
  worksheets: 'WORKSHEET',
  dashboards: 'DASHBOARD',
  stories: 'STORY',
}

export interface ContentRow {
  id: string
  workspace_id: string
  title: string
  visibility_code: Visibility
  current_version: number
  published_version: number | null
  published_at: Date | null
  created_at: Date
  updated_at: Date
  updated_by: string | null
  updater_name: string | null
}

export async function contentRow(
  db: Db,
  kind: ContentKind,
  id: string,
  workspaceId?: string,
): Promise<ContentRow> {
  const row = await selectOne<ContentRow>(
    db,
    `SELECT t.id, t.workspace_id, t.title, t.visibility_code, t.current_version,
            t.published_version, t.published_at, t.created_at, t.updated_at, t.updated_by,
            u.display_name AS updater_name
       FROM ${KIND[kind].table} t LEFT JOIN users u ON u.id = t.updated_by
      WHERE t.id = ? AND t.deleted_at IS NULL ${workspaceId ? 'AND t.workspace_id = ?' : ''}`,
    workspaceId ? [id, workspaceId] : [id],
  )
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Not found.')
  return {
    ...row,
    id: String(row.id),
    workspace_id: String(row.workspace_id),
    current_version: Number(row.current_version),
    published_version: row.published_version === null ? null : Number(row.published_version),
  }
}

export const updater = (row: {
  updated_by: string | null
  updater_name: string | null
}): UserRef | null =>
  row.updated_by ? { id: String(row.updated_by), display_name: row.updater_name ?? '' } : null

/** Publishing state: visibility, versions, and what an administrator still has to answer. */
export async function contentState(
  db: Db,
  kind: ContentKind,
  row: ContentRow,
): Promise<ContentState> {
  const requests = await select<{
    id: string
    version_number: number
    status_code: string
    requested_at: Date
    decision_note: string | null
    decided_at: Date | null
  }>(
    db,
    `SELECT id, version_number, status_code, requested_at, decision_note, decided_at
       FROM publish_requests WHERE ${KIND[kind].column} = ? AND status_code <> 'CANCELLED'
      ORDER BY id DESC LIMIT 1`,
    [row.id],
  )
  const last = requests[0]
  return {
    visibility_code: row.visibility_code,
    current_version: row.current_version,
    published_version: row.published_version,
    published_at: iso(row.published_at),
    pending:
      last?.status_code === 'PENDING'
        ? {
            id: String(last.id),
            version_number: Number(last.version_number),
            requested_at: iso(last.requested_at) as string,
          }
        : null,
    rejected:
      last?.status_code === 'REJECTED'
        ? { decision_note: last.decision_note, decided_at: iso(last.decided_at) as string }
        : null,
  }
}

type Sketch = ContentListItem['sketch']

/** A small drawing of a dashboard: where its things stand on the first page. */
export function sketchOf(bundle: ContentBundle): Sketch {
  if (bundle.kind === 'WORKSHEET') {
    return [{ type: 'WORKSHEET', chart: bundle.worksheet.chart_type, x: 0, y: 0, w: 12, h: 8 }]
  }
  const dashboard: DashboardBundle | undefined =
    bundle.kind === 'DASHBOARD' ? bundle : Object.values(bundle.dashboards)[0]
  if (!dashboard) {
    const first = bundle.kind === 'STORY' ? Object.values(bundle.worksheets)[0] : undefined
    return first ? sketchOf(first) : []
  }
  return (dashboard.pages[0]?.items ?? []).slice(0, 40).map((item) => ({
    type: item.type,
    chart: item.worksheet_id ? (dashboard.worksheets[item.worksheet_id]?.chart_type ?? null) : null,
    ...item.layout.lg,
  }))
}

export async function listContent(
  db: Db,
  workspace: WorkspaceAccess,
  kind: ContentKind,
): Promise<ContentListItem[]> {
  const { table, column } = KIND[kind]
  const own = {
    WORKSHEET: `t.subtitle AS description, t.chart_type, t.dataset_id, d.name AS dataset_name,
      (SELECT COUNT(DISTINCT p.dashboard_id) FROM dashboard_items i
         JOIN dashboard_pages p ON p.id = i.page_id
         JOIN dashboards b ON b.id = p.dashboard_id AND b.deleted_at IS NULL
        WHERE i.worksheet_id = t.id OR ${figureUses('i', 't.id')}) AS parts`,
    DASHBOARD: `t.description, NULL AS chart_type, NULL AS dataset_id, NULL AS dataset_name,
      (SELECT COUNT(*) FROM dashboard_pages p WHERE p.dashboard_id = t.id) AS parts`,
    STORY: `t.description, NULL AS chart_type, NULL AS dataset_id, NULL AS dataset_name,
      (SELECT COUNT(*) FROM story_slides s WHERE s.story_id = t.id) AS parts`,
  }[kind]
  const rows = await select<
    ContentRow & {
      title_en: string | null
      description: string | null
      chart_type: ChartType | null
      dataset_id: string | null
      dataset_name: string | null
      parts: number
      request_id: string | null
      request_version: number | null
      request_status: string | null
      requested_at: Date | null
      decision_note: string | null
      decided_at: Date | null
      slug: string | null
      short_code: string | null
      link_active: number | null
    }
  >(
    db,
    `SELECT t.id, t.workspace_id, t.title, t.title_en, t.visibility_code, t.current_version,
            t.published_version, t.published_at, t.created_at, t.updated_at, t.updated_by,
            u.display_name AS updater_name, ${own},
            q.id AS request_id, q.version_number AS request_version, q.status_code AS request_status,
            q.requested_at, q.decision_note, q.decided_at,
            l.slug, l.short_code, l.is_active AS link_active
       FROM ${table} t
       ${kind === 'WORKSHEET' ? 'JOIN datasets d ON d.id = t.dataset_id' : ''}
       LEFT JOIN users u ON u.id = t.updated_by
       LEFT JOIN publish_requests q ON q.id = (SELECT MAX(x.id) FROM publish_requests x
              WHERE x.${column} = t.id AND x.status_code <> 'CANCELLED')
       LEFT JOIN share_links l ON l.id = (SELECT MAX(y.id) FROM share_links y WHERE y.${column} = t.id)
      WHERE t.workspace_id = ? AND t.deleted_at IS NULL
        ${workspace.role === 'EDITOR' ? '' : "AND t.visibility_code <> 'PRIVATE'"}
      ORDER BY t.updated_at DESC, t.id DESC`,
    [workspace.id],
  )
  const sketches =
    kind === 'DASHBOARD' ? await dashboardSketches(db, workspace.id) : new Map<string, Sketch>()
  return rows.map((row): ContentListItem => {
    const id = String(row.id)
    return {
      id,
      kind,
      title: row.title,
      title_en: row.title_en,
      description: row.description,
      chart_type: row.chart_type,
      dataset_id: row.dataset_id === null ? null : String(row.dataset_id),
      dataset_name: row.dataset_name,
      parts: Number(row.parts),
      visibility_code: row.visibility_code,
      current_version: Number(row.current_version),
      published_version: row.published_version === null ? null : Number(row.published_version),
      published_at: iso(row.published_at),
      pending:
        row.request_status === 'PENDING'
          ? {
              id: String(row.request_id),
              version_number: Number(row.request_version),
              requested_at: iso(row.requested_at) as string,
            }
          : null,
      rejected:
        row.request_status === 'REJECTED'
          ? { decision_note: row.decision_note, decided_at: iso(row.decided_at) as string }
          : null,
      updated_at: iso(row.updated_at) as string,
      updated_by: updater(row),
      share:
        row.slug && row.visibility_code === 'PUBLIC'
          ? {
              slug: row.slug,
              short_code: row.short_code ?? '',
              is_active: Number(row.link_active) === 1,
            }
          : null,
      sketch:
        kind === 'WORKSHEET'
          ? [{ type: 'WORKSHEET', chart: row.chart_type, x: 0, y: 0, w: 12, h: 8 }]
          : (sketches.get(id) ?? []),
    }
  })
}

async function dashboardSketches(db: Db, workspaceId: string): Promise<Map<string, Sketch>> {
  const rows = await select<{
    dashboard_id: string
    item_type: string
    chart_type: ChartType | null
    layout_json: unknown
  }>(
    db,
    `SELECT p.dashboard_id, i.item_type, w.chart_type, i.layout_json
       FROM dashboards d
       JOIN dashboard_pages p ON p.dashboard_id = d.id AND p.sort_order = 0
       JOIN dashboard_items i ON i.page_id = p.id
       LEFT JOIN worksheets w ON w.id = i.worksheet_id
      WHERE d.workspace_id = ? AND d.deleted_at IS NULL
      ORDER BY p.dashboard_id, i.sort_order`,
    [workspaceId],
  )
  const out = new Map<string, Sketch>()
  for (const row of rows) {
    const list = out.get(String(row.dashboard_id)) ?? []
    const box = parseJson<{ lg: { x: number; y: number; w: number; h: number } }>(row.layout_json)
    if (box && list.length < 40)
      list.push({ type: row.item_type, chart: row.chart_type, ...box.lg })
    out.set(String(row.dashboard_id), list)
  }
  return out
}

// ---------------------------------------------------------------------------- versions

export async function revisionBundle(
  db: Db,
  kind: ContentKind,
  id: string,
  version: number,
): Promise<ContentBundle | null> {
  const row = await selectOne<{ content_json: unknown }>(
    db,
    `SELECT content_json FROM content_revisions
      WHERE content_kind = ? AND content_id = ? AND version_number = ?`,
    [kind, id, version],
  )
  return row ? parseJson<ContentBundle>(row.content_json) : null
}

export async function addRevision(
  db: Db,
  kind: ContentKind,
  id: string,
  version: number,
  bundle: ContentBundle,
  userId: string,
  changeNote: string | null = null,
): Promise<void> {
  await execute(
    db,
    `INSERT INTO content_revisions
       (content_kind, content_id, version_number, content_json, change_note, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [kind, id, version, JSON.stringify(bundle), changeNote, userId],
  )
}

/**
 * The version that will be shown to others: the current one, or a new one when a chart or a
 * label underneath has changed since the last save.
 */
export async function settleVersion(
  db: Db,
  data: DataService,
  kind: ContentKind,
  row: ContentRow,
  userId: string,
): Promise<{ version: number; bundle: ContentBundle }> {
  const bundle = await liveBundle(db, data, kind, row.id)
  const last = await revisionBundle(db, kind, row.id, row.current_version)
  if (last && showsTheSame(last, bundle)) {
    return { version: row.current_version, bundle }
  }
  const version = row.current_version + 1
  await addRevision(db, kind, row.id, version, bundle, userId)
  await execute(
    db,
    `UPDATE ${KIND[kind].table} SET current_version = ?, updated_at = updated_at WHERE id = ?`,
    [version, row.id],
  )
  return { version, bundle }
}

export async function listRevisions(
  db: Db,
  kind: ContentKind,
  row: ContentRow,
): Promise<RevisionDto[]> {
  const rows = await select<{
    version_number: number
    change_note: string | null
    created_at: Date
    created_by: string | null
    display_name: string | null
  }>(
    db,
    `SELECT r.version_number, r.change_note, r.created_at, r.created_by, u.display_name
       FROM content_revisions r LEFT JOIN users u ON u.id = r.created_by
      WHERE r.content_kind = ? AND r.content_id = ? ORDER BY r.version_number DESC LIMIT 100`,
    [kind, row.id],
  )
  return rows.map((r) => ({
    version_number: Number(r.version_number),
    change_note: r.change_note,
    created_at: iso(r.created_at) as string,
    created_by: r.created_by
      ? { id: String(r.created_by), display_name: r.display_name ?? '' }
      : null,
    is_current: Number(r.version_number) === row.current_version,
    is_public: Number(r.version_number) === row.published_version,
  }))
}

// ---------------------------------------------------------------------------- share links

export interface ShareRow {
  id: string
  slug: string
  short_code: string | null
  kind: ContentKind
  content_id: string
  title: string
  title_en: string | null
  workspace_id: string
  workspace_code: string
  visibility_code: Visibility
  published_version: number | null
  published_at: Date | null
  sizing_code: SizingCode
  ratio_width: number | null
  ratio_height: number | null
  height_px: number | null
  min_height_px: number
  max_height_px: number | null
  fit_code: FitCode
  toolbar_json: unknown
  allowed_origins_json: unknown
  locale: Locale | null
  color_mode: ColorMode
  is_listed: number
  is_active: number
  expires_at: Date | null
  views: number
  downloads: number
}

/** Links with the content behind them; content in the trash has no link any more. */
export const SHARE_SELECT = `
  SELECT l.id, l.slug, l.short_code, c.kind, c.id AS content_id, c.title, c.title_en,
         c.workspace_id, w.workspace_code, c.visibility_code, c.published_version, c.published_at,
         l.sizing_code, l.ratio_width, l.ratio_height, l.height_px, l.min_height_px,
         l.max_height_px, l.fit_code, l.toolbar_json, l.allowed_origins_json, l.locale, l.color_mode,
         l.is_listed, l.is_active, l.expires_at,
         COALESCE((SELECT SUM(y.view_count) FROM usage_daily y WHERE y.share_link_id = l.id
                    AND y.usage_date > CURRENT_DATE - INTERVAL 30 DAY), 0) AS views,
         COALESCE((SELECT SUM(y.download_count) FROM usage_daily y WHERE y.share_link_id = l.id
                    AND y.usage_date > CURRENT_DATE - INTERVAL 30 DAY), 0) AS downloads
    FROM share_links l
    JOIN (SELECT 'WORKSHEET' AS kind, id, title, title_en, workspace_id, visibility_code,
                 published_version, published_at FROM worksheets WHERE deleted_at IS NULL
          UNION ALL
          SELECT 'DASHBOARD', id, title, title_en, workspace_id, visibility_code,
                 published_version, published_at FROM dashboards WHERE deleted_at IS NULL
          UNION ALL
          SELECT 'STORY', id, title, title_en, workspace_id, visibility_code,
                 published_version, published_at FROM stories WHERE deleted_at IS NULL) c
      ON (c.kind = 'WORKSHEET' AND c.id = l.worksheet_id)
      OR (c.kind = 'DASHBOARD' AND c.id = l.dashboard_id)
      OR (c.kind = 'STORY' AND c.id = l.story_id)
    JOIN workspaces w ON w.id = c.workspace_id AND w.is_archived = 0`

const num = (value: number | null) => (value === null ? null : Number(value))

export const toolbarOf = (value: unknown): ToolbarButton[] =>
  parseJson<ToolbarButton[]>(value) ?? [...TOOLBAR_BUTTONS]

export const toShareDto = (row: ShareRow): ShareLinkDto => ({
  id: String(row.id),
  slug: row.slug,
  short_code: row.short_code ?? '',
  content: { kind: row.kind, id: String(row.content_id), title: row.title },
  workspace_code: row.workspace_code,
  sizing_code: row.sizing_code,
  ratio_width: num(row.ratio_width),
  ratio_height: num(row.ratio_height),
  height_px: num(row.height_px),
  min_height_px: Number(row.min_height_px),
  max_height_px: num(row.max_height_px),
  fit_code: row.fit_code === 'FIT' ? 'FIT' : 'SCROLL',
  toolbar: toolbarOf(row.toolbar_json),
  allowed_origins: parseJson<string[]>(row.allowed_origins_json),
  locale: row.locale,
  color_mode: row.color_mode,
  is_listed: Number(row.is_listed) === 1,
  is_active: Number(row.is_active) === 1,
  expires_at: iso(row.expires_at),
  views_30_days: Number(row.views),
  downloads_30_days: Number(row.downloads),
})

export async function shareOfContent(
  db: Db,
  kind: ContentKind,
  id: string,
): Promise<ShareRow | null> {
  return selectOne<ShareRow>(
    db,
    `${SHARE_SELECT} WHERE l.${KIND[kind].column} = ? ORDER BY l.id DESC LIMIT 1`,
    [id],
  )
}
