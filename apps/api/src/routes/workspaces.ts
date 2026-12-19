import {
  isOneOf,
  memberAddSchema,
  memberUpdateSchema,
  SYSTEM_ROLES,
  workspaceCreateSchema,
  workspaceUpdateSchema,
  type WorkspaceDto,
  type WorkspaceMemberDto,
  type WorkspaceRole,
} from '@dashboard/shared'
import { Hono } from 'hono'
import { requireAdmin, requireAuth } from '../auth/middleware.js'
import type { PublicShares } from '../content/shares.js'
import {
  execute,
  insertedId,
  iso,
  isDuplicateKey,
  select,
  selectOne,
  withTransaction,
  type Db,
} from '../db/tx.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'

const isSystemRole = isOneOf(SYSTEM_ROLES)

interface WorkspaceRow {
  id: string
  workspace_code: string
  name: string
  name_en: string | null
  description: string | null
  is_archived: number
  role_code: WorkspaceRole | null
  dashboards: number
  worksheets: number
  stories: number
  datasets: number
  members: number
  created_at: Date
}

/** Workspaces this person works in; administrators see all of them. */
export async function listWorkspaces(
  db: Db,
  auth: { userId: string; isAdmin: boolean },
  id: string | null = null,
): Promise<WorkspaceDto[]> {
  const rows = await select<WorkspaceRow>(
    db,
    `SELECT w.id, w.workspace_code, w.name, w.name_en, w.description, w.is_archived, w.created_at,
            m.role_code,
            (SELECT COUNT(*) FROM dashboards x WHERE x.workspace_id = w.id AND x.deleted_at IS NULL) AS dashboards,
            (SELECT COUNT(*) FROM worksheets x WHERE x.workspace_id = w.id AND x.deleted_at IS NULL) AS worksheets,
            (SELECT COUNT(*) FROM stories x WHERE x.workspace_id = w.id AND x.deleted_at IS NULL) AS stories,
            (SELECT COUNT(*) FROM datasets x WHERE x.workspace_id = w.id AND x.deleted_at IS NULL) AS datasets,
            (SELECT COUNT(*) FROM workspace_members x WHERE x.workspace_id = w.id) AS members
       FROM workspaces w
       LEFT JOIN workspace_members m ON m.workspace_id = w.id AND m.user_id = ?
      WHERE (? = 1 OR m.user_id IS NOT NULL) AND (? IS NULL OR w.id = ?)
      ORDER BY w.is_archived, w.name`,
    [auth.userId, auth.isAdmin ? 1 : 0, id, id],
  )
  return rows.map((row) => {
    const archived = Number(row.is_archived) === 1
    const role = auth.isAdmin ? 'EDITOR' : (row.role_code ?? 'VIEWER')
    return {
      id: String(row.id),
      workspace_code: row.workspace_code,
      name: row.name,
      name_en: row.name_en,
      description: row.description,
      is_archived: archived,
      role_code: archived ? 'VIEWER' : role,
      counts: {
        dashboards: Number(row.dashboards),
        worksheets: Number(row.worksheets),
        stories: Number(row.stories),
        datasets: Number(row.datasets),
        members: Number(row.members),
      },
      created_at: iso(row.created_at) as string,
    }
  })
}

const codeTaken = () =>
  new AppError(409, 'CONFLICT', 'This code is already used.', [
    { field: 'workspace_code', message: 'ALREADY_USED' },
  ])

/** What administrators do with workspaces (below /admin/workspaces). */
export function workspaceAdminRoutes({ pool }: Services, shares: PublicShares) {
  const routes = new Hono<AppEnv>()

  routes.post('/', async (c) => {
    const auth = requireAdmin(c)
    const body = await parseBody(c, workspaceCreateSchema)
    try {
      const id = await withTransaction(pool, async (conn) => {
        const result = await execute(
          conn,
          `INSERT INTO workspaces (workspace_code, name, name_en, description, created_by)
           VALUES (?, ?, ?, ?, ?)`,
          [
            body.workspace_code,
            body.name,
            body.name_en ?? null,
            body.description ?? null,
            auth.userId,
          ],
        )
        const created = insertedId(result)
        await writeAudit(conn, c, {
          workspaceId: created,
          entityType: 'workspace',
          entityId: created,
          action: 'CREATE',
          newValues: { workspace_code: body.workspace_code, name: body.name },
        })
        return created
      })
      return c.json((await listWorkspaces(pool, auth, id))[0], 201)
    } catch (error) {
      throw isDuplicateKey(error) ? codeTaken() : error
    }
  })

  routes.patch('/:workspace', async (c) => {
    const auth = requireAdmin(c)
    const id = idParam(c, 'workspace')
    const body = await parseBody(c, workspaceUpdateSchema)
    const before = (await listWorkspaces(pool, auth, id))[0]
    if (!before) throw new AppError(404, 'NOT_FOUND', 'Workspace not found.')
    const set: Record<string, unknown> = {}
    for (const key of ['workspace_code', 'name', 'name_en', 'description'] as const) {
      if (body[key] !== undefined) set[key] = body[key]
    }
    if (body.is_archived !== undefined) set.is_archived = body.is_archived ? 1 : 0
    const names = Object.keys(set)
    try {
      await withTransaction(pool, async (conn) => {
        await execute(
          conn,
          `UPDATE workspaces SET ${names.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`,
          [...names.map((n) => set[n]), id],
        )
        await writeAudit(conn, c, {
          workspaceId: id,
          entityType: 'workspace',
          entityId: id,
          action: 'UPDATE',
          oldValues: {
            workspace_code: before.workspace_code,
            name: before.name,
            is_archived: before.is_archived,
          },
          newValues: body,
        })
      })
    } catch (error) {
      throw isDuplicateKey(error) ? codeTaken() : error
    }
    shares.forget()
    return c.json((await listWorkspaces(pool, auth, id))[0])
  })

  /** Only an empty workspace can go; one with content is archived instead. */
  routes.delete('/:workspace', async (c) => {
    const auth = requireAdmin(c)
    const id = idParam(c, 'workspace')
    const before = (await listWorkspaces(pool, auth, id))[0]
    if (!before) throw new AppError(404, 'NOT_FOUND', 'Workspace not found.')
    const left = await selectOne<{ n: number }>(
      pool,
      `SELECT (SELECT COUNT(*) FROM worksheets WHERE workspace_id = ?)
            + (SELECT COUNT(*) FROM dashboards WHERE workspace_id = ?)
            + (SELECT COUNT(*) FROM stories WHERE workspace_id = ?)
            + (SELECT COUNT(*) FROM datasets WHERE workspace_id = ?)
            + (SELECT COUNT(*) FROM file_objects WHERE workspace_id = ?)
            + (SELECT COUNT(*) FROM saved_queries WHERE workspace_id = ?)
            + (SELECT COUNT(*) FROM data_connections
                WHERE workspace_id = ? AND connection_kind <> 'FILE') AS n`,
      Array.from({ length: 7 }, () => id),
    )
    if (Number(left?.n) > 0) {
      throw new AppError(409, 'CONFLICT', 'The workspace is not empty. Archive it instead.', [
        { field: 'workspace', message: 'NOT_EMPTY' },
      ])
    }
    await withTransaction(pool, async (conn) => {
      await execute(conn, 'DELETE FROM data_connections WHERE workspace_id = ?', [id])
      await writeAudit(conn, c, {
        workspaceId: null,
        entityType: 'workspace',
        entityId: id,
        action: 'DELETE',
        oldValues: { workspace_code: before.workspace_code, name: before.name },
      })
      await execute(conn, 'DELETE FROM workspaces WHERE id = ?', [id])
    })
    return c.body(null, 204)
  })

  return routes
}

/** People of one workspace. Members may see each other; administrators decide who is in. */
export function memberRoutes({ pool }: Services) {
  const routes = new Hono<AppEnv>()

  async function members(workspaceId: string): Promise<WorkspaceMemberDto[]> {
    const rows = await select<{
      id: string
      display_name: string
      email: string
      is_active: number
      system_role: string | null
      role_code: WorkspaceRole
      joined_at: Date
    }>(
      pool,
      `SELECT u.id, u.display_name, u.email, u.is_active, m.role_code, m.joined_at,
              (SELECT r.role_code FROM user_system_roles r WHERE r.user_id = u.id
                ORDER BY r.role_code = 'SUPER_ADMIN' DESC LIMIT 1) AS system_role
         FROM workspace_members m JOIN users u ON u.id = m.user_id
        WHERE m.workspace_id = ? AND u.deleted_at IS NULL ORDER BY u.display_name`,
      [workspaceId],
    )
    return rows.map((row) => ({
      user: {
        id: String(row.id),
        display_name: row.display_name,
        email: row.email,
        is_active: Number(row.is_active) === 1,
        system_role: isSystemRole(row.system_role) ? row.system_role : null,
      },
      role_code: row.role_code,
      joined_at: iso(row.joined_at) as string,
    }))
  }

  routes.get('/', async (c) =>
    c.json((await listWorkspaces(pool, requireAuth(c), c.get('workspace').id))[0]),
  )

  routes.get('/members', async (c) => c.json(await members(c.get('workspace').id)))

  routes.post('/members', async (c) => {
    requireAdmin(c)
    const workspace = c.get('workspace')
    const body = await parseBody(c, memberAddSchema)
    const user = await selectOne<{ display_name: string }>(
      pool,
      'SELECT display_name FROM users WHERE id = ? AND deleted_at IS NULL',
      [body.user_id],
    )
    if (!user) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Unknown account.', [
        { field: 'user_id', message: 'UNKNOWN_USER' },
      ])
    }
    await withTransaction(pool, async (conn) => {
      await execute(
        conn,
        `INSERT INTO workspace_members (workspace_id, user_id, role_code) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE role_code = VALUES(role_code)`,
        [workspace.id, body.user_id, body.role_code],
      )
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: 'workspace_member',
        entityId: body.user_id,
        action: 'CREATE',
        newValues: { name: user.display_name, role_code: body.role_code },
      })
    })
    return c.json(await members(workspace.id), 201)
  })

  routes.patch('/members/:user', async (c) => {
    requireAdmin(c)
    const workspace = c.get('workspace')
    const userId = idParam(c, 'user')
    const { role_code: role } = await parseBody(c, memberUpdateSchema)
    const known = (await members(workspace.id)).find((m) => m.user.id === userId)
    if (!known) throw new AppError(404, 'NOT_FOUND', 'Member not found.')
    await withTransaction(pool, async (conn) => {
      await execute(
        conn,
        'UPDATE workspace_members SET role_code = ? WHERE workspace_id = ? AND user_id = ?',
        [role, workspace.id, userId],
      )
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: 'workspace_member',
        entityId: userId,
        action: 'UPDATE',
        oldValues: { name: known.user.display_name, role_code: known.role_code },
        newValues: { name: known.user.display_name, role_code: role },
      })
    })
    return c.json(await members(workspace.id))
  })

  routes.delete('/members/:user', async (c) => {
    requireAdmin(c)
    const workspace = c.get('workspace')
    const userId = idParam(c, 'user')
    const known = (await members(workspace.id)).find((m) => m.user.id === userId)
    if (!known) throw new AppError(404, 'NOT_FOUND', 'Member not found.')
    await withTransaction(pool, async (conn) => {
      await execute(conn, 'DELETE FROM workspace_members WHERE workspace_id = ? AND user_id = ?', [
        workspace.id,
        userId,
      ])
      // Permission for detail rows belongs to the membership and ends with it.
      await execute(
        conn,
        `DELETE p FROM content_permissions p JOIN datasets d ON d.id = p.dataset_id
          WHERE p.user_id = ? AND d.workspace_id = ?`,
        [userId, workspace.id],
      )
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: 'workspace_member',
        entityId: userId,
        action: 'DELETE',
        oldValues: { name: known.user.display_name, role_code: known.role_code },
      })
    })
    return c.json(await members(workspace.id))
  })

  return routes
}
