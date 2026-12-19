import { fileUpdateSchema, UPLOAD_LIMITS, type FileDto } from '@dashboard/shared'
import { Hono } from 'hono'
import { createHash, randomUUID } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import sharp from 'sharp'
import { requireAuth } from '../auth/middleware.js'
import { neededBy, visibleVersions } from '../content/in-use.js'
import { execute, insertedId, select, selectOne } from '../db/tx.js'
import { receiveFile } from '../files/receive.js'
import { sendFile } from '../files/send.js'
import { sniff } from '../files/sniff.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'
import { requireEditor } from '../workspaces/access.js'

const MAX_PIXELS = 50_000_000
const MAX_SIDE = 2400
const KINDS = new Set(['BANNER', 'LOGO', 'IMAGE'])

interface FileRow {
  id: string
  file_kind: FileDto['file_kind']
  original_filename: string
  mime_type: string
  file_bytes: string
  alt_text: string | null
  alt_text_en: string | null
}

const toDto = (row: FileRow): FileDto => ({
  id: String(row.id),
  file_kind: row.file_kind,
  original_filename: row.original_filename,
  mime_type: row.mime_type,
  file_bytes: Number(row.file_bytes),
  alt_text: row.alt_text,
  alt_text_en: row.alt_text_en,
})

/** Pictures for banners and dashboards. Every picture is drawn anew, so nothing hides in it. */
export function fileRoutes(services: Services) {
  const { pool, storage } = services
  const routes = new Hono<AppEnv>()

  const one = async (id: string, workspaceId: string) => {
    const row = await selectOne<FileRow>(
      pool,
      `SELECT id, file_kind, original_filename, mime_type, file_bytes, alt_text, alt_text_en
         FROM file_objects
        WHERE id = ? AND workspace_id = ? AND deleted_at IS NULL AND file_kind <> 'DATA'`,
      [id, workspaceId],
    )
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Picture not found.')
    return row
  }

  routes.get('/files', async (c) => {
    const rows = await select<FileRow>(
      pool,
      `SELECT id, file_kind, original_filename, mime_type, file_bytes, alt_text, alt_text_en
         FROM file_objects
        WHERE workspace_id = ? AND deleted_at IS NULL AND file_kind <> 'DATA'
        ORDER BY id DESC LIMIT 200`,
      [requireEditor(c).id],
    )
    return c.json(rows.map(toDto))
  })

  routes.post('/files', async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const temp = storage.tempPath(randomUUID(), 'data')
    const limit = UPLOAD_LIMITS.imageBytes
    const got = await receiveFile(c, temp, { png: limit, jpg: limit, jpeg: limit, webp: limit })
    try {
      const input = await readFile(temp)
      if (!['png', 'jpeg', 'webp'].includes(sniff(input.subarray(0, 4096)))) {
        throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'This is not a picture.')
      }
      const image = await sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
        .rotate()
        .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer()
        .catch(() => {
          throw new AppError(422, 'VALIDATION_ERROR', 'The picture cannot be read.', [
            { field: 'file', message: 'UNREADABLE_PICTURE' },
          ])
        })
      const key = storage.newObjectKey(workspace.id, 'webp')
      await storage.put(key, image)
      const kind = KINDS.has(got.fields.kind ?? '') ? (got.fields.kind as string) : 'IMAGE'
      const name = got.filename.replace(/\.[^.]+$/, '') || 'gambar'
      const result = await execute(
        pool,
        `INSERT INTO file_objects
           (workspace_id, file_kind, original_filename, storage_path, mime_type, file_bytes,
            checksum_sha256, alt_text, uploaded_by)
         VALUES (?, ?, ?, ?, 'image/webp', ?, ?, ?, ?)`,
        [
          workspace.id,
          kind,
          `${name}.webp`,
          key,
          image.length,
          createHash('sha256').update(image).digest('hex'),
          (got.fields.alt ?? '').trim().slice(0, 300) || null,
          auth.userId,
        ],
      )
      return c.json(toDto(await one(insertedId(result), workspace.id)), 201)
    } finally {
      await rm(temp, { force: true })
    }
  })

  routes.get('/files/:id', async (c) =>
    sendFile(c, services, idParam(c, 'id'), { workspaceId: c.get('workspace').id }),
  )

  routes.patch('/files/:id', async (c) => {
    const workspace = requireEditor(c)
    const row = await one(idParam(c, 'id'), workspace.id)
    const body = await parseBody(c, fileUpdateSchema)
    await execute(pool, 'UPDATE file_objects SET alt_text = ?, alt_text_en = ? WHERE id = ?', [
      body.alt_text === undefined ? row.alt_text : body.alt_text,
      body.alt_text_en === undefined ? row.alt_text_en : body.alt_text_en,
      row.id,
    ])
    return c.json(toDto(await one(String(row.id), workspace.id)))
  })

  routes.delete('/files/:id', async (c) => {
    const workspace = requireEditor(c)
    const row = await one(idParam(c, 'id'), workspace.id)
    const users = await select<{ title: string }>(
      pool,
      `SELECT title FROM dashboards
        WHERE (banner_file_id = ? OR thumbnail_file_id = ?) AND deleted_at IS NULL
       UNION SELECT title FROM stories WHERE thumbnail_file_id = ? AND deleted_at IS NULL
       UNION SELECT d.title FROM dashboard_items i
         JOIN dashboard_pages p ON p.id = i.page_id
         JOIN dashboards d ON d.id = p.dashboard_id AND d.deleted_at IS NULL WHERE i.file_id = ?`,
      [row.id, row.id, row.id, row.id],
    )
    const names = new Set([
      ...users.map((u) => u.title),
      ...neededBy(await visibleVersions(pool, workspace.id), 'file', String(row.id)),
    ])
    if (names.size > 0) {
      throw new AppError(409, 'CONFLICT', 'The picture is still used.', [
        { field: 'file', message: `IN_USE|${[...names].join(', ')}` },
      ])
    }
    await execute(pool, 'UPDATE file_objects SET deleted_at = UTC_TIMESTAMP(3) WHERE id = ?', [
      row.id,
    ])
    await writeAudit(pool, c, {
      workspaceId: workspace.id,
      entityType: 'file',
      entityId: String(row.id),
      action: 'DELETE',
      oldValues: { name: row.original_filename },
    })
    return c.body(null, 204)
  })

  return routes
}
