import {
  chartQueryFor,
  cleanState,
  findItem,
  optionsQueryFor,
  slideDashboard,
  worksheetAsDashboard,
  type ContentBundle,
  type DashboardBundle,
  type itemsQuerySchema,
  type ItemsAnswer,
} from '@dashboard/shared'
import type { z } from 'zod'
import type { DataService } from '../data/service.js'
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
 * Figures for the things on one page. The question is rebuilt from the saved version and the
 * visitor's choices; nothing a browser writes can ask for more than the page shows.
 */
export async function answerItems(
  data: DataService,
  bundle: ContentBundle,
  body: z.output<typeof itemsQuerySchema>,
  who: { userId: string } | 'PUBLIC',
): Promise<ItemsAnswer> {
  const dashboard = asDashboard(bundle, body.slide)
  const state = cleanState(dashboard, body.state)
  const results: ItemsAnswer['results'] = {}
  const rules = new Map<string, Awaited<ReturnType<DataService['rulesFor']>>>()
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
    if (who === 'PUBLIC' && (await data.meta(datasetId))?.classification !== 'TERBUKA') {
      results[key] = { error: 'NOT_ALLOWED' }
      continue
    }
    if (!rules.has(datasetId)) {
      rules.set(datasetId, await data.rulesFor(datasetId, who === 'PUBLIC' ? null : who.userId))
    }
    try {
      results[key] = (await data.answer(datasetId, query, rules.get(datasetId))) ?? {
        error: 'NO_DATA_YET',
      }
    } catch (error) {
      if (!(error instanceof QueryProblem)) throw error
      results[key] = { error: 'BROKEN' }
    }
    // Let other visitors in between two heavy charts.
    await new Promise((resolve) => setImmediate(resolve))
  }
  return { results }
}
