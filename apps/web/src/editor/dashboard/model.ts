import {
  figureWorksheets,
  freePlace,
  moveBox,
  topPlace,
  type Box,
  type BundleDataset,
  type BundleField,
  type BundleWorksheet,
  type CanvasItem,
  type CanvasPage,
  type ChartType,
  type ContentBundle,
  type DashboardBundle,
  type DashboardInteraction,
  type DashboardSaveInput,
  type DashboardTheme,
  type FilterControl,
  type ItemConfig,
  type ItemType,
} from '@dashboard/shared'
import { isDateField, isNumberField } from '../worksheet/model'
import { fewestRows, MOST_ROWS } from './moves'

/** A dashboard while it is being put together. */
export interface DashboardDraft {
  title: string
  title_en: string
  description: string
  description_en: string
  banner_file_id: string | null
  theme: DashboardTheme
  interaction: DashboardInteraction
  pages: CanvasPage[]
}

/** The charts and data it is made of; they only ever grow while the editor is open. */
export interface Parts {
  worksheets: Record<string, BundleWorksheet>
  datasets: Record<string, BundleDataset>
}

export const emptyDashboard = (pageTitle: string): DashboardDraft => ({
  title: '',
  title_en: '',
  description: '',
  description_en: '',
  banner_file_id: null,
  theme: {},
  interaction: {},
  pages: [{ key: 'halaman-1', title: pageTitle, title_en: null, items: [] }],
})

export const draftOfDashboard = (bundle: DashboardBundle): DashboardDraft => ({
  title: bundle.title,
  title_en: bundle.title_en ?? '',
  description: bundle.description ?? '',
  description_en: bundle.description_en ?? '',
  banner_file_id: bundle.banner_file_id,
  theme: bundle.theme,
  interaction: bundle.interaction,
  pages: bundle.pages,
})

const orNull = (text: string) => text.trim() || null

export const toDashboardInput = (draft: DashboardDraft): DashboardSaveInput => ({
  title: draft.title.trim(),
  title_en: orNull(draft.title_en),
  description: orNull(draft.description),
  description_en: orNull(draft.description_en),
  banner_file_id: draft.banner_file_id,
  theme: draft.theme,
  interaction: draft.interaction,
  pages: draft.pages.map((page) => ({
    ...page,
    title: page.title.trim(),
    title_en: orNull(page.title_en ?? ''),
  })),
})

export const toBundle = (draft: DashboardDraft, parts: Parts): DashboardBundle => ({
  kind: 'DASHBOARD',
  title: draft.title,
  title_en: draft.title_en || null,
  description: draft.description || null,
  description_en: draft.description_en || null,
  banner_file_id: draft.banner_file_id,
  theme: draft.theme,
  interaction: draft.interaction,
  pages: draft.pages,
  worksheets: parts.worksheets,
  datasets: parts.datasets,
})

// ---------------------------------------------------------------------------- names

const NAMES: Record<ItemType | 'PAGE', string> = {
  WORKSHEET: 'grafik',
  FILTER: 'saringan',
  TEXT: 'teks',
  IMAGE: 'gambar',
  BUTTON: 'tombol',
  ROWS: 'tabel-rinci',
  PAGE: 'halaman',
}

/** A name nothing on this dashboard has: links and filters refer to it, so it never changes. */
export function newKey(pages: CanvasPage[], kind: ItemType | 'PAGE'): string {
  const taken = new Set(pages.flatMap((page) => [page.key, ...page.items.map((i) => i.config.key)]))
  let number = 1
  while (taken.has(`${NAMES[kind]}-${number}`)) number += 1
  return `${NAMES[kind]}-${number}`
}

// ---------------------------------------------------------------------------- things on a page

/** Width and height a new thing starts with; a table needs the whole width for its columns. */
export function startSize(type: ItemType, chart?: ChartType): { w: number; h: number } {
  if (type === 'WORKSHEET') {
    return chart === 'KPI' ? { w: 3, h: 4 } : chart === 'TABLE' ? { w: 12, h: 9 } : { w: 6, h: 9 }
  }
  if (type === 'FILTER') return { w: 3, h: 2 }
  if (type === 'TEXT') return { w: 12, h: 2 }
  if (type === 'IMAGE') return { w: 4, h: 6 }
  // Ten rows with their search and pages; the page grows it further when needed.
  if (type === 'ROWS') return { w: 12, h: 14 }
  return { w: 3, h: 2 }
}

const onPage = (
  draft: DashboardDraft,
  pageKey: string,
  next: (items: CanvasItem[]) => CanvasItem[],
): DashboardDraft => ({
  ...draft,
  pages: draft.pages.map((page) =>
    page.key === pageKey ? { ...page, items: next(page.items) } : page,
  ),
})

export type NewItem = Pick<CanvasItem, 'type'> &
  Partial<Pick<CanvasItem, 'worksheet_id' | 'file_id'>> & {
    config?: Omit<ItemConfig, 'key'>
    size: { w: number; h: number }
  }

/** In the order a reader meets them, so the keyboard and screen readers go the same way. */
const inReadingOrder = (items: CanvasItem[]) =>
  [...items].sort((a, b) => a.layout.lg.y - b.layout.lg.y || a.layout.lg.x - b.layout.lg.x)

/**
 * A place for one more thing. Filters go to the top, beside the other filters and buttons
 * there, because readers choose before they read; everything else takes the first free place.
 */
function placeNew(items: CanvasItem[], type: ItemType, w: number, h: number) {
  if (type === 'FILTER') {
    return topPlace(
      items.map((i) => ({ box: i.layout.lg, top: i.type === 'FILTER' || i.type === 'BUTTON' })),
      w,
      h,
    )
  }
  const boxes = items.map((i) => i.layout.lg)
  return { box: freePlace(boxes, w, h), boxes }
}

/** Puts things in free places of a page (filters at the top), and says what they are called. */
export function addItems(
  draft: DashboardDraft,
  pageKey: string,
  list: NewItem[],
): { draft: DashboardDraft; keys: string[] } {
  let next = draft
  const keys: string[] = []
  for (const { size, config, ...item } of list) {
    const key = newKey(next.pages, item.type)
    keys.push(key)
    next = onPage(next, pageKey, (items) => {
      const { box, boxes } = placeNew(items, item.type, size.w, size.h)
      // What moved down lets tablet and phone follow the new arrangement, as after a drag.
      const moved = items.map((old, i) => {
        const lg = boxes[i] ?? old.layout.lg
        return lg === old.layout.lg ? old : { ...old, layout: { lg } }
      })
      return inReadingOrder([
        ...moved,
        {
          worksheet_id: null,
          file_id: null,
          ...item,
          config: { ...config, key },
          layout: { lg: box },
        },
      ])
    })
  }
  return { draft: next, keys }
}

export const changeItem = (
  draft: DashboardDraft,
  key: string,
  next: (item: CanvasItem) => CanvasItem,
): DashboardDraft => ({
  ...draft,
  pages: draft.pages.map((page) =>
    page.items.some((item) => item.config.key === key)
      ? { ...page, items: page.items.map((item) => (item.config.key === key ? next(item) : item)) }
      : page,
  ),
})

/** Settings left empty are taken out, so "as usual" is never stored. */
export const changeConfig = (
  draft: DashboardDraft,
  key: string,
  change: Partial<ItemConfig>,
): DashboardDraft =>
  changeItem(draft, key, (item) => ({
    ...item,
    config: Object.fromEntries(
      Object.entries({ ...item.config, ...change }).filter(
        ([, value]) => value !== undefined && value !== '',
      ),
    ) as ItemConfig,
  }))

/** Nothing may point at something that is gone: exclusions, "Putar", and page buttons. */
function tidy(draft: DashboardDraft): DashboardDraft {
  const items = new Map(draft.pages.flatMap((p) => p.items.map((i) => [i.config.key, i] as const)))
  const pages = new Set(draft.pages.map((page) => page.key))
  const { play_filter: play } = draft.interaction
  return {
    ...draft,
    interaction:
      play && items.get(play)?.type !== 'FILTER'
        ? { ...draft.interaction, play_filter: null }
        : draft.interaction,
    pages: draft.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => {
        const { exclude, page: target, ...rest } = item.config
        const kept = exclude?.filter((key) => items.has(key))
        const lost = target !== undefined && !pages.has(target)
        if (!lost && kept?.length === exclude?.length) return item
        return {
          ...item,
          config: {
            ...rest,
            ...(kept && kept.length > 0 && { exclude: kept }),
            ...(target !== undefined && !lost && { page: target }),
          },
        }
      }),
    })),
  }
}

export const removeItem = (draft: DashboardDraft, key: string): DashboardDraft =>
  tidy({
    ...draft,
    pages: draft.pages.map((page) => ({
      ...page,
      items: page.items.filter((item) => item.config.key !== key),
    })),
  })

/** The same thing once more, below the first free place. */
export function copyItem(
  draft: DashboardDraft,
  pageKey: string,
  key: string,
): { draft: DashboardDraft; keys: string[] } {
  const item = draft.pages.flatMap((p) => p.items).find((i) => i.config.key === key)
  if (!item) return { draft, keys: [] }
  const { key: _key, ...config } = item.config
  const { w, h } = item.layout.lg
  return addItems(draft, pageKey, [
    {
      type: item.type,
      worksheet_id: item.worksheet_id,
      file_id: item.file_id,
      config,
      size: { w, h },
    },
  ])
}

/**
 * New places after dragging. Tablet and phone follow the laptop again: places somebody made
 * by hand for another arrangement would not fit this one.
 */
export const placeItems = (
  draft: DashboardDraft,
  pageKey: string,
  boxes: ReadonlyMap<string, Box>,
): DashboardDraft =>
  onPage(draft, pageKey, (items) =>
    items
      .map((item) => ({ ...item, layout: { lg: boxes.get(item.config.key) ?? item.layout.lg } }))
      .sort((a, b) => a.layout.lg.y - b.layout.lg.y || a.layout.lg.x - b.layout.lg.x),
  )

/** The row a thing stands in on a laptop: everything that starts at the same height. */
export function rowOf(items: readonly CanvasItem[], key: string): CanvasItem[] {
  const chosen = items.find((item) => item.config.key === key)
  return chosen ? items.filter((item) => item.layout.lg.y === chosen.layout.lg.y) : []
}

/**
 * "Samakan Tinggi": everything in the row of `key` becomes as tall as the tallest of them,
 * and what stands below moves down to make room.
 */
export function sameHeight(draft: DashboardDraft, pageKey: string, key: string): DashboardDraft {
  const page = draft.pages.find((p) => p.key === pageKey)
  const row = page ? rowOf(page.items, key) : []
  if (!page || row.length < 2) return draft
  const tallest = Math.min(MOST_ROWS, Math.max(...row.map((item) => item.layout.lg.h)))
  let boxes = new Map(page.items.map((item) => [item.config.key, item.layout.lg]))
  for (const item of row) {
    const box = boxes.get(item.config.key)
    const h = Math.max(fewestRows(item.type), tallest)
    if (box && box.h !== h) boxes = moveBox(boxes, item.config.key, { ...box, h })
  }
  return placeItems(draft, pageKey, boxes)
}

// ---------------------------------------------------------------------------- pages

export function addPage(
  draft: DashboardDraft,
  title: string,
): { draft: DashboardDraft; key: string } {
  const key = newKey(draft.pages, 'PAGE')
  return {
    key,
    draft: { ...draft, pages: [...draft.pages, { key, title, title_en: null, items: [] }] },
  }
}

export const changePage = (
  draft: DashboardDraft,
  key: string,
  change: Partial<Pick<CanvasPage, 'title' | 'title_en'>>,
): DashboardDraft => ({
  ...draft,
  pages: draft.pages.map((page) => (page.key === key ? { ...page, ...change } : page)),
})

export const removePage = (draft: DashboardDraft, key: string): DashboardDraft =>
  draft.pages.length < 2
    ? draft
    : tidy({ ...draft, pages: draft.pages.filter((page) => page.key !== key) })

// ---------------------------------------------------------------------------- filters

/** Datasets the charts of this dashboard use, in the order they appear. */
export function usedDatasets(draft: Pick<DashboardDraft, 'pages'>, parts: Parts): BundleDataset[] {
  const ids = new Set<string>()
  for (const page of draft.pages) {
    for (const item of page.items) {
      const worksheet = item.worksheet_id ? parts.worksheets[item.worksheet_id] : undefined
      if (worksheet) ids.add(worksheet.dataset_id)
    }
  }
  // A filter reaches the figures in texts too, so their data counts as used.
  for (const id of figureWorksheets(draft.pages)) {
    const worksheet = parts.worksheets[id]
    if (worksheet) ids.add(worksheet.dataset_id)
  }
  return [...ids].flatMap((id) => (parts.datasets[id] ? [parts.datasets[id]] : []))
}

/** The same column in every dataset that has it: one filter for all charts. */
export function targetsFor(
  datasets: BundleDataset[],
  first: string,
  field: BundleField,
  grain?: NonNullable<ItemConfig['targets']>[number]['grain'],
): NonNullable<ItemConfig['targets']> {
  const others = datasets.flatMap((dataset) => {
    if (dataset.id === first) return []
    const same = Object.values(dataset.fields).find(
      (f) => f.key === field.key && f.type === field.type,
    )
    return same ? [{ dataset: dataset.id, field: same.id }] : []
  })
  return [{ dataset: first, field: field.id }, ...others].map((target) => ({
    ...target,
    ...(grain && { grain }),
  }))
}

/** Ways of choosing that suit this kind of field. */
export const controlsFor = (field: BundleField): FilterControl[] =>
  isDateField(field)
    ? ['DATE_RANGE', 'SELECT', 'SLIDER', 'BUTTONS']
    : isNumberField(field)
      ? ['SELECT', 'SLIDER', 'BUTTONS', 'SEARCH']
      : ['SELECT', 'SEARCH', 'BUTTONS', 'SLIDER']

/** Choosing from a list needs whole periods; a date range works with days. */
export const needsGrain = (field: BundleField, control: FilterControl) =>
  isDateField(field) && control !== 'DATE_RANGE'

/** What a saved chart brings to a dashboard. */
export const partsOf = (bundle: ContentBundle): Parts =>
  bundle.kind === 'WORKSHEET'
    ? { worksheets: { [bundle.worksheet.id]: bundle.worksheet }, datasets: bundle.datasets }
    : { worksheets: {}, datasets: {} }

/** Add what a chart brings along: its definition and its data. */
export function withParts(parts: Parts, more: Parts): Parts {
  const datasets = { ...parts.datasets }
  for (const [id, dataset] of Object.entries(more.datasets)) {
    const known = datasets[id]
    datasets[id] = known ? { ...dataset, fields: { ...known.fields, ...dataset.fields } } : dataset
  }
  return { worksheets: { ...parts.worksheets, ...more.worksheets }, datasets }
}

/** Whether everything on it is finished: the server refuses pages without a name. */
export function missingInDashboard(draft: DashboardDraft): 'title' | 'page' | null {
  if (!draft.title.trim()) return 'title'
  return draft.pages.some((page) => !page.title.trim()) ? 'page' : null
}
