import type { Context } from 'hono'
import { clientIp } from '../auth/sessions.js'
import { execute, type Db } from '../db/tx.js'
import type { AppEnv } from '../types.js'

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'RESTORE'
  | 'PURGE'
  | 'PUBLISH'
  | 'REQUEST_PUBLIC'
  | 'REQUEST_CANCEL'
  | 'REQUEST_REJECT'
  | 'PUBLIC_ON'
  | 'PUBLIC_OFF'
  | 'REFRESH'
  | 'SNAPSHOT_APPROVE'
  | 'SNAPSHOT_REJECT'
  | 'VIEW_ROWS'
  | 'REVEAL_IDENTITY'
  | 'EXPORT'
  | 'IMPORT'
  | 'UPDATE_FROM_FILE'
  | 'REQUEST_ROWS'
  | 'CANCEL_ROWS'
  | 'APPROVE_ROWS'
  | 'RETRY_ROWS'
  | 'REJECT_ROWS'
  | 'DOWNLOAD_ROWS'
  | 'SQL_RUN'
  | 'GRANT'
  | 'REVOKE'
  | 'STATUS_CHANGE'
  | 'LOGIN'
  | 'LOGOUT'
  | 'PASSWORD_CHANGE'
  | 'PASSWORD_RESET'
  // Two-step verification: on, off by the account itself, reset by an administrator or on the
  // server, new backup codes, moved to another phone.
  | 'TWO_FACTOR_ON'
  | 'TWO_FACTOR_OFF'
  | 'TWO_FACTOR_RESET'
  | 'TWO_FACTOR_BACKUP_CODES'
  | 'TWO_FACTOR_MOVE'

const SECRET_KEYS = /password|token|secret(?!_name)|cookie|hash/i

/** Remove secrets before anything reaches audit_logs (exported for its test). */
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, v]) => [
        key,
        SECRET_KEYS.test(key) ? '[REDACTED]' : redact(v),
      ]),
    )
  }
  return value
}

/**
 * Append an audit record. Call it with the same connection as the change itself so the
 * audit row commits or rolls back together with the data.
 */
export async function writeAudit(
  db: Db,
  c: Context<AppEnv>,
  entry: {
    workspaceId: string | null
    /** Who did it, where the request itself does not say so yet (signing in). */
    actorId?: string
    entityType: string
    entityId: string
    action: AuditAction
    oldValues?: unknown
    newValues?: unknown
  },
): Promise<void> {
  const auth = c.get('auth')
  await execute(
    db,
    `INSERT INTO audit_logs
       (workspace_id, actor_id, entity_type, entity_id, action_code, old_values_json,
        new_values_json, request_id, client_ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.workspaceId,
      entry.actorId ?? auth?.userId ?? null,
      entry.entityType,
      entry.entityId,
      entry.action,
      entry.oldValues === undefined ? null : JSON.stringify(redact(entry.oldValues)),
      entry.newValues === undefined ? null : JSON.stringify(redact(entry.newValues)),
      c.get('requestId') ?? null,
      clientIp(c),
    ],
  )
}

/** Audit record for automatic jobs: no user, no request. */
export async function writeSystemAudit(
  db: Db,
  entry: {
    workspaceId: string | null
    entityType: string
    entityId: string
    action: AuditAction
    newValues?: unknown
  },
): Promise<void> {
  await execute(
    db,
    `INSERT INTO audit_logs (workspace_id, actor_id, entity_type, entity_id, action_code, new_values_json)
     VALUES (?, NULL, ?, ?, ?, ?)`,
    [
      entry.workspaceId,
      entry.entityType,
      entry.entityId,
      entry.action,
      entry.newValues === undefined ? null : JSON.stringify(redact(entry.newValues)),
    ],
  )
}
