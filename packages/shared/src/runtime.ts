import type {
  BundleField,
  BundleWorksheet,
  CanvasItem,
  CanvasPage,
  DashboardBundle,
  DashboardState,
  FilterValue,
  StoryBundle,
  TextFigure,
  WorksheetBundle,
} from './content.js'
import type { DateGrain } from './enums.js'
import { grainFits, type ChartQuery, type QueryDim, type QueryFilter } from './query.js'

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

/**
 * TANGGAL_ACUAN() is today on this page when a reader chose "Hari Ini" under a filter that offers
 * "Dihitung per". A page without that choice keeps the date of the data, whatever an address says.
 */
export function referenceOf(
  bundle: DashboardBundle,
  page: CanvasPage,
  state: DashboardState,
): 'TODAY' | undefined {
  return state.reference === 'TODAY' &&
    filtersFor(bundle, page).some((item) => item.config.reference_choice === true)
    ? 'TODAY'
    : undefined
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

/**
 * The filter at the top that shows a click in this chart: on the same page or on every page,
 * aimed at the clicked column (in the chart's own data, or one with the same key), and made of
 * choices rather than a range. A click sets that filter too, so the two never disagree.
 */
export function linkedFilter(
  bundle: DashboardBundle,
  chartKey: string,
  field: string,
  grain: DateGrain | undefined,
): CanvasItem | undefined {
  const page = pageOf(bundle, chartKey)
  const chart = page?.items.find((i) => i.config.key === chartKey)
  const worksheet = chart?.worksheet_id ? bundle.worksheets[chart.worksheet_id] : undefined
  if (!page || !worksheet) return undefined
  return filtersFor(bundle, page).find(
    (filter) =>
      filter.config.control !== 'SLIDER' &&
      filter.config.control !== 'DATE_RANGE' &&
      (filter.config.targets ?? []).some(
        (target) =>
          (target.grain ?? null) === (grain ?? null) &&
          sameField(bundle, target.field, worksheet.dataset_id)?.id === field,
      ),
  )
}

const sameMembers = (a: readonly (string | null)[], b: readonly (string | null)[]) =>
  a.length === b.length && a.every((member) => b.includes(member))

/** The key of the filter that shows this chart's click, when it shows exactly that click. */
function mirrorOf(
  bundle: DashboardBundle,
  state: DashboardState,
  chartKey: string,
): string | undefined {
  const click = state.clicks[chartKey]
  const filter = click && linkedFilter(bundle, chartKey, click.field, click.grain)
  if (!click || !filter) return undefined
  return sameMembers(filterChoice(filter, state).values ?? [], click.values)
    ? filter.config.key
    : undefined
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
  // The clicked chart keeps all its bars, also while the filter at the top shows the click.
  const mirror = self.isFilter ? undefined : mirrorOf(bundle, state, self.key)
  for (const item of filtersFor(bundle, page)) {
    if (item.config.key === self.key || item.config.key === mirror) continue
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
    // A filter that shows a click still offers all its choices.
    if (self.isFilter && mirrorOf(bundle, state, key) === self.key) continue
    const field = sameField(bundle, click.field, datasetId)
    if (!field) continue
    out.push({
      field: field.id,
      ...(click.grain && { grain: click.grain }),
      op: 'IN',
      values: click.values,
    })
  }
  // A click and the filter that shows it ask the same: once is enough.
  const seen = new Set<string>()
  return out.filter((filter) => {
    const text = JSON.stringify(filter)
    if (seen.has(text)) return false
    seen.add(text)
    return true
  })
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
  const reference = referenceOf(bundle, page, state)
  return {
    worksheet,
    dataset_id: worksheet.dataset_id,
    query: {
      ...worksheet.query,
      filters: [...worksheet.query.filters, ...extra],
      ...(reference && { reference }),
    },
  }
}

/** How one figure of a text is asked for: the text's key and the figure's id. */
export const figureKey = (itemKey: string, id: number) => `${itemKey}~${id}`

export function readFigureKey(key: string): { item: string; id: number } | null {
  const found = /^([a-z0-9-]{1,40})~([1-9][0-9]?)$/.exec(key)
  return found ? { item: found[1] as string, id: Number(found[2]) } : null
}

/** Charts the figures in the texts of these pages come from. */
export const figureWorksheets = (pages: readonly CanvasPage[]): string[] => [
  ...new Set(
    pages.flatMap((page) =>
      page.items.flatMap((item) =>
        item.type === 'TEXT' ? (item.config.figures ?? []).map((f) => f.worksheet_id) : [],
      ),
    ),
  ),
]

/**
 * The full question of one figure in a text: its chart's own, with the filters and clicks
 * that reach the text. A filter that leaves the text out leaves its figures out too.
 */
export function figureQueryFor(
  bundle: DashboardBundle,
  key: string,
  state: DashboardState,
): (BoundQuery & { worksheet: BundleWorksheet; figure: TextFigure }) | null {
  const asked = readFigureKey(key)
  const page = asked ? pageOf(bundle, asked.item) : undefined
  const item = page?.items.find((i) => i.config.key === asked?.item)
  const figure =
    item?.type === 'TEXT' ? item.config.figures?.find((f) => f.id === asked?.id) : undefined
  const worksheet = figure ? bundle.worksheets[figure.worksheet_id] : undefined
  if (!page || !item || !figure || !worksheet) return null
  const extra = stateFilters(bundle, page, worksheet.dataset_id, state, {
    key: item.config.key,
    isFilter: false,
  })
  const reference = referenceOf(bundle, page, state)
  return {
    worksheet,
    figure,
    dataset_id: worksheet.dataset_id,
    query: {
      ...worksheet.query,
      filters: [...worksheet.query.filters, ...extra],
      ...(reference && { reference }),
    },
  }
}

/** The filters and clicks of the page that reach a table of detail rows. */
export function rowsFiltersFor(
  bundle: DashboardBundle,
  itemKey: string,
  state: DashboardState,
): { dataset_id: string; filters: QueryFilter[]; reference?: 'TODAY' } | null {
  const page = pageOf(bundle, itemKey)
  const item = page?.items.find((i) => i.config.key === itemKey)
  const datasetId = item?.type === 'ROWS' ? item.config.dataset : undefined
  if (!page || !datasetId) return null
  const reference = referenceOf(bundle, page, state)
  return {
    dataset_id: datasetId,
    filters: stateFilters(bundle, page, datasetId, state, { key: itemKey, isFilter: false }),
    ...(reference && { reference }),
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
  const reference = referenceOf(bundle, page, state)
  return {
    dataset_id: target.dataset,
    query: {
      dims: [{ field: target.field, ...(target.grain && { grain: target.grain }) }],
      measures: [],
      filters,
      sort: { by: 'LABEL', dir: 'ASC', measure: 0 },
      hide_empty: true,
      ...(reference && { reference }),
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
    const dim = dims.find((d) => d.field === click.field && grainFits(d.grain, click.grain))
    if (dim) clicks[key] = click
  }
  // Another choice in the filter at the top wins over a click on the same column: together
  // they asked for two things at once and showed nothing (an address may still carry both).
  for (const [key, click] of Object.entries(clicks)) {
    const filter = linkedFilter(bundle, key, click.field, click.grain)
    const chosen = filter ? (filterChoice(filter, { filters, clicks }).values ?? []) : []
    if (chosen.length > 0 && !sameMembers(chosen, click.values)) delete clicks[key]
  }
  const page = bundle.pages.some((p) => p.key === state.page) ? state.page : undefined
  // "Hari Ini" stays only on a dashboard that offers the choice somewhere.
  const offered = [...items.values()].some(
    (item) => item.type === 'FILTER' && item.config.reference_choice === true,
  )
  const reference = offered && state.reference === 'TODAY' ? state.reference : undefined
  return { ...(page && { page }), filters, clicks, ...(reference && { reference }) }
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
