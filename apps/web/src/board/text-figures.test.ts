import type { BundleWorksheet, QueryResult, ResultDim, ResultRow } from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import type { ChartWords } from '../charts/shape'
import {
  figureMark,
  figureProblem,
  figureWords,
  fillFigures,
  marksIn,
  nextFigureId,
  readFigure,
  withoutFigure,
} from './text-figures'

const t = ((key: string, values?: { amount?: string }) =>
  values?.amount === undefined ? key : `${key}:${values.amount}`) as unknown as TFunction
const words: ChartWords = {
  none: 'Tanpa Keterangan',
  other: 'Lainnya',
  hidden: 'Tidak Ditampilkan',
  yes: 'Ya',
  no: 'Tidak',
  rows: 'Jumlah Baris',
  total: 'Total',
}

const month: ResultDim = {
  field: '12',
  label: 'Bulan',
  label_en: 'Month',
  type: 'DATE',
  grain: 'MONTH',
}
const province: ResultDim = {
  field: '11',
  label: 'Provinsi',
  label_en: 'Province',
  type: 'TEXT',
  grain: null,
}

/** Made-up vacancies; every figure here is invented. */
const answer = (dims: ResultDim[], rows: ResultRow[], more: Partial<QueryResult> = {}) =>
  ({
    dims,
    has_series: false,
    measures: [
      {
        label: 'Jumlah Lowongan',
        label_en: null,
        agg: 'SUM',
        field: '13',
        calc: null,
        format: {},
        additive: true,
      },
    ],
    rows,
    totals: [rows.reduce((sum, row) => sum + (row.m[0] ?? 0), 0)],
    members: rows.length,
    masked: 0,
    truncated: false,
    source_rows: 40,
    stamp: { as_of: null, refreshed_at: null },
    ...more,
  }) as QueryResult

const months = answer(
  [month],
  [
    { d: ['2026-01'], m: [1200] },
    { d: ['2026-02'], m: [1250] },
    { d: ['2026-03'], m: [1300] },
  ],
)
const provinces = answer(
  [province],
  [
    { d: ['Bali'], m: [480] },
    { d: ['Aceh'], m: [1520] },
    { d: [null], m: [9000] },
    { d: ['Papua Tengah'], m: [null], x: 1 },
    { d: ['Beberapa'], m: [20000], o: 1 },
  ],
)

describe('the figure of a text', () => {
  it('is the total of the chart, or the newest period of a key figure card', () => {
    expect(readFigure('VALUE', months, {}, 'id', words, t)).toBe('3.750')
    expect(readFigure('VALUE', months, { kpi: { value: 'LAST' } }, 'id', words, t)).toBe('1.300')
    expect(readFigure('VALUE', months, { kpi: { value: 'LAST' } }, 'en', words, t)).toBe('1,300')
  })

  it('says how the last period moved against the one before', () => {
    expect(readFigure('CHANGE', months, {}, 'id', words, t)).toBe('board.figure.up:4,0%')
    const fell = answer(
      [month],
      [
        { d: ['2026-02'], m: [1000] },
        { d: ['2026-03'], m: [987] },
      ],
    )
    expect(readFigure('CHANGE', fell, {}, 'id', words, t)).toBe('board.figure.down:1,3%')
    expect(readFigure('CHANGE', fell, {}, 'en', words, t)).toBe('board.figure.down:1.3%')
    const same = answer(
      [month],
      [
        { d: ['2026-02'], m: [1000] },
        { d: ['2026-03'], m: [1000] },
      ],
    )
    expect(readFigure('CHANGE', same, {}, 'id', words, t)).toBe('board.figure.same')
  })

  it('takes the newest period by its date, whatever order the bars are in', () => {
    const sorted = answer(
      [month],
      [
        { d: ['2026-03'], m: [1300] },
        { d: ['2026-01'], m: [1200] },
        { d: ['2026-02'], m: [1250] },
      ],
    )
    expect(readFigure('CHANGE', sorted, {}, 'id', words, t)).toBe('board.figure.up:4,0%')
  })

  it('has no change without two periods, a period before of zero, or periods at all', () => {
    const one = answer([month], [{ d: ['2026-03'], m: [1300] }])
    expect(readFigure('CHANGE', one, {}, 'id', words, t)).toBeNull()
    const zero = answer(
      [month],
      [
        { d: ['2026-02'], m: [0] },
        { d: ['2026-03'], m: [5] },
      ],
    )
    expect(readFigure('CHANGE', zero, {}, 'id', words, t)).toBeNull()
    expect(readFigure('CHANGE', provinces, {}, 'id', words, t)).toBeNull()
  })

  it('names the highest real member: never "Tanpa Keterangan", "Lainnya" or a hidden group', () => {
    expect(readFigure('TOP_NAME', provinces, {}, 'id', words, t)).toBe('Aceh')
    expect(readFigure('TOP_VALUE', provinces, {}, 'id', words, t)).toBe('1.520')
    expect(readFigure('TOP_NAME', months, {}, 'id', words, t)).toBe('Maret 2026')
    expect(readFigure('TOP_NAME', months, {}, 'en', words, t)).toBe('March 2026')
  })

  it('is missing, not zero, when the selection holds nothing', () => {
    const empty = answer([province], [], { source_rows: 0, totals: [null] })
    for (const show of ['VALUE', 'CHANGE', 'TOP_NAME', 'TOP_VALUE'] as const) {
      expect(readFigure(show, empty, {}, 'id', words, t)).toBeNull()
    }
    const hidden = answer([province], [{ d: ['Bali'], m: [null], x: 1 }], { totals: [null] })
    expect(readFigure('TOP_NAME', hidden, {}, 'id', words, t)).toBeNull()
    expect(readFigure('VALUE', hidden, {}, 'id', words, t)).toBeNull()
  })

  it('says what is going on while it is asked, and when it cannot be shown', () => {
    const figure = { id: 1, worksheet_id: '7', show: 'VALUE' as const }
    const worksheet = { style: {} } as BundleWorksheet
    const say = (data: Parameters<typeof figureWords>[2]['data'], isError = false) =>
      figureWords(figure, worksheet, { data, isError }, 'id', words, t)
    expect(say(undefined)).toBe('board.figure.loading')
    expect(say(undefined, true)).toBe('board.figure.unavailable')
    expect(say({ error: 'NO_DATA_YET' })).toBe('chart.noValue')
    expect(say({ error: 'NOT_ALLOWED' })).toBe('board.figure.unavailable')
    expect(say(months)).toBe('3.750')
    const people = {
      ...answer([province], []),
      stamp: { as_of: null, refreshed_at: null, people: { min: 10, rounded: true } },
    }
    expect(say({ ...people, source_rows: 0, totals: [null] })).toBe('chart.noValuePeople')
    // The chart is no longer part of the dashboard.
    expect(figureWords(figure, undefined, { data: months, isError: false }, 'id', words, t)).toBe(
      'board.figure.unavailable',
    )
  })
})

describe('what a chart can give a text', () => {
  const fields = {
    '11': { type: 'TEXT' as const },
    '12': { type: 'DATE' as const },
  } as unknown as Parameters<typeof figureProblem>[2] extends infer D
    ? D extends { fields: infer F }
      ? F
      : never
    : never
  const chart = (query: Partial<BundleWorksheet['query']>) => ({
    query: { dims: [], measures: [], filters: [], ...query } as BundleWorksheet['query'],
  })
  const dataset = { fields }

  it('always has a main figure', () => {
    expect(figureProblem('VALUE', chart({}), dataset)).toBeNull()
  })

  it('has a change only along periods, and names only along one list', () => {
    const byMonth = chart({ dims: [{ field: '12', grain: 'MONTH' }] })
    const byDay = chart({ dims: [{ field: '12' }] })
    const byProvince = chart({ dims: [{ field: '11' }] })
    const byMonthOfYear = chart({ dims: [{ field: '12', grain: 'MONTH_OF_YEAR' }] })
    expect(figureProblem('CHANGE', byMonth, dataset)).toBeNull()
    expect(figureProblem('CHANGE', byDay, dataset)).toBeNull()
    expect(figureProblem('CHANGE', byProvince, dataset)).toBe('TIME')
    expect(figureProblem('CHANGE', byMonthOfYear, dataset)).toBe('TIME')
    expect(figureProblem('TOP_NAME', byProvince, dataset)).toBeNull()
    expect(figureProblem('TOP_VALUE', byMonth, dataset)).toBeNull()
  })

  it('has neither on a chart split by a colour field, or of two categories', () => {
    const split = chart({ dims: [{ field: '12', grain: 'MONTH' }], series: { field: '11' } })
    const two = chart({ dims: [{ field: '11' }, { field: '12', grain: 'MONTH' }] })
    expect(figureProblem('CHANGE', split, dataset)).toBe('TIME')
    expect(figureProblem('TOP_NAME', split, dataset)).toBe('NAMES')
    expect(figureProblem('TOP_NAME', two, dataset)).toBe('NAMES')
    expect(figureProblem('TOP_NAME', chart({}), dataset)).toBe('NAMES')
  })
})

describe('the marks of figures in a text', () => {
  it('get their figure, and stay as typed without one', () => {
    const text = `Ada ${figureMark(1)} lowongan, ${figureMark(2)} dari bulan lalu. {angka-7}`
    expect(marksIn(text)).toEqual([1, 2, 7])
    const filled = fillFigures(
      text,
      new Map([
        [1, '3.750'],
        [2, 'naik 4%'],
      ]),
    )
    expect(filled).toBe('Ada 3.750 lowongan, naik 4% dari bulan lalu. {angka-7}')
    expect(fillFigures(text, new Map())).toBe(text)
  })

  it('go with their figure from both languages, without leaving double spaces', () => {
    const config = {
      text: `Ada ${figureMark(1)} lowongan dan ${figureMark(2)} pencari kerja.`,
      text_en: `${figureMark(2)} job seekers and ${figureMark(1)} vacancies.`,
      figures: [
        { id: 1, worksheet_id: '7', show: 'VALUE' as const },
        { id: 2, worksheet_id: '8', show: 'VALUE' as const },
      ],
    }
    expect(withoutFigure(config, 2)).toEqual({
      text: `Ada ${figureMark(1)} lowongan dan pencari kerja.`,
      text_en: `job seekers and ${figureMark(1)} vacancies.`,
      figures: [{ id: 1, worksheet_id: '7', show: 'VALUE' }],
    })
    expect(withoutFigure({ text: figureMark(1), figures: [config.figures[0]!] }, 1)).toEqual({
      text: '',
      text_en: undefined,
      figures: undefined,
    })
  })

  it('keep their numbers: a new figure never takes the number of a removed one', () => {
    expect(nextFigureId([])).toBe(1)
    expect(
      nextFigureId([
        { id: 1, worksheet_id: '7', show: 'VALUE' },
        { id: 4, worksheet_id: '7', show: 'CHANGE' },
      ]),
    ).toBe(5)
  })
})
