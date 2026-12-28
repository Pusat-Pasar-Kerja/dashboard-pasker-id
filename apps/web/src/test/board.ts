import {
  chartQueryFor,
  figureQueryFor,
  optionsQueryFor,
  type BundleDataset,
  type BundleWorksheet,
  type CanvasItem,
  type ChartType,
  type DashboardBundle,
  type ItemsAnswer,
  type ItemsQueryInput,
  type PublicShareDto,
  type QueryResult,
} from '@dashboard/shared'

/** A small dashboard of made-up vacancies, and a server that really counts them. */

const ROWS: [province: string, people: number][] = [
  ['Bali', 10],
  ['Riau', 5],
  ['Riau', 2],
  ['Banten', 7],
]
const PROVINCE = '11'
const PEOPLE = '12'
const STAMP = { as_of: '2026-11-30', refreshed_at: '2026-12-01T02:00:00.000Z' }

const dataset: BundleDataset = {
  id: '1',
  name: 'Lowongan Contoh',
  name_en: null,
  source_label: 'Sumber Contoh',
  source_label_en: null,
  classification: 'TERBUKA',
  fields: {
    [PROVINCE]: {
      id: PROVINCE,
      dataset_id: '1',
      key: 'provinsi',
      label: 'Provinsi',
      label_en: 'Province',
      type: 'TEXT',
      role: 'DIMENSION',
      aggregation: 'NONE',
      format: {},
      description: null,
      description_en: null,
    },
    [PEOPLE]: {
      id: PEOPLE,
      dataset_id: '1',
      key: 'jumlah',
      label: 'Jumlah Orang',
      label_en: 'People',
      type: 'INTEGER',
      role: 'MEASURE',
      aggregation: 'SUM',
      format: {},
      description: null,
      description_en: null,
    },
  },
}

const worksheet = (id: string, title: string, type: ChartType): BundleWorksheet => ({
  id,
  dataset_id: '1',
  title,
  title_en: null,
  subtitle: null,
  subtitle_en: null,
  note: null,
  note_en: null,
  chart_type: type,
  query: {
    dims: type === 'KPI' ? [] : [{ field: PROVINCE }],
    measures: [{ field: PEOPLE, agg: 'SUM' }],
    filters: [],
  },
  style: {},
})

const item = (
  type: CanvasItem['type'],
  config: CanvasItem['config'],
  y: number,
  worksheet_id: string | null = null,
): CanvasItem => ({
  type,
  worksheet_id,
  file_id: null,
  config,
  layout: { lg: { x: 0, y, w: 12, h: 6 } },
})

export const dashboard = (more: Partial<DashboardBundle> = {}): DashboardBundle => ({
  kind: 'DASHBOARD',
  title: 'Lowongan Contoh 2026',
  title_en: 'Sample Vacancies 2026',
  description: null,
  description_en: null,
  banner_file_id: null,
  theme: {},
  interaction: {},
  pages: [
    {
      key: 'ringkasan',
      title: 'Ringkasan',
      title_en: null,
      items: [
        item(
          'FILTER',
          { key: 'provinsi', targets: [{ dataset: '1', field: PROVINCE }], all_pages: true },
          0,
        ),
        item('WORKSHEET', { key: 'jumlah' }, 6, '7'),
        item('WORKSHEET', { key: 'tabel' }, 12, '8'),
      ],
    },
    {
      key: 'rincian',
      title: 'Rincian',
      title_en: null,
      items: [item('WORKSHEET', { key: 'jumlah-lagi' }, 0, '7')],
    },
  ],
  worksheets: {
    '7': worksheet('7', 'Jumlah Orang yang Dicari', 'KPI'),
    '8': worksheet('8', 'Lowongan per Provinsi', 'TABLE'),
  },
  datasets: { '1': dataset },
  ...more,
})

export const publicDashboard = (more: Partial<PublicShareDto> = {}): PublicShareDto => ({
  slug: 'lowongan-contoh',
  short_code: 'K7QM',
  kind: 'DASHBOARD',
  bundle: dashboard(),
  toolbar: ['UNDO', 'REDO', 'RESET', 'SHARE'],
  sizing: { code: 'AUTO', ratio: null, height: null, min: 320, max: null, fit: 'SCROLL' },
  locale: null,
  color_mode: 'AUTO',
  published_at: '2026-12-01T03:00:00.000Z',
  stamps: { '1': STAMP },
  short_url: 'https://situs.test/dashboard/K7QM',
  ...more,
})

/** Answers like the server: from the saved dashboard and the choices, never from a sent query. */
export function count(bundle: DashboardBundle, { items, state }: ItemsQueryInput): ItemsAnswer {
  const results: ItemsAnswer['results'] = {}
  for (const key of items) {
    const choices = { filters: {}, clicks: {}, ...state }
    const bound =
      chartQueryFor(bundle, key, choices) ??
      optionsQueryFor(bundle, key, choices) ??
      figureQueryFor(bundle, key, choices)
    if (!bound) continue
    const { dims, filters } = bound.query
    const rows = ROWS.filter(([name]) =>
      filters.every((filter) => filter.op !== 'IN' || filter.values?.includes(name)),
    )
    const sums = new Map<string, number>()
    for (const [name, people] of rows) sums.set(name, (sums.get(name) ?? 0) + people)
    const total = rows.reduce((sum, [, people]) => sum + people, 0)
    const measured = bound.query.measures.length > 0
    results[key] = {
      dims: dims.map(() => ({
        field: PROVINCE,
        label: 'Provinsi',
        label_en: 'Province',
        type: 'TEXT',
        grain: null,
      })),
      has_series: false,
      measures: measured
        ? [
            {
              label: 'Jumlah Orang',
              label_en: 'People',
              agg: 'SUM',
              field: PEOPLE,
              calc: null,
              format: {},
              additive: true,
            },
          ]
        : [],
      rows:
        dims.length > 0
          ? [...sums].sort().map(([name, people]) => ({ d: [name], m: measured ? [people] : [] }))
          : [{ d: [], m: [total] }],
      totals: measured ? [total] : [],
      members: sums.size,
      masked: 0,
      truncated: false,
      source_rows: rows.length,
      stamp: STAMP,
    } satisfies QueryResult
  }
  return { results }
}
