import type {
  IdString,
  QueryFilter,
  RowLevel,
  RowRequestDto,
  RowRequestStatus,
} from '@dashboard/shared'
import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { createGzip } from 'node:zlib'
import { execute, iso, parseJson, select, selectOne, type Db } from '../db/tx.js'
import type { PrivateStorage } from '../files/storage.js'
import { writeSystemAudit } from '../lib/audit.js'
import { writeRows, type RowsContext } from './detail-rows.js'
import { DataProblem } from './raw.js'

/** An approved file stays this long; then it is removed. */
export const EXPORT_DAYS = 7

interface RequestRow {
  id: string
  workspace_id: string
  workspace_name: string
  dataset_id: string
  dataset_name: string
  is_people: number
  requested_by: string
  requester_name: string
  requester_email: string
  purpose: string
  origin: string | null
  filters_json: unknown
  filters_text: string | null
  level_code: RowLevel
  row_count: number | string
  status_code: RowRequestStatus
  real_identity: number
  decided_by: string | null
  decider_name: string | null
  decided_at: Date | null
  decision_note: string | null
  object_key: string | null
  file_bytes: number | string | null
  ready_at: Date | null
  expires_at: Date | null
  download_count: number
  created_at: Date
  error_message: string | null
}

export const REQUEST_SELECT = `
  SELECT r.id, r.workspace_id, w.name AS workspace_name, r.dataset_id, d.name AS dataset_name,
         d.is_people, r.requested_by, u.display_name AS requester_name, u.email AS requester_email,
         r.purpose, r.origin, r.filters_json, r.filters_text, r.level_code, r.row_count,
         r.status_code, r.real_identity, r.decided_by, g.display_name AS decider_name,
         r.decided_at, r.decision_note, r.object_key, r.file_bytes, r.ready_at, r.expires_at,
         r.download_count, r.created_at, r.error_message
    FROM row_requests r
    JOIN workspaces w ON w.id = r.workspace_id
    JOIN datasets d ON d.id = r.dataset_id
    JOIN users u ON u.id = r.requested_by
    LEFT JOIN users g ON g.id = r.decided_by`

/** `hasIdentity` is told only for a waiting request in the administrators' list. */
export function requestDto(
  row: RequestRow,
  viewerId: string,
  hasIdentity?: boolean,
): RowRequestDto {
  const expires = row.expires_at
  const ready = row.status_code === 'READY' && !!expires && expires.getTime() > Date.now()
  return {
    id: String(row.id) as IdString,
    dataset: {
      id: String(row.dataset_id) as IdString,
      name: row.dataset_name,
      is_people: Number(row.is_people) === 1,
    },
    workspace: { id: String(row.workspace_id) as IdString, name: row.workspace_name },
    requester: {
      id: String(row.requested_by) as IdString,
      display_name: row.requester_name,
      email: row.requester_email,
    },
    purpose: row.purpose,
    origin: row.origin,
    filters_text: row.filters_text,
    filters: parseJson<QueryFilter[]>(row.filters_json) ?? [],
    level: row.level_code === 'FULL' ? 'FULL' : 'MASKED',
    rows: Number(row.row_count),
    status: ready || row.status_code !== 'READY' ? row.status_code : 'EXPIRED',
    real_identity: Number(row.real_identity) === 1,
    ...(hasIdentity !== undefined && { has_identity: hasIdentity }),
    decided_by: row.decided_by
      ? { id: String(row.decided_by) as IdString, display_name: row.decider_name ?? '' }
      : null,
    decided_at: iso(row.decided_at),
    note: row.decision_note,
    failure: row.status_code === 'FAILED' ? (row.error_message ?? 'INTERNAL') : null,
    file_bytes: row.file_bytes === null ? null : Number(row.file_bytes),
    ready_at: iso(row.ready_at),
    expires_at: iso(row.expires_at),
    downloads: Number(row.download_count),
    created_at: iso(row.created_at) as string,
    can_download: ready && String(row.requested_by) === viewerId,
  }
}

export async function requestById(db: Db, id: string): Promise<RequestRow | null> {
  return selectOne<RequestRow>(db, `${REQUEST_SELECT} WHERE r.id = ?`, [id])
}

/**
 * Builds the files of approved requests, one at a time so a large file never slows the
 * website for everybody else. A file is written beside its place and moved in when whole.
 */
export class RowExports {
  private readonly queue: string[] = []
  private running: Promise<void> | null = null

  constructor(
    private readonly ctx: RowsContext,
    private readonly storage: PrivateStorage,
    private readonly logError: (error: unknown) => void,
  ) {}

  start(requestId: string): void {
    if (!this.queue.includes(requestId)) this.queue.push(requestId)
    if (!this.running) {
      this.running = this.work().finally(() => {
        this.running = null
      })
    }
  }

  /** Resolves when nothing is being built. */
  async idle(): Promise<void> {
    while (this.running) await this.running
  }

  /** Requests that were being built when the server stopped start again. */
  async resume(): Promise<number> {
    const rows = await select<{ id: string }>(
      this.ctx.pool,
      "SELECT id FROM row_requests WHERE status_code = 'BUILDING' ORDER BY id",
    )
    for (const row of rows) this.start(String(row.id))
    return rows.length
  }

  private async work(): Promise<void> {
    for (let id = this.queue.shift(); id !== undefined; id = this.queue.shift()) {
      await this.build(id).catch(this.logError)
    }
  }

  private async build(id: string): Promise<void> {
    const { pool, data } = this.ctx
    const row = await requestById(pool, id)
    if (!row || row.status_code !== 'BUILDING') return
    const key = this.storage.exportKey(id)
    const target = this.storage.pathOf(key)
    const temp = `${target}.${randomUUID()}.part`
    try {
      const meta = await data.meta(String(row.dataset_id))
      if (!meta || meta.deleted) throw new DataProblem('EMPTY')
      await mkdir(dirname(target), { recursive: true })
      const gzip = createGzip({ level: 6 })
      const file = createWriteStream(temp, { flags: 'wx' })
      const done = new Promise<void>((resolve, reject) => {
        file.on('finish', resolve)
        file.on('error', reject)
        gzip.on('error', reject)
      })
      gzip.pipe(file)
      const write = (text: string) =>
        new Promise<void>((resolve) => {
          if (gzip.write(text)) resolve()
          else gzip.once('drain', resolve)
        })
      const rows = await writeRows(
        this.ctx,
        meta,
        { level: row.level_code === 'FULL' ? 'FULL' : 'MASKED', userId: String(row.requested_by) },
        parseJson<QueryFilter[]>(row.filters_json) ?? [],
        Number(row.real_identity) === 1,
        write,
      )
      gzip.end()
      await done
      await rename(temp, target)
      const { size } = await stat(target)
      await execute(
        pool,
        `UPDATE row_requests
            SET status_code = 'READY', object_key = ?, file_bytes = ?, row_count = ?,
                ready_at = UTC_TIMESTAMP(3),
                expires_at = UTC_TIMESTAMP(3) + INTERVAL ${EXPORT_DAYS} DAY, error_message = NULL
          WHERE id = ? AND status_code = 'BUILDING'`,
        [key, size, rows, id],
      )
      await writeSystemAudit(pool, {
        workspaceId: String(row.workspace_id),
        entityType: 'dataset',
        entityId: String(row.dataset_id),
        action: 'EXPORT',
        newValues: { request: id, name: row.dataset_name, rows, bytes: size },
      })
    } catch (error) {
      await rm(temp, { force: true })
      const code = error instanceof DataProblem ? error.code : 'INTERNAL'
      await execute(
        pool,
        `UPDATE row_requests SET status_code = 'FAILED', error_message = ?
          WHERE id = ? AND status_code = 'BUILDING'`,
        [code, id],
      )
      if (!(error instanceof DataProblem)) throw error
    }
  }
}

/** Files past their seven days are removed; their requests stay as a record. */
export async function expireExports(
  db: Db,
  storage: PrivateStorage,
  now = new Date(),
): Promise<number> {
  const due = await select<{ id: string; object_key: string | null }>(
    db,
    "SELECT id, object_key FROM row_requests WHERE status_code = 'READY' AND expires_at <= ?",
    [now],
  )
  for (const row of due) {
    if (row.object_key) await storage.remove(row.object_key).catch(() => undefined)
    await execute(
      db,
      "UPDATE row_requests SET status_code = 'EXPIRED', object_key = NULL WHERE id = ?",
      [row.id],
    )
  }
  // Also what a stopped server or a removed dataset left behind.
  await storage.clearOldExports(EXPORT_DAYS + 1, now.getTime())
  return due.length
}
