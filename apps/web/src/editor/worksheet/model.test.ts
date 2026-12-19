import type { BundleField, ChartQuery, DatasetSchemaDto } from '@dashboard/shared'
import { querySchema, worksheetSaveSchema } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  completeQuery,
  emptyDraft,
  fitQuery,
  maySplit,
  missingIn,
  mostMeasures,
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
