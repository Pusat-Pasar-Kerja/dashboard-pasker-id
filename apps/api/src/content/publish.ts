import {
  shortLinkUrl,
  type Classification,
  type ContentBundle,
  type ContentKind,
  type PublishRequestDto,
  type RequestStatus,
  type shareLinkUpdateSchema,
} from '@dashboard/shared'
import type { Context } from 'hono'
import type { PoolConnection } from 'mysql2/promise'
import type { z } from 'zod'
import { requireAuth } from '../auth/middleware.js'
import type { DataService } from '../data/service.js'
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
import { newShortCode } from '../lib/codes.js'
import { AppError } from '../lib/errors.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'
import { bundleDatasets } from './bundle.js'
import {
  contentRow,
  KIND,
  revisionBundle,
  settleVersion,
  shareOfContent,
  type ContentRow,
  type ShareRow,
} from './repository.js'

/**
 * From draft to public: an editor asks for one exact version, an administrator answers, and
 * the link can be switched off and on again at any time. Nothing that is not marked TERBUKA
 * ever becomes public, whoever asks.
 */
type Blocked = { dataset_id: string; name: string; classification: Classification }[]

/** Datasets of a version that may not be shown to the public. */
export async function blockedBy(data: DataService, bundle: ContentBundle): Promise<Blocked> {
  const out: Blocked = []
  for (const id of Object.keys(bundleDatasets(bundle))) {
    const meta = await data.meta(id)
    if (!meta || meta.deleted || meta.classification !== 'TERBUKA') {
      out.push({
        dataset_id: id,
        name: meta?.name ?? '',
        classification: meta?.classification ?? 'TERTUTUP',
      })
    }
  }
  return out
}

/** "Kebutuhan Tenaga Kerja 2026" -> "kebutuhan-tenaga-kerja-2026". */
export function slugify(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/, '')
  // Very short names could be mistaken for a short link.
  return slug.length < 5 ? `data-${slug || 'publik'}` : slug
}

async function freeSlug(db: Db, title: string): Promise<string> {
  const base = slugify(title)
  const rows = await select<{ slug: string }>(
    db,
    'SELECT slug FROM share_links WHERE slug = ? OR slug LIKE ?',
    [base, `${base}-%`],
  )
  const taken = new Set(rows.map((r) => r.slug))
  if (!taken.has(base)) return base
  for (let i = 2; ; i += 1) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`
}

/** The link of something that becomes public: the old one again, or a new one. */
async function ensureLink(
  conn: PoolConnection,
  kind: ContentKind,
  row: ContentRow,
  userId: string,
  slug?: string,
): Promise<void> {
  const { column } = KIND[kind]
  const known = await selectOne<{ id: string }>(
    conn,
    `SELECT id FROM share_links WHERE ${column} = ? ORDER BY id DESC LIMIT 1`,
    [row.id],
  )
  try {
    if (known) {
      await execute(
        conn,
        'UPDATE share_links SET is_active = 1, slug = COALESCE(?, slug) WHERE id = ?',
        [slug ?? null, known.id],
      )
      return
    }
    const wanted = slug ?? (await freeSlug(conn, row.title))
    for (let attempt = 0; ; attempt += 1) {
      try {
        await execute(
          conn,
          `INSERT INTO share_links (slug, short_code, ${column}, created_by) VALUES (?, ?, ?, ?)`,
          [wanted, newShortCode(), row.id, userId],
        )
        return
      } catch (error) {
        // Only the random code may be tried again; a taken address is for a person to solve.
        const onCode = /uq_links_code/.test((error as { message?: string }).message ?? '')
        if (!isDuplicateKey(error) || !onCode || attempt >= 20) throw error
      }
    }
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new AppError(409, 'CONFLICT', 'This address is already used.', [
        { field: 'slug', message: 'ALREADY_USED' },
      ])
    }
    throw error
  }
}

/** Lock one thing so two people never publish it at the same moment. */
async function lock(conn: PoolConnection, kind: ContentKind, id: string, workspaceId?: string) {
  await execute(conn, `SELECT id FROM ${KIND[kind].table} WHERE id = ? FOR UPDATE`, [id])
  return contentRow(conn, kind, id, workspaceId)
}

async function makePublic(
  conn: PoolConnection,
  c: Context<AppEnv>,
  kind: ContentKind,
  row: ContentRow,
  version: number,
  slug?: string,
): Promise<void> {
  const { userId } = requireAuth(c)
  await execute(
    conn,
    `UPDATE ${KIND[kind].table}
        SET visibility_code = 'PUBLIC', published_version = ?, published_by = ?,
            published_at = UTC_TIMESTAMP(3), updated_at = updated_at
      WHERE id = ?`,
    [version, userId, row.id],
  )
  await ensureLink(conn, kind, row, userId, slug)
  await writeAudit(conn, c, {
    workspaceId: row.workspace_id,
    entityType: KIND[kind].entity,
    entityId: row.id,
    action: 'PUBLIC_ON',
    oldValues: { visibility: row.visibility_code, version: row.published_version },
    newValues: { title: row.title, visibility: 'PUBLIC', version },
  })
}

function refuseBlocked(blocked: Blocked): void {
  if (blocked.length === 0) return
  throw new AppError(409, 'CONFLICT', 'Some data is not marked open.', [
    { field: 'classification', message: `NOT_OPEN|${blocked.map((b) => b.name).join(', ')}` },
  ])
}

/** "Ajukan Tayang": ask for the current version to be shown to everybody. */
export async function requestPublic(
  services: Services,
  c: Context<AppEnv>,
  kind: ContentKind,
  id: string,
  workspaceId: string,
  note: string | null,
): Promise<void> {
  const { pool, data } = services
  const { userId } = requireAuth(c)
  const { column } = KIND[kind]
  await withTransaction(pool, async (conn) => {
    const row = await lock(conn, kind, id, workspaceId)
    const { version } = await settleVersion(conn, data, kind, row, userId)
    if (row.visibility_code === 'PUBLIC' && row.published_version === version) {
      throw new AppError(409, 'CONFLICT', 'This version is already public.', [
        { field: 'version', message: 'ALREADY_PUBLIC' },
      ])
    }
    // A newer request takes the place of the one that still waits.
    await execute(
      conn,
      `UPDATE publish_requests SET status_code = 'CANCELLED'
        WHERE ${column} = ? AND status_code = 'PENDING'`,
      [id],
    )
    const result = await execute(
      conn,
      `INSERT INTO publish_requests (${column}, version_number, request_note, requested_by)
       VALUES (?, ?, ?, ?)`,
      [id, version, note, userId],
    )
    await writeAudit(conn, c, {
      workspaceId,
      entityType: KIND[kind].entity,
      entityId: id,
      action: 'REQUEST_PUBLIC',
      newValues: { title: row.title, version, request: insertedId(result) },
    })
  })
}

export async function cancelRequest(
  services: Services,
  c: Context<AppEnv>,
  kind: ContentKind,
  id: string,
  workspaceId: string,
): Promise<void> {
  const { pool } = services
  await withTransaction(pool, async (conn) => {
    const row = await lock(conn, kind, id, workspaceId)
    const result = await execute(
      conn,
      `UPDATE publish_requests SET status_code = 'CANCELLED'
        WHERE ${KIND[kind].column} = ? AND status_code = 'PENDING'`,
      [id],
    )
    if (result.affectedRows === 0) return
    await writeAudit(conn, c, {
      workspaceId,
      entityType: KIND[kind].entity,
      entityId: id,
      action: 'REQUEST_CANCEL',
      newValues: { title: row.title },
    })
  })
}

interface RequestRow {
  id: string
  worksheet_id: string | null
  dashboard_id: string | null
  story_id: string | null
  version_number: number
  status_code: RequestStatus
}

const kindOf = (row: Pick<RequestRow, 'worksheet_id' | 'dashboard_id' | 'story_id'>) =>
  row.worksheet_id
    ? { kind: 'WORKSHEET' as const, id: String(row.worksheet_id) }
    : row.dashboard_id
      ? { kind: 'DASHBOARD' as const, id: String(row.dashboard_id) }
      : { kind: 'STORY' as const, id: String(row.story_id) }

/** An administrator's answer to a request. */
export async function decideRequest(
  services: Services,
  c: Context<AppEnv>,
  requestId: string,
  decision: { decision: 'APPROVED' | 'REJECTED'; decision_note?: string | null; slug?: string },
): Promise<void> {
  const { pool, data } = services
  const { userId } = requireAuth(c)
  await withTransaction(pool, async (conn) => {
    const request = await selectOne<RequestRow>(
      conn,
      `SELECT id, worksheet_id, dashboard_id, story_id, version_number, status_code
         FROM publish_requests WHERE id = ? FOR UPDATE`,
      [requestId],
    )
    if (!request) throw new AppError(404, 'NOT_FOUND', 'Request not found.')
    if (request.status_code !== 'PENDING') {
      throw new AppError(409, 'CONFLICT', 'This request was already answered.', [
        { field: 'status', message: request.status_code },
      ])
    }
    const { kind, id } = kindOf(request)
    const row = await lock(conn, kind, id)
    const version = Number(request.version_number)
    if (decision.decision === 'APPROVED') {
      const bundle = await revisionBundle(conn, kind, id, version)
      if (!bundle) throw new AppError(409, 'CONFLICT', 'This version no longer exists.')
      refuseBlocked(await blockedBy(data, bundle))
    }
    await execute(
      conn,
      `UPDATE publish_requests SET status_code = ?, decision_note = ?, decided_by = ?,
              decided_at = UTC_TIMESTAMP(3) WHERE id = ?`,
      [decision.decision, decision.decision_note ?? null, userId, requestId],
    )
    if (decision.decision === 'APPROVED') {
      await makePublic(conn, c, kind, row, version, decision.slug)
      return
    }
    await writeAudit(conn, c, {
      workspaceId: row.workspace_id,
      entityType: KIND[kind].entity,
      entityId: id,
      action: 'REQUEST_REJECT',
      newValues: { title: row.title, version, note: decision.decision_note },
    })
  })
}

/** An administrator shows the current version at once; the request is still written down. */
export async function publishDirect(
  services: Services,
  c: Context<AppEnv>,
  kind: ContentKind,
  id: string,
  workspaceId: string,
  options: { slug?: string; note?: string | null },
): Promise<void> {
  const { pool, data } = services
  const { userId } = requireAuth(c)
  const { column } = KIND[kind]
  await withTransaction(pool, async (conn) => {
    const row = await lock(conn, kind, id, workspaceId)
    const { version, bundle } = await settleVersion(conn, data, kind, row, userId)
    refuseBlocked(await blockedBy(data, bundle))
    await execute(
      conn,
      `UPDATE publish_requests SET status_code = 'CANCELLED'
        WHERE ${column} = ? AND status_code = 'PENDING'`,
      [id],
    )
    await execute(
      conn,
      `INSERT INTO publish_requests
         (${column}, version_number, status_code, decision_note, requested_by, decided_by,
          decided_at)
       VALUES (?, ?, 'APPROVED', ?, ?, ?, UTC_TIMESTAMP(3))`,
      [id, version, options.note ?? null, userId, userId],
    )
    await makePublic(conn, c, kind, row, version, options.slug)
  })
}

/** Draft for the team, or visible to members of the workspace. */
export async function setVisibility(
  services: Services,
  c: Context<AppEnv>,
  kind: ContentKind,
  id: string,
  workspaceId: string,
  visibility: 'PRIVATE' | 'USER_ONLY',
): Promise<void> {
  const { pool, data } = services
  const auth = requireAuth(c)
  await withTransaction(pool, async (conn) => {
    const row = await lock(conn, kind, id, workspaceId)
    const wasPublic = row.visibility_code === 'PUBLIC'
    if (wasPublic && !auth.isAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'Administrators take things off the public page.', [
        { field: 'visibility', message: 'ADMIN_ONLY' },
      ])
    }
    const version =
      visibility === 'USER_ONLY'
        ? (await settleVersion(conn, data, kind, row, auth.userId)).version
        : null
    await execute(
      conn,
      `UPDATE ${KIND[kind].table}
          SET visibility_code = ?, published_version = ?, published_by = ?,
              published_at = ${version === null ? 'NULL' : 'UTC_TIMESTAMP(3)'},
              updated_at = updated_at
        WHERE id = ?`,
      [visibility, version, version === null ? null : auth.userId, id],
    )
    if (wasPublic) {
      await execute(conn, `UPDATE share_links SET is_active = 0 WHERE ${KIND[kind].column} = ?`, [
        id,
      ])
    }
    await writeAudit(conn, c, {
      workspaceId,
      entityType: KIND[kind].entity,
      entityId: id,
      action: wasPublic ? 'PUBLIC_OFF' : 'PUBLISH',
      oldValues: { visibility: row.visibility_code, version: row.published_version },
      newValues: { title: row.title, visibility, version },
    })
  })
}

type ShareInput = z.output<typeof shareLinkUpdateSchema>

/** What an editor may set without asking: how an approved page is framed, not who sees it. */
const EDITOR_KEYS = new Set<keyof ShareInput>([
  'sizing_code',
  'ratio_width',
  'ratio_height',
  'height_px',
  'min_height_px',
  'max_height_px',
  'toolbar',
  'locale',
  'color_mode',
])

export async function updateShare(
  services: Services,
  c: Context<AppEnv>,
  share: ShareRow,
  input: ShareInput,
): Promise<void> {
  const { pool } = services
  const auth = requireAuth(c)
  const keys = Object.keys(input) as (keyof ShareInput)[]
  const refused = keys.find((key) => !auth.isAdmin && !EDITOR_KEYS.has(key))
  if (refused) {
    throw new AppError(403, 'FORBIDDEN', 'Administrators only.', [
      { field: refused, message: 'ADMIN_ONLY' },
    ])
  }
  const sizing = input.sizing_code ?? share.sizing_code
  const at = <K extends 'ratio_width' | 'ratio_height' | 'height_px'>(key: K) =>
    input[key] === undefined ? share[key] : input[key]
  if (sizing === 'RATIO' && !(at('ratio_width') && at('ratio_height'))) {
    throw new AppError(422, 'VALIDATION_ERROR', 'A ratio needs width and height.', [
      { field: 'ratio_width', message: 'REQUIRED' },
    ])
  }
  if (sizing === 'FIXED' && !at('height_px')) {
    throw new AppError(422, 'VALIDATION_ERROR', 'A fixed frame needs a height.', [
      { field: 'height_px', message: 'REQUIRED' },
    ])
  }
  const min = input.min_height_px ?? Number(share.min_height_px)
  const max = input.max_height_px === undefined ? share.max_height_px : input.max_height_px
  if (max !== null && Number(max) < min) {
    throw new AppError(422, 'VALIDATION_ERROR', 'The largest height is below the smallest.', [
      { field: 'max_height_px', message: 'BELOW_MINIMUM' },
    ])
  }
  const set: Record<string, unknown> = {}
  for (const key of keys) {
    const value = input[key]
    if (value === undefined) continue
    if (key === 'toolbar') set.toolbar_json = JSON.stringify(value)
    else if (key === 'allowed_origins') {
      set.allowed_origins_json = (value as string[] | null)?.length ? JSON.stringify(value) : null
    } else if (key === 'expires_at') {
      // Until the end of that day in Jakarta.
      set.expires_at = value === null ? null : new Date(`${value as string}T16:59:59.000Z`)
    } else if (key === 'is_active' || key === 'is_listed') set[key] = value ? 1 : 0
    else set[key] = value
  }
  const names = Object.keys(set)
  if (names.length === 0) return
  try {
    await withTransaction(pool, async (conn) => {
      await execute(
        conn,
        `UPDATE share_links SET ${names.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`,
        [...names.map((n) => set[n]), share.id],
      )
      const switched =
        input.is_active !== undefined && input.is_active !== (Number(share.is_active) === 1)
      await writeAudit(conn, c, {
        workspaceId: String(share.workspace_id),
        entityType: KIND[share.kind].entity,
        entityId: String(share.content_id),
        action: switched ? (input.is_active ? 'PUBLIC_ON' : 'PUBLIC_OFF') : 'UPDATE',
        newValues: { title: share.title, ...input },
      })
    })
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new AppError(409, 'CONFLICT', 'This address is already used.', [
        { field: 'slug', message: 'ALREADY_USED' },
      ])
    }
    throw error
  }
}

// ---------------------------------------------------------------------------- lists

export async function listRequests(
  services: Services,
  filter: { status: 'PENDING' | 'DONE'; workspaceId?: string },
): Promise<PublishRequestDto[]> {
  const { pool, data } = services
  const rows = await select<{
    id: string
    kind: ContentKind
    content_id: string
    title: string
    workspace_code: string
    visibility_code: string
    version_number: number
    status_code: RequestStatus
    request_note: string | null
    decision_note: string | null
    requester_id: string | null
    requester_name: string | null
    requested_at: Date
    decider_id: string | null
    decider_name: string | null
    decided_at: Date | null
    content_json: unknown
  }>(
    pool,
    `SELECT q.id, c.kind, c.id AS content_id, c.title, w.workspace_code, c.visibility_code,
            q.version_number, q.status_code, q.request_note, q.decision_note,
            a.id AS requester_id, a.display_name AS requester_name, q.requested_at,
            b.id AS decider_id, b.display_name AS decider_name, q.decided_at,
            ${filter.status === 'PENDING' ? 'r.content_json' : 'NULL AS content_json'}
       FROM publish_requests q
       JOIN (SELECT 'WORKSHEET' AS kind, id, title, workspace_id, visibility_code
               FROM worksheets WHERE deleted_at IS NULL
             UNION ALL SELECT 'DASHBOARD', id, title, workspace_id, visibility_code
               FROM dashboards WHERE deleted_at IS NULL
             UNION ALL SELECT 'STORY', id, title, workspace_id, visibility_code
               FROM stories WHERE deleted_at IS NULL) c
         ON (c.kind = 'WORKSHEET' AND c.id = q.worksheet_id)
         OR (c.kind = 'DASHBOARD' AND c.id = q.dashboard_id)
         OR (c.kind = 'STORY' AND c.id = q.story_id)
       JOIN workspaces w ON w.id = c.workspace_id
       LEFT JOIN content_revisions r ON r.content_kind = c.kind AND r.content_id = c.id
                                    AND r.version_number = q.version_number
       LEFT JOIN users a ON a.id = q.requested_by
       LEFT JOIN users b ON b.id = q.decided_by
      WHERE q.status_code ${filter.status === 'PENDING' ? "= 'PENDING'" : "IN ('APPROVED', 'REJECTED')"}
        AND (? IS NULL OR c.workspace_id = ?)
      ORDER BY ${filter.status === 'PENDING' ? 'q.requested_at' : 'q.decided_at DESC'}, q.id
      LIMIT 200`,
    [filter.workspaceId ?? null, filter.workspaceId ?? null],
  )
  const out: PublishRequestDto[] = []
  for (const row of rows) {
    const bundle =
      typeof row.content_json === 'string' ? (JSON.parse(row.content_json) as ContentBundle) : null
    out.push({
      id: String(row.id),
      content: {
        kind: row.kind,
        id: String(row.content_id),
        title: row.title,
        workspace_code: row.workspace_code,
      },
      version_number: Number(row.version_number),
      status_code: row.status_code,
      request_note: row.request_note,
      decision_note: row.decision_note,
      requested_by: { id: String(row.requester_id ?? '0'), display_name: row.requester_name ?? '' },
      requested_at: iso(row.requested_at) as string,
      decided_by: row.decider_id
        ? { id: String(row.decider_id), display_name: row.decider_name ?? '' }
        : null,
      decided_at: iso(row.decided_at),
      replaces_public: row.visibility_code === 'PUBLIC',
      blocked_by: bundle ? await blockedBy(data, bundle) : [],
    })
  }
  return out
}

export async function shortUrlOf({ settings, config }: Services, code: string): Promise<string> {
  return shortLinkUrl((await settings.get())['site.short_link_base'] || config.siteUrl, code)
}

export { shareOfContent }
