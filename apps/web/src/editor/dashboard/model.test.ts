import {
  dashboardSaveSchema,
  overlaps,
  type BundleDataset,
  type BundleField,
} from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  addItems,
  addPage,
  changeConfig,
  copyItem,
  emptyDashboard,
  newKey,
  placeItems,
  removeItem,
  removePage,
  rowOf,
  sameHeight,
  startSize,
  targetsFor,
  toDashboardInput,
  usedDatasets,
  withParts,
  type DashboardDraft,
  type NewItem,
} from './model'

const field = (id: string, dataset: string, key: string): BundleField => ({
  id,
  dataset_id: dataset,
  key,
  label: key,
  label_en: null,
  type: 'TEXT',
  role: 'DIMENSION',
  aggregation: 'NONE',
  format: {},
  description: null,
  description_en: null,
})
const dataset = (id: string, ...fields: BundleField[]): BundleDataset => ({
  id,
  name: `Data ${id}`,
  name_en: null,
  source_label: 'Contoh',
  source_label_en: null,
  classification: 'TERBUKA',
  fields: Object.fromEntries(fields.map((f) => [f.id, f])),
})

const start = (): DashboardDraft => {
  const { draft } = addItems({ ...emptyDashboard('Ringkasan'), title: 'Contoh' }, 'halaman-1', [
    { type: 'WORKSHEET', worksheet_id: '7', size: startSize('WORKSHEET') },
    { type: 'WORKSHEET', worksheet_id: '8', size: startSize('WORKSHEET') },
    {
      type: 'FILTER',
      config: { targets: [{ dataset: '1', field: '11' }], control: 'SELECT' },
      size: startSize('FILTER'),
    },
  ])
  return draft
}

const itemOf = (draft: DashboardDraft, key: string) =>
  draft.pages.flatMap((page) => page.items).find((item) => item.config.key === key)

describe('putting a dashboard together', () => {
  it('finds a free place and a name of its own for everything', () => {
    const draft = start()
    const items = draft.pages[0]?.items ?? []
    // In reading order: the filter went to the top.
    expect(items.map((item) => item.config.key)).toEqual(['saringan-1', 'grafik-1', 'grafik-2'])
    items.forEach((a, i) =>
      items.slice(i + 1).forEach((b) => expect(overlaps(a.layout.lg, b.layout.lg)).toBe(false)),
    )
    expect(dashboardSaveSchema.safeParse(toDashboardInput(draft)).success).toBe(true)
    expect(newKey(draft.pages, 'WORKSHEET')).toBe('grafik-3')
  })

  it('puts a new filter at the top, beside the filters already there', () => {
    const filter = (): NewItem => ({
      type: 'FILTER',
      config: { targets: [{ dataset: '1', field: '11' }], control: 'SELECT' },
      size: startSize('FILTER'),
    })
    let draft = start()
    expect(itemOf(draft, 'saringan-1')?.layout.lg).toEqual({ x: 0, y: 0, w: 3, h: 2 })
    // The charts moved down together and still stand side by side.
    expect(itemOf(draft, 'grafik-1')?.layout.lg).toEqual({ x: 0, y: 2, w: 6, h: 9 })
    expect(itemOf(draft, 'grafik-2')?.layout.lg).toEqual({ x: 6, y: 2, w: 6, h: 9 })
    draft = addItems(draft, 'halaman-1', [filter(), filter(), filter()]).draft
    expect(
      ['saringan-2', 'saringan-3', 'saringan-4'].map((k) => itemOf(draft, k)?.layout.lg),
    ).toEqual([
      { x: 3, y: 0, w: 3, h: 2 },
      { x: 6, y: 0, w: 3, h: 2 },
      { x: 9, y: 0, w: 3, h: 2 },
    ])
    // A fifth one opens the next row; the charts make room for it.
    draft = addItems(draft, 'halaman-1', [filter()]).draft
    expect(itemOf(draft, 'saringan-5')?.layout.lg).toEqual({ x: 0, y: 2, w: 3, h: 2 })
    expect(itemOf(draft, 'grafik-2')?.layout.lg).toEqual({ x: 6, y: 4, w: 6, h: 9 })
    expect(draft.pages[0]?.items.map((item) => item.config.key)).toEqual([
      'saringan-1',
      'saringan-2',
      'saringan-3',
      'saringan-4',
      'saringan-5',
      'grafik-1',
      'grafik-2',
    ])
  })

  it('lets what made room for a filter follow on tablet and phone', () => {
    const { draft } = addItems({ ...emptyDashboard('Ringkasan'), title: 'Contoh' }, 'halaman-1', [
      { type: 'WORKSHEET', worksheet_id: '7', size: startSize('WORKSHEET') },
    ])
    const own = {
      ...draft,
      pages: draft.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => ({
          ...item,
          layout: { ...item.layout, sm: { x: 0, y: 0, w: 4, h: 9 } },
        })),
      })),
    }
    const next = addItems(own, 'halaman-1', [
      { type: 'FILTER', config: { control: 'SELECT', targets: [] }, size: startSize('FILTER') },
    ]).draft
    expect(itemOf(next, 'grafik-1')?.layout).toEqual({ lg: { x: 0, y: 2, w: 6, h: 9 } })
  })

  it('gives a new table the whole width, and a figure a small card', () => {
    expect(startSize('WORKSHEET', 'TABLE')).toEqual({ w: 12, h: 9 })
    expect(startSize('WORKSHEET', 'KPI')).toEqual({ w: 3, h: 4 })
    expect(startSize('WORKSHEET', 'BAR')).toEqual({ w: 6, h: 9 })
    expect(startSize('WORKSHEET')).toEqual({ w: 6, h: 9 })
    const { draft } = addItems(start(), 'halaman-1', [
      { type: 'WORKSHEET', worksheet_id: '9', size: startSize('WORKSHEET', 'TABLE') },
    ])
    expect(itemOf(draft, 'grafik-3')?.layout.lg).toEqual({ x: 0, y: 11, w: 12, h: 9 })
  })

  it('never reuses a name that is still taken', () => {
    const without = removeItem(start(), 'grafik-1')
    expect(newKey(without.pages, 'WORKSHEET')).toBe('grafik-1')
    expect(copyItem(without, 'halaman-1', 'grafik-2').keys).toEqual(['grafik-1'])
  })

  it('leaves nothing pointing at what is gone', () => {
    let draft = changeConfig(start(), 'saringan-1', { exclude: ['grafik-1', 'grafik-2'] })
    const added = addPage(draft, 'Rincian')
    draft = addItems(added.draft, 'halaman-1', [
      { type: 'BUTTON', config: { action: 'PAGE', page: added.key }, size: startSize('BUTTON') },
    ]).draft
    draft = { ...draft, interaction: { play_filter: 'saringan-1', play_seconds: 2 } }

    const less = removeItem(draft, 'grafik-1')
    const config = (d: DashboardDraft, key: string) =>
      d.pages.flatMap((p) => p.items).find((i) => i.config.key === key)?.config
    expect(config(less, 'saringan-1')?.exclude).toEqual(['grafik-2'])
    expect(config(removeItem(less, 'grafik-2'), 'saringan-1')?.exclude).toBeUndefined()
    expect(removeItem(draft, 'saringan-1').interaction.play_filter).toBeNull()
    expect(config(removePage(draft, added.key), 'tombol-1')?.page).toBeUndefined()
    expect(removePage(removePage(draft, added.key), 'halaman-1').pages).toHaveLength(1)
  })

  it('lets tablet and phone follow a new arrangement', () => {
    const draft = start()
    const first = draft.pages[0]
    const item = itemOf(draft, 'grafik-1')
    if (!first || !item) throw new Error('empty')
    const withOwn = {
      ...draft,
      pages: [
        {
          ...first,
          items: [{ ...item, layout: { ...item.layout, sm: { x: 0, y: 0, w: 4, h: 5 } } }],
        },
      ],
    }
    const moved = placeItems(
      withOwn,
      'halaman-1',
      new Map([['grafik-1', { x: 3, y: 0, w: 6, h: 8 }]]),
    )
    expect(moved.pages[0]?.items[0]?.layout).toEqual({ lg: { x: 3, y: 0, w: 6, h: 8 } })
  })

  it('takes emptied settings out again', () => {
    const named = changeConfig(start(), 'grafik-1', { title: 'Judul', click: false })
    const back = changeConfig(named, 'grafik-1', { title: '', click: undefined })
    expect(itemOf(back, 'grafik-1')?.config).toEqual({ key: 'grafik-1' })
  })
})

describe('Samakan Tinggi', () => {
  // Three cards side by side at different heights, a chart below them, a filter beside it.
  const laid = (): DashboardDraft => {
    const draft = start()
    const first = draft.pages[0]
    if (!first) throw new Error('empty')
    const at: Record<string, { x: number; y: number; w: number; h: number }> = {
      'grafik-1': { x: 0, y: 0, w: 4, h: 4 },
      'grafik-2': { x: 4, y: 0, w: 4, h: 7 },
      'saringan-1': { x: 8, y: 0, w: 4, h: 2 },
    }
    const below = {
      ...first.items[0]!,
      config: { key: 'grafik-3' },
      layout: { lg: { x: 0, y: 7, w: 12, h: 6 } },
    }
    return {
      ...draft,
      pages: [
        {
          ...first,
          items: [
            ...first.items.map((item) => ({ ...item, layout: { lg: at[item.config.key]! } })),
            below,
          ],
        },
      ],
    }
  }
  const boxes = (draft: DashboardDraft) =>
    Object.fromEntries(
      (draft.pages[0]?.items ?? []).map((item) => [item.config.key, item.layout.lg]),
    )

  it('finds the row of a thing: what starts at the same height', () => {
    const items = laid().pages[0]?.items ?? []
    expect(
      rowOf(items, 'grafik-1')
        .map((item) => item.config.key)
        .sort(),
    ).toEqual(['grafik-1', 'grafik-2', 'saringan-1'])
    expect(rowOf(items, 'grafik-3').map((item) => item.config.key)).toEqual(['grafik-3'])
    expect(rowOf(items, 'tidak-ada')).toEqual([])
  })

  it('makes the row as tall as its tallest, and moves what is below down', () => {
    const next = boxes(sameHeight(laid(), 'halaman-1', 'saringan-1'))
    expect(next['grafik-1']).toEqual({ x: 0, y: 0, w: 4, h: 7 })
    expect(next['grafik-2']).toEqual({ x: 4, y: 0, w: 4, h: 7 })
    expect(next['saringan-1']).toEqual({ x: 8, y: 0, w: 4, h: 7 })
    expect(next['grafik-3']).toEqual({ x: 0, y: 7, w: 12, h: 6 })
    // Nothing overlaps afterwards.
    const all = Object.values(next)
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)))
  })

  it('pushes the next row down when the tallest reaches into it', () => {
    const draft = laid()
    const tall = placeItems(
      draft,
      'halaman-1',
      new Map(
        (draft.pages[0]?.items ?? []).map((item) => [
          item.config.key,
          item.config.key === 'grafik-2' ? { x: 4, y: 0, w: 4, h: 10 } : item.layout.lg,
        ]),
      ),
    )
    const next = boxes(sameHeight(tall, 'halaman-1', 'grafik-1'))
    expect(next['grafik-1']?.h).toBe(10)
    expect(next['grafik-3']?.y).toBe(10)
  })

  it('leaves a thing alone that has nothing beside it', () => {
    const draft = laid()
    expect(sameHeight(draft, 'halaman-1', 'grafik-3')).toBe(draft)
  })
})

describe('filters over several datasets', () => {
  const one = dataset('1', field('11', '1', 'provinsi'), field('12', '1', 'jabatan'))
  const two = dataset('2', field('21', '2', 'provinsi'))

  it('reach the column of the same name everywhere', () => {
    const provinsi = one.fields['11'] as BundleField
    const jabatan = one.fields['12'] as BundleField
    expect(targetsFor([one, two], '1', provinsi)).toEqual([
      { dataset: '1', field: '11' },
      { dataset: '2', field: '21' },
    ])
    expect(targetsFor([one, two], '1', jabatan)).toEqual([{ dataset: '1', field: '12' }])
  })

  it('offer only data that is on the dashboard', () => {
    const worksheet = {
      id: '7',
      dataset_id: '2',
      title: 'A',
      title_en: null,
      subtitle: null,
      subtitle_en: null,
      note: null,
      note_en: null,
      chart_type: 'BAR' as const,
      query: { dims: [], measures: [], filters: [] },
      style: {},
    }
    const parts = withParts(
      { worksheets: {}, datasets: { '1': one } },
      { worksheets: { '7': worksheet }, datasets: { '2': two } },
    )
    expect(usedDatasets(start(), parts).map((d) => d.id)).toEqual(['2'])
  })
})
