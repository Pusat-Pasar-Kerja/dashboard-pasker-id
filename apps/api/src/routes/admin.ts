import {
  adminUserCreateSchema,
  adminUserUpdateSchema,
  auditFilterSchema,
  connectionCreateSchema,
  connectionUpdateSchema,
  isOneOf,
  publishDecisionSchema,
  shareLinkUpdateSchema,
  siteSettingsUpdateSchema,
  SITE_SETTING_KEYS,
  SYSTEM_ROLES,
  wibDayEnd,
  wibDayStart,
  type AdminSummary,
  type AdminUserDto,
  type AuditLogEntry,
  type ConnectionDto,
  type DatabaseMapDataset,
  type DatabaseMapDto,
  type MariadbConfig,
  type Paginated,
  type SiteSettingKey,
  type SiteSettingsDto,
  type WorkspaceRole,
} from '@dashboard/shared'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { requireAdmin, requireSuperAdmin } from '../auth/middleware.js'
import { hashPassword } from '../auth/passwords.js'
import { revokeUserSessions } from '../auth/sessions.js'
import { decideRequest, listRequests, updateShare } from '../content/publish.js'
import { SHARE_SELECT, toShareDto, type ShareRow } from '../content/repository.js'
import type { PublicShares } from '../content/shares.js'
import { passwordBinding, sealPassword } from '../data/connection-password.js'
import { checkSource, describeSource } from '../data/mariadb.js'
import { DataProblem } from '../data/raw.js'
import { sourceAccess } from '../data/refresh.js'
import { asAppError } from '../data/uploads.js'
import {
  execute,
  insertedId,
  iso,
  isDuplicateKey,
  parseJson,
  select,
  selectOne,
  withTransaction,
  type Db,
} from '../db/tx.js'
import { accountHistory, removeAccount } from '../accounts/remove.js'
import { writeAudit } from '../lib/audit.js'
import { auditEntries, type AuditLogRow } from '../lib/audit-entries.js'
import { temporaryPassword } from '../lib/crypto.js'
import { AppError } from '../lib/errors.js'
import { idParam, pageParams, parseBody, parseWith } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'

const isSystemRole = isOneOf(SYSTEM_ROLES)

async function listUsers(db: Db, userId?: string, q?: string): Promise<AdminUserDto[]> {
  const like = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null
  const rows = await select<{
    id: string
    display_name: string
    email: string
    preferred_locale: string
    is_active: number
    system_role: string | null
    has_password: number
    is_permanent: number
    created_at: Date
    last_seen_at: Date | null
    places: string | null
    link_issued_at: Date | null
    link_expires_at: Date | null
    two_factor_at: Date | null
  }>(
    db,
    `SELECT u.id, u.display_name, u.email, u.preferred_locale, u.is_active, u.created_at,
            u.password_hash IS NOT NULL AS has_password,
            (SELECT r.role_code FROM user_system_roles r WHERE r.user_id = u.id
              ORDER BY r.role_code = 'SUPER_ADMIN' DESC LIMIT 1) AS system_role,
            EXISTS (SELECT 1 FROM user_system_roles r
                     WHERE r.user_id = u.id AND r.is_permanent = 1) AS is_permanent,
            (SELECT MAX(s.last_seen_at) FROM user_sessions s WHERE s.user_id = u.id) AS last_seen_at,
            (SELECT GROUP_CONCAT(w.workspace_code, ':', m.role_code ORDER BY w.workspace_code)
               FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id
              WHERE m.user_id = u.id) AS places,
            l.issued_at AS link_issued_at, l.expires_at AS link_expires_at,
            t.enabled_at AS two_factor_at
       FROM users u
       LEFT JOIN password_reset_links l
         ON l.active_user_id = u.id AND l.expires_at > UTC_TIMESTAMP(3)
       LEFT JOIN user_two_factor t ON t.user_id = u.id
      WHERE u.deleted_at IS NULL AND (? IS NULL OR u.id = ?)
        AND (? IS NULL OR u.email LIKE ? OR u.display_name LIKE ?)
      ORDER BY u.display_name LIMIT 500`,
    [userId ?? null, userId ?? null, like, like, like],
  )
  return rows.map((row) => ({
    id: String(row.id),
    display_name: row.display_name,
    email: row.email,
    preferred_locale: row.preferred_locale === 'en' ? 'en' : 'id',
    is_active: Number(row.is_active) === 1,
    system_role: isSystemRole(row.system_role) ? row.system_role : null,
    is_super_admin: row.system_role === 'SUPER_ADMIN',
    has_password: Number(row.has_password) === 1,
    is_permanent: Number(row.is_permanent) === 1,
    created_at: iso(row.created_at) as string,
    last_seen_at: iso(row.last_seen_at),
    workspaces: (row.places ?? '')
      .split(',')
      .filter(Boolean)
      .map((place) => {
        const [code = '', role = 'VIEWER'] = place.split(':')
        return { workspace_code: code, role_code: role as WorkspaceRole }
      }),
    reset_link:
      row.link_issued_at && row.link_expires_at
        ? {
            issued_at: iso(row.link_issued_at) as string,
            expires_at: iso(row.link_expires_at) as string,
          }
        : null,
    two_factor: row.two_factor_at ? { enabled_at: iso(row.two_factor_at) as string } : null,
  }))
}

const emailTaken = () =>
  new AppError(409, 'CONFLICT', 'An account with this e-mail already exists.', [
    { field: 'email', message: 'ALREADY_USED' },
  ])

/** Everything below /admin: accounts, public pages, connections, settings and the log. */
export function adminRoutes(services: Services, shares: PublicShares) {
  const { pool, config, settings } = services
  const routes = new Hono<AppEnv>()
  routes.use('*', async (c, next) => {
    requireAdmin(c)
    await next()
  })

  /** Only the Admin Utama may touch the accounts of administrators. */
  async function accountOf(c: Context<AppEnv>, db: Db): Promise<AdminUserDto> {
    const user = (await listUsers(db, idParam(c, 'user')))[0]
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Account not found.')
    if (user.system_role) requireSuperAdmin(c)
    return user
  }

  routes.get('/summary', async (c) => {
    const row = await selectOne<{
      requests: number
      held: number
      recovery: number
      files: number
    }>(
      pool,
      `SELECT (SELECT COUNT(*) FROM publish_requests WHERE status_code = 'PENDING') AS requests,
              (SELECT COUNT(*) FROM dataset_snapshots s JOIN datasets d ON d.id = s.dataset_id
                WHERE s.status_code = 'HELD' AND d.deleted_at IS NULL) AS held,
              (SELECT COUNT(*) FROM account_recovery_requests WHERE status_code = 'OPEN') AS recovery,
              (SELECT COUNT(*) FROM row_requests WHERE status_code = 'WAITING') AS files`,
    )
    return c.json({
      pending_requests: Number(row?.requests ?? 0),
      held_snapshots: Number(row?.held ?? 0),
      open_recovery: Number(row?.recovery ?? 0),
      waiting_row_requests: Number(row?.files ?? 0),
    } satisfies AdminSummary)
  })

  // ------------------------------------------------------------------ accounts

  routes.get('/users', async (c) => c.json(await listUsers(pool, undefined, c.req.query('q'))))

  routes.post('/users', async (c) => {
    const actor = requireAdmin(c)
    const input = await parseBody(c, adminUserCreateSchema)
    if (input.system_role !== 'NONE') requireSuperAdmin(c)
    const generated = input.password ? null : temporaryPassword()
    const passwordHash = await hashPassword(input.password ?? (generated as string))
    const userId = await withTransaction(pool, async (conn) => {
      let id: string
      try {
        const result = await execute(
          conn,
          `INSERT INTO users (display_name, email, password_hash, auth_provider, preferred_locale)
           VALUES (?, ?, ?, 'LOCAL', ?)`,
          [input.display_name, input.email, passwordHash, input.preferred_locale],
        )
        id = insertedId(result)
      } catch (error) {
        throw isDuplicateKey(error) ? emailTaken() : error
      }
      if (input.system_role !== 'NONE') {
        await execute(
          conn,
          'INSERT INTO user_system_roles (user_id, role_code, granted_by) VALUES (?, ?, ?)',
          [id, input.system_role, actor.userId],
        )
      }
      if (input.workspace_id) {
        const known = await selectOne(conn, 'SELECT id FROM workspaces WHERE id = ?', [
          input.workspace_id,
        ])
        if (!known) {
          throw new AppError(422, 'VALIDATION_ERROR', 'Unknown workspace.', [
            { field: 'workspace_id', message: 'UNKNOWN' },
          ])
        }
        await execute(
          conn,
          'INSERT INTO workspace_members (workspace_id, user_id, role_code) VALUES (?, ?, ?)',
          [input.workspace_id, id, input.workspace_role],
        )
      }
      await writeAudit(conn, c, {
        workspaceId: null,
        entityType: 'user',
        entityId: id,
        action: 'CREATE',
        newValues: {
          email: input.email,
          display_name: input.display_name,
          system_role: input.system_role,
        },
      })
      return id
    })
    // A generated password is shown exactly once and never stored as text.
    return c.json({ user: (await listUsers(pool, userId))[0], temporary_password: generated }, 201)
  })

  routes.patch('/users/:user', async (c) => {
    const actor = requireAdmin(c)
    const input = await parseBody(c, adminUserUpdateSchema)
    const userId = idParam(c, 'user')
    await withTransaction(pool, async (conn) => {
      const before = await accountOf(c, conn)
      const changesRole =
        input.system_role !== undefined && input.system_role !== (before.system_role ?? 'NONE')
      const changesEmail = input.email !== undefined && input.email !== before.email.toLowerCase()
      if (changesRole) requireSuperAdmin(c)
      // The owner account is set on the server and can never be taken away here.
      if (before.is_permanent && (changesRole || input.is_active === false || changesEmail)) {
        throw new AppError(403, 'FORBIDDEN', 'The owner account cannot be changed here.', [
          { field: 'user', message: 'PERMANENT_SUPER_ADMIN' },
        ])
      }
      if (userId === actor.userId && input.is_active === false) {
        throw new AppError(409, 'CONFLICT', 'You cannot switch off your own account.', [
          { field: 'is_active', message: 'OWN_ACCOUNT' },
        ])
      }
      if (before.is_super_admin && (changesRole || input.is_active === false)) {
        const admins = await select(
          conn,
          `SELECT r.user_id FROM user_system_roles r JOIN users u ON u.id = r.user_id
            WHERE r.role_code = 'SUPER_ADMIN' AND u.is_active = 1 FOR UPDATE`,
        )
        if (admins.length <= 1) {
          throw new AppError(409, 'CONFLICT', 'At least one Super Admin must remain.', [
            { field: 'system_role', message: 'LAST_SUPER_ADMIN' },
          ])
        }
      }
      try {
        await execute(
          conn,
          `UPDATE users SET display_name = COALESCE(?, display_name), email = COALESCE(?, email),
                  is_active = COALESCE(?, is_active) WHERE id = ?`,
          [
            input.display_name ?? null,
            changesEmail ? input.email : null,
            input.is_active === undefined ? null : input.is_active ? 1 : 0,
            userId,
          ],
        )
      } catch (error) {
        throw isDuplicateKey(error) ? emailTaken() : error
      }
      if (changesRole) {
        await execute(conn, 'DELETE FROM user_system_roles WHERE user_id = ?', [userId])
        if (input.system_role !== 'NONE') {
          await execute(
            conn,
            'INSERT INTO user_system_roles (user_id, role_code, granted_by) VALUES (?, ?, ?)',
            [userId, input.system_role, actor.userId],
          )
        }
      }
      // Another role, address or a switched-off account: signed out everywhere, and a link that
      // was sent before no longer opens it.
      if (changesRole || changesEmail || input.is_active === false) {
        await revokeUserSessions(conn, userId, actor.sessionId)
        await execute(
          conn,
          `UPDATE password_reset_links
              SET active_user_id = NULL, revoked_at = UTC_TIMESTAMP(3), revoked_by = ?
            WHERE active_user_id = ?`,
          [actor.userId, userId],
        )
      }
      await writeAudit(conn, c, {
        workspaceId: null,
        entityType: 'user',
        entityId: userId,
        action: 'UPDATE',
        oldValues: {
          display_name: before.display_name,
          email: before.email,
          is_active: before.is_active,
          system_role: before.system_role ?? 'NONE',
        },
        newValues: {
          display_name: input.display_name ?? before.display_name,
          email: input.email ?? before.email,
          is_active: input.is_active ?? before.is_active,
          system_role: input.system_role ?? before.system_role ?? 'NONE',
        },
      })
    })
    return c.json((await listUsers(pool, userId))[0])
  })

  routes.get('/users/:user/history', async (c) => {
    const user = await accountOf(c, pool)
    return c.json(await accountHistory(pool, user.id))
  })

  routes.delete('/users/:user', async (c) => {
    const user = await accountOf(c, pool)
    return c.json({ mode: await withTransaction(pool, (conn) => removeAccount(conn, c, user.id)) })
  })

  // ------------------------------------------------------------------ public pages

  routes.get('/requests', async (c) =>
    c.json(
      await listRequests(services, {
        status: c.req.query('status') === 'DONE' ? 'DONE' : 'PENDING',
      }),
    ),
  )

  routes.post('/requests/:request/decision', async (c) => {
    const body = await parseBody(c, publishDecisionSchema)
    await decideRequest(services, c, idParam(c, 'request'), body)
    shares.forget()
    return c.json(await listRequests(services, { status: 'PENDING' }))
  })

  routes.get('/shares', async (c) => {
    const rows = await select<ShareRow>(
      pool,
      `${SHARE_SELECT} WHERE c.visibility_code = 'PUBLIC'
        ORDER BY l.is_active DESC, c.published_at DESC, l.id DESC LIMIT 500`,
    )
    return c.json(rows.map(toShareDto))
  })

  routes.patch('/shares/:share', async (c) => {
    const id = idParam(c, 'share')
    const body = await parseBody(c, shareLinkUpdateSchema)
    const load = () => selectOne<ShareRow>(pool, `${SHARE_SELECT} WHERE l.id = ?`, [id])
    const share = await load()
    if (!share) throw new AppError(404, 'NOT_FOUND', 'Link not found.')
    await updateShare(services, c, share, body)
    shares.forget()
    return c.json(toShareDto((await load()) as ShareRow))
  })

  // ------------------------------------------------------------------ connections

  async function connections(id: string | null = null): Promise<ConnectionDto[]> {
    const rows = await select<{
      id: string
      name: string
      workspace_id: string | null
      connection_kind: ConnectionDto['connection_kind']
      config_json: unknown
      secret_name: string | null
      has_password: number
      password_set_at: Date | null
      is_active: number
      last_checked_at: Date | null
      last_check_status: 'OK' | 'FAILED' | null
      last_check_message: string | null
      dataset_count: number
    }>(
      pool,
      // Whether a password is stored leaves the database, the stored value itself never does.
      `SELECT c.id, c.name, c.workspace_id, c.connection_kind, c.config_json, c.secret_name,
              c.password_encrypted IS NOT NULL AS has_password, c.password_set_at,
              c.is_active, c.last_checked_at, c.last_check_status, c.last_check_message,
              (SELECT COUNT(*) FROM datasets d WHERE d.connection_id = c.id) AS dataset_count
         FROM data_connections c
        WHERE c.connection_kind <> 'FILE' AND (? IS NULL OR c.id = ?) ORDER BY c.name`,
      [id, id],
    )
    return rows.map((row) => ({
      id: String(row.id),
      name: row.name,
      workspace_id: row.workspace_id === null ? null : String(row.workspace_id),
      connection_kind: row.connection_kind,
      config: parseJson<MariadbConfig>(row.config_json),
      secret_name: row.secret_name,
      secret_ready: row.secret_name !== null && config.sourceSecret(row.secret_name) !== null,
      has_password: Number(row.has_password) === 1,
      password_set_at: iso(row.password_set_at),
      is_active: Number(row.is_active) === 1,
      last_checked_at: iso(row.last_checked_at),
      last_check_status: row.last_check_status,
      last_check_message: row.last_check_message,
      dataset_count: Number(row.dataset_count),
    }))
  }

  const connectionOf = async (c: Context<AppEnv>): Promise<ConnectionDto> => {
    const found = (await connections(idParam(c, 'connection')))[0]
    if (!found) throw new AppError(404, 'NOT_FOUND', 'Connection not found.')
    return found
  }

  routes.get('/connections', async (c) => c.json(await connections()))

  /** "Database dan Akun" in the guide: every database in use and its account, never a password. */
  routes.get('/databases', async (c) => {
    const rows = await select<{
      id: string
      name: string
      connection_id: string
      workspace_code: string
      workspace_name: string
      source_kind: DatabaseMapDataset['source_kind']
      source_table: string | null
      status_code: DatabaseMapDataset['status_code']
    }>(
      pool,
      `SELECT d.id, d.name, d.connection_id, w.workspace_code, w.name AS workspace_name,
              d.source_kind,
              JSON_UNQUOTE(JSON_EXTRACT(d.source_json, '$.table')) AS source_table,
              d.status_code
         FROM datasets d JOIN workspaces w ON w.id = d.workspace_id
        WHERE d.deleted_at IS NULL
        ORDER BY w.name, d.name, d.id`,
    )
    const datasets = rows.map((row) => ({
      connection: String(row.connection_id),
      item: {
        id: String(row.id),
        name: row.name,
        workspace_code: row.workspace_code,
        workspace_name: row.workspace_name,
        source_kind: row.source_kind,
        table: row.source_kind === 'TABLE' ? row.source_table : null,
        status_code: row.status_code,
      } satisfies DatabaseMapDataset,
    }))
    const list = await connections()
    const listed = new Set(list.map((connection) => connection.id))
    return c.json({
      app: config.db
        ? {
            host: config.db.host,
            port: config.db.port,
            database: config.db.database,
            user: config.db.user,
          }
        : null,
      connections: list.map((connection) => ({
        ...connection,
        datasets: datasets
          .filter((dataset) => dataset.connection === connection.id)
          .map((dataset) => dataset.item),
      })),
      // Files are not a connection people manage; their rows live in this database.
      files: datasets
        .filter((dataset) => !listed.has(dataset.connection))
        .map((dataset) => dataset.item),
    } satisfies DatabaseMapDto)
  })

  /** A typed password, locked to the server and account it was typed for. */
  const sealFor = (password: string, settings: MariadbConfig): string => {
    const key = config.connectionKey()
    if (!key) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Passwords cannot be stored here yet.', [
        { field: 'password', message: 'PASSWORD_KEY_MISSING' },
      ])
    }
    return sealPassword(password, key, passwordBinding(settings))
  }

  routes.post('/connections', async (c) => {
    const { userId } = requireAdmin(c)
    const body = await parseBody(c, connectionCreateSchema)
    // A typed password comes first, and the name of a setting on the server is not kept beside it.
    const sealed = body.password ? sealFor(body.password, body.config) : null
    const secretName = sealed ? null : body.secret_name
    const id = await withTransaction(pool, async (conn) => {
      const result = await execute(
        conn,
        `INSERT INTO data_connections
           (workspace_id, name, connection_kind, config_json, secret_name, password_encrypted,
            password_set_at, created_by)
         VALUES (?, ?, 'MARIADB', ?, ?, ?, ${sealed ? 'UTC_TIMESTAMP(3)' : 'NULL'}, ?)`,
        [body.workspace_id, body.name, JSON.stringify(body.config), secretName, sealed, userId],
      )
      const created = insertedId(result)
      await writeAudit(conn, c, {
        workspaceId: body.workspace_id,
        entityType: 'connection',
        entityId: created,
        action: 'CREATE',
        newValues: {
          name: body.name,
          ...body.config,
          ...(secretName ? { secret_name: secretName } : {}),
          // That a password was stored, never what it is.
          ...(sealed ? { credential: 'SET' } : {}),
        },
      })
      return created
    })
    return c.json((await connections(id))[0], 201)
  })

  routes.patch('/connections/:connection', async (c) => {
    const before = await connectionOf(c)
    const body = await parseBody(c, connectionUpdateSchema)
    const settings = body.config ?? before.config
    const set: Record<string, unknown> = {}
    if (body.name !== undefined) set.name = body.name
    if (body.workspace_id !== undefined) set.workspace_id = body.workspace_id
    if (body.config) set.config_json = JSON.stringify(body.config)
    if (body.secret_name !== undefined) set.secret_name = body.secret_name
    if (body.is_active !== undefined) set.is_active = body.is_active ? 1 : 0
    let credential: 'SET' | 'REPLACED' | 'CLEARED' | null = null
    if (body.password) {
      if (!settings) {
        throw new AppError(422, 'VALIDATION_ERROR', 'The connection needs its address first.', [
          { field: 'config', message: 'REQUIRED' },
        ])
      }
      set.password_encrypted = sealFor(body.password, settings)
      // The typed password replaces the name of a setting on the server.
      set.secret_name = null
      credential = before.has_password ? 'REPLACED' : 'SET'
    } else if (body.clear_password) {
      if (before.has_password) {
        set.password_encrypted = null
        credential = 'CLEARED'
      }
    } else if (
      before.has_password &&
      body.config &&
      before.config &&
      passwordBinding(body.config) !== passwordBinding(before.config)
    ) {
      // A stored password only opens the server and account it was typed for.
      throw new AppError(422, 'VALIDATION_ERROR', 'Type the password again.', [
        { field: 'password', message: 'PASSWORD_AGAIN' },
      ])
    }
    const names = Object.keys(set)
    const columns = names.map((n) => `${n} = ?`)
    if (credential === 'SET' || credential === 'REPLACED') {
      columns.push('password_set_at = UTC_TIMESTAMP(3)')
    }
    if (credential === 'CLEARED') columns.push('password_set_at = NULL')
    await withTransaction(pool, async (conn) => {
      await execute(
        conn,
        `UPDATE data_connections
            SET ${[...columns, 'last_check_status = NULL', 'last_check_message = NULL'].join(', ')}
          WHERE id = ?`,
        [...names.map((n) => set[n]), before.id],
      )
      await writeAudit(conn, c, {
        workspaceId: before.workspace_id,
        entityType: 'connection',
        entityId: before.id,
        action: 'UPDATE',
        oldValues: {
          name: before.name,
          ...before.config,
          secret_name: before.secret_name,
          is_active: before.is_active,
        },
        newValues: {
          name: body.name ?? before.name,
          ...(body.config ?? before.config),
          secret_name: 'secret_name' in set ? set.secret_name : before.secret_name,
          is_active: body.is_active ?? before.is_active,
          // That the password changed, never what it is.
          ...(credential ? { credential } : {}),
        },
      })
    })
    return c.json((await connections(before.id))[0])
  })

  routes.delete('/connections/:connection', async (c) => {
    const before = await connectionOf(c)
    const used = await selectOne<{ n: number }>(
      pool,
      `SELECT (SELECT COUNT(*) FROM datasets WHERE connection_id = ?)
            + (SELECT COUNT(*) FROM saved_queries WHERE connection_id = ? AND deleted_at IS NULL) AS n`,
      [before.id, before.id],
    )
    if (Number(used?.n) > 0) {
      throw new AppError(409, 'CONFLICT', 'The connection is still used. Switch it off instead.', [
        { field: 'connection', message: 'STILL_USED' },
      ])
    }
    await withTransaction(pool, async (conn) => {
      await execute(conn, 'DELETE FROM query_runs WHERE connection_id = ?', [before.id])
      await execute(conn, 'DELETE FROM saved_queries WHERE connection_id = ?', [before.id])
      await execute(conn, 'DELETE FROM data_connections WHERE id = ?', [before.id])
      await writeAudit(conn, c, {
        workspaceId: before.workspace_id,
        entityType: 'connection',
        entityId: before.id,
        action: 'DELETE',
        oldValues: { name: before.name },
      })
    })
    return c.body(null, 204)
  })

  /** Try the address and password, and remember how it went. */
  routes.post('/connections/:connection/check', async (c) => {
    const { id } = await connectionOf(c)
    let problem: DataProblem | null = null
    try {
      await checkSource(await sourceAccess(pool, config, id))
    } catch (error) {
      if (!(error instanceof DataProblem)) throw error
      problem = error
    }
    await execute(
      pool,
      `UPDATE data_connections SET last_checked_at = UTC_TIMESTAMP(3), last_check_status = ?,
              last_check_message = ? WHERE id = ?`,
      [problem ? 'FAILED' : 'OK', problem ? problem.message.slice(0, 500) : null, id],
    )
    return c.json((await connections(id))[0])
  })

  routes.get('/connections/:connection/tables', async (c) => {
    const { id } = await connectionOf(c)
    try {
      return c.json(await describeSource(await sourceAccess(pool, config, id)))
    } catch (error) {
      throw asAppError(error)
    }
  })

  // ------------------------------------------------------------------ settings

  async function settingsDto(): Promise<SiteSettingsDto> {
    const rows = await select<{
      setting_key: string
      updated_at: Date
      updated_by: string | null
      display_name: string | null
    }>(
      pool,
      `SELECT s.setting_key, s.updated_at, s.updated_by, u.display_name
         FROM system_settings s LEFT JOIN users u ON u.id = s.updated_by`,
    )
    const changed: SiteSettingsDto['changed'] = {}
    for (const row of rows) {
      const key = row.setting_key as SiteSettingKey
      if (!SITE_SETTING_KEYS.includes(key)) continue
      changed[key] = {
        at: iso(row.updated_at) as string,
        by: row.updated_by
          ? { id: String(row.updated_by), display_name: row.display_name ?? '' }
          : null,
      }
    }
    return { values: await settings.get(), changed }
  }

  routes.get('/settings', async (c) => c.json(await settingsDto()))

  routes.put('/settings', async (c) => {
    const actor = requireAdmin(c)
    const input = await parseBody(c, siteSettingsUpdateSchema)
    const before = await settings.get()
    const keys = (Object.keys(input) as SiteSettingKey[]).filter(
      (key) => JSON.stringify(input[key]) !== JSON.stringify(before[key]),
    )
    if (keys.length > 0) {
      await withTransaction(pool, async (conn) => {
        for (const key of keys) {
          await execute(
            conn,
            `INSERT INTO system_settings (setting_key, value_json, updated_by) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_by = VALUES(updated_by)`,
            [key, JSON.stringify(input[key]), actor.userId],
          )
        }
        await writeAudit(conn, c, {
          workspaceId: null,
          entityType: 'system_setting',
          entityId: '0',
          action: 'UPDATE',
          oldValues: Object.fromEntries(keys.map((key) => [key, before[key]])),
          newValues: Object.fromEntries(keys.map((key) => [key, input[key]])),
        })
      })
      settings.invalidate()
      shares.forget()
    }
    return c.json(await settingsDto())
  })

  // ------------------------------------------------------------------ activity log

  routes.get('/audit-logs', async (c) => {
    const query = Object.fromEntries(
      Object.entries(c.req.query()).filter(
        ([key, value]) => value !== '' && key !== 'page' && key !== 'page_size',
      ),
    )
    const filter = parseWith(auditFilterSchema, query)
    const { page, pageSize, offset } = pageParams(c)
    const conditions: string[] = []
    const params: unknown[] = []
    const add = (sql: string, value: unknown) => {
      if (value === undefined) return
      conditions.push(sql)
      params.push(value)
    }
    add('a.entity_type = ?', filter.entity_type)
    add('a.action_code = ?', filter.action)
    add('a.actor_id = ?', filter.actor_id)
    add('a.created_at >= ?', filter.from && wibDayStart(filter.from))
    add('a.created_at < ?', filter.to && wibDayEnd(filter.to))
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const total = await selectOne<{ n: number }>(
      pool,
      `SELECT COUNT(*) AS n FROM audit_logs a ${where}`,
      params,
    )
    const rows = await select<AuditLogRow>(
      pool,
      `SELECT a.id, a.created_at, a.actor_id, u.display_name, a.entity_type, a.entity_id,
              a.action_code, a.old_values_json, a.new_values_json, a.request_id,
              a.workspace_id, w.workspace_code
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.actor_id
         LEFT JOIN workspaces w ON w.id = a.workspace_id
        ${where} ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset],
    )
    return c.json({
      data: await auditEntries(pool, rows),
      page,
      page_size: pageSize,
      total: Number(total?.n ?? 0),
    } satisfies Paginated<AuditLogEntry>)
  })

  return routes
}
