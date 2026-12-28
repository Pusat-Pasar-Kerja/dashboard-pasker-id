import {
  batchQuerySchema,
  datasetCreateSchema,
  datasetRowsSchema,
  datasetUpdateSchema,
  draftListSchema,
  formulaValuesSchema,
  previewQuerySchema,
  refreshSchema,
  relationCreateSchema,
  rowGrantSchema,
  rowRequestSchema,
  ruleSetSchema,
  snapshotUploadSchema,
  uploadPreviewSchema,
  VALUE_LIST_LIMITS,
  type FieldValuesDto,
  type FormulaValuesDto,
  type GrantDto,
  type ItemsAnswer,
  type ListAnswer,
  type QueryFilter,
  type QueryResult,
  type RefreshAnswer,
  type RowsPage,
  type RuleDto,
} from '@dashboard/shared'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { requireAdmin, requireAuth } from '../auth/middleware.js'
import {
  canViewRows,
  datasetDetail,
  datasetOf,
  datasetSchema,
  listDatasets,
  listRelations,
  rowLevel,
} from '../data/datasets.js'
import { countRows, detailRows, holdsIdentity, type RowsAsk } from '../data/detail-rows.js'
import { LiveRuleProblem } from '../data/live-rows.js'
import { DataProblem } from '../data/raw.js'
import { requestById, requestDto } from '../data/row-requests.js'
import { checkFields, saveFields } from '../data/fields.js'
import { neededBy, visibleVersions } from '../content/in-use.js'
import { sqlProblem } from '../data/mariadb.js'
import { nextRefresh } from '../data/jobs.js'
import { listSnapshots, sourceAccess, type RefreshOptions } from '../data/refresh.js'
import { DRAFT_FIELD, withDraftField, type DatasetMeta } from '../data/service.js'
import { Uploads } from '../data/uploads.js'
import {
  execute,
  insertedId,
  iso,
  isDuplicateKey,
  parseJson,
  select,
  selectOne,
  withTransaction,
} from '../db/tx.js'
import { membersOf } from '../engine/members.js'
import { QueryProblem } from '../engine/select.js'
import { valueCounts } from '../engine/values.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv, AuthContext, WorkspaceAccess } from '../types.js'
import { requireEditor } from '../workspaces/access.js'

/** Wait this long for a small refresh, so most people never see a spinner. */
const QUICK_MS = 6000

/** Choices shown while a formula is tried out: enough to see what it does. */
const FORMULA_VALUES = 50

const refuse = (field: string, message: string) =>
  new AppError(422, 'VALIDATION_ERROR', 'The submitted data is invalid.', [{ field, message }])

/** Writing SQL is for administrators, or for everybody when the connection says so. */
function allowSql(auth: AuthContext, config: unknown): void {
  if (auth.isAdmin || parseJson<{ allow_sql?: boolean }>(config)?.allow_sql) return
  throw new AppError(403, 'FORBIDDEN', 'SQL is not allowed on this connection.')
}

/** One filter in a few signs, for the activity log: "Provinsi = Banten, DKI Jakarta". */
export function filterText(
  meta: DatasetMeta,
  { field, op, values, from, to, count }: QueryFilter,
  labels: ReadonlyMap<string, string> = new Map(),
) {
  const name = meta.fields.get(field)?.label ?? labels.get(field) ?? field
  const list = (values ?? []).slice(0, 10).map((v) => (v ?? '-').slice(0, 60))
  const named = list.join(', ') + ((values?.length ?? 0) > list.length ? ', …' : '')
  const signs: Record<QueryFilter['op'], string> = {
    IN: `= ${named}`,
    NOT_IN: `≠ ${named}`,
    CONTAINS: `~ ${named}`,
    BETWEEN: `${from ?? ''} – ${to ?? ''}`,
    GTE: `≥ ${from ?? ''}`,
    LTE: `≤ ${to ?? ''}`,
    LAST: `↑ ${count ?? 1}`,
    IS_NULL: '= -',
    NOT_NULL: '≠ -',
  }
  return `${name} ${signs[op]}`
}

/** A question the data cannot answer is the asker's mistake, not a server error. */
export function asQuestionError(error: unknown): unknown {
  return error instanceof QueryProblem ? refuse('query', `${error.code}|${error.field}`) : error
}

/** Detail rows that cannot be shown, in words the screen can translate. */
export function rowsError(error: unknown): unknown {
  // A limit on somebody's rows that the source table cannot follow: nothing is shown.
  if (error instanceof LiveRuleProblem) {
    return new AppError(403, 'FORBIDDEN', 'The limit on these rows cannot be applied.', [
      { field: 'rules', message: `RULE_UNREADABLE|${error.field}` },
    ])
  }
  if (error instanceof DataProblem) {
    return new AppError(409, 'CONFLICT', 'The rows cannot be read now.', [
      { field: 'data', message: error.message },
    ])
  }
  return asQuestionError(error)
}

/** What was opened, in words an auditor can read. */
export const opened = (
  meta: DatasetMeta,
  filters: QueryFilter[],
  labels: ReadonlyMap<string, string> = new Map(),
) => ({
  name: meta.name,
  ...(filters.length > 0 && {
    searched: filters.map((f) => filterText(meta, f, labels)).join('; '),
  }),
})

/**
 * Detail rows for one signed-in person at their own level, on the data page or on a
 * dashboard. Rows about people, and names opened at level 2, are always written down.
 */
export async function showRows(
  services: Services,
  c: Context<AppEnv>,
  meta: DatasetMeta,
  ask: RowsAsk,
  origin?: string,
): Promise<RowsPage> {
  const auth = requireAuth(c)
  const level = await rowLevel(services.pool, meta, auth)
  if (level === 'NONE') throw new AppError(403, 'FORBIDDEN', 'No permission for detail rows.')
  if (!meta.snapshot) throw new AppError(409, 'CONFLICT', 'This dataset has no figures yet.')
  try {
    const { pool, config, data, live } = services
    const page = await detailRows(
      { pool, config, data, live },
      meta,
      { level, userId: auth.userId },
      { ...ask, reveal: ask.reveal && level === 'FULL' },
    )
    if (meta.is_people || page.revealed) {
      const labels = new Map(page.columns.map((col) => [col.id, col.label]))
      await writeAudit(pool, c, {
        workspaceId: meta.workspace_id,
        entityType: 'dataset',
        entityId: meta.id,
        action: page.revealed ? 'REVEAL_IDENTITY' : 'VIEW_ROWS',
        newValues: {
          ...opened(meta, [...ask.pageFilters, ...ask.search], labels),
          rows: page.total,
          page: ask.page,
          level,
          ...(origin && { origin }),
        },
      })
    }
    return page
  } catch (error) {
    throw rowsError(error)
  }
}

export function datasetRoutes(services: Services) {
  const { pool, data, refresher, storage, config } = services
  const uploads = new Uploads(storage)
  const routes = new Hono<AppEnv>()

  async function refreshAnswer(
    workspace: WorkspaceAccess,
    datasetId: string,
    options: RefreshOptions,
  ): Promise<RefreshAnswer> {
    const started = await refresher.start(datasetId, options)
    const outcome = await Promise.race([
      started.done,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), QUICK_MS).unref()),
    ])
    const snapshots = await listSnapshots(pool, datasetId, 5)
    const snapshot =
      snapshots.find((s) => s.id === (started.snapshotId ?? outcome?.snapshotId)) ?? snapshots[0]
    if (!snapshot) throw new AppError(404, 'NOT_FOUND', `Dataset not found in ${workspace.code}.`)
    return { dataset_id: datasetId, snapshot, dropped: outcome?.dropped ?? [] }
  }

  routes.get('/datasets', async (c) => {
    const workspace = c.get('workspace')
    const auth = requireAuth(c)
    const all = await listDatasets(pool, workspace.id)
    if (workspace.role === 'EDITOR') return c.json(all)
    // Readers only meet the datasets whose detail rows they may open.
    const open = await Promise.all(
      all.map(async (item) => {
        const meta = await data.meta(item.id)
        return meta ? canViewRows(pool, meta, auth) : false
      }),
    )
    return c.json(all.filter((_, i) => open[i]))
  })

  // ------------------------------------------------------------------ uploads

  routes.post('/uploads', async (c) => {
    const workspace = requireEditor(c)
    const id = await uploads.receive(c, workspace.id, requireAuth(c).userId)
    return c.json(await uploads.preview(id, workspace.id, {}), 201)
  })

  routes.post('/uploads/:upload/preview', async (c) => {
    const workspace = requireEditor(c)
    const body = await parseBody(c, uploadPreviewSchema)
    return c.json(await uploads.preview(c.req.param('upload'), workspace.id, body))
  })

  // ------------------------------------------------------------------ create, read, change

  routes.post('/datasets', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const body = await parseBody(c, datasetCreateSchema)
    const { source } = body
    if (source.kind === 'SQL') {
      const problem = sqlProblem(source.sql, config.db?.database)
      if (problem) throw refuse('source.sql', problem)
    }
    if (source.kind === 'FILE' && !body.upload_id) throw refuse('upload_id', 'REQUIRED')
    const read =
      source.kind === 'FILE'
        ? await uploads.read(body.upload_id as string, workspace.id, source)
        : null

    const datasetId = await withTransaction(pool, async (conn) => {
      let connectionId = body.connection_id
      let fileId: string | null = null
      if (source.kind === 'FILE') {
        fileId = await uploads.keep(conn, body.upload_id as string, workspace.id, auth.userId)
        connectionId = await fileConnection(conn, workspace.id, auth.userId)
      } else {
        const connection = await selectOne<{ config_json: unknown }>(
          conn,
          `SELECT config_json FROM data_connections
            WHERE id = ? AND connection_kind = 'MARIADB' AND is_active = 1
              AND (workspace_id IS NULL OR workspace_id = ?)`,
          [connectionId, workspace.id],
        )
        if (!connection) throw refuse('connection_id', 'UNKNOWN_CONNECTION')
        if (source.kind === 'SQL') allowSql(auth, connection.config_json)
      }
      const result = await execute(
        conn,
        `INSERT INTO datasets
           (workspace_id, connection_id, name, source_kind, source_json, source_file_id,
            source_label, is_people, people_field_key, min_cell_size, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          workspace.id,
          connectionId,
          body.name,
          source.kind,
          JSON.stringify(
            source.kind === 'FILE'
              ? { ...source, sheet: read?.content.sheet, header_row: read?.content.headerRow }
              : source,
          ),
          fileId,
          body.source_label,
          body.is_people ? 1 : 0,
          body.people_field_key,
          body.is_people ? 10 : 0,
          auth.userId,
          auth.userId,
        ],
      )
      const id = insertedId(result)
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: 'dataset',
        entityId: id,
        action: 'CREATE',
        newValues: { name: body.name, source_kind: source.kind, is_people: body.is_people },
      })
      return id
    })
    if (body.upload_id) await uploads.forget(body.upload_id)
    const answer = await refreshAnswer(workspace, datasetId, {
      trigger: source.kind === 'FILE' ? 'IMPORT' : 'MANUAL',
      userId: auth.userId,
      asOf: body.data_as_of ?? null,
      ...(read && { raw: read.content.raw }),
    })
    return c.json(answer, 201)
  })

  routes.get('/datasets/:id', async (c) => {
    const workspace = requireEditor(c)
    const meta = await datasetOf(data, workspace, idParam(c, 'id'))
    return c.json(await datasetDetail(pool, data, meta, requireAuth(c)))
  })

  routes.get('/datasets/:id/schema', async (c) => {
    const workspace = requireEditor(c)
    return c.json(await datasetSchema(data, await datasetOf(data, workspace, idParam(c, 'id'))))
  })

  routes.patch('/datasets/:id', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const meta = await datasetOf(data, workspace, idParam(c, 'id'))
    const body = await parseBody(c, datasetUpdateSchema)

    const isPeople = body.is_people ?? meta.is_people
    const rowAccess = body.row_access_code ?? meta.row_access
    const maskOrder = body.mask_order === undefined ? meta.mask_order : (body.mask_order ?? [])
    const minCell =
      body.min_cell_size ?? (isPeople ? Math.max(10, meta.min_cell_size) : meta.min_cell_size)
    if (isPeople && minCell < 10) throw refuse('min_cell_size', 'PEOPLE_MINIMUM')
    // Exact figures only mean something for people; leaving people data switches them off.
    const exact = isPeople && (body.exact_people ?? meta.exact_people)
    if (isPeople && rowAccess === 'MEMBERS') throw refuse('row_access_code', 'PEOPLE_NEEDS_GRANT')
    if (isPeople && rowAccess === 'GRANTED' && maskOrder.length === 0) {
      throw refuse('mask_order', 'REQUIRED')
    }
    const keys = new Set([...meta.fields.values()].map((f) => f.key))
    // Rows straight from a source table open more than the figures: an administrator's call.
    const live = body.live_rows === undefined ? meta.live : body.live_rows
    if (body.live_rows !== undefined) {
      if (!auth.isAdmin) {
        throw new AppError(403, 'FORBIDDEN', 'Administrators only.', [
          { field: 'live_rows', message: 'ADMIN_ONLY' },
        ])
      }
      if (body.live_rows && meta.source_kind === 'FILE') throw refuse('live_rows', 'NOT_A_DATABASE')
    }
    // The source is only asked when these settings change: a renamed dataset must never
    // wait for, or fail on, a source that is away.
    const checkMask = !live || body.live_rows !== undefined || body.mask_order !== undefined
    // Rows read straight from a source table are blanked in that table: only its own columns
    // can be, never a name or NIK, or a column that only the copy of the data has.
    let maskable: Set<string> | null = null
    if (live && checkMask) {
      try {
        const access = await sourceAccess(pool, config, meta.connection_id)
        maskable = new Set()
        for (const column of await services.live.columns(access, live, isPeople)) {
          keys.add(column.key)
          if (!column.identity) maskable.add(column.key)
        }
      } catch (error) {
        if (!(error instanceof DataProblem)) throw error
        throw refuse('live_rows', error.message)
      }
    }
    if (checkMask && maskOrder.some((key) => !(maskable ?? keys).has(key))) {
      throw refuse('mask_order', maskable ? 'NOT_IN_LIVE_TABLE' : 'UNKNOWN_FIELD')
    }
    if (body.people_field_key && !keys.has(body.people_field_key)) {
      throw refuse('people_field_key', 'UNKNOWN_FIELD')
    }
    // Opening data to the public, and lowering the protection of people, is an admin's call.
    if (!auth.isAdmin) {
      const opens = body.classification_code === 'TERBUKA' && meta.classification !== 'TERBUKA'
      const weakens =
        (meta.is_people && !isPeople) ||
        (meta.is_people && minCell < meta.min_cell_size) ||
        (exact && !meta.exact_people) ||
        (body.people_field_key !== undefined &&
          meta.is_people &&
          body.people_field_key !== meta.people_field_key) ||
        (body.row_access_code !== undefined && body.row_access_code !== meta.row_access)
      if (opens || weakens) {
        throw new AppError(403, 'FORBIDDEN', 'Administrators only.', [
          {
            field: opens
              ? 'classification_code'
              : exact && !meta.exact_people
                ? 'exact_people'
                : 'is_people',
            message: 'ADMIN_ONLY',
          },
        ])
      }
    }
    if (body.source) {
      if (body.source.kind !== meta.source_kind) throw refuse('source', 'KIND_CHANGED')
      if (body.source.kind === 'SQL') {
        const problem = sqlProblem(body.source.sql, config.db?.database)
        if (problem) throw refuse('source.sql', problem)
        if (meta.source.kind !== 'SQL' || meta.source.sql !== body.source.sql) {
          const connection = await selectOne<{ config_json: unknown }>(
            pool,
            'SELECT config_json FROM data_connections WHERE id = ?',
            [meta.connection_id],
          )
          allowSql(auth, connection?.config_json)
        }
      }
    }
    const fields = body.fields ? checkFields(meta, body.fields, isPeople) : null

    const set: Record<string, unknown> = {}
    if (body.name !== undefined) set.name = body.name
    if (body.name_en !== undefined) set.name_en = body.name_en
    if (body.description !== undefined) set.description = body.description
    if (body.source) set.source_json = JSON.stringify(body.source)
    if (body.prep_steps) set.prep_steps_json = JSON.stringify(body.prep_steps)
    if (body.data_producer !== undefined) set.data_producer = body.data_producer
    if (body.source_label !== undefined) set.source_label = body.source_label
    if (body.source_label_en !== undefined) set.source_label_en = body.source_label_en
    if (body.classification_code) set.classification_code = body.classification_code
    if (body.is_people !== undefined) set.is_people = body.is_people ? 1 : 0
    if (body.people_field_key !== undefined) set.people_field_key = body.people_field_key
    if (minCell !== meta.min_cell_size) set.min_cell_size = minCell
    if (exact !== meta.exact_people) set.exact_people = exact ? 1 : 0
    if (body.row_access_code) set.row_access_code = body.row_access_code
    if (body.mask_order !== undefined) {
      set.mask_order_json = maskOrder.length ? JSON.stringify(maskOrder) : null
    }
    if (body.live_rows !== undefined) {
      set.live_rows_json = body.live_rows ? JSON.stringify(body.live_rows) : null
    }
    if (body.drop_alert_percent !== undefined) set.drop_alert_percent = body.drop_alert_percent
    if (body.refresh_interval_minutes !== undefined) {
      if (meta.source_kind === 'FILE' && body.refresh_interval_minutes !== null) {
        throw refuse('refresh_interval_minutes', 'FILE_HAS_NO_SCHEDULE')
      }
      set.refresh_interval_minutes = body.refresh_interval_minutes
      set.next_refresh_at = nextRefresh(
        body.refresh_interval_minutes,
        body.refresh_time,
        Date.now(),
      )
    }

    let reload =
      Boolean(body.source && JSON.stringify(body.source) !== JSON.stringify(meta.source)) ||
      Boolean(
        body.prep_steps && JSON.stringify(body.prep_steps) !== JSON.stringify(meta.prep_steps),
      ) ||
      isPeople !== meta.is_people
    await withTransaction(pool, async (conn) => {
      const names = Object.keys(set)
      await execute(
        conn,
        `UPDATE datasets SET ${[...names, 'updated_by'].map((n) => `${n} = ?`).join(', ')}
          WHERE id = ?`,
        [...names.map((n) => set[n]), auth.userId, meta.id],
      )
      if (fields) reload = (await saveFields(conn, meta, fields)).reload || reload
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: 'dataset',
        entityId: meta.id,
        action: 'UPDATE',
        oldValues: {
          name: meta.name,
          classification_code: meta.classification,
          is_people: meta.is_people,
          min_cell_size: meta.min_cell_size,
          exact_people: meta.exact_people,
          row_access_code: meta.row_access,
        },
        newValues: {
          name: body.name ?? meta.name,
          classification_code: body.classification_code ?? meta.classification,
          is_people: isPeople,
          min_cell_size: minCell,
          exact_people: exact,
          row_access_code: rowAccess,
          ...(body.live_rows !== undefined && { live_rows: body.live_rows?.table ?? null }),
          ...(fields && { fields: fields.length }),
          ...(body.source && { source: 'CHANGED' }),
        },
      })
    })
    data.invalidate(meta.id)
    const refresh = reload
      ? await refreshAnswer(workspace, meta.id, { trigger: 'MANUAL', userId: auth.userId })
      : null
    const fresh = await datasetOf(data, workspace, meta.id)
    return c.json({ dataset: await datasetDetail(pool, data, fresh, auth), refresh })
  })

  routes.delete('/datasets/:id', async (c) => {
    const workspace = requireEditor(c)
    const meta = await datasetOf(data, workspace, idParam(c, 'id'))
    const users = await select<{ title: string }>(
      pool,
      `SELECT title FROM worksheets WHERE dataset_id = ? AND deleted_at IS NULL
       UNION ALL
       SELECT CONCAT(d.name, ' (hubungan)') FROM dataset_relations r
         JOIN datasets d ON d.id = r.left_dataset_id
        WHERE r.right_dataset_id = ? AND d.deleted_at IS NULL LIMIT 20`,
      [meta.id, meta.id],
    )
    const names = [
      ...users.map((u) => u.title),
      ...neededBy(await visibleVersions(pool, workspace.id), 'dataset', meta.id),
    ]
    if (names.length > 0) {
      throw new AppError(409, 'CONFLICT', 'The dataset is still used.', [
        { field: 'dataset', message: `IN_USE|${[...new Set(names)].join(', ')}` },
      ])
    }
    await withTransaction(pool, async (conn) => {
      await execute(
        conn,
        // The planned time stays: the refreshes skip the trash, and a dataset that comes back
        // keeps the hour chosen for it.
        `UPDATE datasets SET deleted_at = UTC_TIMESTAMP(3), updated_by = ? WHERE id = ?`,
        [requireAuth(c).userId, meta.id],
      )
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: 'dataset',
        entityId: meta.id,
        action: 'DELETE',
        oldValues: { name: meta.name },
      })
    })
    data.invalidate(meta.id)
    return c.body(null, 204)
  })

  // ------------------------------------------------------------------ snapshots

  routes.get('/datasets/:id/snapshots', async (c) => {
    const meta = await datasetOf(data, requireEditor(c), idParam(c, 'id'))
    return c.json(await listSnapshots(pool, meta.id))
  })

  routes.post('/datasets/:id/refresh', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const meta = await datasetOf(data, workspace, idParam(c, 'id'))
    const body = await parseBody(c, refreshSchema)
    await auditRefresh(c, workspace, meta)
    return c.json(
      await refreshAnswer(workspace, meta.id, {
        trigger: 'MANUAL',
        userId: auth.userId,
        asOf: body.data_as_of ?? null,
      }),
    )
  })

  /** A newer file for the same dataset: same columns, new figures. */
  routes.post('/datasets/:id/file', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const meta = await datasetOf(data, workspace, idParam(c, 'id'))
    const body = await parseBody(c, snapshotUploadSchema)
    if (meta.source_kind !== 'FILE' || body.source.kind !== 'FILE') {
      throw refuse('source', 'KIND_CHANGED')
    }
    const { source } = body
    const { content } = await uploads.read(body.upload_id, workspace.id, source)
    await withTransaction(pool, async (conn) => {
      const fileId = await uploads.keep(conn, body.upload_id, workspace.id, auth.userId)
      await execute(
        conn,
        'UPDATE datasets SET source_file_id = ?, source_json = ?, updated_by = ? WHERE id = ?',
        [
          fileId,
          JSON.stringify({ ...source, sheet: content.sheet, header_row: content.headerRow }),
          auth.userId,
          meta.id,
        ],
      )
    })
    await uploads.forget(body.upload_id)
    data.invalidate(meta.id)
    await auditRefresh(c, workspace, meta)
    return c.json(
      await refreshAnswer(workspace, meta.id, {
        trigger: 'IMPORT',
        userId: auth.userId,
        asOf: body.data_as_of ?? null,
        raw: content.raw,
      }),
    )
  })

  const auditRefresh = (c: Context<AppEnv>, workspace: WorkspaceAccess, meta: DatasetMeta) =>
    writeAudit(pool, c, {
      workspaceId: workspace.id,
      entityType: 'dataset',
      entityId: meta.id,
      action: 'REFRESH',
      newValues: { name: meta.name },
    })

  routes.post('/datasets/:id/snapshots/:snapshot/:decision{use|discard}', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const meta = await datasetOf(data, workspace, idParam(c, 'id'))
    const snapshotId = idParam(c, 'snapshot')
    const row = await selectOne<{ status_code: string; file_path: string | null }>(
      pool,
      'SELECT status_code, file_path FROM dataset_snapshots WHERE id = ? AND dataset_id = ?',
      [snapshotId, meta.id],
    )
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Snapshot not found.')
    const use = c.req.param('decision') === 'use'
    if (!row.file_path || !['HELD', 'READY'].includes(row.status_code)) {
      throw new AppError(409, 'CONFLICT', 'This snapshot is no longer kept.')
    }
    if (!use && meta.snapshot?.id === snapshotId) {
      throw new AppError(409, 'CONFLICT', 'This snapshot is in use.')
    }
    if (use) await refresher.use(meta.id, snapshotId, auth.userId)
    else await refresher.discard(meta.id, snapshotId)
    await writeAudit(pool, c, {
      workspaceId: workspace.id,
      entityType: 'dataset',
      entityId: meta.id,
      action: use ? 'SNAPSHOT_APPROVE' : 'SNAPSHOT_REJECT',
      newValues: { snapshot: snapshotId },
    })
    return c.json(await listSnapshots(pool, meta.id))
  })

  // ------------------------------------------------------------------ questions

  routes.post('/query', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const body = await parseBody(c, previewQuerySchema)
    const meta = await datasetOf(data, workspace, body.dataset_id)
    try {
      const rules = await data.rulesFor(meta.id, auth.userId)
      const result = await data.answer(meta.id, body.query, { rules })
      return c.json({ result } satisfies { result: QueryResult | null })
    } catch (error) {
      throw asQuestionError(error)
    }
  })

  /** "Lihat Semua" for a chart that is still being composed: its whole list, page by page. */
  routes.post('/query/list', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const { dataset_id: datasetId, query, ...ask } = await parseBody(c, draftListSchema)
    const meta = await datasetOf(data, workspace, datasetId)
    try {
      const rules = await data.rulesFor(meta.id, auth.userId)
      const list = await data.list(meta.id, query, ask, { rules })
      return c.json((list ?? { error: 'NO_DATA_YET' }) satisfies ListAnswer)
    } catch (error) {
      throw asQuestionError(error)
    }
  })

  /** A whole page of a dashboard that is still being composed. */
  routes.post('/queries', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const { questions } = await parseBody(c, batchQuerySchema)
    const results: ItemsAnswer['results'] = {}
    for (const question of questions) {
      const meta = await datasetOf(data, workspace, question.dataset_id)
      try {
        const rules = await data.rulesFor(meta.id, auth.userId)
        results[question.key] = (await data.answer(meta.id, question.query, { rules })) ?? {
          error: 'NO_DATA_YET',
        }
      } catch (error) {
        if (!(error instanceof QueryProblem)) throw error
        results[question.key] = { error: 'BROKEN' }
      }
      await new Promise((resolve) => setImmediate(resolve))
    }
    return c.json({ results } satisfies ItemsAnswer)
  })

  /**
   * The values of one text column with their rows, after the clean-up steps, for merging
   * spellings of one name. Small groups of people stay hidden as among the choices of a
   * filter, except for someone who may open every row anyway; that look is written down.
   */
  routes.get('/datasets/:id/fields/:field/values', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const meta = await datasetOf(data, workspace, idParam(c, 'id'))
    const field = meta.fields.get(idParam(c, 'field'))
    if (!field || field.formula_text || field.type !== 'TEXT') {
      throw new AppError(404, 'NOT_FOUND', 'Field not found.')
    }
    try {
      const rules = await data.rulesFor(meta.id, auth.userId)
      const engine = await data.engine(meta, [field.id, ...rules.map((rule) => rule.field)])
      if (!engine) throw new AppError(409, 'CONFLICT', 'This dataset has no figures yet.')
      const everything = engine.people !== null && (await rowLevel(pool, meta, auth)) === 'FULL'
      const found = valueCounts(engine, field.id, {
        rules,
        everything,
        limit: VALUE_LIST_LIMITS.values,
        longest: VALUE_LIST_LIMITS.longest,
      })
      if (found.revealed > 0 && meta.is_people) {
        await writeAudit(pool, c, {
          workspaceId: workspace.id,
          entityType: 'dataset',
          entityId: meta.id,
          action: 'VIEW_ROWS',
          newValues: {
            ...opened(meta, rules),
            field: field.label,
            level: 'FULL',
            origin: 'MERGE_VALUES',
          },
        })
      }
      const { values, total, hidden, long } = found
      return c.json({ field_key: field.key, values, total, hidden, long } satisfies FieldValuesDto)
    } catch (error) {
      throw asQuestionError(error)
    }
  })

  /**
   * The choices a formula would give a filter, before it is saved as a calculated column
   * ("Buat Saringan dengan Rumus"). Small groups of people stay hidden as among the choices
   * of a filter, for everyone, so nothing here needs writing down.
   */
  routes.post('/datasets/:id/formula/values', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const meta = await datasetOf(data, workspace, idParam(c, 'id'))
    const { formula } = await parseBody(c, formulaValuesSchema)
    const draft = withDraftField(meta, formula)
    if (!draft) throw refuse('formula', 'FORMULA')
    // A filter offers values of rows; a total has one value for the whole data.
    if (draft.field.formula?.aggregate) throw refuse('formula', 'TOTAL')
    try {
      const rules = await data.rulesFor(meta.id, auth.userId)
      const engine = await data.engine(draft.meta, [
        DRAFT_FIELD,
        ...rules.map((rule) => rule.field),
      ])
      if (!engine) throw new AppError(409, 'CONFLICT', 'This dataset has no figures yet.')
      // Worked out beside what is remembered about the table: a formula that is only tried
      // out leaves nothing behind in memory.
      const tried = { ...engine, table: { ...engine.table, cache: new Map(engine.table.cache) } }
      const { values, total, hidden, blank } = valueCounts(tried, DRAFT_FIELD, {
        rules,
        everything: false,
        limit: FORMULA_VALUES,
        longest: Number.POSITIVE_INFINITY,
      })
      return c.json({ values, total, hidden, blank } satisfies FormulaValuesDto)
    } catch (error) {
      throw asQuestionError(error)
    }
  })

  // ------------------------------------------------------------------ relations

  routes.post('/relations', async (c) => {
    const workspace = requireEditor(c)
    const body = await parseBody(c, relationCreateSchema)
    const left = await datasetOf(data, workspace, body.left_dataset_id)
    const right = await datasetOf(data, workspace, body.right_dataset_id)
    if (left.id === right.id) throw refuse('right_dataset_id', 'SAME_DATASET')
    if (right.is_people) throw refuse('right_dataset_id', 'PEOPLE_LOOKUP')
    const has = (meta: DatasetMeta, key: string) =>
      [...meta.fields.values()].some((f) => f.key === key && !f.formula_text)
    if (!has(left, body.left_field)) throw refuse('left_field', 'UNKNOWN_FIELD')
    if (!has(right, body.right_field)) throw refuse('right_field', 'UNKNOWN_FIELD')
    if (right.snapshot) {
      const table = await data.store.table(right.snapshot.path)
      const column = table.columns.get(body.right_field)
      const members = column ? membersOf(column, null) : null
      let filled = 0
      for (const code of members?.codes ?? []) if (code !== 0) filled += 1
      // Two rows with one key would count everything on the left twice.
      if (members && filled !== members.keys.length - 1) throw refuse('right_field', 'NOT_UNIQUE')
    }
    try {
      await withTransaction(pool, async (conn) => {
        const result = await execute(
          conn,
          `INSERT INTO dataset_relations
             (left_dataset_id, right_dataset_id, join_kind, cardinality_code, filter_direction,
              keys_json, created_by)
           VALUES (?, ?, 'LEFT', 'MANY_TO_ONE', 'SINGLE', ?, ?)`,
          [
            left.id,
            right.id,
            JSON.stringify([{ left: body.left_field, right: body.right_field }]),
            requireAuth(c).userId,
          ],
        )
        await writeAudit(conn, c, {
          workspaceId: workspace.id,
          entityType: 'relation',
          entityId: insertedId(result),
          action: 'CREATE',
          newValues: { left: left.name, right: right.name, ...body },
        })
      })
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppError(409, 'CONFLICT', 'These datasets are already related.')
      }
      throw error
    }
    data.invalidate(left.id)
    return c.json(await listRelations(pool, left.id), 201)
  })

  routes.delete('/relations/:id', async (c) => {
    const workspace = requireEditor(c)
    const id = idParam(c, 'id')
    const row = await selectOne<{ left_dataset_id: string; right_dataset_id: string }>(
      pool,
      `SELECT r.left_dataset_id, r.right_dataset_id FROM dataset_relations r
         JOIN datasets d ON d.id = r.left_dataset_id
        WHERE r.id = ? AND d.workspace_id = ?`,
      [id, workspace.id],
    )
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Relation not found.')
    const used = await selectOne<{ title: string }>(
      pool,
      `SELECT w.title FROM worksheets w
         JOIN worksheet_fields x ON x.worksheet_id = w.id
         JOIN dataset_fields f ON f.id = x.field_id
        WHERE w.dataset_id = ? AND f.dataset_id = ? AND w.deleted_at IS NULL LIMIT 1`,
      [row.left_dataset_id, row.right_dataset_id],
    )
    if (used) {
      throw new AppError(409, 'CONFLICT', 'The relation is still used.', [
        { field: 'relation', message: `IN_USE|${used.title}` },
      ])
    }
    await withTransaction(pool, async (conn) => {
      await execute(conn, 'DELETE FROM dataset_relations WHERE id = ?', [id])
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: 'relation',
        entityId: id,
        action: 'DELETE',
      })
    })
    data.invalidate(String(row.left_dataset_id))
    return c.body(null, 204)
  })

  // ------------------------------------------------------------------ detail rows

  const rowsCtx = { pool, config, data, live: services.live }

  /** A dataset this person may look into, and how far. */
  async function rowsAccess(c: Context<AppEnv>) {
    const auth = requireAuth(c)
    const meta = await datasetOf(data, c.get('workspace'), idParam(c, 'id'))
    const level = await rowLevel(pool, meta, auth)
    if (level === 'NONE') throw new AppError(403, 'FORBIDDEN', 'No permission for detail rows.')
    if (!meta.snapshot) throw new AppError(409, 'CONFLICT', 'This dataset has no figures yet.')
    return { auth, meta, level }
  }

  /** Labels of the columns of a source table, which a search on that table names. */
  const liveLabels = async (meta: DatasetMeta): Promise<Map<string, string>> => {
    if (!meta.live || !meta.connection_id) return new Map()
    const access = await sourceAccess(pool, config, meta.connection_id)
    const columns = await services.live.columns(access, meta.live, meta.is_people)
    const byKey = new Map([...meta.fields.values()].map((f) => [f.key, f.label]))
    return new Map(columns.map((col) => [col.id, byKey.get(col.key) ?? col.label]))
  }

  routes.post('/datasets/:id/rows', async (c) => {
    const meta = await datasetOf(data, c.get('workspace'), idParam(c, 'id'))
    const body = await parseBody(c, datasetRowsSchema)
    // A table in the dashboard editor, before it is saved. Its page filters may name columns
    // the table leaves out, which a reader must not try values on: editors build such tables
    // anyway, so only they may ask.
    const preview = body.page_filters.length > 0
    if (preview) requireEditor(c)
    const page = await showRows(services, c, meta, {
      search: body.filters,
      sort: body.sort ?? null,
      pageFilters: body.page_filters,
      reference: body.reference,
      page: body.page,
      pageSize: body.page_size,
      reveal: body.reveal,
      ...(body.columns && { columns: body.columns }),
      ...(body.order && { order: body.order }),
      ...(body.link_column && { link: body.link_column }),
    })
    return c.json(preview ? { ...page, page_filters: body.page_filters } : page)
  })

  /** Asking for a file: an administrator decides; an administrator's own request is approved. */
  routes.post('/datasets/:id/requests', async (c) => {
    try {
      const { auth, meta, level } = await rowsAccess(c)
      const body = await parseBody(c, rowRequestSchema)
      if (body.real_identity) {
        // Anybody else's request waits: the administrator who approves it decides on this.
        if (!auth.isAdmin) {
          throw new AppError(403, 'FORBIDDEN', 'Administrators only.', [
            { field: 'real_identity', message: 'ADMIN_ONLY' },
          ])
        }
        // Where approving offers it too: data about people at level 2, which administrators hold.
        if (!meta.is_people) throw refuse('real_identity', 'NOT_PEOPLE')
        // And only where the file can hold them: a copy of the data never keeps NIK or names.
        if (!(await holdsIdentity(rowsCtx, meta))) throw refuse('real_identity', 'NO_IDENTITY')
      }
      const viewer = { level, userId: auth.userId }
      const { rows, ignored } = await countRows(rowsCtx, meta, viewer, body.filters)
      const labels = await liveLabels(meta)
      const words = body.filters.map((f) => filterText(meta, f, labels)).join('; ')
      const id = await withTransaction(pool, async (conn) => {
        const result = await execute(
          conn,
          `INSERT INTO row_requests
             (workspace_id, dataset_id, requested_by, purpose, origin, filters_json, filters_text,
              level_code, row_count, status_code, real_identity, decided_by, decided_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            meta.workspace_id,
            meta.id,
            auth.userId,
            body.purpose,
            body.origin ?? null,
            JSON.stringify(body.filters),
            words ? words.slice(0, 2000) : null,
            level,
            rows,
            auth.isAdmin ? 'BUILDING' : 'WAITING',
            body.real_identity ? 1 : 0,
            auth.isAdmin ? auth.userId : null,
            auth.isAdmin ? new Date() : null,
          ],
        )
        const id = insertedId(result)
        await writeAudit(conn, c, {
          workspaceId: meta.workspace_id,
          entityType: 'dataset',
          entityId: meta.id,
          action: auth.isAdmin ? 'APPROVE_ROWS' : 'REQUEST_ROWS',
          newValues: {
            ...opened(meta, body.filters, labels),
            request: id,
            rows,
            level,
            purpose: body.purpose,
            // Approved at once, so the choice is logged here, as when approving somebody else's.
            ...(auth.isAdmin && { real_identity: body.real_identity }),
            ...(ignored.length > 0 && { ignored }),
          },
        })
        return id
      })
      if (auth.isAdmin) services.exports.start(id)
      const row = await requestById(pool, id)
      return c.json(requestDto(row as NonNullable<typeof row>, auth.userId), 201)
    } catch (error) {
      throw rowsError(error)
    }
  })

  // ------------------------------------------------------------------ permissions

  routes.get('/datasets/:id/grants', async (c) => {
    requireAdmin(c)
    const meta = await datasetOf(data, c.get('workspace'), idParam(c, 'id'))
    return c.json(await listGrants(services, meta.id))
  })

  routes.post('/datasets/:id/grants', async (c) => {
    const admin = requireAdmin(c)
    const meta = await datasetOf(data, c.get('workspace'), idParam(c, 'id'))
    const body = await parseBody(c, rowGrantSchema)
    // Until the end of that day in Jakarta.
    const expires = new Date(`${body.expires_at}T16:59:59.000Z`)
    if (expires.getTime() < Date.now()) throw refuse('expires_at', 'IN_THE_PAST')
    if (expires.getTime() > Date.now() + 366 * 86_400_000) throw refuse('expires_at', 'TOO_LONG')
    const member = await selectOne(
      pool,
      `SELECT u.id FROM users u
        WHERE u.id = ? AND u.is_active = 1
          AND (EXISTS (SELECT 1 FROM workspace_members m WHERE m.user_id = u.id AND m.workspace_id = ?)
               OR EXISTS (SELECT 1 FROM user_system_roles r WHERE r.user_id = u.id))`,
      [body.user_id, meta.workspace_id],
    )
    if (!member) throw refuse('user_id', 'NOT_A_MEMBER')
    await withTransaction(pool, async (conn) => {
      await execute(
        conn,
        `INSERT INTO content_permissions
           (user_id, dataset_id, access_level, can_view_rows, row_level_code, purpose,
            expires_at, granted_by)
         VALUES (?, ?, 'VIEWER', 1, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE can_view_rows = 1, row_level_code = VALUES(row_level_code),
           purpose = VALUES(purpose), expires_at = VALUES(expires_at),
           granted_by = VALUES(granted_by), granted_at = UTC_TIMESTAMP(3)`,
        [body.user_id, meta.id, body.level, body.purpose, expires, admin.userId],
      )
      await writeAudit(conn, c, {
        workspaceId: meta.workspace_id,
        entityType: 'dataset',
        entityId: meta.id,
        action: 'GRANT',
        newValues: {
          user_id: body.user_id,
          purpose: body.purpose,
          expires_at: body.expires_at,
          level: body.level,
        },
      })
    })
    return c.json(await listGrants(services, meta.id), 201)
  })

  routes.delete('/datasets/:id/grants/:grant', async (c) => {
    requireAdmin(c)
    const meta = await datasetOf(data, c.get('workspace'), idParam(c, 'id'))
    const result = await execute(
      pool,
      'DELETE FROM content_permissions WHERE id = ? AND dataset_id = ?',
      [idParam(c, 'grant'), meta.id],
    )
    if (result.affectedRows === 0) throw new AppError(404, 'NOT_FOUND', 'Permission not found.')
    await writeAudit(pool, c, {
      workspaceId: meta.workspace_id,
      entityType: 'dataset',
      entityId: meta.id,
      action: 'REVOKE',
      oldValues: { grant: idParam(c, 'grant') },
    })
    return c.json(await listGrants(services, meta.id))
  })

  routes.get('/datasets/:id/rules', async (c) => {
    requireAdmin(c)
    const meta = await datasetOf(data, c.get('workspace'), idParam(c, 'id'))
    return c.json(await listRules(services, meta))
  })

  routes.put('/datasets/:id/rules', async (c) => {
    const admin = requireAdmin(c)
    const meta = await datasetOf(data, c.get('workspace'), idParam(c, 'id'))
    const body = await parseBody(c, ruleSetSchema)
    const field = meta.fields.get(body.field_id)
    if (!field || field.formula?.aggregate) throw refuse('field_id', 'UNKNOWN_FIELD')
    await withTransaction(pool, async (conn) => {
      await execute(
        conn,
        `INSERT INTO dataset_access_rules
           (dataset_id, user_id, field_id, operator_code, values_json, created_by)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE operator_code = VALUES(operator_code),
           values_json = VALUES(values_json), created_by = VALUES(created_by)`,
        [
          meta.id,
          body.user_id,
          body.field_id,
          body.operator_code,
          JSON.stringify(body.values),
          admin.userId,
        ],
      )
      await writeAudit(conn, c, {
        workspaceId: meta.workspace_id,
        entityType: 'dataset',
        entityId: meta.id,
        action: 'GRANT',
        newValues: {
          user_id: body.user_id,
          field: field.label,
          operator_code: body.operator_code,
          values: body.values,
        },
      })
    })
    return c.json(await listRules(services, meta))
  })

  routes.delete('/datasets/:id/rules/:rule', async (c) => {
    requireAdmin(c)
    const meta = await datasetOf(data, c.get('workspace'), idParam(c, 'id'))
    await execute(pool, 'DELETE FROM dataset_access_rules WHERE id = ? AND dataset_id = ?', [
      idParam(c, 'rule'),
      meta.id,
    ])
    await writeAudit(pool, c, {
      workspaceId: meta.workspace_id,
      entityType: 'dataset',
      entityId: meta.id,
      action: 'REVOKE',
      oldValues: { rule: idParam(c, 'rule') },
    })
    return c.json(await listRules(services, meta))
  })

  return routes
}

/** Files hang on one shared "connection", because every dataset has one. */
async function fileConnection(
  conn: Parameters<Parameters<typeof withTransaction>[1]>[0],
  workspaceId: string,
  userId: string,
): Promise<string> {
  const known = await selectOne<{ id: string }>(
    conn,
    "SELECT id FROM data_connections WHERE workspace_id = ? AND connection_kind = 'FILE' LIMIT 1",
    [workspaceId],
  )
  if (known) return String(known.id)
  const result = await execute(
    conn,
    `INSERT INTO data_connections (workspace_id, name, connection_kind, created_by)
     VALUES (?, 'Berkas', 'FILE', ?)`,
    [workspaceId, userId],
  )
  return insertedId(result)
}

async function listGrants({ pool }: Services, datasetId: string): Promise<GrantDto[]> {
  const rows = await select<{
    id: string
    user_id: string
    display_name: string
    email: string
    purpose: string
    expires_at: Date
    granter_id: string | null
    granter_name: string | null
    granted_at: Date
    row_level_code: string
  }>(
    pool,
    `SELECT p.id, u.id AS user_id, u.display_name, u.email, p.purpose, p.expires_at,
            g.id AS granter_id, g.display_name AS granter_name, p.granted_at, p.row_level_code
       FROM content_permissions p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN users g ON g.id = p.granted_by
      WHERE p.dataset_id = ? AND p.can_view_rows = 1 ORDER BY u.display_name`,
    [datasetId],
  )
  return rows.map((row) => ({
    id: String(row.id),
    user: { id: String(row.user_id), display_name: row.display_name, email: row.email },
    purpose: row.purpose,
    expires_at: iso(row.expires_at) as string,
    expired: row.expires_at.getTime() <= Date.now(),
    granted_by: row.granter_id
      ? { id: String(row.granter_id), display_name: row.granter_name ?? '' }
      : null,
    granted_at: iso(row.granted_at) as string,
    level: row.row_level_code === 'FULL' ? 'FULL' : 'MASKED',
  }))
}

async function listRules({ pool }: Services, meta: DatasetMeta): Promise<RuleDto[]> {
  const rows = await select<{
    id: string
    user_id: string
    display_name: string
    field_id: string
    operator_code: 'IN' | 'NOT_IN'
    values_json: unknown
  }>(
    pool,
    `SELECT r.id, r.user_id, u.display_name, r.field_id, r.operator_code, r.values_json
       FROM dataset_access_rules r JOIN users u ON u.id = r.user_id
      WHERE r.dataset_id = ? ORDER BY u.display_name, r.id`,
    [meta.id],
  )
  return rows.map((row) => ({
    id: String(row.id),
    user: { id: String(row.user_id), display_name: row.display_name },
    field: {
      id: String(row.field_id),
      label: meta.fields.get(String(row.field_id))?.label ?? '',
    },
    operator_code: row.operator_code,
    values: parseJson<(string | null)[]>(row.values_json) ?? [],
  }))
}
