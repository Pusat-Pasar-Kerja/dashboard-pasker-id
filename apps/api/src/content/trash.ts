import type { ContentKind, TrashItem } from '@dashboard/shared'
import type { Pool } from 'mysql2/promise'
import { execute, iso, select, withTransaction } from '../db/tx.js'
import type { PrivateStorage } from '../files/storage.js'
import { figureUses } from './in-use.js'
import { KIND } from './repository.js'

export type TrashKind = ContentKind | 'DATASET'

/** Order matters: what points at something goes before the thing it points at. */
export const PURGE_ORDER: TrashKind[] = ['STORY', 'DASHBOARD', 'WORKSHEET', 'DATASET']

const tableOf = (kind: TrashKind) =>
  kind === 'DATASET'
    ? { table: 'datasets', title: 'name' }
    : { table: KIND[kind].table, title: 'title' }

export const DAY_MS = 86_400_000

export async function listTrash(
  pool: Pool,
  workspaceId: string,
  days: number,
): Promise<TrashItem[]> {
  const rows = await select<{ id: string; kind: TrashKind; title: string; deleted_at: Date }>(
    pool,
    PURGE_ORDER.map((kind) => {
      const { table, title } = tableOf(kind)
      return `SELECT id, '${kind}' AS kind, ${title} AS title, deleted_at FROM ${table}
               WHERE workspace_id = ? AND deleted_at IS NOT NULL`
    }).join(' UNION ALL ') + ' ORDER BY deleted_at DESC',
    PURGE_ORDER.map(() => workspaceId),
  )
  return rows.map((row) => ({
    id: String(row.id),
    kind: row.kind,
    title: row.title,
    deleted_at: iso(row.deleted_at) as string,
    purge_at: new Date(row.deleted_at.getTime() + days * DAY_MS).toISOString(),
  }))
}

const isStillNeeded = (error: unknown) =>
  (error as { code?: string } | null)?.code === 'ER_ROW_IS_REFERENCED_2'

/**
 * Remove one thing from the trash for good. Answers false when something else still points at
 * it, for example a chart on a dashboard that is in the trash too.
 */
export async function purge(
  pool: Pool,
  storage: PrivateStorage,
  kind: TrashKind,
  id: string,
): Promise<boolean> {
  const { table } = tableOf(kind)
  const files: string[] = []
  try {
    const gone = await withTransaction(pool, async (conn) => {
      // A text's figures hold on to their chart as a chart on the canvas does with its key.
      if (kind === 'WORKSHEET') {
        const needed = await select<{ id: string }>(
          conn,
          `SELECT i.id FROM dashboard_items i WHERE ${figureUses('i', '?')} LIMIT 1`,
          [id],
        )
        if (needed.length > 0) return false
      }
      if (kind === 'DATASET') {
        const snapshots = await select<{ file_path: string }>(
          conn,
          'SELECT file_path FROM dataset_snapshots WHERE dataset_id = ? AND file_path IS NOT NULL',
          [id],
        )
        files.push(...snapshots.map((s) => s.file_path))
        // The fields go with their dataset, but a rule for a person holds on to its field.
        await execute(conn, 'DELETE FROM dataset_access_rules WHERE dataset_id = ?', [id])
      }
      await execute(
        conn,
        'DELETE FROM content_revisions WHERE content_kind = ? AND content_id = ?',
        [kind, id],
      )
      const source =
        kind === 'DATASET'
          ? await select<{ source_file_id: string | null }>(
              conn,
              'SELECT source_file_id FROM datasets WHERE id = ?',
              [id],
            )
          : []
      const result = await execute(
        conn,
        `DELETE FROM ${table} WHERE id = ? AND deleted_at IS NOT NULL`,
        [id],
      )
      const fileId = source[0]?.source_file_id
      if (result.affectedRows > 0 && fileId) {
        await execute(conn, 'UPDATE file_objects SET deleted_at = UTC_TIMESTAMP(3) WHERE id = ?', [
          fileId,
        ])
      }
      return result.affectedRows > 0
    })
    if (gone) for (const key of files) await storage.remove(key)
    return gone
  } catch (error) {
    if (isStillNeeded(error)) return false
    throw error
  }
}
