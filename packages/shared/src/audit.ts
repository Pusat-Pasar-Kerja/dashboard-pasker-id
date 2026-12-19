import type { IdString } from './api.js'

export interface AuditChange {
  field: string
  old: unknown
  new: unknown
}

export interface AuditLogEntry {
  id: IdString
  created_at: string
  actor: { id: IdString; display_name: string } | null
  workspace: { id: IdString; workspace_code: string } | null
  entity_type: string
  entity_id: IdString
  /** What the record is called, so nobody has to read bare numbers. */
  entity_label: string | null
  action_code: string
  changes: AuditChange[]
  request_id: string | null
}

const VALUE_MAX = 300

function shortValue(value: unknown): unknown {
  if (typeof value === 'string' && value.length > VALUE_MAX) return `${value.slice(0, VALUE_MAX)}…`
  if (value && typeof value === 'object') {
    const text = JSON.stringify(value)
    return text.length > VALUE_MAX ? `${text.slice(0, VALUE_MAX)}…` : value
  }
  return value
}

/** Field-level differences between two audit snapshots (top-level keys only). */
export function auditChanges(oldValues: unknown, newValues: unknown): AuditChange[] {
  const asRecord = (v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  const before = asRecord(oldValues)
  const after = asRecord(newValues)
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])]
  return keys
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({
      field: key,
      old: key in before ? shortValue(before[key]) : null,
      new: key in after ? shortValue(after[key]) : null,
    }))
}
