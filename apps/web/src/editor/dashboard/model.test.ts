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
  startSize,
  targetsFor,
  toDashboardInput,
  usedDatasets,
  withParts,
  type DashboardDraft,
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

describe('putting a dashboard together', () => {
  it('finds a free place and a name of its own for everything', () => {
    const draft = start()
    const items = draft.pages[0]?.items ?? []
    expect(items.map((item) => item.config.key)).toEqual(['grafik-1', 'grafik-2', 'saringan-1'])
    items.forEach((a, i) =>
      items.slice(i + 1).forEach((b) => expect(overlaps(a.layout.lg, b.layout.lg)).toBe(false)),
    )
    expect(dashboardSaveSchema.safeParse(toDashboardInput(draft)).success).toBe(true)
    expect(newKey(draft.pages, 'WORKSHEET')).toBe('grafik-3')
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
    const item = first?.items[0]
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
    expect(back.pages[0]?.items[0]?.config).toEqual({ key: 'grafik-1' })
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
