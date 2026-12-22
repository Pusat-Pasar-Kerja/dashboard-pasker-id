import type { BundleField, ChartQuery, DatasetSchemaDto } from '@dashboard/shared'
import { querySchema, worksheetSaveSchema } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  completeQuery,
  emptyDraft,
  fitQuery,
  isKeyField,
  maySplit,
  measureOf,
  missingIn,
  mostMeasures,
  replaceDim,
  replaceMeasure,
  replaceSeries,
  retype,
  startDims,
  startFor,
  toInput,
} from './model'

const field = (id: string, more: Partial<BundleField>): BundleField => ({
  id,
  dataset_id: '1',
  key: `kolom_${id}`,
  label: `Kolom ${id}`,
  label_en: null,
  type: 'TEXT',
  role: 'DIMENSION',
  aggregation: 'NONE',
  format: {},
  description: null,
  description_en: null,
  ...more,
})
const schema = (...fields: BundleField[]): DatasetSchemaDto => ({
  id: '1',
  name: 'Lowongan Contoh',
  name_en: null,
  source_label: 'Contoh',
  source_label_en: null,
  classification: 'TERBATAS',
  fields: Object.fromEntries(fields.map((f) => [f.id, f])),
  related: [],
  is_people: false,
  min_cell_size: 0,
  exact_people: false,
  stamp: { as_of: null, refreshed_at: null },
})
const query = (more: Partial<ChartQuery>): ChartQuery => ({
  dims: [],
  measures: [],
  filters: [],
  ...more,
})

describe('what a chart needs', () => {
  it('turns the second column of a table into colours, and back', () => {
    const table = query({
      dims: [{ field: '1' }, { field: '2' }, { field: '3' }],
      measures: [{ field: null, agg: 'COUNT' }],
    })
    const bars = fitQuery('BAR', table)
    expect(bars.dims).toEqual([{ field: '1' }])
    expect(bars.series).toEqual({ field: '2' })
    expect(fitQuery('TABLE', bars)).toMatchObject({ dims: [{ field: '1' }, { field: '2' }] })
    expect(fitQuery('TABLE', bars).series).toBeUndefined()
  })

  it('keeps one figure when there are colours, and a valid order', () => {
    const several = query({
      dims: [{ field: '1' }],
      series: { field: '2' },
      measures: [
        { field: '3', agg: 'SUM' },
        { field: '4', agg: 'SUM' },
      ],
      sort: { by: 'VALUE', dir: 'DESC', measure: 1 },
    })
    const bars = fitQuery('BAR', several)
    expect(bars.measures).toHaveLength(1)
    expect(bars.sort?.measure).toBe(0)
    expect(mostMeasures('BAR', bars)).toBe(1)
    expect(maySplit('BAR', { ...several, series: null })).toBe(false)
    expect(fitQuery('SCATTER', several).measures).toHaveLength(2)
    expect(querySchema.safeParse(bars).success).toBe(true)
  })

  it('says what is missing', () => {
    const draft = { ...emptyDraft, dataset_id: '1' }
    expect(missingIn(emptyDraft)).toBe('dataset')
    expect(missingIn(draft)).toBe('category')
    expect(missingIn({ ...draft, chart_type: 'TABLE' })).toBe('column')
    const one = query({ dims: [{ field: '1' }], measures: [{ field: null, agg: 'COUNT' }] })
    expect(missingIn({ ...draft, query: one })).toBeNull()
    expect(missingIn({ ...draft, query: one, chart_type: 'HEATMAP' })).toBe('split')
    expect(missingIn({ ...draft, query: one, chart_type: 'COMBO' })).toBe('figures')
  })
})

describe('the first picture', () => {
  it('ranks names by the first figure that is added up', () => {
    const start = startFor(
      schema(
        field('1', { type: 'DATE' }),
        field('2', {}),
        field('3', { type: 'INTEGER', role: 'MEASURE', aggregation: 'SUM' }),
      ),
    )
    expect(start).toMatchObject({
      chart_type: 'BAR_HORIZONTAL',
      query: {
        dims: [{ field: '2' }],
        measures: [{ field: '3', agg: 'SUM' }],
        sort: { by: 'VALUE', dir: 'DESC' },
        limit: { count: 10 },
      },
    })
    expect(querySchema.safeParse(start.query).success).toBe(true)
  })

  it('shows time as a line, and counts rows when nothing can be added up', () => {
    expect(startFor(schema(field('1', { type: 'DATE' })))).toMatchObject({
      chart_type: 'LINE',
      query: { dims: [{ field: '1', grain: 'MONTH' }], measures: [{ field: null, agg: 'COUNT' }] },
    })
    expect(startFor(schema()).chart_type).toBe('KPI')
  })
})

/** Vacancies the way they come in: keys first, then dates and names. */
const vacancies = schema(
  field('1', { key: 'id_lowongan', label: 'ID Lowongan', type: 'INTEGER' }),
  field('2', { key: 'kode_kbli', label: 'Kode KBLI' }),
  field('3', { key: 'tanggal_tayang', label: 'Tanggal Tayang', type: 'DATE' }),
  field('4', { key: 'nama_jabatan', label: 'Nama Jabatan' }),
  field('5', { key: 'provinsi', label: 'Provinsi', label_en: 'Province' }),
  field('6', {
    key: 'jumlah',
    label: 'Jumlah Lowongan',
    type: 'INTEGER',
    role: 'MEASURE',
    aggregation: 'SUM',
  }),
)
const DAY = { field: '3', grain: 'MONTH' }

describe('the first columns of a chart', () => {
  it('tell keys from names', () => {
    const isKey = (key: string, label: string, label_en: string | null = null) =>
      isKeyField(field('1', { key, label, label_en }))
    expect(isKey('id_lowongan', 'ID Lowongan')).toBe(true)
    expect(isKey('id_pemberi_kerja', 'ID Pemberi Kerja')).toBe(true)
    expect(isKey('kode_kbli', 'Kode KBLI')).toBe(true)
    expect(isKey('no_urut', 'No. Urut')).toBe(true)
    expect(isKey('nomor', 'Nomor Lowongan')).toBe(true)
    expect(isKey('nik', 'NIK')).toBe(true)
    expect(isKey('provinsi_id', 'Provinsi')).toBe(true)
    expect(isKey('kolom_9', 'Kolom 9', 'Vacancy ID')).toBe(true)
    expect(isKey('provinsi', 'Provinsi', 'Province')).toBe(false)
    expect(isKey('kondisi_fisik', 'Kondisi Fisik')).toBe(false)
    expect(isKey('identitas', 'Identitas Perusahaan')).toBe(false)
    expect(isKey('nomenklatur', 'Nomenklatur Jabatan')).toBe(false)
  })

  it('start lines and periods with a date, and the rest with a name', () => {
    expect(startFor(vacancies)).toMatchObject({
      chart_type: 'BAR_HORIZONTAL',
      query: { dims: [{ field: '4' }], measures: [{ field: '6', agg: 'SUM' }] },
    })
    for (const type of ['LINE', 'AREA', 'KPI'] as const) {
      expect(startDims(type, vacancies), type).toEqual([DAY])
    }
    for (const type of ['BAR', 'DONUT', 'TREEMAP', 'TABLE', 'COMBO'] as const) {
      expect(startDims(type, vacancies), type).toEqual([{ field: '4' }])
    }
    expect(startDims('MAP', vacancies)).toEqual([{ field: '5' }])
    // Without a name, a line through time; without a date, a period stays empty.
    const keysAndDates = schema(
      vacancies.fields['1'] as BundleField,
      vacancies.fields['3'] as BundleField,
    )
    expect(startFor(keysAndDates).chart_type).toBe('LINE')
    expect(startDims('BAR', keysAndDates)).toEqual([DAY])
    expect(startDims('KPI', schema(vacancies.fields['4'] as BundleField))).toEqual([])
  })

  it('change along with the kind of chart until somebody chooses them', () => {
    const start = startFor(vacancies).query
    const line = retype(vacancies, 'BAR_HORIZONTAL', 'LINE', start)
    expect(line.dims).toEqual([DAY])
    expect(line.sort).toMatchObject({ by: 'LABEL', dir: 'ASC' })
    expect(line.limit ?? null).toBeNull()
    const back = retype(vacancies, 'LINE', 'BAR', line)
    expect(back.dims).toEqual([{ field: '4' }])
    expect(back).toMatchObject({ sort: { by: 'VALUE', dir: 'DESC' }, limit: { count: 10 } })
    expect(retype(vacancies, 'BAR', 'KPI', back).dims).toEqual([DAY])
    // A column somebody chose stays.
    const chosen = { ...start, dims: [{ field: '5' }] }
    expect(retype(vacancies, 'BAR_HORIZONTAL', 'LINE', chosen).dims).toEqual([{ field: '5' }])
    expect(querySchema.safeParse(line).success).toBe(true)
    expect(querySchema.safeParse(back).success).toBe(true)
  })
})

describe('changing a column in its place', () => {
  const name = vacancies.fields['4'] as BundleField
  const province = vacancies.fields['5'] as BundleField
  const day = vacancies.fields['3'] as BundleField

  it('keeps the order of a category of the same kind, and orders another kind its own way', () => {
    const ranked = query({
      dims: [{ field: '4' }, { field: '1' }],
      measures: [{ field: '6', agg: 'SUM' }],
      sort: { by: 'VALUE', dir: 'ASC', measure: 0 },
    })
    const same = replaceDim('TABLE', ranked, 0, province, name)
    expect(same.dims).toEqual([{ field: '5' }, { field: '1' }])
    expect(same.sort).toEqual(ranked.sort)
    const dated = replaceDim('BAR', ranked, 0, day, name)
    expect(dated.dims[0]).toEqual(DAY)
    expect(dated.sort).toMatchObject({ by: 'LABEL', dir: 'ASC' })
    // The second place leaves the order alone.
    expect(replaceDim('TABLE', ranked, 1, province, undefined).sort).toEqual(ranked.sort)
  })

  it('forgets an order of the old members when the colours change', () => {
    const split = query({
      series: { field: '4' },
      series_sort: { by: 'CUSTOM', dir: 'ASC', order: ['Operator'] },
    } as Partial<ChartQuery>)
    const next = replaceSeries(split, province)
    expect(next.series).toEqual({ field: '5' })
    expect(next.series_sort).toBeUndefined()
  })

  it('keeps how a figure is shown, but not the name of the old one', () => {
    const shown = query({
      measures: [
        {
          field: '6',
          agg: 'SUM',
          label: 'Lowongan',
          label_en: 'Vacancies',
          format: { decimals: 1 },
          calc: 'PERCENT_OF_TOTAL',
          axis: 'RIGHT',
          mark: 'LINE',
        },
      ],
    })
    const next = replaceMeasure(shown, 0, vacancies.fields['1'] as BundleField)
    expect(next.measures).toEqual([
      { field: '1', agg: 'COUNT_DISTINCT', calc: 'PERCENT_OF_TOTAL', axis: 'RIGHT', mark: 'LINE' },
    ])
    expect(replaceMeasure(shown, 0, null).measures[0]).toMatchObject({ field: null, agg: 'COUNT' })
  })
})

describe('counting', () => {
  it('counts the different values of a category written in numbers, never adds them up', () => {
    const employer = field('1', {
      key: 'id_pemberi_kerja',
      label: 'ID Pemberi Kerja',
      type: 'INTEGER',
    })
    expect(measureOf(employer)).toEqual({ field: '1', agg: 'COUNT_DISTINCT' })
    expect(measureOf({ ...employer, aggregation: 'SUM' }).agg).toBe('COUNT_DISTINCT')
    expect(measureOf(vacancies.fields['6'] as BundleField)).toEqual({ field: '6', agg: 'SUM' })
    const rate = field('7', { type: 'DECIMAL', role: 'MEASURE', aggregation: 'AVG' })
    expect(measureOf(rate).agg).toBe('AVG')
    expect(measureOf(null)).toEqual({ field: null, agg: 'COUNT' })
  })
})

describe('saving', () => {
  it('leaves unfinished filters out and passes the rules of the server', () => {
    const filters: ChartQuery['filters'] = [
      { field: '2', op: 'IN', values: [] },
      { field: '2', op: 'IN', values: ['Jawa Barat'] },
      { field: '2', op: 'CONTAINS', values: [''] },
      { field: '1', op: 'LAST', grain: 'MONTH', count: 12 },
    ]
    const asked = completeQuery(query({ measures: [{ field: null, agg: 'COUNT' }], filters }))
    expect(asked.filters).toHaveLength(2)
    const input = toInput({ ...emptyDraft, title: ' Contoh ', dataset_id: '1', query: asked })
    expect(input).toMatchObject({ title: 'Contoh', title_en: null, note: null })
    expect(worksheetSaveSchema.safeParse(input).success).toBe(true)
  })
})
