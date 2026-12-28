import { figureWorksheets } from '@dashboard/shared'
import type {
  ChartQuery,
  ContentBundle,
  ContentKind,
  dashboardSaveSchema,
  storySaveSchema,
  worksheetSaveSchema,
} from '@dashboard/shared'
import type { Context } from 'hono'
import type { PoolConnection } from 'mysql2/promise'
import type { z } from 'zod'
import { requireAuth } from '../auth/middleware.js'
import { shownFields } from '../data/detail-rows.js'
import { asksForOne, usedFields, type DatasetMeta } from '../data/service.js'
import { execute, insertedId, select, withTransaction } from '../db/tx.js'
import { QueryProblem } from '../engine/select.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import type { Services } from '../services.js'
import type { AppEnv, WorkspaceAccess } from '../types.js'
import { liveBundle } from './bundle.js'
import { addRevision, contentRow, KIND, type ContentRow } from './repository.js'

type WorksheetBody = z.output<typeof worksheetSaveSchema>
type DashboardBody = z.output<typeof dashboardSaveSchema>
type StoryBody = z.output<typeof storySaveSchema>

const refuse = (field: string, message: string) =>
  new AppError(422, 'VALIDATION_ERROR', 'The submitted data is invalid.', [{ field, message }])

const marks = (ids: readonly unknown[]) => ids.map(() => '?').join(', ')

interface SaveContext {
  services: Services
  c: Context<AppEnv>
  workspace: WorkspaceAccess
  /** null = new. */
  id: string | null
  baseVersion: number | undefined
  note?: string | null
  /**
   * Part of a larger change (an import): its transaction, so everything stays or goes together,
   * and its one entry in the activity log instead of one per part.
   */
  within?: PoolConnection
}

/**
 * The frame every save shares: check that nobody saved in between, write the rows, then keep
 * the result as a new version.
 */
async function save(
  { services, c, workspace, id, baseVersion, note = null, within }: SaveContext,
  kind: ContentKind,
  title: string,
  write: (conn: PoolConnection, id: string | null, userId: string) => Promise<string>,
): Promise<string> {
  const { pool, data } = services
  const auth = requireAuth(c)
  const inside = (work: (conn: PoolConnection) => Promise<string>) =>
    within ? work(within) : withTransaction(pool, work)
  return inside(async (conn) => {
    let old: ContentRow | null = null
    if (id) {
      await execute(conn, `SELECT id FROM ${KIND[kind].table} WHERE id = ? FOR UPDATE`, [id])
      old = await contentRow(conn, kind, id, workspace.id)
      if (baseVersion !== undefined && baseVersion !== old.current_version) {
        throw new AppError(409, 'CONFLICT', 'Somebody else saved a newer version.', [
          {
            field: 'base_version',
            message: old.updater_name ? `NEWER|${old.updater_name}` : 'NEWER_VERSION',
          },
        ])
      }
    }
    const savedId = await write(conn, id, auth.userId)
    const version = old ? old.current_version + 1 : 1
    if (old) {
      await execute(
        conn,
        `UPDATE ${KIND[kind].table} SET current_version = ?, updated_by = ?,
                updated_at = UTC_TIMESTAMP(3) WHERE id = ?`,
        [version, auth.userId, savedId],
      )
    }
    const bundle = await liveBundle(conn, data, kind, savedId)
    await addRevision(conn, kind, savedId, version, bundle, auth.userId, note)
    if (within) return savedId
    await writeAudit(conn, c, {
      workspaceId: workspace.id,
      entityType: KIND[kind].entity,
      entityId: savedId,
      action: old ? 'UPDATE' : 'CREATE',
      ...(old && { oldValues: { title: old.title, version: old.current_version } }),
      newValues: { title, version },
    })
    return savedId
  })
}

/** The fields charts and filters of a dataset may use: its own, and those it looks up. */
async function knownFields(services: Services, meta: DatasetMeta): Promise<Set<string>> {
  const known = new Set(meta.fields.keys())
  for (const relation of meta.relations) {
    const right = await services.data.meta(relation.right_dataset_id)
    for (const id of right?.fields.keys() ?? []) known.add(id)
  }
  return known
}

async function checkQuery(
  services: Services,
  meta: DatasetMeta,
  query: ChartQuery,
): Promise<string[]> {
  const ids = [...usedFields(query)]
  const known = await knownFields(services, meta)
  const missing = ids.find((id) => !known.has(id))
  if (missing) throw refuse('query', `UNKNOWN_FIELD|${missing}`)
  const formulaOf = (id: string | null) => (id ? meta.fields.get(id)?.formula : null)
  if (
    meta.is_people &&
    query.measures.some((m) => {
      const formula = formulaOf(m.field)
      return formula?.aggregate ? asksForOne(formula.node) : m.agg === 'MIN' || m.agg === 'MAX'
    })
  ) {
    throw refuse('query', 'ONE_PERSON')
  }
  try {
    await services.data.answer(meta.id, query)
  } catch (error) {
    if (error instanceof QueryProblem) throw refuse('query', `${error.code}|${error.field}`)
    throw error
  }
  return ids
}

export async function saveWorksheet(ctx: SaveContext, body: WorksheetBody): Promise<string> {
  const { services, workspace } = ctx
  const meta = await services.data.meta(body.dataset_id)
  if (!meta || meta.deleted || meta.workspace_id !== workspace.id) {
    throw refuse('dataset_id', 'UNKNOWN_DATASET')
  }
  const fieldIds = await checkQuery(services, meta, body.query)
  return save(ctx, 'WORKSHEET', body.title, async (conn, id, userId) => {
    const values = [
      body.dataset_id,
      body.title,
      body.title_en ?? null,
      body.subtitle ?? null,
      body.subtitle_en ?? null,
      body.note ?? null,
      body.note_en ?? null,
      body.chart_type,
      JSON.stringify(body.query),
      Object.keys(body.style).length > 0 ? JSON.stringify(body.style) : null,
    ]
    let savedId = id
    if (savedId) {
      await execute(
        conn,
        `UPDATE worksheets
            SET dataset_id = ?, title = ?, title_en = ?, subtitle = ?, subtitle_en = ?, note = ?,
                note_en = ?, chart_type = ?, query_json = ?, style_json = ?
          WHERE id = ?`,
        [...values, savedId],
      )
    } else {
      const result = await execute(
        conn,
        `INSERT INTO worksheets
           (dataset_id, title, title_en, subtitle, subtitle_en, note, note_en, chart_type,
            query_json, style_json, workspace_id, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...values, workspace.id, userId, userId],
      )
      savedId = insertedId(result)
    }
    const known = await select<{ field_id: string }>(
      conn,
      'SELECT field_id FROM worksheet_fields WHERE worksheet_id = ?',
      [savedId],
    )
    const before = new Set(known.map((k) => String(k.field_id)))
    const gone = [...before].filter((f) => !fieldIds.includes(f))
    if (gone.length > 0) {
      await execute(
        conn,
        `DELETE FROM worksheet_fields WHERE worksheet_id = ? AND field_id IN (${marks(gone)})`,
        [savedId, ...gone],
      )
    }
    for (const field of fieldIds.filter((f) => !before.has(f))) {
      await execute(conn, 'INSERT INTO worksheet_fields (worksheet_id, field_id) VALUES (?, ?)', [
        savedId,
        field,
      ])
    }
    return savedId
  })
}

/** All ids must exist in this workspace and not sit in the trash. */
async function checkIds(
  conn: PoolConnection,
  table: 'worksheets' | 'dashboards' | 'file_objects',
  workspaceId: string,
  ids: string[],
  field: string,
): Promise<void> {
  const wanted = [...new Set(ids)]
  if (wanted.length === 0) return
  const rows = await select<{ id: string }>(
    conn,
    `SELECT id FROM ${table}
      WHERE workspace_id = ? AND deleted_at IS NULL AND id IN (${marks(wanted)})`,
    [workspaceId, ...wanted],
  )
  if (rows.length !== wanted.length) {
    const found = new Set(rows.map((r) => String(r.id)))
    throw refuse(field, `UNKNOWN|${wanted.filter((id) => !found.has(id)).join(', ')}`)
  }
}

export async function saveDashboard(ctx: SaveContext, body: DashboardBody): Promise<string> {
  const { services, workspace } = ctx
  const items = body.pages.flatMap((page) => page.items)
  for (const item of items) {
    if (item.type === 'ROWS') {
      const meta = item.config.dataset ? await services.data.meta(item.config.dataset) : null
      if (!meta || meta.deleted || meta.workspace_id !== workspace.id) {
        throw refuse('pages', `UNKNOWN_DATASET|${item.config.dataset ?? ''}`)
      }
      const shown = new Set(shownFields(meta).map((f) => f.id))
      const missing = (item.config.columns ?? []).find((id) => !shown.has(id))
      if (missing) throw refuse('pages', `UNKNOWN_FIELD|${missing}`)
      // The visitors' columns, the order and the link are all columns of this table.
      const table = item.config.columns?.length ? new Set(item.config.columns) : shown
      const outside = [
        ...(item.config.public_columns ?? []),
        ...(item.config.order ? [item.config.order.field] : []),
        ...(item.config.link_column ? [item.config.link_column] : []),
      ].find((id) => !table.has(id))
      if (outside) throw refuse('pages', `UNKNOWN_FIELD|${outside}`)
      // Rows about people are never shown to the public, whoever switches it on; other rows
      // only when every member of the workspace may read them already.
      if (item.config.public_rows && meta.is_people) {
        throw refuse('pages', `PEOPLE_ROWS|${meta.name}`)
      }
      if (item.config.public_rows && meta.row_access !== 'MEMBERS') {
        throw refuse('pages', `ROWS_CLOSED|${meta.name}`)
      }
    }
    for (const target of item.config.targets ?? []) {
      const meta = await services.data.meta(target.dataset)
      if (
        !meta ||
        meta.deleted ||
        meta.workspace_id !== workspace.id ||
        !(await knownFields(services, meta)).has(target.field)
      ) {
        throw refuse('pages', `UNKNOWN_FIELD|${target.field}`)
      }
    }
  }
  return save(ctx, 'DASHBOARD', body.title, async (conn, id, userId) => {
    // The charts behind figures in texts belong to this workspace, like the charts themselves.
    await checkIds(
      conn,
      'worksheets',
      workspace.id,
      [
        ...items.flatMap((item) => (item.worksheet_id ? [item.worksheet_id] : [])),
        ...figureWorksheets(body.pages),
      ],
      'pages',
    )
    await checkIds(
      conn,
      'file_objects',
      workspace.id,
      [
        ...items.flatMap((item) => (item.file_id ? [item.file_id] : [])),
        ...(body.banner_file_id ? [body.banner_file_id] : []),
      ],
      'banner_file_id',
    )
    const values = [
      body.title,
      body.title_en ?? null,
      body.description ?? null,
      body.description_en ?? null,
      body.banner_file_id,
      JSON.stringify({ ...body.theme, page_keys: body.pages.map((p) => p.key) }),
      JSON.stringify(body.interaction),
    ]
    let savedId = id
    if (savedId) {
      await execute(
        conn,
        `UPDATE dashboards
            SET title = ?, title_en = ?, description = ?, description_en = ?, banner_file_id = ?,
                theme_json = ?, interaction_json = ?
          WHERE id = ?`,
        [...values, savedId],
      )
      // Nothing points at single pages or items; the items go with their page.
      await execute(conn, 'DELETE FROM dashboard_pages WHERE dashboard_id = ?', [savedId])
    } else {
      const result = await execute(
        conn,
        `INSERT INTO dashboards
           (title, title_en, description, description_en, banner_file_id, theme_json,
            interaction_json, workspace_id, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...values, workspace.id, userId, userId],
      )
      savedId = insertedId(result)
    }
    for (const [p, page] of body.pages.entries()) {
      const result = await execute(
        conn,
        'INSERT INTO dashboard_pages (dashboard_id, title, title_en, sort_order) VALUES (?, ?, ?, ?)',
        [savedId, page.title, page.title_en, p],
      )
      if (page.items.length === 0) continue
      const pageId = insertedId(result)
      await execute(
        conn,
        `INSERT INTO dashboard_items
           (page_id, item_type, worksheet_id, field_id, file_id, config_json, layout_json, sort_order)
         VALUES ?`,
        [
          page.items.map((item, i) => [
            pageId,
            item.type,
            item.type === 'WORKSHEET' ? item.worksheet_id : null,
            item.type === 'FILTER' ? item.config.targets?.[0]?.field : null,
            item.type === 'IMAGE' ? item.file_id : null,
            JSON.stringify(item.config),
            JSON.stringify(item.layout),
            i,
          ]),
        ],
      )
    }
    return savedId
  })
}

export async function saveStory(ctx: SaveContext, body: StoryBody): Promise<string> {
  const { workspace } = ctx
  return save(ctx, 'STORY', body.title, async (conn, id, userId) => {
    const ids = (key: 'worksheet_id' | 'dashboard_id') =>
      body.slides.flatMap((slide) => (slide[key] ? [slide[key]] : []))
    await checkIds(conn, 'worksheets', workspace.id, ids('worksheet_id'), 'slides')
    await checkIds(conn, 'dashboards', workspace.id, ids('dashboard_id'), 'slides')
    const values = [
      body.title,
      body.title_en ?? null,
      body.description ?? null,
      body.description_en ?? null,
      JSON.stringify(body.theme),
    ]
    let savedId = id
    if (savedId) {
      await execute(
        conn,
        `UPDATE stories SET title = ?, title_en = ?, description = ?, description_en = ?,
                theme_json = ? WHERE id = ?`,
        [...values, savedId],
      )
      await execute(conn, 'DELETE FROM story_slides WHERE story_id = ?', [savedId])
    } else {
      const result = await execute(
        conn,
        `INSERT INTO stories
           (title, title_en, description, description_en, theme_json, workspace_id, created_by,
            updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [...values, workspace.id, userId, userId],
      )
      savedId = insertedId(result)
    }
    await execute(
      conn,
      `INSERT INTO story_slides
         (story_id, worksheet_id, dashboard_id, title, title_en, narrative, narrative_en,
          state_json, sort_order)
       VALUES ?`,
      [
        body.slides.map((slide, i) => [
          savedId,
          slide.worksheet_id,
          slide.dashboard_id,
          slide.title ?? '',
          slide.title_en ?? null,
          slide.narrative ?? null,
          slide.narrative_en ?? null,
          JSON.stringify({ key: slide.key, ...slide.state }),
          i,
        ]),
      ],
    )
    return savedId
  })
}

/** Write an older version back as the newest one. Charts inside a dashboard stay as they are. */
export async function saveBundle(
  ctx: SaveContext,
  bundle: ContentBundle,
  title?: string,
): Promise<string> {
  if (bundle.kind === 'WORKSHEET') {
    const { worksheet } = bundle
    return saveWorksheet(ctx, { ...worksheet, title: title ?? worksheet.title })
  }
  if (bundle.kind === 'DASHBOARD')
    return saveDashboard(ctx, { ...bundle, title: title ?? bundle.title })
  return saveStory(ctx, { ...bundle, title: title ?? bundle.title })
}
