import type {
  BundleWorksheet,
  CanvasItem,
  ChartType,
  DashboardBundle,
  Locale,
  QueryResult,
  ResultDim,
  ResultMeasure,
} from '@dashboard/shared'
import { MemberColors } from '../charts/palette'
import type { ChartWords } from '../charts/shape'
import { createI18n } from '../i18n'
import type { ChartPicture } from '../board/paint'
import type { DeckInput } from '../board/save-slides'
import type { PlannedPage } from '../board/slide-plan'
import { dashboard } from './board'

/** A dashboard of two pages with every kind of chart, on made-up figures, for the slides. */

export const STAMP = { as_of: '2026-11-30', refreshed_at: '2026-12-01T02:00:00.000Z' }

const PROVINCE: ResultDim = {
  field: '11',
  label: 'Provinsi',
  label_en: 'Province',
  type: 'TEXT',
  grain: null,
}
const MONTH: ResultDim = {
  field: '13',
  label: 'Bulan',
  label_en: 'Month',
  type: 'DATE',
  grain: 'MONTH',
}

const measure = (label: string, more: Partial<ResultMeasure> = {}): ResultMeasure => ({
  label,
  label_en: null,
  agg: 'SUM',
  field: '12',
  calc: null,
  format: {},
  additive: true,
  ...more,
})

function answer(
  dims: ResultDim[],
  rows: [key: string, ...figures: (number | null)[]][],
  measures: ResultMeasure[] = [measure('Jumlah Orang')],
): QueryResult {
  return {
    dims,
    has_series: false,
    measures,
    rows: rows.map(([key, ...figures]) => ({ d: dims.length ? [key] : [], m: figures })),
    totals: measures.map((_, i) => rows.reduce((sum, [, ...row]) => sum + (row[i] ?? 0), 0)),
    members: rows.length,
    masked: 0,
    truncated: false,
    source_rows: rows.length,
    stamp: STAMP,
  }
}

const worksheet = (
  id: string,
  title: string,
  type: ChartType,
  more: Partial<BundleWorksheet> = {},
): BundleWorksheet => ({
  id,
  dataset_id: '1',
  title,
  title_en: null,
  subtitle: null,
  subtitle_en: null,
  note: null,
  note_en: null,
  chart_type: type,
  query: { dims: [{ field: '11' }], measures: [{ field: '12', agg: 'SUM' }], filters: [] },
  style: {},
  ...more,
})

export const place = (
  type: CanvasItem['type'],
  key: string,
  y: number,
  worksheet_id: string | null = null,
): CanvasItem => ({
  type,
  worksheet_id,
  file_id: null,
  config: { key },
  layout: { lg: { x: 0, y, w: 12, h: 6 } },
})

const base = dashboard()
const filter = base.pages[0]?.items[0] as CanvasItem

export const sheets: Record<string, BundleWorksheet> = {
  '7': worksheet('7', 'Jumlah Orang yang Dicari', 'KPI', {
    query: { dims: [], measures: [{ field: '12', agg: 'SUM' }], filters: [] },
  }),
  '8': worksheet('8', 'Lowongan per Provinsi', 'TABLE'),
  '20': worksheet('20', 'Lowongan Menurut Provinsi', 'BAR', { subtitle: 'Semua jabatan' }),
  '21': worksheet('21', 'Lowongan per Bulan', 'LINE', { note: 'Februari belum dilaporkan.' }),
  '22': worksheet('22', 'Bagian Tiap Provinsi', 'DONUT'),
  '23': worksheet('23', 'Peta Lowongan', 'MAP'),
  '24': worksheet('24', 'Sebaran Lowongan', 'HEATMAP'),
  '25': worksheet('25', 'Lowongan dan Pelamar', 'COMBO', {
    query: {
      dims: [{ field: '11' }],
      measures: [
        { field: '12', agg: 'SUM', mark: 'BAR' },
        { field: '12', agg: 'COUNT', mark: 'LINE', axis: 'RIGHT' },
      ],
      filters: [],
    },
  }),
  '26': worksheet('26', 'Peringkat Provinsi', 'BAR_HORIZONTAL'),
  '27': worksheet('27', 'Lowongan Sepanjang Tahun', 'AREA'),
  '28': worksheet('28', 'Grafik yang Gagal', 'BAR'),
  '29': worksheet('29', 'Lowongan Bulan Ini', 'KPI', {
    query: {
      dims: [{ field: '13', grain: 'MONTH' }],
      measures: [{ field: '12', agg: 'SUM' }],
      filters: [],
    },
    style: { kpi: { value: 'LAST', compare: true, spark: true, good: 'UP' } },
  }),
}

export const bundle: DashboardBundle = {
  ...base,
  pages: [
    {
      key: 'ringkasan',
      title: 'Ringkasan',
      title_en: 'Summary',
      items: [
        filter,
        place('TEXT', 'pembuka', 2),
        place('WORKSHEET', 'jumlah', 4, '7'),
        place('WORKSHEET', 'jumlah-dua', 4, '7'),
        place('WORKSHEET', 'jumlah-bulan', 4, '29'),
        place('WORKSHEET', 'batang', 10, '20'),
        place('WORKSHEET', 'garis', 16, '21'),
        place('WORKSHEET', 'cincin', 22, '22'),
        place('WORKSHEET', 'tabel', 28, '8'),
        place('WORKSHEET', 'peta', 34, '23'),
        place('BUTTON', 'tombol', 40),
        place('IMAGE', 'gambar', 42),
      ],
    },
    {
      key: 'rincian',
      title: 'Rincian',
      title_en: 'Details',
      items: [
        place('WORKSHEET', 'panas', 0, '24'),
        place('WORKSHEET', 'kombinasi', 6, '25'),
        place('WORKSHEET', 'mendatar', 12, '26'),
        place('WORKSHEET', 'luas', 18, '27'),
        place('WORKSHEET', 'gagal', 24, '28'),
        place('WORKSHEET', 'jumlah-lagi', 30, '7'),
      ],
    },
  ],
  worksheets: { ...base.worksheets, ...sheets },
}

/** The figures of every place on the pages; null where the chart could not be loaded. */
export const figures: Record<string, QueryResult | null> = {
  jumlah: answer([], [['', 24]]),
  'jumlah-dua': answer([], [['', 1_250_000]]),
  'jumlah-lagi': answer([], [['', 17]]),
  'jumlah-bulan': answer(
    [MONTH],
    [
      ['2026-08', 410],
      ['2026-09', 380],
      ['2026-10', 450],
      ['2026-11', 495],
    ],
  ),
  batang: answer(
    [PROVINCE],
    [
      ['Bali', 10],
      ['Riau', null],
      ['Banten', 7],
    ],
  ),
  garis: answer(
    [MONTH],
    [
      ['2026-01', 12],
      ['2026-03', 15],
      ['2026-04', 18],
    ],
  ),
  cincin: answer(
    [PROVINCE],
    [
      ['Bali', 50],
      ['Riau', 30],
      ['Banten', 20],
    ],
  ),
  tabel: answer(
    [PROVINCE],
    Array.from({ length: 40 }, (_, i): [string, number] => [`Daerah ${i + 1}`, 400 - i]),
  ),
  peta: answer([PROVINCE], [['Bali', 10]]),
  panas: answer([PROVINCE], [['Bali', 10]]),
  kombinasi: answer(
    [PROVINCE],
    [
      ['Bali', 10, 120],
      ['Riau', 4, 80],
    ],
    [measure('Lowongan'), measure('Pelamar', { agg: 'COUNT' })],
  ),
  mendatar: answer(
    [PROVINCE],
    [
      ['Bali', 10],
      ['Riau', 4],
      ['Banten', 7],
    ],
  ),
  luas: answer(
    [MONTH],
    [
      ['2026-01', 3],
      ['2026-02', 5],
      ['2026-03', 4],
    ],
  ),
  gagal: null,
}

export const words: ChartWords = {
  none: 'Tanpa Keterangan',
  other: 'Lainnya',
  hidden: 'Tidak Ditampilkan',
  yes: 'Ya',
  no: 'Tidak',
  rows: 'Jumlah Baris',
  total: 'Total',
}

/** A dot of one pixel stands in for the pictures only a browser draws. */
export const DOT =
  'image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

export function pagesOf(locale: Locale): PlannedPage[] {
  return bundle.pages.map((page) => {
    const answers = new Map<string, ChartPicture>()
    for (const item of page.items) {
      const sheet = item.worksheet_id ? bundle.worksheets[item.worksheet_id] : undefined
      if (!sheet) continue
      const result = figures[item.config.key] ?? null
      answers.set(item.config.key, {
        title: locale === 'en' ? (sheet.title_en ?? sheet.title) : sheet.title,
        subtitle: sheet.subtitle,
        worksheet: sheet,
        result,
        ...(!result && { problem: 'Grafik ini belum bisa dimuat.' }),
      })
    }
    return { page, answers }
  })
}

export const boardOf = (filtered = true): DeckInput['board'] => ({
  bundle,
  state: { filters: filtered ? { provinsi: { values: ['Bali', 'Riau'] } } : {}, clicks: {} },
  stamps: { '1': STAMP },
  palette: 'PASKER',
  colors: new MemberColors(),
  fieldName: (id) => id,
})

/** The whole dashboard as a deck's input, in one language. */
export function deckInput(locale: Locale = 'id', cover = true): DeckInput {
  return {
    board: boardOf(),
    pages: pagesOf(locale),
    locale,
    words,
    t: createI18n(locale).t,
    cover,
  }
}
