import type { AccountHistory } from '@dashboard/shared'
import type { Context } from 'hono'
import type { PoolConnection } from 'mysql2/promise'
import { revokeUserSessions } from '../auth/sessions.js'
import { execute, selectOne, type Db } from '../db/tx.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import type { AppEnv } from '../types.js'

/** What an account has done, so its removal can be explained before it happens. */
export async function accountHistory(db: Db, userId: string): Promise<AccountHistory> {
  const row = await selectOne<Record<string, number>>(
    db,
    `SELECT (SELECT COUNT(*) FROM worksheets WHERE created_by = ? OR updated_by = ?) AS worksheets,
            (SELECT COUNT(*) FROM dashboards WHERE created_by = ? OR updated_by = ?) AS dashboards,
            (SELECT COUNT(*) FROM stories WHERE created_by = ? OR updated_by = ?) AS stories,
            (SELECT COUNT(*) FROM datasets WHERE created_by = ? OR updated_by = ?) AS datasets,
            (SELECT COUNT(*) FROM publish_requests WHERE requested_by = ? OR decided_by = ?) AS requests,
            (SELECT COUNT(*) FROM content_revisions WHERE created_by = ?)
              + (SELECT COUNT(*) FROM file_objects WHERE uploaded_by = ?)
              + (SELECT COUNT(*) FROM query_runs WHERE user_id = ?)
              + (SELECT COUNT(*) FROM audit_logs WHERE actor_id = ?
                  AND action_code NOT IN ('LOGIN', 'LOGOUT', 'PASSWORD_CHANGE', 'PASSWORD_RESET',
                                          'TWO_FACTOR_ON', 'TWO_FACTOR_OFF',
                                          'TWO_FACTOR_BACKUP_CODES', 'TWO_FACTOR_MOVE'))
              AS other`,
    Array.from({ length: 14 }, () => userId),
  )
  const n = (key: string) => Number(row?.[key] ?? 0)
  const history = {
    worksheets: n('worksheets'),
    dashboards: n('dashboards'),
    stories: n('stories'),
    datasets: n('datasets'),
    requests: n('requests'),
  }
  const total = Object.values(history).reduce((sum, value) => sum + value, n('other'))
  return { ...history, erasable: total === 0 }
}

/**
 * Delete an account. One that never did anything goes completely. One that did keeps its name
 * on that work, but leaves every workspace, can never sign in again and frees its e-mail.
 */
export async function removeAccount(
  conn: PoolConnection,
  c: Context<AppEnv>,
  userId: string,
): Promise<'REMOVED' | 'RETIRED'> {
  const row = await selectOne<{ display_name: string; email: string; is_permanent: number }>(
    conn,
    `SELECT u.display_name, u.email,
            EXISTS (SELECT 1 FROM user_system_roles r
                     WHERE r.user_id = u.id AND r.is_permanent = 1) AS is_permanent
       FROM users u WHERE u.id = ? AND u.deleted_at IS NULL FOR UPDATE`,
    [userId],
  )
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Not found.')
  if (Number(row.is_permanent) === 1) {
    throw new AppError(409, 'CONFLICT', 'The owner account cannot be removed.', [
      { field: 'user', message: 'PERMANENT_SUPER_ADMIN' },
    ])
  }
  if (c.get('auth')?.userId === userId) {
    throw new AppError(409, 'CONFLICT', 'You cannot delete your own account.', [
      { field: 'user', message: 'OWN_ACCOUNT' },
    ])
  }
  const history = await accountHistory(conn, userId)
  if (history.erasable) {
    await execute(conn, 'DELETE FROM users WHERE id = ?', [userId])
  } else {
    await revokeUserSessions(conn, userId)
    for (const table of [
      'password_reset_links',
      // An account that can never sign in again keeps no keys or codes either.
      'user_backup_codes',
      'user_two_factor',
      'user_system_roles',
      'workspace_members',
      'content_permissions',
      'dataset_access_rules',
      'bookmarks',
    ]) {
      await execute(conn, `DELETE FROM ${table} WHERE user_id = ?`, [userId])
    }
    await execute(
      conn,
      `UPDATE users SET is_active = 0, deleted_at = UTC_TIMESTAMP(3), password_hash = NULL,
              email = CONCAT('dihapus-', id, '@akun.invalid') WHERE id = ?`,
      [userId],
    )
  }
  const mode = history.erasable ? 'REMOVED' : 'RETIRED'
  await writeAudit(conn, c, {
    workspaceId: null,
    entityType: 'user',
    entityId: userId,
    action: 'DELETE',
    oldValues: { display_name: row.display_name },
    newValues: { mode },
  })
  return mode
}
