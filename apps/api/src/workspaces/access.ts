import type { WorkspaceRole } from '@dashboard/shared'
import type { Context, MiddlewareHandler } from 'hono'
import type { Pool } from 'mysql2/promise'
import { requireAuth } from '../auth/middleware.js'
import { selectOne } from '../db/tx.js'
import { AppError } from '../lib/errors.js'
import type { AppEnv } from '../types.js'

/**
 * Resolves :code to a workspace the caller may enter. Somebody who may not gets the same
 * "not found" as for a workspace that does not exist.
 */
export function workspaceMiddleware(pool: Pool): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const auth = requireAuth(c)
    const code = (c.req.param('code') ?? '').toUpperCase()
    const row = await selectOne<{
      id: string
      workspace_code: string
      name: string
      is_archived: number
      role_code: WorkspaceRole | null
    }>(
      pool,
      `SELECT w.id, w.workspace_code, w.name, w.is_archived, m.role_code
         FROM workspaces w
         LEFT JOIN workspace_members m ON m.workspace_id = w.id AND m.user_id = ?
        WHERE w.workspace_code = ?`,
      [auth.userId, code],
    )
    const role = auth.isAdmin ? 'EDITOR' : row?.role_code
    if (!row || !role) throw new AppError(404, 'NOT_FOUND', 'Workspace not found.')
    c.set('workspace', {
      id: String(row.id),
      code: row.workspace_code,
      name: row.name,
      // An archived workspace can be looked at, not changed.
      role: Number(row.is_archived) === 1 ? 'VIEWER' : role,
    })
    await next()
  }
}

export function requireEditor(c: Context<AppEnv>) {
  const workspace = c.get('workspace')
  if (workspace.role !== 'EDITOR') {
    throw new AppError(403, 'FORBIDDEN', 'Editors only.')
  }
  return workspace
}
