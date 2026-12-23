import type { SiteSettings } from '@dashboard/shared'
import type { Pool } from 'mysql2/promise'
import { DAY_MS, purge, PURGE_ORDER } from '../content/trash.js'
import { KIND } from '../content/repository.js'
import { execute, select, selectOne } from '../db/tx.js'
import type { PrivateStorage } from '../files/storage.js'
import { expireExports } from '../data/row-requests.js'
import { writeSystemAudit } from '../lib/audit.js'

/**
 * The daily clean-up. Versions and snapshots in use always stay; what goes is only what
 * nobody can reach any more, after the number of days an administrator chose.
 */
export interface RetentionReport {
  dry_run: boolean
  trash_purged: number
  revisions_removed: number
  files_removed: number
  uploads_removed: number
  /** Approved files of detail rows past their seven days. */
  exports_removed: number
  sessions_removed: number
  login_attempts_removed: number
  /** Sign-ins that waited for a two-step code and were never finished. */
  two_factor_challenges_removed: number
  recovery_requests_removed: number
  reset_links_removed: number
  query_runs_removed: number
}

/** Fixed periods, in days. */
const KEEP = {
  deletedFiles: 7,
  sessions: 7,
  loginAttempts: 90,
  recoveryRequests: 180,
  resetLinks: 30,
  queryRuns: 180,
} as const

export async function runRetention(
  pool: Pool,
  storage: PrivateStorage,
  settings: SiteSettings,
  options: { dryRun?: boolean; now?: Date } = {},
): Promise<RetentionReport> {
  const now = options.now ?? new Date()
  const dryRun = options.dryRun ?? false
  const before = (days: number) => new Date(now.getTime() - days * DAY_MS)
  const report: RetentionReport = {
    dry_run: dryRun,
    trash_purged: 0,
    revisions_removed: 0,
    files_removed: 0,
    uploads_removed: 0,
    exports_removed: 0,
    sessions_removed: 0,
    login_attempts_removed: 0,
    two_factor_challenges_removed: 0,
    recovery_requests_removed: 0,
    reset_links_removed: 0,
    query_runs_removed: 0,
  }
  /** DELETE, or only count in a dry run. `tail` is always a constant of this file. */
  const remove = async (tail: string, params: unknown[]): Promise<number> => {
    if (!dryRun) return (await execute(pool, `DELETE FROM ${tail}`, params)).affectedRows
    const row = await selectOne<{ n: number }>(pool, `SELECT COUNT(*) AS n FROM ${tail}`, params)
    return Number(row?.n ?? 0)
  }

  // 1. The trash, in an order in which nothing still points at what goes.
  for (const kind of PURGE_ORDER) {
    const table = kind === 'DATASET' ? 'datasets' : KIND[kind].table
    const title = kind === 'DATASET' ? 'name' : 'title'
    const rows = await select<{ id: string; workspace_id: string; title: string }>(
      pool,
      `SELECT id, workspace_id, ${title} AS title FROM ${table}
        WHERE deleted_at IS NOT NULL AND deleted_at < ? LIMIT 500`,
      [before(settings['retention.trash_days'])],
    )
    for (const row of rows) {
      if (dryRun) {
        report.trash_purged += 1
        continue
      }
      if (!(await purge(pool, storage, kind, String(row.id)))) continue
      report.trash_purged += 1
      await writeSystemAudit(pool, {
        workspaceId: String(row.workspace_id),
        entityType: kind.toLowerCase(),
        entityId: String(row.id),
        action: 'PURGE',
        newValues: { title: row.title, days: settings['retention.trash_days'] },
      })
    }
  }

  // 2. Old versions, except the ones people see or an administrator still has to judge.
  const keep = settings['retention.revision_count']
  for (const kind of ['WORKSHEET', 'DASHBOARD', 'STORY'] as const) {
    const { table, column } = KIND[kind]
    const rows = await select<{ id: string }>(
      pool,
      `SELECT r.id FROM content_revisions r JOIN ${table} t ON t.id = r.content_id
        WHERE r.content_kind = ? AND r.version_number + ? <= t.current_version
          AND NOT (r.version_number <=> t.published_version)
          AND NOT EXISTS (SELECT 1 FROM publish_requests q WHERE q.${column} = t.id
                            AND q.status_code = 'PENDING' AND q.version_number = r.version_number)
        LIMIT 5000`,
      [kind, keep],
    )
    report.revisions_removed += rows.length
    if (!dryRun && rows.length > 0) {
      await execute(pool, 'DELETE FROM content_revisions WHERE id IN (?)', [rows.map((r) => r.id)])
    }
  }

  // 3. Pictures and source files somebody deleted, and older files of a dataset.
  const files = await select<{ id: string; storage_path: string }>(
    pool,
    `SELECT f.id, f.storage_path FROM file_objects f
      WHERE NOT EXISTS (SELECT 1 FROM datasets d WHERE d.source_file_id = f.id)
        AND NOT EXISTS (SELECT 1 FROM dashboards d
                         WHERE d.banner_file_id = f.id OR d.thumbnail_file_id = f.id)
        AND NOT EXISTS (SELECT 1 FROM stories s WHERE s.thumbnail_file_id = f.id)
        AND NOT EXISTS (SELECT 1 FROM dashboard_items i WHERE i.file_id = f.id)
        AND ((f.deleted_at IS NOT NULL AND f.deleted_at < ?)
             OR (f.file_kind = 'DATA' AND f.created_at < ?))
      LIMIT 1000`,
    [before(KEEP.deletedFiles), before(KEEP.deletedFiles)],
  )
  for (const file of files) {
    report.files_removed += 1
    if (dryRun) continue
    await execute(pool, 'DELETE FROM file_objects WHERE id = ?', [file.id])
    await storage.remove(file.storage_path)
  }
  if (!dryRun) report.uploads_removed = await storage.clearOldUploads(24, now.getTime())
  if (!dryRun) report.exports_removed = await expireExports(pool, storage, now)

  // 4. Traces of people that are no longer needed.
  const sessions = before(KEEP.sessions)
  report.sessions_removed = await remove(
    'user_sessions WHERE expires_at < ? OR last_seen_at < ? OR revoked_at < ?',
    [before(0), before(settings['auth.remember_days'] + KEEP.sessions), sessions],
  )
  report.login_attempts_removed = await remove('auth_login_attempts WHERE attempted_at < ?', [
    before(KEEP.loginAttempts),
  ])
  // Each waits five minutes; past that it opens nothing and only takes room.
  report.two_factor_challenges_removed = await remove(
    'two_factor_challenges WHERE expires_at < ?',
    [before(0)],
  )
  report.reset_links_removed = await remove('password_reset_links WHERE expires_at < ?', [
    before(KEEP.resetLinks),
  ])
  report.recovery_requests_removed = await remove(
    `account_recovery_requests
      WHERE status_code <> 'OPEN' AND COALESCE(handled_at, last_submitted_at) < ?`,
    [before(KEEP.recoveryRequests)],
  )
  report.query_runs_removed = await remove('query_runs WHERE created_at < ?', [
    before(KEEP.queryRuns),
  ])
  return report
}
