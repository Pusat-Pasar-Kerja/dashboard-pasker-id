import { rowRequestDecisionSchema, type RowRequestDto } from '@dashboard/shared'
import { Hono, type Context } from 'hono'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { requireAdmin, requireAuth } from '../auth/middleware.js'
import { rowLevel } from '../data/datasets.js'
import { holdsIdentity } from '../data/detail-rows.js'
import { DataProblem } from '../data/raw.js'
import { REQUEST_SELECT, requestById, requestDto } from '../data/row-requests.js'
import type { DatasetMeta } from '../data/service.js'
import { execute, select } from '../db/tx.js'
import { disposition } from '../files/receive.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'
import { rowsError } from './datasets.js'

const refuse = (field: string, message: string) =>
  new AppError(422, 'VALIDATION_ERROR', 'The submitted data is invalid.', [{ field, message }])

const notFound = () => new AppError(404, 'NOT_FOUND', 'Request not found.')

const gone = () =>
  new AppError(404, 'NOT_FOUND', 'The file is gone.', [{ field: 'file', message: 'FILE_GONE' }])

/** What the page of one's own requests says when a download link leads nowhere. */
function downloadProblem(error: AppError): 'FILE_GONE' | 'NOT_FOUND' | 'SIGNED_OUT' {
  if (error.status === 401) return 'SIGNED_OUT'
  return error.details.some((detail) => detail.message === 'FILE_GONE') ? 'FILE_GONE' : 'NOT_FOUND'
}

/** Requests for files of detail rows: the requester's own, and the administrators' list. */
export function rowRequestRoutes(services: Services) {
  const { pool, data, storage, config } = services
  const rowsCtx = { pool, config, data, live: services.live }
  const routes = new Hono<AppEnv>()

  /**
   * Per dataset of these requests, whether a file of its rows can include NIK and names. A
   * source that cannot be asked now offers no tick; approving asks again.
   */
  async function identityOf(datasetIds: string[]): Promise<Map<string, boolean>> {
    const answers = await Promise.all(
      [...new Set(datasetIds)].map(async (id) => {
        const meta = await data.meta(id)
        if (!meta || meta.deleted) return [id, false] as const
        try {
          return [id, await holdsIdentity(rowsCtx, meta)] as const
        } catch (error) {
          if (error instanceof DataProblem) return [id, false] as const
          throw error
        }
      }),
    )
    return new Map(answers)
  }

  /** The same question when deciding, where a source that cannot be asked says why. */
  async function fileHoldsIdentity(meta: DatasetMeta): Promise<boolean> {
    try {
      return await holdsIdentity(rowsCtx, meta)
    } catch (error) {
      throw rowsError(error)
    }
  }

  routes.get('/row-requests', async (c) => {
    const auth = requireAuth(c)
    const rows = await select<Parameters<typeof requestDto>[0]>(
      pool,
      `${REQUEST_SELECT} WHERE r.requested_by = ? ORDER BY r.id DESC LIMIT 200`,
      [auth.userId],
    )
    return c.json(rows.map((row) => requestDto(row, auth.userId)) satisfies RowRequestDto[])
  })

  routes.post('/row-requests/:id/cancel', async (c) => {
    const auth = requireAuth(c)
    const row = await requestById(pool, idParam(c, 'id'))
    if (!row || String(row.requested_by) !== auth.userId) throw notFound()
    if (row.status_code !== 'WAITING') throw refuse('status', 'NOT_WAITING')
    await execute(
      pool,
      "UPDATE row_requests SET status_code = 'CANCELLED' WHERE id = ? AND status_code = 'WAITING'",
      [row.id],
    )
    await writeAudit(pool, c, {
      workspaceId: String(row.workspace_id),
      entityType: 'dataset',
      entityId: String(row.dataset_id),
      action: 'CANCEL_ROWS',
      newValues: { request: String(row.id), name: row.dataset_name },
    })
    const fresh = await requestById(pool, String(row.id))
    return c.json(requestDto(fresh as NonNullable<typeof fresh>, auth.userId))
  })

  /** Only the requester downloads, and every download is written down. */
  routes.get('/row-requests/:id/file', async (c) => {
    try {
      return await sendFile(c)
    } catch (error) {
      // The download is a link the browser follows: it goes back to the page, which says why.
      if (!(error instanceof AppError) || c.req.header('Sec-Fetch-Mode') !== 'navigate') throw error
      return c.redirect(`${config.siteUrl}pengajuan-saya?galat=${downloadProblem(error)}`, 303)
    }
  })

  async function sendFile(c: Context<AppEnv>) {
    const auth = requireAuth(c)
    const row = await requestById(pool, idParam(c, 'id'))
    if (!row || String(row.requested_by) !== auth.userId) throw notFound()
    const dto = requestDto(row, auth.userId)
    if (!dto.can_download || !row.object_key) throw gone()
    const path = storage.pathOf(row.object_key)
    const info = await stat(path).catch(() => null)
    if (!info) throw gone()
    await execute(
      pool,
      'UPDATE row_requests SET download_count = download_count + 1 WHERE id = ?',
      [row.id],
    )
    await writeAudit(pool, c, {
      workspaceId: String(row.workspace_id),
      entityType: 'dataset',
      entityId: String(row.dataset_id),
      action: 'DOWNLOAD_ROWS',
      newValues: {
        request: String(row.id),
        name: row.dataset_name,
        rows: Number(row.row_count),
        real_identity: Number(row.real_identity) === 1,
      },
    })
    const day = (row.ready_at ?? new Date()).toISOString().slice(0, 10)
    c.header('Content-Type', 'application/gzip')
    c.header('Content-Length', String(info.size))
    c.header('Content-Disposition', disposition('attachment', `${row.dataset_name} ${day}.csv.gz`))
    c.header('X-Content-Type-Options', 'nosniff')
    return c.body(Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>)
  }

  // ------------------------------------------------------------------ administrators

  routes.get('/admin/row-requests', async (c) => {
    const admin = requireAdmin(c)
    const waiting = c.req.query('status') === 'WAITING'
    const rows = await select<Parameters<typeof requestDto>[0]>(
      pool,
      `${REQUEST_SELECT} ${waiting ? "WHERE r.status_code = 'WAITING'" : ''}
        ORDER BY (r.status_code = 'WAITING') DESC, r.id DESC LIMIT 500`,
    )
    // Only a waiting request can still get real NIK and names, so only those are looked up.
    const holds = await identityOf(
      rows.filter((row) => row.status_code === 'WAITING').map((row) => String(row.dataset_id)),
    )
    return c.json(
      rows.map((row) =>
        requestDto(
          row,
          admin.userId,
          row.status_code === 'WAITING' ? holds.get(String(row.dataset_id)) : undefined,
        ),
      ) satisfies RowRequestDto[],
    )
  })

  routes.post('/admin/row-requests/:id/decide', async (c) => {
    const admin = requireAdmin(c)
    const body = await parseBody(c, rowRequestDecisionSchema)
    const row = await requestById(pool, idParam(c, 'id'))
    if (!row) throw notFound()
    if (row.status_code !== 'WAITING') throw refuse('status', 'NOT_WAITING')
    if (body.approve && body.real_identity) {
      // Real names and NIK only for somebody who holds level 2 now, not only when asking.
      const meta = await data.meta(String(row.dataset_id))
      const requester = String(row.requested_by)
      const level = meta
        ? await rowLevel(pool, meta, { userId: requester, isAdmin: await isAdmin(requester) })
        : 'NONE'
      if (row.level_code !== 'FULL' || level !== 'FULL') {
        throw refuse('real_identity', 'NEEDS_LEVEL_TWO')
      }
      // The page offers it for data about people only; the API holds to the same.
      if (!meta?.is_people) throw refuse('real_identity', 'NOT_PEOPLE')
      // And only where the file can hold them: a copy of the data never keeps NIK or names.
      if (!(await fileHoldsIdentity(meta))) throw refuse('real_identity', 'NO_IDENTITY')
    }
    const status = body.approve ? 'BUILDING' : 'REJECTED'
    const result = await execute(
      pool,
      `UPDATE row_requests
          SET status_code = ?, real_identity = ?, decided_by = ?, decided_at = UTC_TIMESTAMP(3),
              decision_note = ?
        WHERE id = ? AND status_code = 'WAITING'`,
      [status, body.approve && body.real_identity ? 1 : 0, admin.userId, body.note ?? null, row.id],
    )
    if (result.affectedRows === 0) throw refuse('status', 'NOT_WAITING')
    await writeAudit(pool, c, {
      workspaceId: String(row.workspace_id),
      entityType: 'dataset',
      entityId: String(row.dataset_id),
      action: body.approve ? 'APPROVE_ROWS' : 'REJECT_ROWS',
      newValues: {
        request: String(row.id),
        name: row.dataset_name,
        requester: row.requester_name,
        rows: Number(row.row_count),
        real_identity: body.approve && body.real_identity,
        ...(body.note && { note: body.note }),
      },
    })
    if (body.approve) services.exports.start(String(row.id))
    const fresh = await requestById(pool, String(row.id))
    return c.json(requestDto(fresh as NonNullable<typeof fresh>, admin.userId))
  })

  /** A file that could not be made is tried again, with the same approval. */
  routes.post('/admin/row-requests/:id/retry', async (c) => {
    const admin = requireAdmin(c)
    const row = await requestById(pool, idParam(c, 'id'))
    if (!row) throw notFound()
    if (row.status_code !== 'FAILED') throw refuse('status', 'NOT_FAILED')
    const result = await execute(
      pool,
      `UPDATE row_requests SET status_code = 'BUILDING', error_message = NULL
        WHERE id = ? AND status_code = 'FAILED'`,
      [row.id],
    )
    // Two administrators pressing at once start one file.
    if (result.affectedRows === 0) throw refuse('status', 'NOT_FAILED')
    await writeAudit(pool, c, {
      workspaceId: String(row.workspace_id),
      entityType: 'dataset',
      entityId: String(row.dataset_id),
      action: 'RETRY_ROWS',
      newValues: { request: String(row.id), name: row.dataset_name, rows: Number(row.row_count) },
    })
    services.exports.start(String(row.id))
    const fresh = await requestById(pool, String(row.id))
    return c.json(requestDto(fresh as NonNullable<typeof fresh>, admin.userId))
  })

  async function isAdmin(userId: string): Promise<boolean> {
    const rows = await select<{ role_code: string }>(
      pool,
      'SELECT role_code FROM user_system_roles WHERE user_id = ?',
      [userId],
    )
    return rows.length > 0
  }

  return routes
}
