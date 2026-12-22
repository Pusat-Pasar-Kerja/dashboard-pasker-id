import { querySchema, type ChartList, type ChartQueryInput } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { listPage, runList } from '../src/engine/list.js'
import type { EngineData } from '../src/engine/select.js'
import { askOf, dataOf, pairs, type Source } from './support/engine.js'

/** "Lihat Semua": the whole list behind a chart that keeps only its largest members. */
const listOf = (
  on: EngineData,
  input: ChartQueryInput,
  ask: Partial<{ search: string; page: number; locale: 'id' | 'en' }> = {},
): ChartList =>
  listPage(runList(on, querySchema.parse(input)), { search: '', page: 1, locale: 'id', ...ask })

const rowsOf = (list: ChartList) => list.rows.map((r) => [r.r, ...r.d, ...r.m])

/** Made-up vacancies: 8 rows. */
const VACANCIES: Source = {
  provinsi: [
    ['Jawa Barat', 'Bali', 'Jawa Barat', 'Riau', 'Jawa Barat', 'Bali', null, 'Riau'],
    'TEXT',
  ],
  formasi: [['10', '5', '20', '1', '30', null, '4', '2'], 'INTEGER'],
  tanggal: [
    [
      '2026-01-10',
      '2026-01-20',
      '2026-02-05',
      '2026-02-28',
      '2026-03-01',
      '2026-03-31',
      '2026-03-31',
      null,
    ],
    'DATE',
  ],
}
const topTwo: ChartQueryInput = {
  dims: [{ field: '1' }],
  measures: [{ field: '2', agg: 'SUM' }],
  sort: { by: 'VALUE', dir: 'DESC' },
  limit: { count: 2 },
}

/** Rows of people, one per person: [member, colour, score] times a count. */
function persons(groups: [count: number, member: string, colour: string, score: number][]) {
  const rows = groups.flatMap(([count, ...values]) => Array.from({ length: count }, () => values))
  return dataOf(
    {
      provinsi: [rows.map((r) => r[0] as string), 'TEXT'],
      jenis: [rows.map((r) => r[1] as string), 'TEXT'],
      nilai: [rows.map((r) => String(r[2])), 'INTEGER'],
    },
    { column: null, min: 10 },
  )
}
/** By province and colour, ranked by the average score, the largest three named. */
const byScore = (count: number, other = false): ChartQueryInput => ({
  dims: [{ field: '1' }],
  series: { field: '2' },
  measures: [{ field: null }, { field: '3', agg: 'AVG' }],
  sort: { by: 'VALUE', dir: 'DESC', measure: 1 },
  limit: { count, other },
})

describe('the whole list behind a chart', () => {
  it('ranks every member as the chart does, with the same figures', () => {
    const on = dataOf(VACANCIES)
    const chart = askOf(on, topTwo)
    expect(pairs(chart)).toEqual([
      ['Jawa Barat', 60],
      ['Bali', 5],
    ])
    const list = listOf(on, topTwo)
    expect(rowsOf(list)).toEqual([
      [1, 'Jawa Barat', 60],
      [2, 'Bali', 5],
      [3, null, 4],
      [4, 'Riau', 3],
    ])
    expect(list).toMatchObject({ total: 4, members: 4, page: 1, masked: 0 })
    expect(list.totals).toEqual(chart.totals)
    // From the bottom: the smallest first, as the chart would keep them.
    const bottom = listOf(on, { ...topTwo, limit: { count: 2, from: 'BOTTOM' } })
    expect(bottom.rows.map((r) => r.d[0])).toEqual(['Riau', null, 'Bali', 'Jawa Barat'])
  })

  it('finds members by the name a reader sees, keeping their place', () => {
    const on = dataOf(VACANCIES)
    expect(rowsOf(listOf(on, topTwo, { search: '  RIA ' }))).toEqual([[4, 'Riau', 3]])
    const months = {
      ...topTwo,
      dims: [{ field: '3', grain: 'MONTH' as const }],
      measures: [{ field: null }],
    }
    expect(listOf(on, months, { search: 'mar' }).rows.map((r) => r.d[0])).toEqual(['2026-03'])
    expect(listOf(on, months, { search: 'mei' }).rows).toEqual([])
    const nothing = listOf(on, topTwo, { search: 'Papua' })
    expect(nothing).toMatchObject({ rows: [], total: 0, members: 4 })
  })

  it('comes in pages of fifty, the last one when asked for more', () => {
    const names = Array.from({ length: 120 }, (_, i) => `Jabatan ${String(i + 1).padStart(3, '0')}`)
    const on = dataOf({
      jabatan: [names, 'TEXT'],
      jumlah: [names.map((_, i) => String(1000 - i)), 'INTEGER'],
    })
    const many = { ...topTwo, limit: { count: 10 } }
    const second = listOf(on, many, { page: 2 })
    expect(second.rows).toHaveLength(50)
    expect(second.rows[0]).toMatchObject({ r: 51, d: ['Jabatan 051'], m: [950] })
    const late = listOf(on, many, { page: 99 })
    expect(late).toMatchObject({ page: 3, total: 120, page_size: 50 })
    expect(late.rows).toHaveLength(20)
    expect(listOf(on, many, { search: 'jabatan 11' }).rows.map((r) => r.r)).toEqual([
      110, 111, 112, 113, 114, 115, 116, 117, 118, 119,
    ])
  })
})

describe('the whole list about people', () => {
  /*
   * Ranked by score, the chart names B and A. Alone, the list would hide B in the first colour
   * to protect C there; the chart shows it, so together they would give C away.
   */
  const crossing = persons([
    [50, 'A', 's1', 8],
    [50, 'A', 's2', 8],
    [11, 'B', 's1', 9],
    [30, 'B', 's2', 9],
    [3, 'C', 's1', 1],
    [20, 'C', 's2', 1],
    [40, 'D', 's1', 5],
    [25, 'D', 's2', 5],
  ])

  it('shows what the chart shows, and hides another one instead', () => {
    const chart = askOf(crossing, byScore(2))
    expect(chart.rows.filter((r) => !r.o).map((r) => [...r.d, r.m[0]])).toEqual([
      ['B', 's1', 11],
      ['B', 's2', 30],
      ['A', 's1', 50],
      ['A', 's2', 50],
    ])
    const list = listOf(crossing, byScore(2))
    expect(list.rows.map((r) => [r.r, ...r.d, r.m[0]])).toEqual([
      [1, 'B', 's1', 11],
      [1, 'B', 's2', 30],
      [2, 'A', 's1', 50],
      [2, 'A', 's2', 50],
    ])
    expect(list).toMatchObject({ masked: 4, members: 2 })
  })

  /*
   * The chart names A, K and B, and shows "Lainnya" for C and D. The list may not show D in
   * the first colour while C is hidden there: "Lainnya" minus D would be C.
   */
  const tail = persons([
    [60, 'A', 's1', 9],
    [60, 'A', 's2', 9],
    [4, 'K', 's1', 8],
    [40, 'K', 's2', 8],
    [15, 'B', 's1', 7],
    [40, 'B', 's2', 7],
    [5, 'C', 's1', 2],
    [20, 'C', 's2', 2],
    [30, 'D', 's1', 1],
    [20, 'D', 's2', 1],
  ])

  it('never lets what the chart leaves over give a hidden member away', () => {
    const chart = askOf(tail, byScore(3, true))
    expect(chart.rows.filter((r) => r.o).map((r) => [...r.d, r.m[0]])).toEqual([
      [null, 's1', 35],
      [null, 's2', 40],
    ])
    const list = listOf(tail, byScore(3, true))
    expect(list.rows.map((r) => [...r.d, r.m[0]])).toEqual([
      ['A', 's1', 60],
      ['A', 's2', 60],
    ])
    expect(list.masked).toBe(8)
  })

  it('shows every group once an administrator switched exact figures on', () => {
    const exact = { ...tail, people: { column: null, min: 0 } }
    const list = listOf(exact, byScore(3, true))
    expect(list.rows).toHaveLength(10)
    expect(list.rows.find((r) => r.d[0] === 'C' && r.d[1] === 's1')?.m[0]).toBe(5)
    expect(list.masked).toBe(0)
  })

  it('rounds for visitors exactly as the chart does', () => {
    const visitors = { ...crossing, people: { column: null, min: 10, rounded: true } }
    const chart = askOf(visitors, byScore(2))
    const list = listOf(visitors, byScore(2))
    const named = (rows: { d: (string | null)[]; m: (number | null)[] }[]) =>
      rows.filter((r) => r.d[0] !== null).map((r) => [...r.d, ...r.m])
    expect(named(list.rows)).toEqual(named(chart.rows))
    expect(list.rows[0]?.m[0]).toBe(10)
  })

  it('tells nothing when the selection holds too few people', () => {
    const list = listOf(crossing, {
      ...byScore(2),
      filters: [
        { field: '1', op: 'IN', values: ['C'] },
        { field: '2', op: 'IN', values: ['s1'] },
      ],
      series: null,
    })
    expect(list).toMatchObject({ rows: [], total: 0, members: 0, source_rows: 0 })
  })
})

describe('the whole list beside other charts about the same people', () => {
  /** By province and colour, counted, the largest `count` named and the rest as "Lainnya". */
  const byCount = (count: number): ChartQueryInput => ({
    dims: [{ field: '1' }],
    series: { field: '2' },
    measures: [{ field: null }],
    sort: { by: 'VALUE', dir: 'DESC' },
    limit: { count, other: true },
  })
  const cells = (rows: { d: (string | null)[]; m: (number | null)[]; r?: number }[]) =>
    rows.map((r) => [...(r.r === undefined ? [] : [r.r]), ...r.d, ...r.m])

  /*
   * The chart names C, B and A. It hides "Lainnya" in s1 (T 3 and U 4) and, to protect it,
   * "Lainnya" in s2; it shows "Lainnya" in s3 (82), and without colours all of it (119). Were
   * every part of "Lainnya" in s2 in the list (T 15 and U 15), 119 - 82 - 30 would be the 7.
   */
  const leftOver = persons([
    [90, 'A', 's1', 1],
    [4, 'A', 's2', 1],
    [20, 'A', 's3', 1],
    [100, 'B', 's1', 1],
    [6, 'B', 's2', 1],
    [20, 'B', 's3', 1],
    [110, 'C', 's1', 1],
    [100, 'C', 's2', 1],
    [100, 'C', 's3', 1],
    [3, 'T', 's1', 1],
    [15, 'T', 's2', 1],
    [11, 'T', 's3', 1],
    [4, 'U', 's1', 1],
    [15, 'U', 's2', 1],
    [11, 'U', 's3', 1],
    [60, 'V', 's3', 1],
  ])

  it('keeps at least two parts hidden of a "Lainnya" the chart hides', () => {
    const chart = askOf(leftOver, byCount(3))
    expect(cells(chart.rows.filter((r) => r.o))).toEqual([[null, 's3', 82]])
    expect(cells(askOf(leftOver, { ...byCount(3), series: null }).rows)).toEqual([
      ['C', 310],
      ['B', 126],
      ['A', 114],
      [null, 119],
    ])
    expect(cells(listOf(leftOver, { ...byCount(3), series: null }).rows)).toEqual([
      [1, 'C', 310],
      [2, 'B', 126],
      [3, 'A', 114],
      [4, 'V', 60],
      [5, 'U', 30],
      [6, 'T', 29],
    ])
    const list = listOf(leftOver, byCount(3))
    expect(cells(list.rows)).toEqual([
      [1, 'C', 's1', 110],
      [1, 'C', 's2', 100],
      [1, 'C', 's3', 100],
      [2, 'B', 's1', 100],
      [4, 'V', 's3', 60],
    ])
  })

  it('does the same without a "Lainnya" on the chart', () => {
    const silent: ChartQueryInput = { ...byCount(3), limit: { count: 3, other: false } }
    expect(cells(askOf(leftOver, silent).rows)).toEqual([
      ['C', 's1', 110],
      ['C', 's2', 100],
      ['C', 's3', 100],
      ['B', 's1', 100],
      ['A', 's3', 20],
    ])
    expect(cells(listOf(leftOver, silent).rows)).toEqual([
      [1, 'C', 's1', 110],
      [1, 'C', 's2', 100],
      [1, 'C', 's3', 100],
      [2, 'B', 's1', 100],
      [3, 'A', 's3', 20],
      [4, 'V', 's3', 60],
    ])
  })

  it('does the same for a figure the chart leaves blank', () => {
    // Everybody is counted, but only some gave a score: in s1 of "Lainnya", 7 of 40.
    const groups: [count: number, scored: number, member: string, colour: string][] = [
      [90, 90, 'A', 's1'],
      [50, 4, 'A', 's2'],
      [20, 20, 'A', 's3'],
      [100, 100, 'B', 's1'],
      [50, 6, 'B', 's2'],
      [20, 20, 'B', 's3'],
      [100, 100, 'C', 's1'],
      [100, 100, 'C', 's2'],
      [100, 100, 'C', 's3'],
      [20, 3, 'T', 's1'],
      [15, 15, 'T', 's2'],
      [11, 11, 'T', 's3'],
      [20, 4, 'U', 's1'],
      [15, 15, 'U', 's2'],
      [11, 11, 'U', 's3'],
      [60, 60, 'V', 's3'],
    ]
    const rows = groups.flatMap(([count, scored, member, colour]) =>
      Array.from({ length: count }, (_, i) => [member, colour, i < scored ? '2' : null]),
    )
    const on = dataOf(
      {
        provinsi: [rows.map((r) => r[0] as string), 'TEXT'],
        jenis: [rows.map((r) => r[1] as string), 'TEXT'],
        nilai: [rows.map((r) => r[2] as string | null), 'INTEGER'],
      },
      { column: null, min: 10 },
    )
    const scores: ChartQueryInput = {
      ...byCount(3),
      measures: [{ field: null }, { field: '3', agg: 'SUM' }],
    }
    const chart = askOf(on, scores)
    expect(cells(chart.rows.filter((r) => r.o))).toEqual([
      [null, 's1', 40, null],
      [null, 's2', 30, null],
      [null, 's3', 82, 164],
    ])
    expect(askOf(on, { ...scores, series: null }).rows.find((r) => r.o)?.m).toEqual([152, 238])
    // The parts of "Lainnya" in s2 are counted, but their scores stay out of sight.
    const parts = listOf(on, scores).rows.filter((r) => ['T', 'U'].includes(r.d[0] ?? ''))
    expect(parts.map((r) => [...r.d, ...r.m])).toEqual([
      ['T', 's1', 20, null],
      ['T', 's2', 15, null],
      ['T', 's3', 11, null],
      ['U', 's1', 20, null],
      ['U', 's2', 15, null],
      ['U', 's3', 11, null],
    ])
  })

  it('shows the one part of a "Lainnya" the chart shows: hidden, it would protect nobody', () => {
    const on = persons([
      [100, 'K1', 's1', 1],
      [100, 'K1', 's2', 1],
      [100, 'K1', 's3', 1],
      [80, 'K2', 's1', 1],
      [80, 'K2', 's2', 1],
      [80, 'K2', 's3', 1],
      [3, 'P', 's1', 1],
      [20, 'P', 's2', 1],
      [30, 'P', 's3', 1],
      [40, 'Q', 's1', 1],
      [25, 'Q', 's3', 1],
    ])
    expect(cells(askOf(on, byCount(2)).rows.filter((r) => r.o))).toEqual([
      [null, 's1', 43],
      [null, 's2', 20],
      [null, 's3', 55],
    ])
    // P in s2 is all there is of "Lainnya" in s2; P in s3 protects P in s1 instead.
    expect(cells(listOf(on, byCount(2)).rows.filter((r) => (r.r ?? 0) > 2))).toEqual([
      [4, 'P', 's2', 20],
    ])
  })

  /*
   * Without colours, S (5 people) is hidden and M (24) with it: together 29. Beside a colour,
   * M would show 24 in the list, placed after every member named on its own, and S at most 5.
   */
  const hiddenAlone = persons([
    [100, 'K1', 's1', 1],
    [100, 'K1', 's2', 1],
    [75, 'K2', 's1', 1],
    [75, 'K2', 's2', 1],
    [40, 'Q', 's1', 1],
    [40, 'Q', 's2', 1],
    [11, 'P', 's1', 1],
    [30, 'P', 's2', 1],
    [24, 'M', 's1', 1],
    [5, 'S', 's1', 1],
  ])

  it('keeps a member hidden on its own hidden beside every colour', () => {
    expect(cells(listOf(hiddenAlone, { ...byCount(2), series: null }).rows)).toEqual([
      [1, 'K1', 200],
      [2, 'K2', 150],
      [3, 'Q', 80],
      [4, 'P', 41],
    ])
    const list = listOf(hiddenAlone, byCount(2))
    expect(cells(list.rows)).toEqual([
      [1, 'K1', 's1', 100],
      [1, 'K1', 's2', 100],
      [2, 'K2', 's1', 75],
      [2, 'K2', 's2', 75],
      [3, 'Q', 's1', 40],
      [3, 'Q', 's2', 40],
      [4, 'P', 's1', 11],
      [4, 'P', 's2', 30],
    ])
    expect(list).toMatchObject({ members: 4, masked: 2 })
  })
})
