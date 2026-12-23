import { isOneOf } from '@dashboard/shared'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { requireAdmin } from '../auth/middleware.js'
import { figureUses } from '../content/in-use.js'
import { listTrash, purge, PURGE_ORDER, type TrashKind } from '../content/trash.js'
import { KIND } from '../content/repository.js'
import { resumeSchedule } from '../data/jobs.js'
import { execute, selectOne, withTransaction } from '../db/tx.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import { idParam } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'
import { requireEditor } from '../workspaces/access.js'

const isKind = isOneOf(PURGE_ORDER)

/** Deleted things wait here until somebody brings them back or their time is over. */
export function trashRoutes(services: Services) {
  const { pool, settings, storage, data } = services
  const routes = new Hono<AppEnv>()

  async function itemOf(c: Context<AppEnv>) {
    const workspace = requireEditor(c)
    const kind = (c.req.param('kind') ?? '').toUpperCase()
    if (!isKind(kind)) throw new AppError(404, 'NOT_FOUND', 'Not found.')
    const id = idParam(c, 'id')
    const table = kind === 'DATASET' ? 'datasets' : KIND[kind].table
    const row = await selectOne<{ title: string; dataset_id: string | null }>(
      pool,
      `SELECT ${kind === 'DATASET' ? 'name' : 'title'} AS title,
              ${kind === 'WORKSHEET' ? 'dataset_id' : 'NULL'} AS dataset_id
         FROM ${table} WHERE id = ? AND workspace_id = ? AND deleted_at IS NOT NULL`,
      [id, workspace.id],
    )
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Not in the trash.')
    return { workspace, kind: kind as TrashKind, id, table, ...row }
  }

  const days = async () => (await settings.get())['retention.trash_days']

  routes.get('/trash', async (c) =>
    c.json(await listTrash(pool, requireEditor(c).id, await days())),
  )

  routes.post('/trash/:kind/:id/restore', async (c) => {
    const { workspace, kind, id, table, title, dataset_id: datasetId } = await itemOf(c)
    // A chart without its data cannot be shown; the data has to come back first.
    if (datasetId) {
      const parent = await selectOne<{ name: string; deleted_at: Date | null }>(
        pool,
        'SELECT name, deleted_at FROM datasets WHERE id = ?',
        [datasetId],
      )
      if (parent?.deleted_at) {
        throw new AppError(409, 'CONFLICT', 'Bring back its data first.', [
          { field: 'dataset', message: `IN_TRASH|${parent.name}` },
        ])
      }
    }
    const missing = await missingParts(kind, id)
    if (missing.length > 0) {
      throw new AppError(409, 'CONFLICT', 'Bring back its parts first.', [
        { field: 'parts', message: `IN_TRASH|${missing.join(', ')}` },
      ])
    }
    await withTransaction(pool, async (conn) => {
      await execute(conn, `UPDATE ${table} SET deleted_at = NULL WHERE id = ?`, [id])
      if (kind === 'DATASET') await resumeSchedule(conn, id)
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: kind.toLowerCase(),
        entityId: id,
        action: 'RESTORE',
        newValues: { title },
      })
    })
    data.invalidate()
    return c.json(await listTrash(pool, workspace.id, await days()))
  })

  async function missingParts(kind: TrashKind, id: string): Promise<string[]> {
    if (kind !== 'DASHBOARD' && kind !== 'STORY') return []
    const row = await selectOne<{ names: string | null }>(
      pool,
      kind === 'DASHBOARD'
        ? `SELECT GROUP_CONCAT(DISTINCT w.title SEPARATOR ', ') AS names
             FROM dashboard_pages p JOIN dashboard_items i ON i.page_id = p.id
             JOIN worksheets w
               ON (w.id = i.worksheet_id OR ${figureUses('i', 'w.id')})
              AND w.deleted_at IS NOT NULL
            WHERE p.dashboard_id = ?`
        : `SELECT GROUP_CONCAT(DISTINCT COALESCE(w.title, d.title) SEPARATOR ', ') AS names
             FROM story_slides s
             LEFT JOIN worksheets w ON w.id = s.worksheet_id AND w.deleted_at IS NOT NULL
             LEFT JOIN dashboards d ON d.id = s.dashboard_id AND d.deleted_at IS NOT NULL
            WHERE s.story_id = ? AND (w.id IS NOT NULL OR d.id IS NOT NULL)`,
      [id],
    )
    return row?.names ? [row.names] : []
  }

  /** For good. Only administrators, because nothing brings it back. */
  routes.delete('/trash/:kind/:id', async (c) => {
    requireAdmin(c)
    const { workspace, kind, id, title } = await itemOf(c)
    if (!(await purge(pool, storage, kind, id))) {
      throw new AppError(409, 'CONFLICT', 'Something else in the trash still needs this.', [
        { field: 'trash', message: 'STILL_USED' },
      ])
    }
    await writeAudit(pool, c, {
      workspaceId: workspace.id,
      entityType: kind.toLowerCase(),
      entityId: id,
      action: 'PURGE',
      oldValues: { title },
    })
    data.invalidate()
    return c.json(await listTrash(pool, workspace.id, await days()))
  })

  return routes
}
