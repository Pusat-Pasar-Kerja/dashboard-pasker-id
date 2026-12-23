import { select, type Db } from '../db/tx.js'

/**
 * Versions that people can see now, or that wait for an administrator, are complete copies.
 * They may still need a field, dataset or picture that the newest draft no longer uses.
 */
export interface VisibleVersion {
  title: string
  text: string
}

export async function visibleVersions(db: Db, workspaceId: string): Promise<VisibleVersion[]> {
  const one = (kind: string, table: string, column: string) => `
    SELECT '${kind}' AS kind, t.id, t.title, t.published_version AS v
      FROM ${table} t
     WHERE t.workspace_id = ? AND t.deleted_at IS NULL AND t.published_version IS NOT NULL
    UNION
    SELECT '${kind}', t.id, t.title, q.version_number
      FROM publish_requests q JOIN ${table} t ON t.id = q.${column}
     WHERE t.workspace_id = ? AND t.deleted_at IS NULL AND q.status_code = 'PENDING'`
  const rows = await select<{ title: string; content_json: string }>(
    db,
    `SELECT p.title, r.content_json
       FROM (${one('WORKSHEET', 'worksheets', 'worksheet_id')}
             UNION ${one('DASHBOARD', 'dashboards', 'dashboard_id')}
             UNION ${one('STORY', 'stories', 'story_id')}) p
       JOIN content_revisions r
         ON r.content_kind = p.kind AND r.content_id = p.id AND r.version_number = p.v`,
    Array.from({ length: 6 }, () => workspaceId),
  )
  return rows.map((row) => ({ title: row.title, text: String(row.content_json) }))
}

/**
 * SQL: a text on a dashboard whose figures come from this chart. A chart's own place keeps the
 * id in a column; a text keeps it in its settings, written by JSON.stringify without spaces.
 */
export const figureUses = (item: string, worksheet: string) =>
  `(${item}.item_type = 'TEXT' AND ${item}.config_json LIKE CONCAT('%"worksheet_id":"', ${worksheet}, '"%'))`

const PATTERNS = {
  field: (id: string) => [`"field":"${id}"`],
  dataset: (id: string) => [`"dataset_id":"${id}"`, `"dataset":"${id}"`],
  file: (id: string) => [`"file_id":"${id}"`, `"banner_file_id":"${id}"`],
}

/** Titles of the visible versions that still need this. */
export const neededBy = (versions: VisibleVersion[], kind: keyof typeof PATTERNS, id: string) => [
  ...new Set(
    versions
      .filter((version) => PATTERNS[kind](id).some((part) => version.text.includes(part)))
      .map((version) => version.title),
  ),
]
