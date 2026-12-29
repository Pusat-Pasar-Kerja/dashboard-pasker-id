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
  mapWorksheetIds,
  matchDatasets,
  parseContentFileText,
  partTitle,
  PICTURE_KINDS,
  sameWorksheet,
  targetIds,
  UPLOAD_LIMITS,
  isOneOf,
  type ApiErrorDetail,
  type ContentBundle,
  type ContentFile,
  type ContentFileDataset,
  type ContentFilePicture,
  type ContentFilePictureSource,
  type ContentKind,
  type ImportDatasetHere,
  type ImportPreview,
  type ImportRequest,
  type ImportResult,
  type UpdatePlan,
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
import { figureUses } from './in-use.js'
import { contentRow, KIND, type ContentRow } from './repository.js'
import { saveDashboard, saveStory, saveWorksheet } from './save.js'

/**
 * Charts, dashboards and stories as files ("Unduh Berkas"), and back into a workspace
 * ("Impor dari Berkas"). The file format and the translation of ids live in
 * packages/shared/src/content-file.ts; this side reads and writes the database.
 */

const marks = (ids: readonly unknown[]) => ids.map(() => '?').join(', ')
const isPictureKind = isOneOf(PICTURE_KINDS)

const tableOf = (meta: DatasetMeta) => (meta.source.kind === 'TABLE' ? meta.source.table : null)

/**
 * A chart, dashboard or story with everything it needs, as its latest saved state. Without
 * pictures, each picture is named but its content stays behind: a file small enough for an
 * assistant to read and write back whole.
 */
export async function exportContent(
  { pool, data, storage }: Services,
  kind: ContentKind,
  id: string,
  workspaceId: string,
  withPictures = true,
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
      const bytes = withPictures ? await storage.read(row.storage_path).catch(() => null) : null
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

/** A file whose datasets have no counterpart here yet goes no further. */
function refuseUnfit(preview: ImportPreview) {
  if (preview.refusals.length === 0) return
  throw new AppError(
    422,
    'VALIDATION_ERROR',
    'The file does not fit this workspace yet.',
    preview.refusals.map((message) => ({ field: 'datasets', message })),
  )
}

/** The dataset here for each dataset of the file, and the ids of their columns. */
function foundTargets(preview: ImportPreview, here: readonly ImportDatasetHere[]) {
  const byId = new Map(here.map((dataset) => [dataset.id, dataset]))
  const chosen = preview.datasets.flatMap((match) => {
    const dataset = match.chosen ? byId.get(match.chosen) : undefined
    return dataset ? [{ ref: match.ref, dataset }] : []
  })
  return {
    datasets: Object.fromEntries(chosen.map(({ ref, dataset }) => [ref, dataset.id])),
    fields: Object.fromEntries(chosen.map(({ dataset }) => [dataset.id, dataset.fields])),
  }
}

/** A part that a save refuses is named, followed by the reason. */
async function named(title: string, save: () => Promise<string>): Promise<string> {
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
  refuseUnfit(preview)
  const auth = requireAuth(c)
  const found = foundTargets(preview, here)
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

// ------------------------------------------------------------------ "Perbarui dari Berkas"

/** "Logo Kemnaker.png" and "logo-kemnaker.webp" are the same picture to a reader. */
const pictureName = (name: string) =>
  cleanFilename(name)
    .replace(/\.[A-Za-z0-9]{2,5}$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')

/**
 * Pictures the file names without their content, matched by kind and name to the pictures this
 * dashboard shows now: those are kept as they are.
 */
async function keptPictures(
  db: Db,
  workspaceId: string,
  bundle: ContentBundle,
  file: ContentFile,
): Promise<Record<string, string>> {
  const shown = [...bundleFiles(bundle)]
  const wanted = Object.entries(file.pictures).filter(([, picture]) => picture.data === null)
  if (shown.length === 0 || wanted.length === 0) return {}
  const rows = await select<{ id: string; file_kind: string; original_filename: string }>(
    db,
    `SELECT id, file_kind, original_filename FROM file_objects
      WHERE workspace_id = ? AND deleted_at IS NULL AND id IN (${marks(shown)})`,
    [workspaceId, ...shown],
  )
  return Object.fromEntries(
    wanted.flatMap(([ref, picture]) => {
      const twin = rows.find(
        (row) =>
          row.file_kind === picture.kind &&
          pictureName(row.original_filename) === pictureName(picture.name),
      )
      return twin ? [[ref, String(twin.id)]] : []
    }),
  )
}

interface ChartWay {
  how: 'SAME' | 'CHANGED' | 'NEW'
  /** The chart here that is kept or saved anew; null = a new chart is made. */
  id: string | null
  version: number | undefined
}

/**
 * Charts that something besides this dashboard shows or offers: another dashboard, a text of
 * another dashboard, a story, or a version of their own that people can see or that waits for
 * approval. Those are never changed by a file meant for this dashboard.
 */
async function shownElsewhere(db: Db, dashboardId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set()
  const rows = await select<{ id: string }>(
    db,
    `SELECT w.id FROM worksheets w
      WHERE w.id IN (${marks(ids)})
        AND (w.published_version IS NOT NULL
          OR EXISTS (SELECT 1 FROM publish_requests q
                      WHERE q.worksheet_id = w.id AND q.status_code = 'PENDING')
          OR EXISTS (SELECT 1 FROM dashboard_items i
                       JOIN dashboard_pages p ON p.id = i.page_id
                       JOIN dashboards d ON d.id = p.dashboard_id AND d.deleted_at IS NULL
                      WHERE p.dashboard_id <> ? AND (i.worksheet_id = w.id OR ${figureUses('i', 'w.id')}))
          OR EXISTS (SELECT 1 FROM story_slides x
                       JOIN stories s ON s.id = x.story_id AND s.deleted_at IS NULL
                      WHERE x.worksheet_id = w.id))`,
    [...ids, dashboardId],
  )
  return new Set(rows.map((row) => String(row.id)))
}

/**
 * What becomes of each chart of the file. A chart with the same title as one on the dashboard
 * keeps that one when it says the same, replaces it when only this dashboard shows it, and is
 * made anew otherwise. Charts the file leaves out stay in the list of charts.
 */
async function planUpdate(
  { pool, data }: Services,
  target: ContentRow,
  file: ContentFile,
  preview: ImportPreview,
  here: readonly ImportDatasetHere[],
): Promise<{ plan: UpdatePlan; ways: Map<string, ChartWay>; pictures: Record<string, string> }> {
  const bundle = await liveBundle(pool, data, 'DASHBOARD', target.id)
  const pictures = await keptPictures(pool, target.workspace_id, bundle, file)
  const shown = bundle.kind === 'DASHBOARD' ? Object.values(bundle.worksheets) : []
  const ids = shown.map((worksheet) => worksheet.id)
  const elsewhere = await shownElsewhere(pool, target.id, ids)
  const versions = new Map(
    (ids.length === 0
      ? []
      : await select<{ id: string; current_version: number }>(
          pool,
          `SELECT id, current_version FROM worksheets WHERE id IN (${marks(ids)})`,
          ids,
        )
    ).map((row) => [String(row.id), Number(row.current_version)]),
  )
  const also_new = [
    ...Object.entries(file.dashboards)
      .filter(([ref]) => ref !== file.root)
      .map(([ref, part]) => ({ kind: 'DASHBOARD' as const, title: partTitle(part, ref) })),
    ...Object.entries(file.stories).map(([ref, part]) => ({
      kind: 'STORY' as const,
      title: partTitle(part, ref),
    })),
  ]
  const ways = new Map<string, ChartWay>()
  // Charts of the dashboard a chart of the file stands for: kept, changed, or copied because
  // they are shown elsewhere too. The others are no longer shown here.
  const taken = new Set<string>()
  if (preview.refusals.length > 0) {
    // Without a dataset for every one of the file, its charts cannot be read in ids yet.
    const plan = { target: aimOf(target), charts: null, unused: [], also_new }
    return { plan, ways, pictures }
  }
  const idsHere = targetIds({
    ...foundTargets(preview, here),
    worksheets: {},
    dashboards: {},
    pictures: {},
  })
  for (const [ref, part] of Object.entries(file.worksheets)) {
    let body: unknown = null
    try {
      body = mapWorksheetIds(part, idsHere)
    } catch {
      // A column the dataset here lacks: the import refuses it with its own message.
    }
    const title = partTitle(part, ref).trim()
    const twin = shown.find(
      (worksheet) => !taken.has(worksheet.id) && worksheet.title.trim() === title,
    )
    if (!twin || body === null) {
      ways.set(ref, { how: 'NEW', id: null, version: undefined })
      continue
    }
    taken.add(twin.id)
    if (sameWorksheet(body, twin)) {
      ways.set(ref, { how: 'SAME', id: twin.id, version: undefined })
    } else if (!elsewhere.has(twin.id)) {
      ways.set(ref, { how: 'CHANGED', id: twin.id, version: versions.get(twin.id) })
    } else {
      ways.set(ref, { how: 'NEW', id: null, version: undefined })
    }
  }
  const count = (how: ChartWay['how']) => [...ways.values()].filter((way) => way.how === how).length
  const plan: UpdatePlan = {
    target: aimOf(target),
    charts: { same: count('SAME'), changed: count('CHANGED'), created: count('NEW') },
    unused: shown
      .filter((worksheet) => !taken.has(worksheet.id))
      .map((worksheet) => worksheet.title),
    also_new,
  }
  return { plan, ways, pictures }
}

const aimOf = (target: ContentRow): UpdatePlan['target'] => ({
  id: target.id,
  title: target.title,
  version: target.current_version,
})

/** "Perbarui dari Berkas", first look: the import preview plus what the dashboard becomes. */
export async function previewUpdate(
  services: Services,
  workspace: WorkspaceAccess,
  dashboardId: string,
  request: ImportRequest,
) {
  const file = readFile(request)
  if (file.kind !== 'DASHBOARD') {
    throw new AppError(422, 'VALIDATION_ERROR', 'Only a dashboard file can update a dashboard.', [
      { field: 'file', message: 'IMPORT_UPDATE_KIND' },
    ])
  }
  const target = await contentRow(services.pool, 'DASHBOARD', dashboardId, workspace.id)
  const here = await datasetsHere(services, workspace.id)
  const datasets = matchDatasets(file, here, request.datasets)
  const base = importPreview(file, datasets, [])
  const { plan, ways, pictures } = await planUpdate(services, target, file, base, here)
  // Pictures kept from the dashboard are not left out.
  const left_out = Object.entries(file.pictures)
    .filter(([ref, picture]) => picture.data === null && !(ref in pictures))
    .map(([, picture]) => picture.name)
  const preview: ImportPreview = { ...base, left_out, update: plan }
  return { file, preview, here, target, ways, pictures }
}

/**
 * The file's dashboard becomes the newest draft of this one, in one go: when one part fails,
 * nothing stays. What people see changes only once a new version is approved.
 */
export async function updateFromFile(
  services: Services,
  c: Context<AppEnv>,
  workspace: WorkspaceAccess,
  dashboardId: string,
  request: ImportRequest,
): Promise<ImportResult> {
  const { file, preview, here, target, ways, pictures } = await previewUpdate(
    services,
    workspace,
    dashboardId,
    request,
  )
  refuseUnfit(preview)
  const auth = requireAuth(c)
  const found = { ...foundTargets(preview, here), pictures }
  const stored: string[] = []
  try {
    await withTransaction(services.pool, async (conn) => {
      const ctx = { services, c, workspace, id: null, baseVersion: undefined, within: conn }
      await makeContentFile(file, found, {
        picture: (picture) =>
          storePicture(services, conn, workspace.id, auth.userId, picture, stored),
        worksheet: (body, ref) => {
          const way = ways.get(ref)
          if (way?.how === 'SAME' && way.id) return Promise.resolve(way.id)
          const id = way?.how === 'CHANGED' ? way.id : null
          return named(body.title, () =>
            saveWorksheet({ ...ctx, id, baseVersion: id ? way?.version : undefined }, body),
          )
        },
        dashboard: (body, ref) =>
          named(body.title, () =>
            ref === file.root
              ? saveDashboard(
                  {
                    ...ctx,
                    id: target.id,
                    baseVersion: request.base_version ?? target.current_version,
                  },
                  body,
                )
              : saveDashboard(ctx, body),
          ),
        story: (body) => named(body.title, () => saveStory(ctx, body)),
      })
      const { charts, unused } = preview.update ?? { charts: null, unused: [] }
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: KIND.DASHBOARD.entity,
        entityId: target.id,
        action: 'UPDATE_FROM_FILE',
        oldValues: { title: target.title, version: target.current_version },
        newValues: {
          title: preview.title,
          file_name: cleanFilename(request.file_name),
          ...(charts ?? {}),
          ...(unused.length > 0 && { unused: unused.length }),
        },
      })
    })
    return { kind: 'DASHBOARD', id: target.id, title: preview.title, counts: preview.counts }
  } catch (error) {
    for (const key of stored) await services.storage.remove(key).catch(() => undefined)
    if (!(error instanceof ContentFileError)) throw error
    throw new AppError(422, 'VALIDATION_ERROR', `The file cannot be imported: ${error.message}`, [
      { field: 'file', message: `IMPORT_BROKEN|${error.detail}` },
    ])
  }
}
