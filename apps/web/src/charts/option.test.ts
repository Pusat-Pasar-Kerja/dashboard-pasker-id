import type { ChartType, QueryResult, ResultDim } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { drawChart, innerSize, type ChartInput } from './option'
import { MemberColors } from './palette'
import { shapeOf, type ChartWords } from './shape'
import { chartTheme } from './theme'

const words: ChartWords = {
  none: 'Tanpa Keterangan',
  other: 'Lainnya',
  hidden: 'Tidak Ditampilkan',
  yes: 'Ya',
  no: 'Tidak',
  rows: 'Jumlah Baris',
  total: 'Total',
}

const dim = (field: string, more: Partial<ResultDim> = {}): ResultDim =>
  ({ field, label: field, label_en: null, type: 'TEXT', grain: null, ...more }) as ResultDim

function result(
  dims: ResultDim[],
  rows: [keys: (string | null)[], ...figures: (number | null)[]][],
  more: Partial<QueryResult> = {},
): QueryResult {
  const measures = rows[0] ? rows[0].slice(1) : [0]
  return {
    dims,
    measures: measures.map((_, i) => ({
      label: `Ukuran ${i + 1}`,
      label_en: null,
      format: {},
      additive: true,
    })),
    rows: rows.map(([keys, ...figures]) => ({ d: keys, m: figures })),
    totals: [],
    has_series: false,
    masked: 0,
    truncated: false,
    members: rows.length,
    source_rows: rows.length,
    ...more,
  } as unknown as QueryResult
}

function draw(type: ChartType, answer: QueryResult, size = { width: 480, height: 320 }) {
  const theme = chartTheme(null, { size: 12, motion: false })
  const shape = shapeOf(answer, 'id', words, { fillTime: true })
  const input: ChartInput = {
    type,
    result: answer,
    shape,
    style: {},
    marks: [],
    palette: 'PASKER',
    theme,
    locale: 'id',
    words,
    ...innerSize({ type, shape, style: {}, theme }, size.width, size.height),
    colors: new MemberColors(),
    fieldName: (id) => id,
    selected: null,
  }
  const drawing = drawChart(input)
  if (!drawing) throw new Error('not drawn')
  return {
    ...drawing,
    input,
    option: drawing.option as {
      series: {
        id: string
        data: {
          value: number | null
          label?: { show?: boolean; formatter?: string; position?: string }
          row?: number
          name?: string
        }[]
        label?: { show?: boolean }
      }[]
      xAxis: {
        axisLabel: {
          show?: boolean
          formatter: (value: never, at: number) => string
          interval?: (at: number) => boolean
        }
      }
      yAxis: { axisLabel: { show?: boolean; formatter: (value: never, at: number) => string } }
      visualMap?: { show: boolean; min: number; max: number }
      grid: { right: number }
    },
  }
}

const MONTH = dim('bulan', { type: 'DATE', grain: 'MONTH' })

describe('drawing charts', () => {
  it('joins figures that come every six months, and shows a missing one as a gap', () => {
    const keys = ['2024-02', '2024-08', '2025-02', '2026-02']
    const answer = result(
      [MONTH],
      keys.map((key, i) => [[key], 100 + i]),
    )
    const shape = shapeOf(answer, 'id', words, { fillTime: true })
    expect(shape.members.map((m) => m.key)).toEqual([
      '2024-02',
      '2024-08',
      '2025-02',
      '2025-08',
      '2026-02',
    ])
    expect(shape.series[0]?.values).toEqual([100, 101, 102, null, 103])
  })

  it('keeps the whole of a donut whole when parts are left out', () => {
    const parts = (answer: QueryResult) => {
      const [ring, center] = draw('DONUT', answer).option.series
      return [ring?.data.map((d) => [d.name, d.value]), JSON.stringify(center?.label)]
    }
    const rows: [string[], number][] = [
      [['Bisnis'], 500],
      [['Teknik'], 80],
    ]
    const [masked, middle] = parts(result([dim('jurusan')], rows, { totals: [624], masked: 2 }))
    expect(masked).toEqual([
      ['Bisnis', 500],
      ['Teknik', 80],
      ['Tidak Ditampilkan', 44],
    ])
    expect(middle).toContain('624')
    // Cut off by a limit, without "Lainnya".
    const [cut] = parts(result([dim('jurusan')], rows, { totals: [600], members: 5 }))
    expect(cut).toContainEqual(['Tidak Ditampilkan', 20])
    const [all, total] = parts(result([dim('jurusan')], rows, { totals: [580] }))
    expect(all).toHaveLength(2)
    expect(total).toContain('580')
  })

  it('fills the months in between when the data is monthly', () => {
    const answer = result(
      [MONTH],
      [
        [['2026-01'], 1],
        [['2026-02'], 2],
        [['2026-05'], 5],
      ],
    )
    expect(shapeOf(answer, 'id', words, { fillTime: true }).series[0]?.values).toEqual([
      1,
      2,
      null,
      null,
      5,
    ])
  })

  it('spells the figures on all bars alike, and leaves them out where they cannot fit', () => {
    const ages = Array.from({ length: 10 }, (_, i) => `${15 + i * 5}–${19 + i * 5}`)
    const answer = result(
      [dim('umur')],
      ages.map((age, i) => [[age], i === 9 ? 11_730 : 524_700 - i * 50_000]),
    )
    const wide = draw('BAR', answer, { width: 1200, height: 320 })
    expect(wide.option.series[0]?.data.map((d) => d.label?.formatter).at(-1)).toBe('11.730')
    expect(wide.option.yAxis.axisLabel.show).toBe(false)

    const card = draw('BAR', answer, { width: 460, height: 320 })
    // Everything is visible: no scrolling inside the card for ten columns.
    expect(card.input.width).toBe(460)
    const texts = card.option.series[0]?.data.map((d) => d.label?.formatter) ?? []
    expect(texts[0]).toBe('525 rb')
    expect(texts.at(-1)).toBe('12 rb')

    const narrow = draw('BAR', answer, { width: 400, height: 320 })
    const labels = narrow.option.series[0]?.data.filter((d) => d.label) ?? []
    expect(labels).toHaveLength(0)
    expect(narrow.option.yAxis.axisLabel.show).toBe(true)
  })

  it('shows three years of months in half a page, and scrolls when there are far more', () => {
    const months = (count: number) =>
      result(
        [MONTH],
        Array.from({ length: count }, (_, i) => [
          [`${2020 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`],
          i,
        ]),
      )
    expect(draw('COMBO', months(35), { width: 485, height: 320 }).input.width).toBe(485)
    expect(draw('BAR', months(84), { width: 485, height: 320 }).input.width).toBeGreaterThan(900)
  })

  it('writes the last figure beside a line, and above one that another line runs past', () => {
    const years = (early: (month: number) => number) => {
      const rows: [string[], number][] = []
      for (const [year, months, value] of [
        ['2024', 12, (m: number) => 20_000 + m],
        ['2025', 12, (m: number) => 30_000 + m],
        ['2026', 8, early],
      ] as const) {
        for (let m = 1; m <= months; m += 1) {
          rows.push([[`2026-${String(m).padStart(2, '0')}`, year], value(m)])
        }
      }
      rows.sort(([a], [b]) => String(a[0]).localeCompare(String(b[0])))
      const answer = result([MONTH, dim('tahun')], rows, { has_series: true })
      const { option } = draw('LINE', answer, { width: 900, height: 320 })
      expect(option.grid.right).toBeGreaterThan(30)
      return option.series.map((s) => s.data.find((d) => d.label?.show)?.label?.position).sort()
    }
    expect(years((m) => 40_000 + m)).toEqual(['right', 'right', 'right'])
    // It stops on the line of 2025, which goes on to the right of it.
    expect(years((m) => 30_100 + m)).toEqual(['right', 'right', 'top'])
  })

  it('names periods at spacings people read easily', () => {
    const keys = Array.from(
      { length: 35 },
      (_, i) => `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
    )
    const answer = result(
      [MONTH],
      keys.map((key, i) => [[key], i + 1]),
    )
    const named = (width: number) => {
      const { option } = draw('LINE', answer, { width, height: 320 })
      const { interval } = option.xAxis.axisLabel
      return keys.filter((_, at) => interval?.(at))
    }
    expect(named(1400)).toHaveLength(18)
    expect(named(900).slice(0, 3)).toEqual(['2024-01', '2024-04', '2024-07'])
    expect(named(300)).toEqual(['2024-01', '2025-01', '2026-01'])
  })

  it('gives all figures of an axis the same number of decimals', () => {
    const answer = result(
      [MONTH],
      [
        [['2026-01'], 0.063],
        [['2026-02'], 0.051],
        [['2026-03'], 0.058],
      ],
    )
    answer.measures[0]!.format = { style: 'PERCENT' }
    const { option } = draw('LINE', answer, { width: 600, height: 360 })
    const write = option.yAxis.axisLabel.formatter as unknown as (value: number) => string
    expect([0.02, 0.04, 0.06].map((value) => write(value))).toEqual(['2%', '4%', '6%'])

    answer.rows.forEach((row) => row.m.splice(0, 1, (row.m[0] ?? 0) / 10))
    const small = draw('LINE', answer, { width: 600, height: 360 }).option
    const writeSmall = small.yAxis.axisLabel.formatter as unknown as (value: number) => string
    expect([0.002, 0.004].map((value) => writeSmall(value))).toEqual(['0,2%', '0,4%'])
  })

  it('brings the colour scale a heatmap cannot be drawn without', () => {
    const answer = result(
      [dim('pendidikan'), dim('gaji')],
      [
        [['SMA', 'Rp3–5 Juta'], 120],
        [['SMK', 'Rp3–5 Juta'], 80],
      ],
      { has_series: true },
    )
    const { option } = draw('HEATMAP', answer)
    expect(option.visualMap).toMatchObject({ show: false, min: 0, max: 120 })
  })

  it('tells which member a box of a nested treemap belongs to', () => {
    const answer = result(
      [dim('lapangan'), dim('jabatan')],
      [
        [['Industri', 'Operator'], 60],
        [['Industri', 'Teknisi'], 20],
        [['Perdagangan', 'Kasir'], 30],
      ],
      { has_series: true },
    )
    const { option, members, pick } = draw('TREEMAP', answer)
    expect(pick).toBe('item')
    const tree = option.series.find((s) => s.id === 'tree')
    expect(tree?.data.map((d) => [d.name, members[d.row ?? -1]?.key])).toEqual([
      ['Operator', 'Industri'],
      ['Teknisi', 'Industri'],
      ['Kasir', 'Perdagangan'],
    ])
    // Both groups carry their own name.
    expect(option.series.find((s) => s.id === 'heads')?.data.map((d) => d.name)).toEqual([
      'Industri',
      'Perdagangan',
    ])
  })
})
