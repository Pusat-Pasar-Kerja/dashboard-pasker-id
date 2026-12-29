import { z } from 'zod'
import type { IdString } from './api.js'
import {
  keySchema,
  type BundleField,
  type BundleWorksheet,
  type ContentBundle,
  type DashboardBundle,
} from './content.js'
import {
  CONTENT_KINDS,
  FIELD_ROLES,
  FIELD_TYPES,
  SOURCE_KINDS,
  type ContentKind,
  type SourceKind,
} from './enums.js'
import { idString } from './query.js'
import { dashboardSaveSchema, storySaveSchema, worksheetSaveSchema } from './schemas.js'

/**
 * A chart, dashboard or story as a file, to be put into another workspace ("Unduh Berkas",
 * "Impor dari Berkas"). Nothing in it is a number from a database:
 * - datasets, charts, dashboards, stories and pictures are named by a key of the file, so every
 *   `*_id` setting and every `dataset` (of a filter target, of a table of rows) holds such a key;
 * - a column is its field_key: "provinsi" for the dataset the setting stands next to (the
 *   chart's, the filter target's, the table's), "wilayah.nama" for a column of the dataset
 *   "wilayah" that is reached through a link. Clicks saved with a slide always name their dataset.
 * Connections, passwords and data rows never go into a file.
 */
export const CONTENT_FILE_FORMAT = 'dashboard-pasker-id'
export const CONTENT_FILE_VERSION = 1

export const CONTENT_FILE_LIMITS = {
  /** The whole file, pictures included. */
  bytes: 5 * 1024 * 1024,
  datasets: 50,
  worksheets: 500,
  dashboards: 60,
  stories: 20,
  pictures: 40,
} as const

export const PICTURE_KINDS = ['BANNER', 'LOGO', 'IMAGE'] as const
export type PictureKind = (typeof PICTURE_KINDS)[number]

const FIELD_REF = /^(?:([a-z0-9-]{1,40})\.)?([a-z][a-z0-9_]{0,63})$/

/** "wilayah.nama": the dataset "wilayah", column "nama"; a bare key leaves the dataset open. */
export function parseFieldRef(ref: string): { dataset: string | null; key: string } | null {
  const found = FIELD_REF.exec(ref)
  return found ? { dataset: found[1] ?? null, key: found[2] as string } : null
}

/** Entries of a file are plain objects: a key like "constructor" must not reach a prototype. */
export function fileEntry<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined
}

// ---------------------------------------------------------------------------- the file

const label = (max: number) => z.string().trim().min(1).max(max)
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional()

const fileFieldSchema = z
  .object({
    label: label(150),
    label_en: optionalText(150),
    type: z.enum(FIELD_TYPES),
    role: z.enum(FIELD_ROLES),
    /** Calculated field: its formula, for whoever has to make the column here first. */
    formula: optionalText(2000),
  })
  .strict()

const fileDatasetSchema = z
  .object({
    name: label(200),
    name_en: optionalText(200),
    source_kind: z.enum(SOURCE_KINDS),
    /** TABLE: the table it reads; helps to find the same data elsewhere. */
    table: z
      .string()
      .regex(/^[A-Za-z0-9_$]{1,64}$/)
      .nullable()
      .optional(),
    /** The columns the file uses, by field_key. Only shown; the parts decide what is used. */
    fields: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,63}$/), fileFieldSchema).default({}),
  })
  .strict()

const filePictureSchema = z
  .object({
    name: label(200),
    kind: z.enum(PICTURE_KINDS),
    alt: optionalText(300),
    alt_en: optionalText(300),
    /** The picture in base64; null = it did not fit in the file and stays behind. */
    data: z
      .string()
      .max(CONTENT_FILE_LIMITS.bytes)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/)
      .nullable(),
  })
  .strict()

/**
 * A chart, dashboard or story in the shape it is saved in; checked after translation. Its
 * settings are named like those of a save, so "__proto__" and the like never get through.
 */
const filePartSchema = z.record(z.string().regex(/^[a-z][a-z0-9_]{0,63}$/), z.unknown())

const entries = <T extends z.ZodType>(schema: T, max: number) =>
  z
    .record(keySchema, schema)
    .default({})
    .refine((value) => Object.keys(value).length <= max, `At most ${max}`)

export const contentFileSchema = z
  .object({
    format: z.literal(CONTENT_FILE_FORMAT),
    version: z.literal(CONTENT_FILE_VERSION),
    /** What the file is about; `root` is its key in that list. */
    kind: z.enum(CONTENT_KINDS),
    root: keySchema,
    exported_at: z.string().max(40).nullable().optional(),
    datasets: entries(fileDatasetSchema, CONTENT_FILE_LIMITS.datasets),
    worksheets: entries(filePartSchema, CONTENT_FILE_LIMITS.worksheets),
    dashboards: entries(filePartSchema, CONTENT_FILE_LIMITS.dashboards),
    stories: entries(filePartSchema, CONTENT_FILE_LIMITS.stories),
    pictures: entries(filePictureSchema, CONTENT_FILE_LIMITS.pictures),
  })
  .strict()
  .superRefine((file, ctx) => {
    if (!fileEntry(partsOf(file, file.kind), file.root)) {
      ctx.addIssue({ code: 'custom', path: ['root'], message: 'Not in the file' })
    }
  })
export type ContentFile = z.output<typeof contentFileSchema>
export type ContentFilePicture = ContentFile['pictures'][string]
type Part = Record<string, unknown>

function partsOf(file: Pick<ContentFile, 'worksheets' | 'dashboards' | 'stories'>, kind: string) {
  if (kind === 'WORKSHEET') return file.worksheets
  return kind === 'DASHBOARD' ? file.dashboards : file.stories
}

/** The title a part shows, for messages; its key when it has none. */
export function partTitle(part: unknown, ref: string): string {
  const title = isObject(part) ? part.title : null
  return typeof title === 'string' && title.trim() ? title.trim().slice(0, 200) : ref
}

// ---------------------------------------------------------------------------- ids

/**
 * What one setting names. On the way out the values are ids of this site and the answers keys
 * of the file; on the way in the other way round.
 */
export interface ContentIds {
  dataset: (value: string) => string
  /** A column; `dataset` is the dataset the setting stands next to, null where none does. */
  field: (value: string, dataset: string | null) => string
  worksheet: (value: string) => string
  dashboard: (value: string) => string
  picture: (value: string) => string
}

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Change the settings that are there; everything else, unknown settings too, stays as it is. */
function edit(value: unknown, changes: Record<string, (inner: unknown) => unknown>): unknown {
  if (!isObject(value)) return value
  const out: Json = { ...value }
  for (const [key, change] of Object.entries(changes)) {
    if (Object.hasOwn(out, key)) out[key] = change(out[key])
  }
  return out
}
const each = (value: unknown, change: (inner: unknown) => unknown) =>
  Array.isArray(value) ? value.map(change) : value
/** Only text is an id or a key: null ("number of rows") and anything broken stay as they are. */
const named = (value: unknown, change: (value: string) => string) =>
  typeof value === 'string' ? change(value) : value
const contextOf = (value: unknown) => (typeof value === 'string' ? value : null)
const column = (value: unknown, dataset: string | null, ids: ContentIds) =>
  named(value, (field) => ids.field(field, dataset))

/*
 * Every setting that names a dataset, a column, a chart, a dashboard or a picture is translated
 * below, and nowhere else. A new kind of setting needs one line here.
 */

export function mapQueryIds<T>(query: T, dataset: string | null, ids: ContentIds): T {
  const withField = (part: unknown) => edit(part, { field: (field) => column(field, dataset, ids) })
  return edit(query, {
    dims: (dims) => each(dims, withField),
    series: withField,
    measures: (measures) => each(measures, withField),
    filters: (filters) => each(filters, withField),
  }) as T
}

/** Chart styles name no columns yet: colours follow members. A style setting that does goes here. */
export function mapStyleIds<T>(style: T, _dataset: string | null, _ids: ContentIds): T {
  return style
}

export function mapWorksheetIds<T>(worksheet: T, ids: ContentIds): T {
  const dataset = contextOf(isObject(worksheet) ? worksheet.dataset_id : null)
  return edit(worksheet, {
    dataset_id: (value) => named(value, ids.dataset),
    query: (query) => mapQueryIds(query, dataset, ids),
    style: (style) => mapStyleIds(style, dataset, ids),
  }) as T
}

/** Settings of one thing on the canvas; every kind reads only its own, so all are walked. */
export function mapItemConfigIds<T>(config: T, ids: ContentIds): T {
  const target = (value: unknown) => {
    const dataset = contextOf(isObject(value) ? value.dataset : null)
    return edit(value, {
      dataset: (inner) => named(inner, ids.dataset),
      field: (inner) => column(inner, dataset, ids),
    })
  }
  // ROWS: the columns belong to the dataset of the same item.
  const rows = contextOf(isObject(config) ? config.dataset : null)
  return edit(config, {
    // FILTER: the columns it filters.
    targets: (targets) => each(targets, target),
    // ROWS (table of detail rows): the dataset and the columns it shows.
    dataset: (dataset) => named(dataset, ids.dataset),
    columns: (columns) => each(columns, (inner) => column(inner, rows, ids)),
    // TEXT: the charts its figures come from.
    figures: (figures) =>
      each(figures, (figure) =>
        edit(figure, { worksheet_id: (value) => named(value, ids.worksheet) }),
      ),
  }) as T
}

/** BUTTON `page` and `exclude` name pages and items of the same dashboard: keys travel as they are. */
export function mapItemIds<T>(item: T, ids: ContentIds): T {
  return edit(item, {
    worksheet_id: (value) => named(value, ids.worksheet),
    file_id: (value) => named(value, ids.picture),
    config: (config) => mapItemConfigIds(config, ids),
  }) as T
}

export function mapDashboardIds<T>(dashboard: T, ids: ContentIds): T {
  return edit(dashboard, {
    banner_file_id: (value) => named(value, ids.picture),
    pages: (pages) =>
      each(pages, (page) =>
        edit(page, { items: (items) => each(items, (i) => mapItemIds(i, ids)) }),
      ),
  }) as T
}

/** Filters, clicks and the page of a dashboard; filters are keyed by item and hold members. */
export function mapStateIds<T>(state: T, ids: ContentIds): T {
  return edit(state, {
    clicks: (clicks) =>
      isObject(clicks)
        ? Object.fromEntries(
            Object.entries(clicks).map(([key, click]) => [
              key,
              edit(click, { field: (field) => column(field, null, ids) }),
            ]),
          )
        : clicks,
  }) as T
}

export function mapStoryIds<T>(story: T, ids: ContentIds): T {
  return edit(story, {
    slides: (slides) =>
      each(slides, (slide) =>
        edit(slide, {
          worksheet_id: (value) => named(value, ids.worksheet),
          dashboard_id: (value) => named(value, ids.dashboard),
          state: (state) => mapStateIds(state, ids),
        }),
      ),
  }) as T
}

/**
 * A dashboard of a file without the pictures that stayed behind: no banner, no picture box.
 * `kept` names pictures the workspace already holds for such a key; those stay.
 */
export function withoutLeftOutPictures<T>(
  dashboard: T,
  file: Pick<ContentFile, 'pictures'>,
  kept: Readonly<Record<string, unknown>> = {},
): T {
  const gone = (ref: unknown) =>
    typeof ref === 'string' &&
    fileEntry(file.pictures, ref)?.data === null &&
    fileEntry(kept, ref) === undefined
  const keep = (item: unknown) => !(isObject(item) && item.type === 'IMAGE' && gone(item.file_id))
  return edit(dashboard, {
    banner_file_id: (ref) => (gone(ref) ? null : ref),
    pages: (pages) =>
      each(pages, (page) =>
        edit(page, {
          items: (items) =>
            Array.isArray(items)
              ? items
                  .filter(keep)
                  .map((item) => edit(item, { file_id: (ref) => (gone(ref) ? null : ref) }))
              : items,
        }),
      ),
  }) as T
}

/** Names of the pictures that did not fit in the file. */
export const leftOutPictures = (file: Pick<ContentFile, 'pictures'>): string[] =>
  Object.values(file.pictures)
    .filter((picture) => picture.data === null)
    .map((picture) => picture.name)

// ---------------------------------------------------------------------------- reading

export type ContentFileCode =
  'IMPORT_NOT_JSON' | 'IMPORT_FORMAT' | 'IMPORT_VERSION' | 'IMPORT_BROKEN'

export interface ContentFileProblem {
  code: ContentFileCode
  /** Where: the title of a chart, dashboard or story, the name of a dataset, or a setting. */
  where: string
  /** What the check found, for whoever repairs the file by hand. */
  message: string
}

export type ContentFileReading =
  { ok: true; file: ContentFile } | { ok: false; problems: ContentFileProblem[] }

const MAX_PROBLEMS = 20
const PLACEHOLDER = '1'

/** Where an issue of the schema is, in words people recognise. */
function whereIn(value: Json, path: readonly PropertyKey[]): string {
  const [list, ref] = path.map(String)
  const lists = ['worksheets', 'dashboards', 'stories', 'datasets', 'pictures']
  if (list && ref && lists.includes(list)) {
    const entry = isObject(value[list]) ? fileEntry(value[list] as Json, ref) : undefined
    const name = isObject(entry) ? (entry.title ?? entry.name) : null
    return typeof name === 'string' && name.trim() ? name.trim().slice(0, 200) : ref
  }
  return path.map(String).join('.') || 'format'
}

/**
 * A file as it arrived (parsed JSON, never run): ours, of a version this site knows, and
 * complete, with every part in the shape a normal save accepts.
 */
export function readContentFile(value: unknown): ContentFileReading {
  const refuse = (code: ContentFileCode, where: string, message: string): ContentFileReading => ({
    ok: false,
    problems: [{ code, where, message }],
  })
  if (!isObject(value) || value.format !== CONTENT_FILE_FORMAT) {
    return refuse('IMPORT_FORMAT', 'format', 'Not a file of this site')
  }
  if (typeof value.version === 'number' && value.version > CONTENT_FILE_VERSION) {
    return refuse('IMPORT_VERSION', 'version', `Version ${value.version}`)
  }
  const parsed = contentFileSchema.safeParse(value)
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.slice(0, MAX_PROBLEMS).map((issue) => ({
        code: 'IMPORT_BROKEN',
        where: whereIn(value, issue.path),
        message: `${issue.path.map(String).join('.')}: ${issue.message}`,
      })),
    }
  }
  const problems = contentFileProblems(parsed.data)
  return problems.length > 0 ? { ok: false, problems } : { ok: true, file: parsed.data }
}

/** Keys that point nowhere, and parts a normal save would refuse. */
export function contentFileProblems(file: ContentFile): ContentFileProblem[] {
  const problems: ContentFileProblem[] = []
  const check = (
    where: string,
    part: unknown,
    translate: (part: unknown, ids: ContentIds) => unknown,
    schema: z.ZodType,
  ) => {
    const found = new Set<string>()
    const miss = (message: string) => {
      found.add(message)
      return PLACEHOLDER
    }
    const known = (list: Readonly<Record<string, unknown>>, what: string) => (ref: string) =>
      fileEntry(list, ref) ? PLACEHOLDER : miss(`Unknown ${what} "${ref}"`)
    const ids: ContentIds = {
      dataset: known(file.datasets, 'dataset'),
      field: (ref, dataset) => {
        const parsed = parseFieldRef(ref)
        const owner = parsed?.dataset ?? dataset
        if (!parsed) return miss(`Not a column "${ref}"`)
        if (!owner) return miss(`Column "${ref}" needs its dataset ("data.${parsed.key}")`)
        return known(file.datasets, 'dataset')(owner)
      },
      worksheet: known(file.worksheets, 'chart'),
      dashboard: known(file.dashboards, 'dashboard'),
      picture: known(file.pictures, 'picture'),
    }
    const result = schema.safeParse(translate(part, ids))
    const messages = [
      ...found,
      ...(result.success
        ? []
        : result.error.issues.map((i) => `${i.path.map(String).join('.')}: ${i.message}`)),
    ]
    for (const message of messages) problems.push({ code: 'IMPORT_BROKEN', where, message })
  }
  for (const [ref, part] of Object.entries(file.worksheets)) {
    check(partTitle(part, ref), part, mapWorksheetIds, worksheetSaveSchema)
  }
  for (const [ref, part] of Object.entries(file.dashboards)) {
    const translate = (value: unknown, ids: ContentIds) =>
      mapDashboardIds(withoutLeftOutPictures(value, file), ids)
    check(partTitle(part, ref), part, translate, dashboardSaveSchema)
  }
  for (const [ref, part] of Object.entries(file.stories)) {
    check(partTitle(part, ref), part, mapStoryIds, storySaveSchema)
  }
  return problems.slice(0, MAX_PROBLEMS)
}

export interface ContentFileUses {
  /** Datasets of the file that something uses, in the order they are met. */
  datasets: string[]
  /** Columns used per dataset of the file, by field_key, in the order they are met. */
  fields: Record<string, string[]>
  /** [a, b]: a chart or filter on dataset a uses a column of dataset b, through a link. */
  links: [string, string][]
  /** Pictures a dashboard shows, without those left out of the file. */
  pictures: string[]
}

/** What a file needs from the workspace it goes into. */
export function contentFileUses(file: ContentFile): ContentFileUses {
  const datasets = new Map<string, Set<string>>()
  const links = new Map<string, [string, string]>()
  const pictures = new Set<string>()
  const use = (ref: string) => {
    if (!datasets.has(ref)) datasets.set(ref, new Set())
    return ref
  }
  const ids: ContentIds = {
    dataset: use,
    field: (ref, dataset) => {
      const parsed = parseFieldRef(ref)
      const owner = parsed?.dataset ?? dataset
      if (!parsed || !owner) return ref
      datasets.get(use(owner))?.add(parsed.key)
      if (dataset && owner !== dataset) links.set(`${dataset}>${owner}`, [use(dataset), owner])
      return ref
    },
    worksheet: (ref) => ref,
    dashboard: (ref) => ref,
    picture: (ref) => {
      pictures.add(ref)
      return ref
    },
  }
  for (const part of Object.values(file.worksheets)) mapWorksheetIds(part, ids)
  for (const part of Object.values(file.dashboards)) {
    mapDashboardIds(withoutLeftOutPictures(part, file), ids)
  }
  for (const part of Object.values(file.stories)) mapStoryIds(part, ids)
  // In the order of the file, which lists the datasets of the first page first.
  const order = Object.keys(file.datasets)
  const place = (ref: string) => (order.includes(ref) ? order.indexOf(ref) : order.length)
  return {
    datasets: [...datasets.keys()].sort((a, b) => place(a) - place(b)),
    fields: Object.fromEntries([...datasets].map(([ref, keys]) => [ref, [...keys]])),
    links: [...links.values()],
    pictures: [...pictures],
  }
}

/**
 * The pictures the import stores: in the file and shown on one of its dashboards. A file
 * written by hand may hold more; those stay out of the workspace.
 */
function picturesToStore(file: ContentFile): [string, ContentFilePicture & { data: string }][] {
  const shown = new Set(contentFileUses(file).pictures)
  return Object.entries(file.pictures).flatMap(([ref, picture]) => {
    const { data } = picture
    return data !== null && shown.has(ref) ? [[ref, { ...picture, data }]] : []
  })
}

// ---------------------------------------------------------------------------- writing

/** What the server knows about a dataset beyond the bundle. */
export interface ContentFileDataset {
  name: string
  name_en: string | null
  source_kind: SourceKind
  table: string | null
  /** Formulas of calculated fields, by field id. */
  formulas: Record<IdString, string>
}

export interface ContentFilePictureSource {
  name: string
  kind: PictureKind
  alt: string | null
  alt_en: string | null
  /** The stored picture in base64. */
  data: string
}

export interface ContentFileSource {
  bundle: ContentBundle
  /** Every dataset the bundle reads, also those it only looks columns up in. */
  datasets: Record<IdString, ContentFileDataset>
  /** Pictures the bundle shows, by file id; those that do not fit stay behind. */
  pictures: Record<IdString, ContentFilePictureSource>
  exported_at: string
}

export class ContentFileError extends Error {
  constructor(
    /**
     * MISSING_PART / MISSING_DATASET: what is written names something that is not there.
     * NO_DATASET / MISSING_FIELDS / UNKNOWN: a key of the file has nothing in the workspace.
     * BROKEN: a part that a normal save would refuse.
     */
    readonly code:
      'MISSING_PART' | 'MISSING_DATASET' | 'NO_DATASET' | 'MISSING_FIELDS' | 'UNKNOWN' | 'BROKEN',
    readonly detail: string,
  ) {
    super(`${code}|${detail}`)
    this.name = 'ContentFileError'
  }
}

/** Short readable keys: "10 Provinsi Teratas" -> "10-provinsi-teratas". */
function slugOf(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 32)
    .replace(/-+$/, '')
}

/** One key per id, unique within its list. */
class Keys {
  readonly byId = new Map<string, string>()
  private readonly taken = new Set<string>()
  constructor(private readonly fallback: string) {}

  of(id: string, title: string): string {
    const known = this.byId.get(id)
    if (known) return known
    const base = slugOf(title) || this.fallback
    let key = base
    for (let n = 2; this.taken.has(key); n += 1) key = `${base}-${n}`
    this.taken.add(key)
    this.byId.set(id, key)
    return key
  }
}

/** The file as text: indented, so people can read it and compare two of them. */
export const contentFileText = (file: ContentFile): string => `${JSON.stringify(file, null, 2)}\n`

export const byteSize = (text: string): number => new TextEncoder().encode(text).length

/** Pictures fill what the file still has room for; this much stays free for the rest. */
const PICTURE_MARGIN = 16 * 1024

/**
 * One chart, dashboard or story with everything it needs: a dashboard brings its charts, a
 * story its dashboards and charts. The version written is the one in `bundle`.
 */
export function buildContentFile(source: ContentFileSource): ContentFile {
  const { bundle } = source
  const sheets = new Map<string, BundleWorksheet>()
  const boards = new Map<string, DashboardBundle>()
  const fields = new Map<string, BundleField>()
  const gather = (datasets: DashboardBundle['datasets']) => {
    for (const dataset of Object.values(datasets)) {
      for (const field of Object.values(dataset.fields)) fields.set(field.id, field)
    }
  }
  const ROOT = 'root'
  if (bundle.kind === 'WORKSHEET') {
    sheets.set(bundle.worksheet.id, bundle.worksheet)
    gather(bundle.datasets)
  } else {
    const all = bundle.kind === 'DASHBOARD' ? { [ROOT]: bundle } : bundle.dashboards
    for (const [id, board] of Object.entries(all)) {
      boards.set(id, board)
      for (const sheet of Object.values(board.worksheets)) sheets.set(sheet.id, sheet)
      gather(board.datasets)
    }
    if (bundle.kind === 'STORY') {
      for (const part of Object.values(bundle.worksheets)) {
        sheets.set(part.worksheet.id, part.worksheet)
        gather(part.datasets)
      }
    }
  }

  const keys = {
    dataset: new Keys('data'),
    worksheet: new Keys('grafik'),
    dashboard: new Keys('dashboard'),
    story: new Keys('cerita'),
    picture: new Keys('gambar'),
  }
  /** Columns per dataset id, in the order they are met. */
  const used = new Map<string, Map<string, BundleField>>()
  const datasetKey = (id: string) => keys.dataset.of(id, source.datasets[id]?.name ?? '')
  const ids: ContentIds = {
    dataset: datasetKey,
    field: (id, dataset) => {
      const field = fields.get(id)
      if (!field) throw new ContentFileError('MISSING_PART', id)
      const owner = datasetKey(field.dataset_id)
      const list = used.get(field.dataset_id) ?? new Map<string, BundleField>()
      list.set(field.key, field)
      used.set(field.dataset_id, list)
      return field.dataset_id === dataset ? field.key : `${owner}.${field.key}`
    },
    worksheet: (id) => keys.worksheet.of(id, sheets.get(id)?.title ?? ''),
    dashboard: (id) => keys.dashboard.of(id, boards.get(id)?.title ?? ''),
    picture: (id) =>
      keys.picture.of(id, (source.pictures[id]?.name ?? '').replace(/\.[A-Za-z0-9]{2,5}$/, '')),
  }

  const file: ContentFile = {
    format: CONTENT_FILE_FORMAT,
    version: CONTENT_FILE_VERSION,
    kind: bundle.kind,
    root: '',
    exported_at: source.exported_at,
    datasets: {},
    worksheets: {},
    dashboards: {},
    stories: {},
    pictures: {},
  }
  if (bundle.kind === 'STORY') {
    const { kind: _kind, dashboards: _boards, worksheets: _sheets, ...story } = bundle
    // A click kept with a slide whose chart no longer shows that column has nothing to point at.
    const slides = story.slides.map((slide) => ({
      ...slide,
      state: {
        ...slide.state,
        clicks: Object.fromEntries(
          Object.entries(slide.state.clicks).filter(([, click]) => fields.has(click.field)),
        ),
      },
    }))
    file.root = keys.story.of(ROOT, bundle.title)
    file.stories[file.root] = mapStoryIds({ ...story, slides }, ids) as Part
  } else if (bundle.kind === 'DASHBOARD') {
    file.root = ids.dashboard(ROOT)
  } else {
    file.root = ids.worksheet(bundle.worksheet.id)
  }
  // Each list only grows the ones after it: dashboards name charts, charts name datasets.
  for (const [id, key] of keys.dashboard.byId) {
    const board = boards.get(id)
    if (!board) throw new ContentFileError('MISSING_PART', id)
    const { kind: _kind, worksheets: _sheets, datasets: _datasets, ...dashboard } = board
    file.dashboards[key] = mapDashboardIds(dashboard, ids) as Part
  }
  for (const [id, key] of keys.worksheet.byId) {
    const sheet = sheets.get(id)
    if (!sheet) throw new ContentFileError('MISSING_PART', id)
    const { id: _id, ...worksheet } = sheet
    file.worksheets[key] = mapWorksheetIds(worksheet, ids) as Part
  }
  for (const [id, key] of keys.dataset.byId) {
    const dataset = source.datasets[id]
    if (!dataset) throw new ContentFileError('MISSING_DATASET', id)
    file.datasets[key] = {
      name: dataset.name,
      name_en: dataset.name_en,
      source_kind: dataset.source_kind,
      table: dataset.table,
      fields: Object.fromEntries(
        [...(used.get(id) ?? new Map<string, BundleField>()).values()].map((field) => {
          const formula = dataset.formulas[field.id]
          return [
            field.key,
            {
              label: field.label,
              label_en: field.label_en,
              type: field.type,
              role: field.role,
              ...(formula && { formula }),
            },
          ]
        }),
      ),
    }
  }
  for (const [id, key] of keys.picture.byId) {
    const picture = source.pictures[id]
    file.pictures[key] = picture
      ? {
          name: picture.name,
          kind: picture.kind,
          alt: picture.alt,
          alt_en: picture.alt_en,
          data: null,
        }
      : { name: 'gambar', kind: 'IMAGE', alt: null, alt_en: null, data: null }
  }
  let size = byteSize(contentFileText(file))
  for (const [id, key] of keys.picture.byId) {
    const data = source.pictures[id]?.data
    const entry = fileEntry(file.pictures, key)
    if (!data || !entry || size + data.length > CONTENT_FILE_LIMITS.bytes - PICTURE_MARGIN) continue
    entry.data = data
    size += data.length
  }
  return file
}

// ---------------------------------------------------------------------------- importing

/** Ids of the workspace a file goes into, filled while its parts are made. */
export interface ContentFileTargets {
  /** The dataset here for each dataset of the file. */
  datasets: Record<string, IdString>
  /** Columns of those datasets: dataset id -> field_key -> field id. */
  fields: Record<IdString, Record<string, IdString>>
  worksheets: Record<string, IdString>
  dashboards: Record<string, IdString>
  pictures: Record<string, IdString>
}

/** Keys of a file as ids of this workspace. Throws when one has no counterpart. */
export function targetIds(targets: ContentFileTargets): ContentIds {
  const need = (value: string | undefined, code: ContentFileError['code'], ref: string) => {
    if (value === undefined) throw new ContentFileError(code, ref)
    return value
  }
  return {
    dataset: (ref) => need(fileEntry(targets.datasets, ref), 'NO_DATASET', ref),
    field: (ref, dataset) => {
      const parsed = parseFieldRef(ref)
      const owner = parsed?.dataset ?? dataset
      const datasetId = owner ? fileEntry(targets.datasets, owner) : undefined
      const columns = datasetId ? fileEntry(targets.fields, datasetId) : undefined
      const id = parsed && columns ? fileEntry(columns, parsed.key) : undefined
      return need(id, 'MISSING_FIELDS', ref)
    },
    worksheet: (ref) => need(fileEntry(targets.worksheets, ref), 'UNKNOWN', ref),
    dashboard: (ref) => need(fileEntry(targets.dashboards, ref), 'UNKNOWN', ref),
    picture: (ref) => need(fileEntry(targets.pictures, ref), 'UNKNOWN', ref),
  }
}

export type WorksheetSave = z.output<typeof worksheetSaveSchema>
export type DashboardSave = z.output<typeof dashboardSaveSchema>
export type StorySave = z.output<typeof storySaveSchema>

/** How the parts of a file are made in a workspace; each answers the id of what it made. */
export interface ContentFileMakers {
  picture: (picture: ContentFilePicture & { data: string }, ref: string) => Promise<IdString>
  worksheet: (body: WorksheetSave, ref: string) => Promise<IdString>
  dashboard: (body: DashboardSave, ref: string) => Promise<IdString>
  story: (body: StorySave, ref: string) => Promise<IdString>
}

/**
 * Make every part of a file in the order they need each other: pictures, charts, dashboards,
 * stories. Each part gets the ids of the workspace and passes the schema of a normal save
 * before it is made. Answers the id of what the file is about.
 */
export async function makeContentFile(
  file: ContentFile,
  found: Pick<ContentFileTargets, 'datasets' | 'fields'> &
    Partial<Pick<ContentFileTargets, 'pictures'>>,
  make: ContentFileMakers,
): Promise<IdString> {
  // Pictures found already stand for pictures the file left out ("Perbarui dari Berkas").
  const targets: ContentFileTargets = {
    datasets: found.datasets,
    fields: found.fields,
    worksheets: {},
    dashboards: {},
    pictures: { ...found.pictures },
  }
  const ids = targetIds(targets)
  const stories: Record<string, IdString> = {}
  const checked = <S extends z.ZodType>(schema: S, value: unknown, where: string): z.output<S> => {
    const result = schema.safeParse(value)
    if (!result.success) throw new ContentFileError('BROKEN', where)
    return result.data
  }
  for (const [ref, picture] of picturesToStore(file)) {
    targets.pictures[ref] = await make.picture(picture, ref)
  }
  for (const [ref, part] of Object.entries(file.worksheets)) {
    const body = checked(worksheetSaveSchema, mapWorksheetIds(part, ids), partTitle(part, ref))
    targets.worksheets[ref] = await make.worksheet(body, ref)
  }
  for (const [ref, part] of Object.entries(file.dashboards)) {
    const translated = mapDashboardIds(withoutLeftOutPictures(part, file, targets.pictures), ids)
    const body = checked(dashboardSaveSchema, translated, partTitle(part, ref))
    targets.dashboards[ref] = await make.dashboard(body, ref)
  }
  for (const [ref, part] of Object.entries(file.stories)) {
    const body = checked(storySaveSchema, mapStoryIds(part, ids), partTitle(part, ref))
    stories[ref] = await make.story(body, ref)
  }
  const made = { WORKSHEET: targets.worksheets, DASHBOARD: targets.dashboards, STORY: stories }
  const root = fileEntry(made[file.kind], file.root)
  if (!root) throw new ContentFileError('MISSING_PART', file.root)
  return root
}

/**
 * What is sent to see the preview, and again to import: the text of the file exactly as it is
 * on disk (it is read, never run) and the dataset picked by hand for a dataset of the file.
 */
export const importRequestSchema = z.object({
  file_name: z.string().trim().min(1).max(255),
  /** Its size in bytes is checked on its own (CONTENT_FILE_LIMITS.bytes). */
  text: z
    .string()
    .min(1)
    .max(CONTENT_FILE_LIMITS.bytes * 2),
  /** Left out = the suggestion. */
  datasets: z.record(keySchema, idString).default({}),
  /**
   * "Perbarui dari Berkas": the version of the dashboard the preview was made for, so a save
   * somebody made in between is not overwritten unseen.
   */
  base_version: z.number().int().positive().optional(),
})
export type ImportRequest = z.output<typeof importRequestSchema>
export type ImportRequestInput = z.input<typeof importRequestSchema>

/** The settings a chart is saved with; what two charts are compared on. */
export const WORKSHEET_SAVE_KEYS = [
  'title',
  'title_en',
  'dataset_id',
  'subtitle',
  'subtitle_en',
  'note',
  'note_en',
  'chart_type',
  'query',
  'style',
] as const

function sortedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedKeys)
  if (!isObject(value)) return value
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortedKeys(value[key])]),
  )
}

/**
 * Two charts say the same: their saved settings match key by key, in whatever order they were
 * written. Both are read through the schema of a save first, so a default spelled out and one
 * left out count as the same.
 */
export function sameWorksheet(a: unknown, b: unknown): boolean {
  const read = (value: unknown) => {
    const picked = isObject(value)
      ? Object.fromEntries(WORKSHEET_SAVE_KEYS.map((key) => [key, value[key]]))
      : value
    const result = worksheetSaveSchema.safeParse(picked)
    return result.success ? JSON.stringify(sortedKeys(result.data)) : null
  }
  const left = read(a)
  return left !== null && left === read(b)
}

/** The name says it is JSON; the text must then be JSON as well. */
export const isJsonFileName = (name: string): boolean => /\.json$/i.test(name.trim())

/** Parse the text of a file (JSON.parse only: nothing in it is ever run). */
export function parseContentFileText(text: string): ContentFileReading {
  let value: unknown
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return {
      ok: false,
      problems: [{ code: 'IMPORT_NOT_JSON', where: 'file', message: 'Not JSON' }],
    }
  }
  return readContentFile(value)
}

/** What the import needs to know about one dataset of the workspace a file goes into. */
export interface ImportDatasetHere {
  id: IdString
  name: string
  source_kind: SourceKind
  table: string | null
  /** Its columns by field_key, hidden ones included. */
  fields: Record<string, IdString>
  /** Datasets it looks columns up in. */
  links: IdString[]
}

export interface ImportFieldMatch {
  key: string
  label: string
  label_en: string | null
  /** Calculated in the file: how, for whoever makes the column here first. */
  formula: string | null
  /** The chosen dataset has this column. */
  found: boolean
}

export interface ImportDatasetMatch {
  /** Key of the dataset in the file. */
  ref: string
  name: string
  name_en: string | null
  source_kind: SourceKind
  table: string | null
  /** The dataset of this workspace that is used; null = none yet. */
  chosen: IdString | null
  /** How it was found: same name, same table, picked by hand, or not at all. */
  match: 'NAME' | 'TABLE' | 'CHOSEN' | null
  /** Datasets here with the same name (names are not unique). */
  same_name: number
  fields: ImportFieldMatch[]
  /** Keys of datasets of the file this one reads columns from, but the chosen one has no link to. */
  unlinked: string[]
}

export interface ImportPreview {
  kind: ContentKind
  title: string
  title_en: string | null
  exported_at: string | null
  counts: { worksheets: number; dashboards: number; stories: number; pictures: number }
  datasets: ImportDatasetMatch[]
  /**
   * Titles the workspace already has. Nothing is replaced: the import makes new drafts with the
   * same title, and the old ones stay until somebody removes them.
   */
  same_title: { kind: ContentKind; title: string }[]
  /** Pictures that did not fit in the file; their boxes are left out. */
  left_out: string[]
  /** Why it cannot go ahead yet, as codes for the screen; empty = it can. */
  refusals: string[]
  /** Only for "Perbarui dari Berkas": what becomes of the dashboard and its charts. */
  update?: UpdatePlan
}

/**
 * "Perbarui dari Berkas": the dashboard keeps its address, links and embed codes and gets the
 * file's content as its newest draft. Nothing is removed.
 */
export interface UpdatePlan {
  /** The dashboard as it is now; `version` goes back as base_version. */
  target: { id: IdString; title: string; version: number }
  /**
   * The charts of the file: the same as one on the dashboard now (kept), changed where only
   * this dashboard shows them (saved as their next version), or made anew. Null until every
   * dataset of the file has its counterpart here.
   */
  charts: { same: number; changed: number; created: number } | null
  /** Charts on the dashboard now that the file leaves out; they stay in the list of charts. */
  unused: string[]
  /** Other dashboards and stories in the file, made as new drafts as an import would. */
  also_new: { kind: ContentKind; title: string }[]
}

export interface ImportResult {
  kind: ContentKind
  id: IdString
  title: string
  counts: ImportPreview['counts']
}

/** Names are compared the way people read them: case and extra spaces do not count. */
const plain = (text: string) =>
  text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('id')

/** Lower ids were made first. */
const olderFirst = (a: string, b: string) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)

/**
 * The dataset of this workspace for every dataset the file uses: the one picked by hand; else
 * one with the same name (the one with most of the columns, then the same table, then the
 * oldest); else one that reads the same table.
 */
export function matchDatasets(
  file: ContentFile,
  here: readonly ImportDatasetHere[],
  picked: Readonly<Record<string, IdString>> = {},
): ImportDatasetMatch[] {
  const uses = contentFileUses(file)
  const byId = new Map(here.map((dataset) => [dataset.id, dataset]))
  const chosen = new Map<
    string,
    { dataset: ImportDatasetHere | null; match: ImportDatasetMatch['match'] }
  >()
  for (const ref of uses.datasets) {
    const wanted = fileEntry(file.datasets, ref)
    const keys = fileEntry(uses.fields, ref) ?? []
    const missing = (dataset: ImportDatasetHere) =>
      keys.filter((key) => !fileEntry(dataset.fields, key)).length
    const sameTable = (dataset: ImportDatasetHere) =>
      !!wanted?.table &&
      dataset.source_kind === 'TABLE' &&
      dataset.table !== null &&
      plain(dataset.table) === plain(wanted.table)
    const best = (list: ImportDatasetHere[]) =>
      [...list].sort(
        (a, b) =>
          missing(a) - missing(b) ||
          Number(sameTable(b)) - Number(sameTable(a)) ||
          olderFirst(a.id, b.id),
      )[0] ?? null
    const hand = fileEntry(picked, ref)
    if (hand !== undefined) {
      const dataset = byId.get(hand) ?? null
      chosen.set(ref, { dataset, match: dataset ? 'CHOSEN' : null })
      continue
    }
    const named = best(here.filter((d) => !!wanted && plain(d.name) === plain(wanted.name)))
    const table = named ? null : best(here.filter(sameTable))
    chosen.set(ref, { dataset: named ?? table, match: named ? 'NAME' : table ? 'TABLE' : null })
  }
  return uses.datasets.map((ref) => {
    const wanted = fileEntry(file.datasets, ref)
    const { dataset = null, match = null } = chosen.get(ref) ?? {}
    const unlinked = uses.links.flatMap(([from, to]) => {
      const other = chosen.get(to)?.dataset
      const linked =
        !dataset || !other || other.id === dataset.id || dataset.links.includes(other.id)
      return from === ref && !linked ? [to] : []
    })
    return {
      ref,
      name: wanted?.name ?? ref,
      name_en: wanted?.name_en ?? null,
      source_kind: wanted?.source_kind ?? 'FILE',
      table: wanted?.table ?? null,
      chosen: dataset?.id ?? null,
      match,
      same_name: here.filter((d) => !!wanted && plain(d.name) === plain(wanted.name)).length,
      fields: (fileEntry(uses.fields, ref) ?? []).map((key) => {
        const told = wanted ? fileEntry(wanted.fields, key) : undefined
        return {
          key,
          label: told?.label ?? key,
          label_en: told?.label_en ?? null,
          formula: told?.formula ?? null,
          found: !!dataset && fileEntry(dataset.fields, key) !== undefined,
        }
      }),
      unlinked,
    }
  })
}

/** Why an import cannot go ahead, as "CODE|detail" for the screen; empty = it can. */
export function importRefusals(datasets: readonly ImportDatasetMatch[]): string[] {
  const nameOf = (ref: string) => datasets.find((d) => d.ref === ref)?.name ?? ref
  return datasets.flatMap((dataset) => {
    if (!dataset.chosen) return [`IMPORT_NO_DATASET|${dataset.name}`]
    const missing = dataset.fields.filter((field) => !field.found)
    return [
      ...(missing.length > 0
        ? [
            `IMPORT_MISSING_FIELDS|${dataset.name}: ${missing
              .map((field) => `${field.label} (${field.key})`)
              .join(', ')}`,
          ]
        : []),
      ...dataset.unlinked.map((ref) => `IMPORT_UNLINKED|${dataset.name} - ${nameOf(ref)}`),
    ]
  })
}

/** How many of each the file brings. */
export const contentFileCounts = (file: ContentFile): ImportPreview['counts'] => ({
  worksheets: Object.keys(file.worksheets).length,
  dashboards: Object.keys(file.dashboards).length,
  stories: Object.keys(file.stories).length,
  pictures: picturesToStore(file).length,
})

/** Everything the import would make, and whether it can go ahead. */
export function importPreview(
  file: ContentFile,
  datasets: ImportDatasetMatch[],
  sameTitle: ImportPreview['same_title'],
): ImportPreview {
  const root = fileEntry(partsOf(file, file.kind), file.root)
  const titleEn = isObject(root) && typeof root.title_en === 'string' ? root.title_en : null
  return {
    kind: file.kind,
    title: partTitle(root, file.root),
    title_en: titleEn?.trim() || null,
    exported_at: file.exported_at ?? null,
    counts: contentFileCounts(file),
    datasets,
    same_title: sameTitle,
    left_out: leftOutPictures(file),
    refusals: importRefusals(datasets),
  }
}

/** Titles of every part of a file, for finding the ones a workspace already has. */
export function contentFileTitles(file: ContentFile): { kind: ContentKind; title: string }[] {
  const of = (kind: ContentKind, parts: Record<string, Part>) =>
    Object.entries(parts).map(([ref, part]) => ({ kind, title: partTitle(part, ref) }))
  return [
    ...of('WORKSHEET', file.worksheets),
    ...of('DASHBOARD', file.dashboards),
    ...of('STORY', file.stories),
  ]
}

// ---------------------------------------------------------------------------- for writers

/** A key of a file for a title, as an export would make it: "Lowongan Kerja" -> "lowongan-kerja". */
export const fileKeyOf = (title: string, fallback: string): string => slugOf(title) || fallback

/** What an id setting holds in a file: a key of the file, or a column ("provinsi", "wilayah.nama"). */
const FILE_REF_PATTERN = '^(?:[a-z0-9-]{1,40}|(?:[a-z0-9-]{1,40}\\.)?[a-z][a-z0-9_]{0,63})$'

/**
 * JSON Schemas of the parts of a file, made from the schemas the import checks them with, for
 * whoever writes a file by hand or with an assistant. Ids are keys of the file there; the
 * version a save starts from has no meaning in a file and is left out.
 */
export function contentFileJsonSchemas(
  refNote: string,
): Record<'worksheet' | 'dashboard' | 'story', unknown> {
  const options = {
    io: 'input',
    unrepresentable: 'any',
    override: (ctx: { zodSchema: unknown; jsonSchema: Record<string, unknown> }) => {
      if (ctx.zodSchema !== idString) return
      ctx.jsonSchema.pattern = FILE_REF_PATTERN
      ctx.jsonSchema.description = refNote
    },
  } as const
  return {
    worksheet: z.toJSONSchema(worksheetSaveSchema.omit({ base_version: true }), options),
    dashboard: z.toJSONSchema(dashboardSaveSchema.omit({ base_version: true }), options),
    story: z.toJSONSchema(storySaveSchema.omit({ base_version: true }), options),
  }
}
