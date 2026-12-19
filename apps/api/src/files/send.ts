import type { Context } from 'hono'
import { selectOne } from '../db/tx.js'
import { AppError } from '../lib/errors.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'
import { disposition } from './receive.js'

/** Send a stored picture. Who may see it is the caller's decision. */
export async function sendFile(
  c: Context<AppEnv>,
  { pool, storage }: Pick<Services, 'pool' | 'storage'>,
  id: string,
  options: { public?: boolean; workspaceId?: string } = {},
): Promise<Response> {
  const row = await selectOne<{
    workspace_id: string
    storage_path: string
    mime_type: string
    original_filename: string
    checksum_sha256: string
  }>(
    pool,
    `SELECT workspace_id, storage_path, mime_type, original_filename, checksum_sha256
       FROM file_objects WHERE id = ? AND deleted_at IS NULL AND file_kind <> 'DATA'`,
    [id],
  )
  if (!row || (options.workspaceId && String(row.workspace_id) !== options.workspaceId)) {
    throw new AppError(404, 'NOT_FOUND', 'Picture not found.')
  }
  const etag = `"${row.checksum_sha256.slice(0, 32)}"`
  c.header('ETag', etag)
  // A file never changes after it is stored, so the browser may keep it for a day. A public page
  // can be closed at any moment; its pictures are asked for again after five minutes.
  c.header('Cache-Control', options.public ? 'public, max-age=300' : 'private, max-age=86400')
  if (c.req.header('If-None-Match') === etag) return c.body(null, 304)
  const bytes = await storage.read(row.storage_path).catch(() => null)
  if (!bytes) throw new AppError(404, 'NOT_FOUND', 'Picture not found.')
  c.header('Content-Type', row.mime_type)
  c.header('Content-Disposition', disposition('inline', row.original_filename))
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Content-Security-Policy', "default-src 'none'; sandbox")
  return c.body(new Uint8Array(bytes))
}
