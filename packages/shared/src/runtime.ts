import type {
  BundleField,
  BundleWorksheet,
  CanvasItem,
  CanvasPage,
  DashboardBundle,
  DashboardState,
  FilterValue,
  StoryBundle,
  WorksheetBundle,
} from './content.js'
import type { DateGrain } from './enums.js'
import type { ChartQuery, QueryDim, QueryFilter } from './query.js'

/**
 * What a dashboard asks when someone moves a filter or clicks a bar. The browser and the
 * server use the same functions: the server never trusts a query a visitor made up, it
 * rebuilds it from the published version and the visitor's choices.
 */
export const EMPTY_STATE: DashboardState = { filters: {}, clicks: {} }

const hasValue = (value: FilterValue | undefined): value is FilterValue =>
  Boolean(value && (value.values?.length || value.from || value.to))

/** A filter's current choice: the visitor's, or the default of the dashboard. */
export function filterChoice(item: CanvasItem, state: DashboardState): FilterValue {
  const chosen = state.filters[item.config.key]
  return chosen ?? item.config.default ?? {}
}

function toFilter(
  field: string,
  grain: DateGrain | undefined,
  value: FilterValue,
): QueryFilter | null {
  if (value.values?.length) {
    return { field, ...(grain && { grain }), op: 'IN', values: value.values }
  }
  if (value.from || value.to) {
    return {
      field,
      op: 'BETWEEN',
      ...(value.from && { from: value.from }),
      ...(value.to && { to: value.to }),
    }
  }
  return null
}

const pageOf = (bundle: DashboardBundle, key: string): CanvasPage | undefined =>
  bundle.pages.find((page) => page.items.some((item) => item.config.key === key))

export function findItem(bundle: DashboardBundle, key: string): CanvasItem | undefined {
  for (const page of bundle.pages) {
    const item = page.items.find((i) => i.config.key === key)
    if (item) return item
  }
  return undefined
}

/** Filters that reach things on this page: its own, and those meant for every page. */
export function filtersFor(bundle: DashboardBundle, page: CanvasPage): CanvasItem[] {
  return bundle.pages.flatMap((other) =>
    other.items.filter(
      (item) => item.type === 'FILTER' && (other.key === page.key || item.config.all_pages),
    ),
  )
}

/** The field of another dataset that means the same: equal key. */
function sameField(
  bundle: DashboardBundle,
  fieldId: string,
  datasetId: string,
): BundleField | undefined {
  for (const dataset of Object.values(bundle.datasets)) {
    const field = dataset.fields[fieldId]
    if (!field) continue
    if (dataset.id === datasetId) return field
    const target = bundle.datasets[datasetId]
    return target
      ? Object.values(target.fields).find((f) => f.key === field.key && f.type === field.type)
      : undefined
  }
  return undefined
}

/** Everything the page's filters and clicks add to the charts of one dataset. */
export function stateFilters(
  bundle: DashboardBundle,
  page: CanvasPage,
  datasetId: string,
  state: DashboardState,
  self: { key: string; isFilter: boolean },
): QueryFilter[] {
  const out: QueryFilter[] = []
  for (const item of filtersFor(bundle, page)) {
    if (item.config.key === self.key) continue
    if (!self.isFilter && item.config.exclude?.includes(self.key)) continue
    const target = item.config.targets?.find((t) => t.dataset === datasetId)
    const value = filterChoice(item, state)
    if (!target || !hasValue(value)) continue
    const filter = toFilter(target.field, target.grain, value)
    if (filter) out.push(filter)
  }
  for (const [key, click] of Object.entries(state.clicks)) {
    if (key === self.key) continue
    if (!page.items.some((item) => item.config.key === key && item.config.click !== false)) continue
    const field = sameField(bundle, click.field, datasetId)
    if (!field) continue
    out.push({
      field: field.id,
      ...(click.grain && { grain: click.grain }),
      op: 'IN',
      values: click.values,
    })
  }
  return out
}

export interface BoundQuery {
  dataset_id: string
  query: ChartQuery
}

/** The full question of one chart on the canvas, or null when it is not a chart. */
export function chartQueryFor(
  bundle: DashboardBundle,
  itemKey: string,
  state: DashboardState,
): (BoundQuery & { worksheet: BundleWorksheet }) | null {
  const page = pageOf(bundle, itemKey)
  const item = page?.items.find((i) => i.config.key === itemKey)
  const worksheet = item?.worksheet_id ? bundle.worksheets[item.worksheet_id] : undefined
  if (!page || !item || !worksheet) return null
  const extra = stateFilters(bundle, page, worksheet.dataset_id, state, {
    key: itemKey,
    isFilter: false,
  })
  return {
    worksheet,
    dataset_id: worksheet.dataset_id,
    query: { ...worksheet.query, filters: [...worksheet.query.filters, ...extra] },
  }
}

/** The choices a filter offers, as a question to its first dataset. */
export function optionsQueryFor(
  bundle: DashboardBundle,
  filterKey: string,
  state: DashboardState,
): BoundQuery | null {
  const page = pageOf(bundle, filterKey)
  const item = page?.items.find((i) => i.config.key === filterKey)
  const target = item?.type === 'FILTER' ? item.config.targets?.[0] : undefined
  if (!page || !item || !target) return null
  const filters = item.config.cascade
    ? stateFilters(bundle, page, target.dataset, state, { key: filterKey, isFilter: true })
    : []
  return {
    dataset_id: target.dataset,
    query: {
      dims: [{ field: target.field, ...(target.grain && { grain: target.grain }) }],
      measures: [],
      filters,
      sort: { by: 'LABEL', dir: 'ASC', measure: 0 },
      hide_empty: true,
    },
  }
}

/** Keep only the choices this dashboard knows (a link or an iframe may carry anything). */
export function cleanState(bundle: DashboardBundle, state: DashboardState): DashboardState {
  const items = new Map(
    bundle.pages.flatMap((page) => page.items.map((item) => [item.config.key, item] as const)),
  )
  const filters: DashboardState['filters'] = {}
  for (const [key, value] of Object.entries(state.filters)) {
    if (items.get(key)?.type === 'FILTER') filters[key] = value
  }
  const clicks: DashboardState['clicks'] = {}
  for (const [key, click] of Object.entries(state.clicks)) {
    const item = items.get(key)
    const worksheet = item?.worksheet_id ? bundle.worksheets[item.worksheet_id] : undefined
    if (!worksheet || item?.config.click === false) continue
    const dims: QueryDim[] = [...worksheet.query.dims]
    if (worksheet.query.series) dims.push(worksheet.query.series)
    const dim = dims.find((d) => d.field === click.field && d.grain === click.grain)
    if (dim) clicks[key] = click
  }
  const page = bundle.pages.some((p) => p.key === state.page) ? state.page : undefined
  return { ...(page && { page }), filters, clicks }
}

/** Show one chart with the same viewer as a dashboard. */
export function worksheetAsDashboard(bundle: WorksheetBundle): DashboardBundle {
  const { worksheet } = bundle
  return {
    kind: 'DASHBOARD',
    title: worksheet.title,
    title_en: worksheet.title_en,
    description: worksheet.subtitle,
    description_en: worksheet.subtitle_en,
    banner_file_id: null,
    theme: { header: 'NONE' },
    interaction: {},
    pages: [
      {
        key: 'utama',
        title: worksheet.title,
        title_en: worksheet.title_en,
        items: [
          {
            type: 'WORKSHEET',
            worksheet_id: worksheet.id,
            file_id: null,
            config: { key: 'grafik', click: false },
            layout: { lg: { x: 0, y: 0, w: 12, h: worksheet.chart_type === 'KPI' ? 4 : 12 } },
          },
        ],
      },
    ],
    worksheets: { [worksheet.id]: worksheet },
    datasets: bundle.datasets,
  }
}

/** What one slide of a story shows, as a dashboard. */
export function slideDashboard(story: StoryBundle, slideKey: string): DashboardBundle | null {
  const slide = story.slides.find((s) => s.key === slideKey)
  if (!slide) return null
  if (slide.dashboard_id) return story.dashboards[slide.dashboard_id] ?? null
  const worksheet = slide.worksheet_id ? story.worksheets[slide.worksheet_id] : undefined
  return worksheet ? worksheetAsDashboard(worksheet) : null
}
