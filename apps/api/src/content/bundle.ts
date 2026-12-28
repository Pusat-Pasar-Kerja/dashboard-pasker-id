import { closeItemRows, figureWorksheets, publicColumnsOf } from '@dashboard/shared'
import type {
  BundleDataset,
  BundleField,
  BundleSlide,
  BundleWorksheet,
  CanvasItem,
  CanvasPage,
  ChartQuery,
  ChartStyle,
  ChartType,
  ContentBundle,
  ContentKind,
  DashboardBundle,
  DashboardInteraction,
  DashboardState,
  DashboardTheme,
  ItemConfig,
  ItemLayout,
  ItemType,
  StoryBundle,
  WorksheetBundle,
} from '@dashboard/shared'
import { parseJson, select, selectOne, type Db } from '../db/tx.js'
import { toBundleDataset, toBundleField } from '../data/datasets.js'
import { usedFields, type DataService } from '../data/service.js'
import { AppError } from '../lib/errors.js'

/**
 * Puts a saved chart, dashboard or story together from its rows: one object that holds
 * everything needed to draw it, except the figures.
 */
const marks = (ids: readonly string[]) => ids.map(() => '?').join(', ')

interface WorksheetRow {
  id: string
  dataset_id: string
  title: string
  title_en: string | null
  subtitle: string | null
  subtitle_en: string | null
  note: string | null
  note_en: string | null
  chart_type: ChartType
  query_json: unknown
  style_json: unknown
}

async function worksheetsByIds(db: Db, ids: string[]): Promise<Record<string, BundleWorksheet>> {
  if (ids.length === 0) return {}
  const rows = await select<WorksheetRow>(
    db,
    `SELECT id, dataset_id, title, title_en, subtitle, subtitle_en, note, note_en, chart_type,
            query_json, style_json
       FROM worksheets WHERE id IN (${marks(ids)})`,
    ids,
  )
  return Object.fromEntries(
    rows.map((row) => [
      String(row.id),
      {
        id: String(row.id),
        dataset_id: String(row.dataset_id),
        title: row.title,
        title_en: row.title_en,
        subtitle: row.subtitle,
        subtitle_en: row.subtitle_en,
        note: row.note,
        note_en: row.note_en,
        chart_type: row.chart_type,
        query: parseJson<ChartQuery>(row.query_json) as ChartQuery,
        style: parseJson<ChartStyle>(row.style_json) ?? {},
      },
    ]),
  )
}

/** Which fields of which dataset a bundle touches. */
type Uses = Map<string, Set<string>>

function note(uses: Uses, datasetId: string, fieldIds: Iterable<string>) {
  const known = uses.get(datasetId) ?? new Set<string>()
  for (const id of fieldIds) known.add(id)
  uses.set(datasetId, known)
}

async function datasetsFor(data: DataService, uses: Uses): Promise<Record<string, BundleDataset>> {
  const out: Record<string, BundleDataset> = {}
  for (const [datasetId, fieldIds] of uses) {
    const meta = await data.meta(datasetId)
    if (!meta) continue
    const fields: Record<string, BundleField> = {}
    for (const field of meta.fields.values()) {
      if (!field.is_hidden || fieldIds.has(field.id)) fields[field.id] = toBundleField(field)
    }
    // Looked-up fields sit with the dataset that borrows them.
    for (const id of fieldIds) {
      if (fields[id]) continue
      for (const relation of meta.relations) {
        const field = (await data.meta(relation.right_dataset_id))?.fields.get(id)
        if (field) fields[id] = toBundleField(field)
      }
    }
    out[datasetId] = { ...toBundleDataset(meta), fields }
  }
  return out
}

export async function worksheetBundle(
  db: Db,
  data: DataService,
  id: string,
): Promise<WorksheetBundle> {
  const worksheet = (await worksheetsByIds(db, [id]))[id]
  if (!worksheet) throw new AppError(404, 'NOT_FOUND', 'Chart not found.')
  const uses: Uses = new Map()
  note(uses, worksheet.dataset_id, usedFields(worksheet.query))
  return { kind: 'WORKSHEET', worksheet, datasets: await datasetsFor(data, uses) }
}

export async function dashboardBundle(
  db: Db,
  data: DataService,
  id: string,
): Promise<DashboardBundle> {
  const row = await selectOne<{
    title: string
    title_en: string | null
    description: string | null
    description_en: string | null
    banner_file_id: string | null
    theme_json: unknown
    interaction_json: unknown
  }>(
    db,
    `SELECT title, title_en, description, description_en, banner_file_id, theme_json,
            interaction_json
       FROM dashboards WHERE id = ?`,
    [id],
  )
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Dashboard not found.')
  const pageRows = await select<{ id: string; title: string; title_en: string | null }>(
    db,
    'SELECT id, title, title_en FROM dashboard_pages WHERE dashboard_id = ? ORDER BY sort_order, id',
    [id],
  )
  const itemRows = await select<{
    page_id: string
    item_type: ItemType
    worksheet_id: string | null
    file_id: string | null
    config_json: unknown
    layout_json: unknown
  }>(
    db,
    `SELECT i.page_id, i.item_type, i.worksheet_id, i.file_id, i.config_json, i.layout_json
       FROM dashboard_items i JOIN dashboard_pages p ON p.id = i.page_id
      WHERE p.dashboard_id = ? ORDER BY i.sort_order, i.id`,
    [id],
  )
  // Pages have no settings column of their own; their stable names are kept with the theme.
  const { page_keys: pageKeys = [], ...theme } =
    parseJson<DashboardTheme & { page_keys?: string[] }>(row.theme_json) ?? {}
  const pages = pageRows.map((page, i): CanvasPage => ({
    key: pageKeys[i] ?? `halaman-${i + 1}`,
    title: page.title,
    title_en: page.title_en,
    items: itemRows
      .filter((item) => item.page_id === page.id)
      .map((item): CanvasItem => ({
        type: item.item_type,
        worksheet_id: item.worksheet_id === null ? null : String(item.worksheet_id),
        file_id: item.file_id === null ? null : String(item.file_id),
        config: parseJson<ItemConfig>(item.config_json) as ItemConfig,
        layout: parseJson<ItemLayout>(item.layout_json) as ItemLayout,
      })),
  }))
  const items = pages.flatMap((page) => page.items)
  // Figures in texts come from charts too; those travel with the dashboard like its own.
  const worksheets = await worksheetsByIds(db, [
    ...new Set([
      ...items.flatMap((item) => (item.worksheet_id ? [item.worksheet_id] : [])),
      ...figureWorksheets(pages),
    ]),
  ])
  const uses: Uses = new Map()
  for (const w of Object.values(worksheets)) note(uses, w.dataset_id, usedFields(w.query))
  for (const item of items) {
    for (const target of item.config.targets ?? []) note(uses, target.dataset, [target.field])
    if (item.type === 'ROWS' && item.config.dataset) {
      note(uses, item.config.dataset, item.config.columns ?? [])
    }
  }
  return {
    kind: 'DASHBOARD',
    title: row.title,
    title_en: row.title_en,
    description: row.description,
    description_en: row.description_en,
    banner_file_id: row.banner_file_id === null ? null : String(row.banner_file_id),
    theme,
    interaction: parseJson<DashboardInteraction>(row.interaction_json) ?? {},
    pages,
    worksheets,
    datasets: await datasetsFor(data, uses),
  }
}

export async function storyBundle(db: Db, data: DataService, id: string): Promise<StoryBundle> {
  const row = await selectOne<{
    title: string
    title_en: string | null
    description: string | null
    description_en: string | null
    theme_json: unknown
  }>(
    db,
    'SELECT title, title_en, description, description_en, theme_json FROM stories WHERE id = ?',
    [id],
  )
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Story not found.')
  const slides = await select<{
    worksheet_id: string | null
    dashboard_id: string | null
    title: string
    title_en: string | null
    narrative: string | null
    narrative_en: string | null
    state_json: unknown
  }>(
    db,
    `SELECT worksheet_id, dashboard_id, title, title_en, narrative, narrative_en, state_json
       FROM story_slides WHERE story_id = ? ORDER BY sort_order, id`,
    [id],
  )
  const bundle: StoryBundle = {
    kind: 'STORY',
    title: row.title,
    title_en: row.title_en,
    description: row.description,
    description_en: row.description_en,
    theme: parseJson<DashboardTheme>(row.theme_json) ?? {},
    slides: slides.map((slide, i): BundleSlide => {
      const { key, ...state } =
        parseJson<DashboardState & { key?: string }>(slide.state_json) ??
        ({} as DashboardState & { key?: string })
      return {
        key: key ?? `slide-${i + 1}`,
        title: slide.title || null,
        title_en: slide.title_en,
        narrative: slide.narrative,
        narrative_en: slide.narrative_en,
        worksheet_id: slide.worksheet_id === null ? null : String(slide.worksheet_id),
        dashboard_id: slide.dashboard_id === null ? null : String(slide.dashboard_id),
        state: { ...state, filters: state.filters ?? {}, clicks: state.clicks ?? {} },
      }
    }),
    dashboards: {},
    worksheets: {},
  }
  for (const slide of bundle.slides) {
    if (slide.dashboard_id && !bundle.dashboards[slide.dashboard_id]) {
      bundle.dashboards[slide.dashboard_id] = await dashboardBundle(db, data, slide.dashboard_id)
    }
    if (slide.worksheet_id && !bundle.worksheets[slide.worksheet_id]) {
      bundle.worksheets[slide.worksheet_id] = await worksheetBundle(db, data, slide.worksheet_id)
    }
  }
  return bundle
}

export function liveBundle(
  db: Db,
  data: DataService,
  kind: ContentKind,
  id: string,
): Promise<ContentBundle> {
  if (kind === 'WORKSHEET') return worksheetBundle(db, data, id)
  return kind === 'DASHBOARD' ? dashboardBundle(db, data, id) : storyBundle(db, data, id)
}

/** Datasets behind a bundle, by id. */
export function bundleDatasets(bundle: ContentBundle): Record<string, BundleDataset> {
  if (bundle.kind !== 'STORY') return bundle.datasets
  const out: Record<string, BundleDataset> = {}
  for (const part of [...Object.values(bundle.dashboards), ...Object.values(bundle.worksheets)]) {
    for (const [id, dataset] of Object.entries(part.datasets)) {
      out[id] = { ...dataset, fields: { ...out[id]?.fields, ...dataset.fields } }
    }
  }
  return out
}

/** Every dataset a bundle shows something of, those it only looks columns up in included. */
export function bundleSources(bundle: ContentBundle): Set<string> {
  const out = new Set<string>()
  for (const [id, dataset] of Object.entries(bundleDatasets(bundle))) {
    out.add(id)
    for (const field of Object.values(dataset.fields)) out.add(field.dataset_id)
  }
  return out
}

/** Pictures a bundle shows. */
export function bundleFiles(bundle: ContentBundle): Set<string> {
  const out = new Set<string>()
  const dashboards =
    bundle.kind === 'DASHBOARD'
      ? [bundle]
      : bundle.kind === 'STORY'
        ? Object.values(bundle.dashboards)
        : []
  for (const dashboard of dashboards) {
    if (dashboard.banner_file_id) out.add(dashboard.banner_file_id)
    for (const page of dashboard.pages) {
      for (const item of page.items) if (item.file_id) out.add(item.file_id)
    }
  }
  return out
}

type Part = DashboardBundle | WorksheetBundle

function eachPart(bundle: ContentBundle, change: <B extends Part>(part: B) => B): ContentBundle {
  if (bundle.kind !== 'STORY') return change(bundle)
  const all = <B extends Part>(parts: Record<string, B>) =>
    Object.fromEntries(Object.entries(parts).map(([id, part]) => [id, change(part)]))
  return { ...bundle, dashboards: all(bundle.dashboards), worksheets: all(bundle.worksheets) }
}

/**
 * Whether two versions show the same. The classification of the data does not count: it
 * decides who may see a version, and is looked up again every time.
 */
export function showsTheSame(a: ContentBundle, b: ContentBundle): boolean {
  const shown = (bundle: ContentBundle) =>
    JSON.stringify(
      eachPart(bundle, (part) => ({
        ...part,
        datasets: Object.fromEntries(
          Object.entries(part.datasets).map(([id, dataset]) => [
            id,
            {
              ...dataset,
              classification: 'TERBUKA' as const,
              fields: Object.fromEntries(
                Object.entries(dataset.fields).map(([key, f]) => [key, comparable(f)]),
              ),
            },
          ]),
        ),
      })),
    )
  return shown(a) === shown(b)
}

/**
 * A field as it counts for "shows the same". Versions saved before 0.6.0 have neither key; the
 * formula itself is compared already, and a description that stays with editors changes nothing.
 */
function comparable({
  formula_text: _,
  description_public: open,
  ...field
}: BundleField): BundleField {
  return open === true ? { ...field, description_public: true } : field
}

/** A bundle as it goes out: the checked formulas are only there to work the figures out. */
export function withoutFormulas(bundle: ContentBundle): ContentBundle {
  return eachPart(bundle, (part) => ({
    ...part,
    datasets: Object.fromEntries(
      Object.entries(part.datasets).map(([id, dataset]) => [
        id,
        {
          ...dataset,
          fields: Object.fromEntries(
            Object.entries(dataset.fields).map(([key, { formula: _, ...field }]) => [key, field]),
          ),
        },
      ]),
    ),
  }))
}

/**
 * A page as visitors get it: a table of detail rows only when it was switched on for them, with
 * only the columns they may see, and no hole where a table was left out (owner, 28 December
 * 2026). Members keep the page as the editor laid it out.
 */
function publicPage(page: CanvasPage): CanvasPage {
  const kept: CanvasItem[] = []
  const gone: CanvasItem[] = []
  for (const item of page.items) {
    if (item.type !== 'ROWS') {
      kept.push(item)
      continue
    }
    const columns = item.config.public_rows === true ? publicColumnsOf(item.config) : null
    if (columns === null) {
      gone.push(item)
      continue
    }
    const { public_columns: _all, columns: _members, ...config } = item.config
    kept.push({ ...item, config: { ...config, ...(columns && { columns }) } })
  }
  return { ...page, items: gone.length > 0 ? closeItemRows(kept, gone) : kept }
}

/**
 * A field as visitors get it: never its formula in words, and its description only where an
 * editor switched "Tampilkan ke Pembaca" on (owner, 28 December 2026).
 */
function forVisitors({ formula_text: _, ...field }: BundleField): BundleField {
  return field.description_public === true
    ? field
    : { ...field, description: null, description_en: null }
}

/** Leave out fields nobody sees and internal names before a bundle goes to the public. */
export function publicBundle(bundle: ContentBundle): ContentBundle {
  return eachPart(bundle, (part) => {
    const used = new Set<string>()
    const worksheets = part.kind === 'WORKSHEET' ? [part.worksheet] : Object.values(part.worksheets)
    for (const w of worksheets) for (const id of usedFields(w.query)) used.add(id)
    const pages = part.kind === 'DASHBOARD' ? part.pages.map(publicPage) : []
    for (const page of pages) {
      for (const item of page.items) {
        for (const t of item.config.targets ?? []) used.add(t.field)
        for (const id of item.config.columns ?? []) used.add(id)
      }
    }
    const all = Object.values(part.datasets).flatMap((d) => Object.values(d.fields))
    // A click on "Provinsi" also filters other datasets that have the same column.
    const keys = new Set(all.filter((f) => used.has(f.id)).map((f) => f.key))
    const datasets = Object.fromEntries(
      Object.entries(part.datasets).map(([id, dataset]) => [
        id,
        {
          ...dataset,
          name: dataset.source_label,
          name_en: dataset.source_label_en,
          fields: Object.fromEntries(
            Object.entries(dataset.fields)
              .filter(([, f]) => used.has(f.id) || keys.has(f.key))
              .map(([key, f]) => [key, forVisitors(f)]),
          ),
        },
      ]),
    )
    return part.kind === 'DASHBOARD' ? { ...part, pages, datasets } : { ...part, datasets }
  })
}
