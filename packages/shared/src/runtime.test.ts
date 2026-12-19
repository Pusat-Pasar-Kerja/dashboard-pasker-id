import { describe, expect, it } from 'vitest'
import type {
  BundleDataset,
  BundleWorksheet,
  CanvasItem,
  DashboardBundle,
  DashboardState,
} from './index.js'
import { chartQueryFor, cleanState, EMPTY_STATE, optionsQueryFor } from './runtime.js'

const dataset = (id: string, ...keys: string[]): BundleDataset => ({
  id,
  name: `Data ${id}`,
  name_en: null,
  source_label: 'Contoh',
  source_label_en: null,
  classification: 'TERBUKA',
  fields: Object.fromEntries(
    keys.map((key, i) => [
      `${id}${i + 1}`,
      {
        id: `${id}${i + 1}`,
        dataset_id: id,
        key,
        label: key,
        label_en: null,
        type: 'TEXT' as const,
        role: 'DIMENSION' as const,
        aggregation: 'NONE' as const,
        format: {},
        description: null,
        description_en: null,
      },
    ]),
  ),
})
const worksheet = (id: string, datasetId: string, field: string): BundleWorksheet => ({
  id,
  dataset_id: datasetId,
  title: `Grafik ${id}`,
  title_en: null,
  subtitle: null,
  subtitle_en: null,
  note: null,
  note_en: null,
  chart_type: 'BAR',
  query: {
    dims: [{ field }],
    measures: [{ field: null, agg: 'COUNT' }],
    filters: [{ field, op: 'NOT_NULL' }],
  },
  style: {},
})
const item = (
  key: string,
  type: CanvasItem['type'],
  config: Partial<CanvasItem['config']>,
  worksheet_id: string | null = null,
): CanvasItem => ({
  type,
  worksheet_id,
  file_id: null,
  config: { key, ...config },
  layout: { lg: { x: 0, y: 0, w: 6, h: 6 } },
})

/** Vacancies (data 1) and job seekers (data 2) both know the province, under other numbers. */
const bundle: DashboardBundle = {
  kind: 'DASHBOARD',
  title: 'Contoh',
  title_en: null,
  description: null,
  description_en: null,
  banner_file_id: null,
  theme: {},
  interaction: {},
  pages: [
    {
      key: 'satu',
      title: 'Satu',
      title_en: null,
      items: [
        item('provinsi', 'FILTER', {
          targets: [
            { dataset: '1', field: '11' },
            { dataset: '2', field: '22' },
          ],
          exclude: ['tetap'],
          all_pages: true,
        }),
        item('jabatan', 'FILTER', {
          targets: [{ dataset: '1', field: '12' }],
          cascade: true,
          default: { values: ['Kasir'] },
        }),
        item('lowongan', 'WORKSHEET', {}, '7'),
        item('pencaker', 'WORKSHEET', {}, '8'),
        item('tetap', 'WORKSHEET', { click: false }, '7'),
      ],
    },
    {
      key: 'dua',
      title: 'Dua',
      title_en: null,
      items: [item('halaman-dua', 'WORKSHEET', {}, '7')],
    },
  ],
  worksheets: { '7': worksheet('7', '1', '11'), '8': worksheet('8', '2', '21') },
  datasets: { '1': dataset('1', 'provinsi', 'jabatan'), '2': dataset('2', 'umur', 'provinsi') },
}

const choose = (parts: Partial<DashboardState>): DashboardState => ({ ...EMPTY_STATE, ...parts })
/** What the page adds to the chart's own filter. */
const added = (key: string, state: DashboardState) =>
  chartQueryFor(bundle, key, state)?.query.filters.slice(1)

describe('what a filter reaches', () => {
  const bali = choose({ filters: { provinsi: { values: ['Bali'] }, jabatan: { values: [] } } })

  it('is every chart that has the column, in its own data', () => {
    expect(added('lowongan', bali)).toEqual([{ field: '11', op: 'IN', values: ['Bali'] }])
    expect(added('pencaker', bali)).toEqual([{ field: '22', op: 'IN', values: ['Bali'] }])
  })

  it('leaves out the charts that were excluded', () => {
    expect(added('tetap', bali)).toEqual([])
  })

  it('goes to other pages only when it is meant for all of them', () => {
    expect(added('halaman-dua', EMPTY_STATE)).toEqual([])
    expect(added('halaman-dua', bali)).toEqual([{ field: '11', op: 'IN', values: ['Bali'] }])
  })

  it('starts with its default, which a reader can empty', () => {
    expect(added('lowongan', EMPTY_STATE)).toEqual([{ field: '12', op: 'IN', values: ['Kasir'] }])
    expect(added('lowongan', choose({ filters: { jabatan: { values: [] } } }))).toEqual([])
  })

  it('narrows the choices of another filter when that one asks for it', () => {
    expect(optionsQueryFor(bundle, 'jabatan', bali)?.query.filters).toEqual([
      { field: '11', op: 'IN', values: ['Bali'] },
    ])
    expect(optionsQueryFor(bundle, 'provinsi', EMPTY_STATE)?.query.filters).toEqual([])
    expect(optionsQueryFor(bundle, 'lowongan', EMPTY_STATE)).toBeNull()
  })
})

describe('a click in a chart', () => {
  const click = choose({
    filters: { jabatan: { values: [] } },
    clicks: { lowongan: { field: '11', values: ['Riau'] } },
  })

  it('filters its neighbours, never itself, also across data', () => {
    expect(added('lowongan', click)).toEqual([])
    expect(added('tetap', click)).toEqual([{ field: '11', op: 'IN', values: ['Riau'] }])
    expect(added('pencaker', click)).toEqual([{ field: '22', op: 'IN', values: ['Riau'] }])
    expect(added('halaman-dua', click)).toEqual([])
  })
})

describe('choices that come from an address', () => {
  it('are kept only when the dashboard knows them', () => {
    const asked = choose({
      page: 'tiga',
      filters: { provinsi: { values: ['Bali'] }, lowongan: { values: ['x'] }, lain: {} },
      clicks: {
        lowongan: { field: '12', values: ['Kasir'] },
        tetap: { field: '11', values: ['Bali'] },
        pencaker: { field: '21', values: ['25–29'] },
      },
    })
    expect(cleanState(bundle, asked)).toEqual({
      filters: { provinsi: { values: ['Bali'] } },
      clicks: { pencaker: { field: '21', values: ['25–29'] } },
    })
  })
})
