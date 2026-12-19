import { auditChanges, type AuditLogEntry } from '@dashboard/shared'
import { iso, parseJson, select, type Db } from '../db/tx.js'

/** One audit_logs row as the activity log reads it. */
export interface AuditLogRow {
  id: string
  created_at: Date
  actor_id: string | null
  display_name: string | null
  entity_type: string
  entity_id: string
  action_code: string
  old_values_json: unknown
  new_values_json: unknown
  request_id: string | null
  workspace_id: string | null
  workspace_code: string | null
}

/** Where the name of a record stands. Only these constants reach an SQL text. */
const NAMES: Record<string, string> = {
  user: 'SELECT id, display_name AS name FROM users WHERE id IN (?)',
  workspace_member: 'SELECT id, display_name AS name FROM users WHERE id IN (?)',
  workspace: 'SELECT id, name FROM workspaces WHERE id IN (?)',
  dataset: 'SELECT id, name FROM datasets WHERE id IN (?)',
  worksheet: 'SELECT id, title AS name FROM worksheets WHERE id IN (?)',
  dashboard: 'SELECT id, title AS name FROM dashboards WHERE id IN (?)',
  story: 'SELECT id, title AS name FROM stories WHERE id IN (?)',
  connection: 'SELECT id, name FROM data_connections WHERE id IN (?)',
  file: 'SELECT id, original_filename AS name FROM file_objects WHERE id IN (?)',
  reset_link: `SELECT l.id, u.display_name AS name FROM password_reset_links l
                 JOIN users u ON u.id = l.user_id WHERE l.id IN (?)`,
  recovery_request:
    'SELECT id, submitted_name AS name FROM account_recovery_requests WHERE id IN (?)',
}

/** The name a record had in the log itself, for things that are gone. */
function nameIn(...snapshots: unknown[]): string | null {
  for (const snapshot of snapshots) {
    if (!snapshot || typeof snapshot !== 'object') continue
    const values = snapshot as Record<string, unknown>
    for (const key of ['title', 'name', 'display_name', 'workspace_code']) {
      const value = values[key]
      if (typeof value === 'string' && value) return value
    }
  }
  return null
}

/** Audit rows as entries that name things instead of showing bare numbers. */
export async function auditEntries(db: Db, rows: AuditLogRow[]): Promise<AuditLogEntry[]> {
  const idsByType = new Map<string, Set<string>>()
  for (const row of rows) {
    if (!NAMES[row.entity_type]) continue
    const ids = idsByType.get(row.entity_type) ?? new Set<string>()
    ids.add(String(row.entity_id))
    idsByType.set(row.entity_type, ids)
  }
  const names = new Map<string, string>()
  for (const [type, ids] of idsByType) {
    const found = await select<{ id: string; name: string | null }>(db, NAMES[type] as string, [
      [...ids],
    ])
    for (const { id, name } of found) if (name) names.set(`${type}:${id}`, name)
  }
  return rows.map((row) => {
    const oldValues = parseJson(row.old_values_json)
    const newValues = parseJson(row.new_values_json)
    return {
      id: String(row.id),
      created_at: iso(row.created_at) as string,
      actor: row.actor_id
        ? { id: String(row.actor_id), display_name: row.display_name ?? '' }
        : null,
      workspace: row.workspace_id
        ? { id: String(row.workspace_id), workspace_code: row.workspace_code ?? '' }
        : null,
      entity_type: row.entity_type,
      entity_id: String(row.entity_id),
      entity_label:
        names.get(`${row.entity_type}:${row.entity_id}`) ?? nameIn(newValues, oldValues),
      action_code: row.action_code,
      changes: auditChanges(oldValues, newValues),
      request_id: row.request_id,
    }
  })
}
