import {
  chartQueryFor,
  cleanState,
  findItem,
  optionsQueryFor,
  slideDashboard,
  worksheetAsDashboard,
  type ContentBundle,
  type DashboardBundle,
  type DashboardState,
  type FilterValue,
  type itemsQuerySchema,
  type ItemsAnswer,
} from '@dashboard/shared'
import type { z } from 'zod'
import { usedFields, type AskOptions, type DataService, type Meter } from '../data/service.js'
import { QueryProblem } from '../engine/select.js'
import { AppError } from '../lib/errors.js'

/** The page a question is about, whatever kind of content it comes from. */
export function asDashboard(bundle: ContentBundle, slide?: string): DashboardBundle {
  if (bundle.kind === 'DASHBOARD') return bundle
  if (bundle.kind === 'WORKSHEET') return worksheetAsDashboard(bundle)
  const found = slideDashboard(bundle, slide ?? bundle.slides[0]?.key ?? '')
  if (!found) throw new AppError(404, 'NOT_FOUND', 'Slide not found.')
  return found
}

/**
 * A choice nobody offers. Every unknown value becomes this one: the answer is "no data", and
 * made-up values never lead to a new calculation.
 */
const UNKNOWN = '\u0000'
const BOUND = /^(\d{4}(-\d{2}(-\d{2})?)?|-?\d{1,15}(\.\d{1,6})?)$/

/** Keep what this page really offers; an address or an iframe may carry anything. */
async function offeredState(
  data: DataService,
  dashboard: DashboardBundle,
  state: DashboardState,
): Promise<DashboardState> {
  const known = async (
    datasetId: string,
    dim: Parameters<DataService['offered']>[1],
    values: (string | null)[],
    always: (string | null)[] = [],
  ) => {
    const offered = await data.offered(datasetId, dim, dashboard.datasets[datasetId]?.fields)
    const kept = [...new Set(values)].filter((v) => offered?.has(v) || always.includes(v))
    return kept.length > 0 ? kept.sort() : [UNKNOWN]
  }
  const filters: DashboardState['filters'] = {}
  for (const [key, value] of Object.entries(state.filters)) {
    const config = findItem(dashboard, key)?.config
    const target = config?.targets?.[0]
    if (!target) continue
    const next: FilterValue = {}
    if (value.values) {
      next.values =
        value.values.length > 0
          ? await known(target.dataset, target, value.values, config?.default?.values)
          : []
    }
    if (value.from && BOUND.test(value.from)) next.from = value.from
    if (value.to && BOUND.test(value.to)) next.to = value.to
    filters[key] = next
  }
  const clicks: DashboardState['clicks'] = {}
  for (const [key, click] of Object.entries(state.clicks)) {
    const worksheetId = findItem(dashboard, key)?.worksheet_id
    const worksheet = worksheetId ? dashboard.worksheets[worksheetId] : undefined
    if (!worksheet) continue
    clicks[key] = { ...click, values: await known(worksheet.dataset_id, click, click.values) }
  }
  return { ...state, filters, clicks }
}

/**
 * Figures for the things on one page. The question is rebuilt from the saved version and the
 * visitor's choices; nothing a browser writes can ask for more than the page shows.
 */
export async function answerItems(
  data: DataService,
  bundle: ContentBundle,
  body: z.output<typeof itemsQuerySchema>,
  who: { userId: string } | { visitor: Meter },
): Promise<ItemsAnswer> {
  const dashboard = asDashboard(bundle, body.slide)
  const visitor = 'visitor' in who
  const cleaned = cleanState(dashboard, body.state)
  const state = visitor ? await offeredState(data, dashboard, cleaned) : cleaned
  const results: ItemsAnswer['results'] = {}
  const rules = new Map<string, NonNullable<AskOptions['rules']>>()
  for (const key of new Set(body.items)) {
    const item = findItem(dashboard, key)
    const bound =
      item?.type === 'FILTER'
        ? optionsQueryFor(dashboard, key, state)
        : item?.type === 'WORKSHEET'
          ? chartQueryFor(dashboard, key, state)
          : null
    if (!bound) continue
    const { dataset_id: datasetId, query } = bound
    if (visitor && !(await data.isOpen(datasetId, usedFields(query)))) {
      results[key] = { error: 'NOT_ALLOWED' }
      continue
    }
    if (!rules.has(datasetId)) {
      rules.set(datasetId, 'userId' in who ? await data.rulesFor(datasetId, who.userId) : [])
    }
    try {
      const answer = await data.answer(datasetId, query, {
        rules: rules.get(datasetId),
        version: dashboard.datasets[datasetId]?.fields,
        ...('visitor' in who && { visitor: true, meter: who.visitor }),
      })
      results[key] = answer ?? { error: 'NO_DATA_YET' }
    } catch (error) {
      if (!(error instanceof QueryProblem)) throw error
      results[key] = { error: 'BROKEN' }
    }
    // Let other visitors in between two heavy charts.
    await new Promise((resolve) => setImmediate(resolve))
  }
  return { results }
}
