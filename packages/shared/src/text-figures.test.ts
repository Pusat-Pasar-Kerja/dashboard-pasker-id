import { describe, expect, it } from 'vitest'
import { mapItemConfigIds, type ContentIds } from './content-file.js'
import {
  askKeySchema,
  canvasItemSchema,
  itemConfigSchema,
  type BundleDataset,
  type BundleWorksheet,
  type CanvasItem,
  type DashboardBundle,
} from './content.js'
import {
  chartQueryFor,
  EMPTY_STATE,
  figureKey,
  figureQueryFor,
  figureWorksheets,
  readFigureKey,
} from './runtime.js'
import { batchQuerySchema, itemsQuerySchema } from './schemas.js'

/** Made-up data: vacancies per province and month. */
const dataset: BundleDataset = {
  id: '1',
  name: 'Lowongan Contoh',
  name_en: null,
  source_label: 'Contoh',
  source_label_en: null,
  classification: 'TERBUKA',
  fields: Object.fromEntries(
    ['provinsi', 'bulan'].map((key, i) => [
      `1${i + 1}`,
      {
        id: `1${i + 1}`,
        dataset_id: '1',
        key,
        label: key,
        label_en: null,
        type: key === 'bulan' ? ('DATE' as const) : ('TEXT' as const),
        role: 'DIMENSION' as const,
        aggregation: 'NONE' as const,
        format: {},
        description: null,
        description_en: null,
      },
    ]),
  ),
}
const worksheet: BundleWorksheet = {
  id: '7',
  dataset_id: '1',
  title: 'Lowongan per Bulan',
  title_en: null,
  subtitle: null,
  subtitle_en: null,
  note: null,
  note_en: null,
  chart_type: 'LINE',
  query: {
    dims: [{ field: '12', grain: 'MONTH' }],
    measures: [{ field: null, agg: 'COUNT' }],
    filters: [{ field: '11', op: 'NOT_NULL' }],
  },
  style: {},
}
const item = (key: string, type: CanvasItem['type'], config: Partial<CanvasItem['config']>) => ({
  type,
  worksheet_id: type === 'WORKSHEET' ? '7' : null,
  file_id: null,
  config: { key, ...config },
  layout: { lg: { x: 0, y: 0, w: 6, h: 4 } },
})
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
          targets: [{ dataset: '1', field: '11' }],
          all_pages: true,
        }),
        item('wilayah', 'FILTER', { targets: [{ dataset: '1', field: '11' }], exclude: ['teks'] }),
        item('grafik', 'WORKSHEET', {}),
        item('teks', 'TEXT', {
          text: 'Lowongan bulan ini {angka-1}, {angka-3} dari bulan lalu.',
          figures: [
            { id: 1, worksheet_id: '7', show: 'VALUE' },
            { id: 3, worksheet_id: '7', show: 'CHANGE' },
          ],
        }),
      ],
    },
    {
      key: 'dua',
      title: 'Dua',
      title_en: null,
      items: [
        item('ringkas', 'TEXT', { figures: [{ id: 1, worksheet_id: '9', show: 'TOP_NAME' }] }),
      ],
    },
  ],
  worksheets: { '7': worksheet },
  datasets: { '1': dataset },
}

describe('a figure in a text', () => {
  it('is asked for by the key of its text and its own number', () => {
    expect(figureKey('teks', 3)).toBe('teks~3')
    expect(readFigureKey('teks~3')).toEqual({ item: 'teks', id: 3 })
    for (const key of ['teks', 'teks~0', 'teks~100', 'Teks~1', '~1', 'teks~1~2']) {
      expect(readFigureKey(key)).toBeNull()
    }
  })

  it('travels in the same requests as the charts', () => {
    for (const key of ['grafik', 'teks~1', 'teks~99']) {
      expect(askKeySchema.safeParse(key).success).toBe(true)
    }
    for (const key of ['teks~0', 'teks~', 'teks 1', '../teks~1']) {
      expect(askKeySchema.safeParse(key).success).toBe(false)
    }
    expect(itemsQuerySchema.safeParse({ items: ['grafik', 'teks~1'] }).success).toBe(true)
    const question = { key: 'teks~1', dataset_id: '1', query: worksheet.query }
    expect(batchQuerySchema.safeParse({ questions: [question] }).success).toBe(true)
  })

  it('asks what its chart asks, with the filters that reach the text', () => {
    const state = {
      ...EMPTY_STATE,
      filters: { provinsi: { values: ['Bali'] }, wilayah: { values: ['Aceh'] } },
    }
    const found = figureQueryFor(bundle, 'teks~3', state)
    expect(found?.figure).toEqual({ id: 3, worksheet_id: '7', show: 'CHANGE' })
    expect(found?.dataset_id).toBe('1')
    // "wilayah" leaves the text out, so its figures too; the chart itself gets both.
    expect(found?.query.filters.slice(1)).toEqual([{ field: '11', op: 'IN', values: ['Bali'] }])
    expect(chartQueryFor(bundle, 'grafik', state)?.query.filters.slice(1)).toEqual([
      { field: '11', op: 'IN', values: ['Bali'] },
      { field: '11', op: 'IN', values: ['Aceh'] },
    ])
  })

  it('follows a click on a chart of its page', () => {
    const state = {
      ...EMPTY_STATE,
      clicks: { grafik: { field: '12', grain: 'MONTH' as const, values: ['2026-03'] } },
    }
    expect(figureQueryFor(bundle, 'teks~1', state)?.query.filters.slice(1)).toEqual([
      { field: '12', grain: 'MONTH', op: 'IN', values: ['2026-03'] },
    ])
  })

  it('asks nothing for a figure, a text or a chart that is not there', () => {
    expect(figureQueryFor(bundle, 'teks~2', EMPTY_STATE)).toBeNull()
    expect(figureQueryFor(bundle, 'grafik~1', EMPTY_STATE)).toBeNull()
    expect(figureQueryFor(bundle, 'hilang~1', EMPTY_STATE)).toBeNull()
    // The chart of "ringkas" is not part of the dashboard.
    expect(figureQueryFor(bundle, 'ringkas~1', EMPTY_STATE)).toBeNull()
    expect(figureQueryFor(bundle, 'teks', EMPTY_STATE)).toBeNull()
  })

  it('brings its chart along with the dashboard', () => {
    expect(figureWorksheets(bundle.pages)).toEqual(['7', '9'])
  })

  it('has a number of its own inside its text', () => {
    const twice = item('teks', 'TEXT', {
      figures: [
        { id: 1, worksheet_id: '7', show: 'VALUE' },
        { id: 1, worksheet_id: '7', show: 'TOP_NAME' },
      ],
    })
    expect(canvasItemSchema.safeParse(twice).success).toBe(false)
    expect(canvasItemSchema.safeParse(bundle.pages[0]?.items[3]).success).toBe(true)
    const many = Array.from({ length: 21 }, (_, i) => ({
      id: i + 1,
      worksheet_id: '7',
      show: 'VALUE' as const,
    }))
    expect(itemConfigSchema.safeParse({ key: 'teks', figures: many }).success).toBe(false)
    expect(
      itemConfigSchema.safeParse({ key: 'teks', figures: [{ id: 1, worksheet_id: '7' }] }).success,
    ).toBe(false)
  })

  it('names its chart in a content file, and gets the chart of the new place back', () => {
    const ids: ContentIds = {
      dataset: (id) => `data-${id}`,
      field: (id) => `kolom-${id}`,
      worksheet: (id) => (id === '7' ? 'grafik-lowongan' : id === 'grafik-lowongan' ? '70' : id),
      dashboard: (id) => id,
      picture: (id) => id,
    }
    const config = bundle.pages[0]?.items[3]?.config
    const named = mapItemConfigIds(config, ids)
    expect(named?.figures?.map((f) => f.worksheet_id)).toEqual([
      'grafik-lowongan',
      'grafik-lowongan',
    ])
    expect(mapItemConfigIds(named, ids)?.figures?.map((f) => f.worksheet_id)).toEqual(['70', '70'])
    expect(named?.text).toBe(config?.text)
  })
})
