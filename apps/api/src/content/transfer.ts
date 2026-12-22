import {
  buildContentFile,
  byteSize,
  CONTENT_FILE_LIMITS,
  CONTENT_KINDS,
  ContentFileError,
  contentFileTitles,
  importPreview,
  isJsonFileName,
  makeContentFile,
  matchDatasets,
  parseContentFileText,
  PICTURE_KINDS,
  UPLOAD_LIMITS,
  isOneOf,
  type ApiErrorDetail,
  type ContentFile,
  type ContentFileDataset,
  type ContentFilePicture,
  type ContentFilePictureSource,
  type ContentKind,
  type ImportDatasetHere,
  type ImportPreview,
  type ImportRequest,
  type ImportResult,
} from '@dashboard/shared'
import type { Context } from 'hono'
import type { PoolConnection } from 'mysql2/promise'
import { createHash } from 'node:crypto'
import { requireAuth } from '../auth/middleware.js'
import type { DatasetMeta } from '../data/service.js'
import { execute, insertedId, select, withTransaction, type Db } from '../db/tx.js'
import { redrawPicture } from '../files/picture.js'
import { cleanFilename } from '../files/receive.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import type { Services } from '../services.js'
import type { AppEnv, WorkspaceAccess } from '../types.js'
import { bundleFiles, bundleSources, liveBundle } from './bundle.js'
import { contentRow, KIND } from './repository.js'
import { saveDashboard, saveStory, saveWorksheet } from './save.js'

/**
 * Charts, dashboards and stories as files ("Unduh Berkas"), and back into a workspace
 * ("Impor dari Berkas"). The file format and the translation of ids live in
 * packages/shared/src/content-file.ts; this side reads and writes the database.
 */

const marks = (ids: readonly unknown[]) => ids.map(() => '?').join(', ')
const isPictureKind = isOneOf(PICTURE_KINDS)

const tableOf = (meta: DatasetMeta) => (meta.source.kind === 'TABLE' ? meta.source.table : null)

/** A chart, dashboard or story with everything it needs, as its latest saved state. */
export async function exportContent(
  { pool, data, storage }: Services,
  kind: ContentKind,
  id: string,
  workspaceId: string,
): Promise<ContentFile> {
  await contentRow(pool, kind, id, workspaceId)
  const bundle = await liveBundle(pool, data, kind, id)
  const datasets: Record<string, ContentFileDataset> = {}
  for (const datasetId of bundleSources(bundle)) {
    const meta = await data.meta(datasetId)
    if (!meta) continue
    datasets[datasetId] = {
      name: meta.name,
      name_en: meta.name_en,
      source_kind: meta.source_kind,
      table: tableOf(meta),
      formulas: Object.fromEntries(
        [...meta.fields.values()].flatMap((field) =>
          field.formula_text ? [[field.id, field.formula_text]] : [],
        ),
      ),
    }
  }
  const pictures: Record<string, ContentFilePictureSource> = {}
  const wanted = [...bundleFiles(bundle)]
  if (wanted.length > 0) {
    const rows = await select<{
      id: string
      file_kind: string
      original_filename: string
      storage_path: string
      alt_text: string | null
      alt_text_en: string | null
    }>(
      pool,
      `SELECT id, file_kind, original_filename, storage_path, alt_text, alt_text_en
         FROM file_objects
        WHERE workspace_id = ? AND deleted_at IS NULL AND file_kind <> 'DATA'
          AND id IN (${marks(wanted)})`,
      [workspaceId, ...wanted],
    )
    for (const row of rows) {
      // A picture that cannot be read stays behind, like one that does not fit.
      const bytes = await storage.read(row.storage_path).catch(() => null)
      pictures[String(row.id)] = {
        name: row.original_filename,
        kind: isPictureKind(row.file_kind) ? row.file_kind : 'IMAGE',
        alt: row.alt_text,
        alt_en: row.alt_text_en,
        data: bytes ? bytes.toString('base64') : '',
      }
    }
  }
  try {
    return buildContentFile({ bundle, datasets, pictures, exported_at: new Date().toISOString() })
  } catch (error) {
    if (!(error instanceof ContentFileError)) throw error
    throw new AppError(409, 'CONFLICT', `This cannot be written to a file: ${error.message}`, [
      { field: 'file', message: 'EXPORT_BROKEN' },
    ])
  }
}

/** The file that was sent, read and checked; nothing in it is ever run. */
function readFile(request: ImportRequest): ContentFile {
  const refuse = (status: 413 | 415 | 422, message: string, details: string[]) => {
    const code =
      status === 413
        ? 'PAYLOAD_TOO_LARGE'
        : status === 415
          ? 'UNSUPPORTED_MEDIA_TYPE'
          : 'VALIDATION_ERROR'
    return new AppError(
      status,
      code,
      message,
      details.map((detail) => ({ field: 'file', message: detail })),
    )
  }
  if (!isJsonFileName(request.file_name)) {
    throw refuse(415, 'Only JSON files are accepted.', ['IMPORT_NOT_JSON'])
  }
  if (byteSize(request.text) > CONTENT_FILE_LIMITS.bytes) {
    throw refuse(413, 'The file is larger than allowed.', ['IMPORT_TOO_LARGE'])
  }
  const read = parseContentFileText(request.text)
  if (read.ok) return read.file
  const [first] = read.problems
  throw refuse(
    422,
    `The file cannot be imported: ${first?.message ?? ''}`,
    read.problems.map((problem) =>
      problem.code === 'IMPORT_BROKEN' ? `IMPORT_BROKEN|${problem.where}` : problem.code,
    ),
  )
}

/** Datasets of the workspace, with the names of their columns and their links. */
async function datasetsHere({ pool, data }: Services, workspaceId: string) {
  const rows = await select<{ id: string }>(
    pool,
    'SELECT id FROM datasets WHERE workspace_id = ? AND deleted_at IS NULL ORDER BY id',
    [workspaceId],
  )
  const here: ImportDatasetHere[] = []
  for (const row of rows) {
    const meta = await data.meta(String(row.id))
    if (!meta || meta.deleted) continue
    here.push({
      id: meta.id,
      name: meta.name,
      source_kind: meta.source_kind,
      table: tableOf(meta),
      fields: Object.fromEntries([...meta.fields.values()].map((field) => [field.key, field.id])),
      links: meta.relations.map((relation) => relation.right_dataset_id),
    })
  }
  return here
}

/** Titles of the file that the workspace already has (outside the trash). */
async function sameTitles(db: Db, workspaceId: string, file: ContentFile) {
  const titles = contentFileTitles(file)
  const found: ImportPreview['same_title'] = []
  for (const kind of CONTENT_KINDS) {
    const wanted = [...new Set(titles.filter((t) => t.kind === kind).map((t) => t.title))]
    if (wanted.length === 0) continue
    const rows = await select<{ title: string }>(
      db,
      `SELECT DISTINCT title FROM ${KIND[kind].table}
        WHERE workspace_id = ? AND deleted_at IS NULL AND title IN (${marks(wanted)})
        ORDER BY title`,
      [workspaceId, ...wanted],
    )
    for (const row of rows) found.push({ kind, title: row.title })
  }
  return found
}

/** What an import would make, and whether it can go ahead. */
export async function previewImport(
  services: Services,
  workspace: WorkspaceAccess,
  request: ImportRequest,
): Promise<{ file: ContentFile; preview: ImportPreview; here: ImportDatasetHere[] }> {
  const file = readFile(request)
  const here = await datasetsHere(services, workspace.id)
  const datasets = matchDatasets(file, here, request.datasets)
  const preview = importPreview(file, datasets, await sameTitles(services.pool, workspace.id, file))
  return { file, preview, here }
}

/** A picture of the file drawn anew and stored, as if it had been uploaded. */
async function storePicture(
  { storage }: Services,
  conn: PoolConnection,
  workspaceId: string,
  userId: string,
  picture: ContentFilePicture & { data: string },
  stored: string[],
): Promise<string> {
  const input = Buffer.from(picture.data, 'base64')
  if (input.length === 0 || input.length > UPLOAD_LIMITS.imageBytes) {
    throw new ContentFileError('BROKEN', picture.name)
  }
  const image = await redrawPicture(input).catch(() => {
    throw new ContentFileError('BROKEN', picture.name)
  })
  const key = storage.newObjectKey(workspaceId, 'webp')
  await storage.put(key, image)
  stored.push(key)
  const name = cleanFilename(picture.name).replace(/\.[^.]+$/, '') || 'gambar'
  const result = await execute(
    conn,
    `INSERT INTO file_objects
       (workspace_id, file_kind, original_filename, storage_path, mime_type, file_bytes,
        checksum_sha256, alt_text, alt_text_en, uploaded_by)
     VALUES (?, ?, ?, ?, 'image/webp', ?, ?, ?, ?, ?)`,
    [
      workspaceId,
      picture.kind,
      `${name.slice(0, 190)}.webp`,
      key,
      image.length,
      createHash('sha256').update(image).digest('hex'),
      picture.alt ?? null,
      picture.alt_en ?? null,
      userId,
    ],
  )
  return insertedId(result)
}

/**
 * Make everything in the file as drafts of this workspace, in one go: when one part fails,
 * nothing stays. One entry in the activity log says who imported what.
 */
export async function importContent(
  services: Services,
  c: Context<AppEnv>,
  workspace: WorkspaceAccess,
  request: ImportRequest,
): Promise<ImportResult> {
  const { file, preview, here } = await previewImport(services, workspace, request)
  if (preview.refusals.length > 0) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'The file does not fit this workspace yet.',
      preview.refusals.map((message) => ({ field: 'datasets', message })),
    )
  }
  const auth = requireAuth(c)
  const byId = new Map(here.map((dataset) => [dataset.id, dataset]))
  const chosen = preview.datasets.flatMap((match) => {
    const dataset = match.chosen ? byId.get(match.chosen) : undefined
    return dataset ? [{ ref: match.ref, dataset }] : []
  })
  const found = {
    datasets: Object.fromEntries(chosen.map(({ ref, dataset }) => [ref, dataset.id])),
    fields: Object.fromEntries(chosen.map(({ dataset }) => [dataset.id, dataset.fields])),
  }
  /** A part that a save refuses is named, followed by the reason. */
  const named = async (title: string, save: () => Promise<string>) => {
    try {
      return await save()
    } catch (error) {
      if (!(error instanceof AppError) || error.status !== 422) throw error
      const details: ApiErrorDetail[] = [
        { field: 'file', message: `IMPORT_PART|${title}` },
        ...error.details,
      ]
      throw new AppError(422, error.code, error.message, details)
    }
  }
  const stored: string[] = []
  try {
    const id = await withTransaction(services.pool, async (conn) => {
      const ctx = { services, c, workspace, id: null, baseVersion: undefined, within: conn }
      const root = await makeContentFile(file, found, {
        picture: (picture) =>
          storePicture(services, conn, workspace.id, auth.userId, picture, stored),
        worksheet: (body) => named(body.title, () => saveWorksheet(ctx, body)),
        dashboard: (body) => named(body.title, () => saveDashboard(ctx, body)),
        story: (body) => named(body.title, () => saveStory(ctx, body)),
      })
      const counts = Object.entries(preview.counts).filter(([, count]) => count > 0)
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: KIND[file.kind].entity,
        entityId: root,
        action: 'IMPORT',
        newValues: {
          title: preview.title,
          file_name: cleanFilename(request.file_name),
          ...Object.fromEntries(counts),
        },
      })
      return root
    })
    return { kind: file.kind, id, title: preview.title, counts: preview.counts }
  } catch (error) {
    // The rows are gone with the transaction; the pictures on disk go as well.
    for (const key of stored) await services.storage.remove(key).catch(() => undefined)
    if (!(error instanceof ContentFileError)) throw error
    throw new AppError(422, 'VALIDATION_ERROR', `The file cannot be imported: ${error.message}`, [
      { field: 'file', message: `IMPORT_BROKEN|${error.detail}` },
    ])
  }
}
