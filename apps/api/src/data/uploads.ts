import { UPLOAD_LIMITS, type UploadPreview } from '@dashboard/shared'
import type { Context } from 'hono'
import { createHash, randomUUID } from 'node:crypto'
import { readFile, rm, writeFile } from 'node:fs/promises'
import type { PoolConnection } from 'mysql2/promise'
import { execute, insertedId } from '../db/tx.js'
import { receiveFile } from '../files/receive.js'
import { looksLikeText, MIME_FOR_EXTENSION, sniff } from '../files/sniff.js'
import type { PrivateStorage } from '../files/storage.js'
import { AppError } from '../lib/errors.js'
import type { AppEnv } from '../types.js'
import { DataProblem, describeRaw, readDataFile, type FileContent, type FileShape } from './raw.js'

interface UploadNote {
  workspace_id: string
  user_id: string
  filename: string
  ext: 'csv' | 'xlsx'
}

/** A file problem as an answer people can act on. */
export function asAppError(error: unknown): unknown {
  if (!(error instanceof DataProblem)) return error
  return new AppError(422, 'VALIDATION_ERROR', 'The data cannot be read.', [
    { field: 'data', message: error.message },
  ])
}

/** CSV and Excel files that were sent but not used yet. */
export class Uploads {
  constructor(private readonly storage: PrivateStorage) {}

  async receive(c: Context<AppEnv>, workspaceId: string, userId: string): Promise<string> {
    const id = randomUUID()
    const path = this.storage.tempPath(id, 'data')
    const got = await receiveFile(c, path, {
      csv: UPLOAD_LIMITS.csvBytes,
      txt: UPLOAD_LIMITS.csvBytes,
      xlsx: UPLOAD_LIMITS.xlsxBytes,
    })
    const ext = got.ext === 'xlsx' ? 'xlsx' : 'csv'
    const head = (await readFile(path)).subarray(0, 65_536)
    const isUtf16 = head[0] === 0xff && head[1] === 0xfe
    const fits =
      ext === 'xlsx' ? sniff(head) === 'zip' : isUtf16 || looksLikeText(head) || isOldText(head)
    if (!fits) {
      await rm(path, { force: true })
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'The content does not match the name.')
    }
    const note: UploadNote = {
      workspace_id: workspaceId,
      user_id: userId,
      filename: got.filename,
      ext,
    }
    await writeFile(this.storage.tempPath(id, 'json'), JSON.stringify(note))
    return id
  }

  private async note(id: string, workspaceId: string): Promise<UploadNote> {
    const text = await readFile(this.storage.tempPath(id, 'json'), 'utf8').catch(() => null)
    const note = text ? (JSON.parse(text) as UploadNote) : null
    if (!note || note.workspace_id !== workspaceId) {
      throw new AppError(404, 'NOT_FOUND', 'Upload not found.')
    }
    return note
  }

  async read(
    id: string,
    workspaceId: string,
    shape: FileShape,
  ): Promise<{ note: UploadNote; content: FileContent }> {
    const note = await this.note(id, workspaceId)
    const bytes = await readFile(this.storage.tempPath(id, 'data'))
    try {
      return { note, content: readDataFile(bytes, note.ext, shape) }
    } catch (error) {
      throw asAppError(error)
    }
  }

  async preview(id: string, workspaceId: string, shape: FileShape): Promise<UploadPreview> {
    const { note, content } = await this.read(id, workspaceId, shape)
    return {
      upload_id: id,
      filename: note.filename,
      sheets: content.sheets,
      sheet: content.sheet,
      header_row: content.headerRow,
      skipped: content.skipped,
      summaries: content.summaries,
      times_counted: content.times,
      ...describeRaw(content.raw),
    }
  }

  /** Keep the file as the source of a dataset; answers its id in file_objects. */
  async keep(conn: PoolConnection, id: string, workspaceId: string, userId: string) {
    const note = await this.note(id, workspaceId)
    const bytes = await readFile(this.storage.tempPath(id, 'data'))
    const key = this.storage.newObjectKey(workspaceId, note.ext)
    await this.storage.put(key, bytes)
    const result = await execute(
      conn,
      `INSERT INTO file_objects
         (workspace_id, file_kind, original_filename, storage_path, mime_type, file_bytes,
          checksum_sha256, uploaded_by)
       VALUES (?, 'DATA', ?, ?, ?, ?, ?, ?)`,
      [
        workspaceId,
        note.filename,
        key,
        MIME_FOR_EXTENSION[note.ext],
        bytes.length,
        createHash('sha256').update(bytes).digest('hex'),
        userId,
      ],
    )
    return insertedId(result)
  }

  async forget(id: string): Promise<void> {
    await rm(this.storage.tempPath(id, 'data'), { force: true })
    await rm(this.storage.tempPath(id, 'json'), { force: true })
  }
}

/** Text in an older Windows encoding: printable bytes only. */
function isOldText(bytes: Buffer): boolean {
  return bytes.every((byte) => byte >= 0x20 || byte === 9 || byte === 10 || byte === 13)
}
