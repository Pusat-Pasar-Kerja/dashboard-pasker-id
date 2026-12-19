import {
  fieldKey,
  savedQuerySchema,
  sqlRunSchema,
  type ConnectionChoice,
  type MariadbConfig,
  type SavedQueryDto,
  type SqlResult,
} from '@dashboard/shared'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { requireAuth } from '../auth/middleware.js'
import { describeSource, sampleSource, sqlProblem } from '../data/mariadb.js'
import { DataProblem, ValueBuilder } from '../data/raw.js'
import { sourceAccess } from '../data/refresh.js'
import { asAppError } from '../data/uploads.js'
import { execute, insertedId, iso, parseJson, select, selectOne } from '../db/tx.js'
import { privacyOf } from '../engine/build.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'
import { requireEditor } from '../workspaces/access.js'

const ROWS = 1000

interface ConnectionRow {
  id: string
  name: string
  config_json: unknown
}

/** Values of columns that hold personal data never leave the server, not even here. */
export function hidePersonal({
  result,
  origins = [],
}: {
  result: SqlResult
  origins?: string[]
}): SqlResult {
  const taken = new Set<string>()
  const hidden = result.columns.map((column, i) => {
    const builder = new ValueBuilder()
    for (const row of result.rows) builder.push(row[i] ?? null)
    const key = fieldKey(column.name, taken)
    return privacyOf(key, builder.finish(), true, origins[i]) === 'PERSONAL'
  })
  if (!hidden.some(Boolean)) return result
  return {
    ...result,
    columns: result.columns.map((column, i) => (hidden[i] ? { ...column, hidden: true } : column)),
    rows: result.rows.map((row) => row.map((value, i) => (hidden[i] ? null : value))),
  }
}

/** Connections an editor may pick, the structure behind them, and the SQL Lab. */
export function sqlLabRoutes(services: Services) {
  const { pool, config } = services
  const routes = new Hono<AppEnv>()

  async function connectionFor(c: Context<AppEnv>, id: string): Promise<ConnectionRow> {
    const row = await selectOne<ConnectionRow>(
      pool,
      `SELECT id, name, config_json FROM data_connections
        WHERE id = ? AND connection_kind = 'MARIADB' AND is_active = 1
          AND (workspace_id IS NULL OR workspace_id = ?)`,
      [id, requireEditor(c).id],
    )
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Connection not found.')
    return row
  }

  const allowsSql = (row: ConnectionRow) =>
    parseJson<MariadbConfig>(row.config_json)?.allow_sql === true

  routes.get('/connections', async (c) => {
    const workspace = requireEditor(c)
    const { isAdmin } = requireAuth(c)
    const rows = await select<ConnectionRow>(
      pool,
      `SELECT id, name, config_json FROM data_connections
        WHERE connection_kind = 'MARIADB' AND is_active = 1
          AND (workspace_id IS NULL OR workspace_id = ?) ORDER BY name`,
      [workspace.id],
    )
    return c.json(
      rows.map((row): ConnectionChoice => ({
        id: String(row.id),
        name: row.name,
        database: parseJson<MariadbConfig>(row.config_json)?.database ?? '',
        allow_sql: isAdmin || allowsSql(row),
      })),
    )
  })

  routes.get('/connections/:id/tables', async (c) => {
    const row = await connectionFor(c, idParam(c, 'id'))
    try {
      return c.json(await describeSource(await sourceAccess(pool, config, String(row.id))))
    } catch (error) {
      throw asAppError(error)
    }
  })

  routes.post('/sql/run', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const body = await parseBody(c, sqlRunSchema)
    const connection = await connectionFor(c, body.connection_id)
    if (!auth.isAdmin && !allowsSql(connection)) {
      throw new AppError(403, 'FORBIDDEN', 'SQL is not allowed on this connection.')
    }
    const log = (status: 'OK' | 'FAILED' | 'TIMEOUT' | 'REJECTED', result?: SqlResult, why = '') =>
      execute(
        pool,
        `INSERT INTO query_runs
           (saved_query_id, connection_id, user_id, sql_text, status_code, row_count, duration_ms,
            error_message)
         VALUES ((SELECT id FROM saved_queries WHERE id = ? AND workspace_id = ?), ?, ?, ?, ?, ?, ?, ?)`,
        [
          body.saved_query_id ?? null,
          workspace.id,
          connection.id,
          auth.userId,
          body.sql,
          status,
          result?.row_count ?? null,
          result?.duration_ms ?? null,
          why.slice(0, 1000) || null,
        ],
      )
    const problem = sqlProblem(body.sql, config.db?.database)
    if (problem) {
      await log('REJECTED', undefined, problem)
      throw new AppError(422, 'VALIDATION_ERROR', 'Only one SELECT is allowed.', [
        { field: 'sql', message: problem },
      ])
    }
    try {
      const access = await sourceAccess(pool, config, String(connection.id))
      const result = hidePersonal(await sampleSource(access, body.sql, ROWS))
      await log('OK', result)
      await writeAudit(pool, c, {
        workspaceId: workspace.id,
        entityType: 'connection',
        entityId: String(connection.id),
        action: 'SQL_RUN',
        newValues: { name: connection.name, rows: result.row_count },
      })
      return c.json(result)
    } catch (error) {
      if (error instanceof DataProblem) {
        await log(error.code === 'SOURCE_TIMEOUT' ? 'TIMEOUT' : 'FAILED', undefined, error.message)
      }
      throw asAppError(error)
    }
  })

  // ------------------------------------------------------------------ saved questions

  async function savedQueries(workspaceId: string, userId: string): Promise<SavedQueryDto[]> {
    const rows = await select<{
      id: string
      connection_id: string
      title: string
      description: string | null
      sql_text: string
      is_shared: number
      created_by: string | null
      updated_at: Date
    }>(
      pool,
      `SELECT id, connection_id, title, description, sql_text, is_shared, created_by, updated_at
         FROM saved_queries
        WHERE workspace_id = ? AND deleted_at IS NULL AND (is_shared = 1 OR created_by = ?)
        ORDER BY title, id`,
      [workspaceId, userId],
    )
    return rows.map((row) => ({
      id: String(row.id),
      connection_id: String(row.connection_id),
      title: row.title,
      description: row.description,
      sql: row.sql_text,
      is_shared: Number(row.is_shared) === 1,
      is_mine: String(row.created_by) === userId,
      updated_at: iso(row.updated_at) as string,
    }))
  }

  /** Own questions may be changed; administrators may change every shared one. */
  async function mine(c: Context<AppEnv>, id: string) {
    const auth = requireAuth(c)
    const found = (await savedQueries(requireEditor(c).id, auth.userId)).find((q) => q.id === id)
    if (!found) throw new AppError(404, 'NOT_FOUND', 'Query not found.')
    if (!found.is_mine && !auth.isAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'Only its owner may change this.')
    }
    return found
  }

  routes.get('/sql/queries', async (c) =>
    c.json(await savedQueries(requireEditor(c).id, requireAuth(c).userId)),
  )

  routes.post('/sql/queries', async (c) => {
    const workspace = requireEditor(c)
    const { userId } = requireAuth(c)
    const body = await parseBody(c, savedQuerySchema)
    await connectionFor(c, body.connection_id)
    const result = await execute(
      pool,
      `INSERT INTO saved_queries
         (workspace_id, connection_id, title, description, sql_text, is_shared, created_by,
          updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        workspace.id,
        body.connection_id,
        body.title,
        body.description ?? null,
        body.sql,
        body.is_shared ? 1 : 0,
        userId,
        userId,
      ],
    )
    const id = insertedId(result)
    return c.json(
      (await savedQueries(workspace.id, userId)).find((q) => q.id === id),
      201,
    )
  })

  routes.put('/sql/queries/:id', async (c) => {
    const workspace = requireEditor(c)
    const { userId } = requireAuth(c)
    const { id } = await mine(c, idParam(c, 'id'))
    const body = await parseBody(c, savedQuerySchema)
    await connectionFor(c, body.connection_id)
    await execute(
      pool,
      `UPDATE saved_queries SET connection_id = ?, title = ?, description = ?, sql_text = ?,
              is_shared = ?, updated_by = ? WHERE id = ?`,
      [
        body.connection_id,
        body.title,
        body.description ?? null,
        body.sql,
        body.is_shared ? 1 : 0,
        userId,
        id,
      ],
    )
    return c.json((await savedQueries(workspace.id, userId)).find((q) => q.id === id))
  })

  routes.delete('/sql/queries/:id', async (c) => {
    const { id } = await mine(c, idParam(c, 'id'))
    await execute(pool, 'UPDATE saved_queries SET deleted_at = UTC_TIMESTAMP(3) WHERE id = ?', [id])
    return c.body(null, 204)
  })

  return routes
}
