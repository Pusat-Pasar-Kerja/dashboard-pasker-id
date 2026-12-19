import {
  overlaps,
  slideDashboard,
  worksheetAsDashboard,
  type ContentBundle,
  type DashboardBundle,
  type DashboardState,
  type ItemsAnswer,
  type ItemsQueryInput,
  type QueryResult,
} from '@dashboard/shared'

export type AskItems = (body: ItemsQueryInput) => Promise<ItemsAnswer>

/** One line of the report at the end. */
export interface PageCheck {
  title: string
  page: string
  charts: number
  filters: number
  problems: string[]
}

const isFigures = (answer: ItemsAnswer['results'][string] | undefined): answer is QueryResult =>
  Boolean(answer && 'rows' in answer)

/** Opens every page the way a visitor does, then tries every filter on it once. */
export async function checkContent(bundle: ContentBundle, ask: AskItems): Promise<PageCheck[]> {
  if (bundle.kind === 'WORKSHEET') return checkDashboard(worksheetAsDashboard(bundle), ask)
  if (bundle.kind === 'DASHBOARD') return checkDashboard(bundle, ask)
  const checks: PageCheck[] = []
  for (const slide of bundle.slides) {
    const opened = slideDashboard(bundle, slide.key)
    if (!opened) continue
    const pages = { ...opened, pages: opened.pages.filter((p) => isOpen(p.key, slide.state)) }
    const found = await checkDashboard(
      pages,
      (body) => ask({ ...body, slide: slide.key }),
      slide.state,
    )
    checks.push(
      ...found.map((check) => ({ ...check, title: bundle.title, page: slide.title ?? slide.key })),
    )
  }
  return checks
}

const isOpen = (key: string, state: DashboardState) => !state.page || state.page === key

async function checkDashboard(
  bundle: DashboardBundle,
  ask: AskItems,
  state: DashboardState = { filters: {}, clicks: {} },
): Promise<PageCheck[]> {
  const checks: PageCheck[] = []
  for (const page of bundle.pages) {
    const problems: string[] = []
    const places = page.items.map((item) => ({ key: item.config.key, box: item.layout.lg }))
    places.forEach((a, i) => {
      for (const b of places.slice(i + 1)) {
        if (overlaps(a.box, b.box)) problems.push(`${a.key} and ${b.key} overlap`)
      }
    })
    const keysOf = (type: 'WORKSHEET' | 'FILTER') =>
      page.items.filter((item) => item.type === type).map((item) => item.config.key)
    const charts = keysOf('WORKSHEET')
    const filters = keysOf('FILTER')
    const { results } = await ask({ items: [...charts, ...filters], state })
    for (const key of [...charts, ...filters]) {
      const answer = results[key]
      if (!isFigures(answer)) problems.push(`${key}: ${answer?.error ?? 'no answer'}`)
      else if (answer.rows.length === 0) problems.push(`${key}: empty`)
      else if (answer.rows.every((row) => row.m.every((value) => value === null)))
        if (answer.measures.length > 0) problems.push(`${key}: no figures`)
    }
    for (const key of filters) {
      const item = page.items.find((i) => i.config.key === key)
      const members = results[key]
      if (!isFigures(members)) continue
      const choice = members.rows[0]?.d[0]
      if (choice === undefined) continue
      const isDates = item?.config.control === 'DATE_RANGE'
      const narrowed = await ask({
        items: charts,
        state: {
          filters: { ...state.filters, [key]: isDates ? { from: choice } : { values: [choice] } },
          clicks: {},
        },
      })
      for (const chart of charts) {
        const answer = narrowed.results[chart]
        if (!isFigures(answer)) problems.push(`${chart} with ${key}: ${answer?.error}`)
      }
      const figures = (answer: ItemsAnswer['results'][string] | undefined) =>
        JSON.stringify(isFigures(answer) && [answer.rows, answer.totals])
      // The first day changes nothing in a range that is open at the end.
      if (!isDates && charts.every((c) => figures(results[c]) === figures(narrowed.results[c])))
        problems.push(`${key}: changes nothing`)
    }
    checks.push({
      title: bundle.title,
      page: page.title,
      charts: charts.length,
      filters: filters.length,
      problems,
    })
  }
  return checks
}
