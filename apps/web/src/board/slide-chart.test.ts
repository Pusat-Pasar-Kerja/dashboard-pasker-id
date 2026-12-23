import type { ChartStyle, ChartType, QueryResult, ResultDim } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { drawChart, innerSize, type ChartInput } from '../charts/option'
import { MemberColors, otherColor, paletteColors } from '../charts/palette'
import { shapeOf, type ChartWords } from '../charts/shape'
import { chartTheme } from '../charts/theme'
import {
  compactCode,
  formatCode,
  mostCategories,
  partsOf,
  slideChart,
  type CartesianSpec,
  type DonutSpec,
} from './slide-chart'
import { chartSheet, columnsOf, finishChart, kindsOf } from './slide-xml'

const words: ChartWords = {
  none: 'Tanpa Keterangan',
  other: 'Lainnya',
  hidden: 'Tidak Ditampilkan',
  yes: 'Ya',
  no: 'Tidak',
  rows: 'Jumlah Baris',
  total: 'Total',
}

const theme = chartTheme(null, { size: 12, motion: false })

const dim = (field: string): ResultDim =>
  ({ field, label: field, label_en: null, type: 'TEXT', grain: null }) as ResultDim

/** Made-up figures: one row per category, one column per figure. */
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

function slide(
  type: ChartType,
  answer: QueryResult,
  style: ChartStyle = {},
  size = { width: 800, height: 380 },
) {
  return slideChart({
    type,
    result: answer,
    shape: shapeOf(answer, 'id', words, { fillTime: type !== 'DONUT' }),
    style,
    marks: [],
    palette: 'PASKER',
    theme,
    locale: 'id',
    words,
    colors: new MemberColors(),
    fieldName: (id) => id,
    ...size,
    referenceName: 'Garis Acuan',
  })
}

const cartesian = (...args: Parameters<typeof slide>) => slide(...args) as CartesianSpec

/** The same chart as the screen draws it, for its colours. */
function screen(type: ChartType, answer: QueryResult, style: ChartStyle = {}) {
  const shape = shapeOf(answer, 'id', words, { fillTime: type !== 'DONUT' })
  const input: ChartInput = {
    type,
    result: answer,
    shape,
    style,
    marks: [],
    palette: 'PASKER',
    theme,
    locale: 'id',
    words,
    ...innerSize({ type, shape, style, theme }, 480, 320),
    colors: new MemberColors(),
    fieldName: (id) => id,
    selected: null,
  }
  const drawing = drawChart(input)
  if (!drawing) throw new Error('not drawn')
  return drawing.option as {
    series: { color?: string; data: { itemStyle?: { color?: string } }[] }[]
  }
}

const provinces = ['Bali', 'Riau', 'Banten', 'Aceh', 'Jambi', 'Papua']

/** Ten groups across two provinces: more series than the eight colours. */
const manySeries = () =>
  result(
    [dim('provinsi'), dim('kelompok')],
    Array.from({ length: 10 }, (_, g) =>
      ['Bali', 'Riau'].map((name, p): [(string | null)[], number] => [
        [name, `Kelompok ${g + 1}`],
        (g + 1) * 10 + p,
      ]),
    ).flat(),
    { has_series: true },
  )

describe('a chart for a slide', () => {
  it('keeps a missing figure empty, never zero', () => {
    const spec = cartesian(
      'BAR',
      result(
        [dim('provinsi')],
        [
          [['Bali'], 10],
          [['Riau'], null],
          [['Banten'], 7],
        ],
      ),
    )
    expect(spec.series[0]?.values).toEqual([10, null, 7])
    // The workbook behind the chart keeps the cell empty too.
    expect(chartSheet(spec).rows).toEqual([
      ['Bali', 10],
      ['Riau', null],
      ['Banten', 7],
    ])
  })

  it('folds a long list of series into "Lainnya", in the colours of the screen', () => {
    const answer = manySeries()
    const spec = cartesian('BAR', answer)
    expect(spec.series).toHaveLength(8)
    expect(spec.series.at(-1)?.name).toBe('Lainnya')
    expect(spec.series.at(-1)?.color).toBe(otherColor(false))
    // Kelompok 1 to 3 are the smallest; they make up "Lainnya" together.
    expect(spec.series.at(-1)?.values).toEqual([10 + 20 + 30, 11 + 21 + 31])
    const drawn = screen('BAR', answer).series.flatMap((s) => (s.color ? [s.color] : []))
    expect(spec.series.map((s) => s.color)).toEqual(drawn)
  })

  it('takes the colours the editor chose', () => {
    const answer = result(
      [dim('provinsi')],
      [
        [['Bali'], 10],
        [['Riau'], 4],
      ],
    )
    const own = cartesian('BAR', answer, { colors: { Riau: '#b42318' } })
    expect(own.series[0]?.points).toEqual([paletteColors('PASKER', false)[0], '#b42318'])

    const two = result(
      [dim('provinsi')],
      [
        [['Bali'], 10, 3],
        [['Riau'], 4, 2],
      ],
    )
    const figures = cartesian('LINE', two, { measure_colors: ['#0e7c66', '#c2410c'] })
    expect(figures.series.map((s) => s.color)).toEqual(['#0e7c66', '#c2410c'])
    const drawn = screen('LINE', two, { measure_colors: ['#0e7c66', '#c2410c'] })
    expect(figures.series.map((s) => s.color)).toEqual(drawn.series.map((s) => s.color))
  })

  it('stacks to a hundred percent as the screen does', () => {
    const answer = result(
      [dim('provinsi'), dim('kelamin')],
      [
        [['Bali', 'Laki-laki'], 30],
        [['Bali', 'Perempuan'], 10],
        [['Riau', 'Laki-laki'], 5],
        [['Riau', 'Perempuan'], 15],
      ],
      { has_series: true },
    )
    const spec = cartesian('BAR', answer, { stack: 'PERCENT' })
    expect(spec.stack).toBe('PERCENT')
    expect(spec.axis).toMatchObject({ min: 0, max: 1 })
    expect(spec.axis.code).toMatch(/%$/)
    // PowerPoint works out the shares itself from the plain figures.
    expect(spec.series.map((s) => s.values)).toEqual([
      [30, 5],
      [10, 15],
    ])
    expect(cartesian('BAR', answer, { stack: 'STACK' }).stack).toBe('STACK')
  })

  it('writes figures in the number formats of the dashboard', () => {
    expect(formatCode({}, 'id', [1234, 5.5])).toBe('#,##0.0')
    expect(formatCode({ decimals: 0 }, 'id', [5.5])).toBe('#,##0')
    expect(formatCode({ style: 'PERCENT' }, 'id', [0.125, 0.5])).toBe('#,##0.0%')
    expect(formatCode({ style: 'CURRENCY' }, 'id', [1500])).toBe('"Rp"#,##0')
    expect(formatCode({ suffix: ' orang' }, 'id', [12])).toBe('#,##0" orang"')
    expect(compactCode({ style: 'COMPACT' }, 'id', [1_500_000, 2_000])).toBe(
      '[>=1000000]#,##0.0,," jt";[>=1000]#,##0," rb";#,##0',
    )
    // A condition cannot look past the sign: below zero the figures stay in full.
    expect(compactCode({ style: 'COMPACT' }, 'id', [-1_500_000, 2_000])).toBe('#,##0')
  })

  it('puts figures on bars only where the screen does', () => {
    const answer = result(
      [dim('provinsi')],
      [
        [['Bali'], 10],
        [['Riau'], 4],
      ],
    )
    const shown = cartesian('BAR', answer)
    expect(shown.series[0]?.labels).toMatchObject({ at: 'ALL', place: 'outEnd' })
    // The figures say more than an axis, so the axis steps aside.
    expect(shown.axis.shown).toBe(false)
    const plain = cartesian('BAR', answer, { labels: false })
    expect(plain.series[0]?.labels.at).toBe('NONE')
    expect(plain.axis.shown).toBe(true)
  })

  it('writes each figure beside a bar as the dashboard does, on any computer', () => {
    const answer = result(
      [dim('provinsi')],
      [
        [['Jawa Barat'], 53_155],
        [['Bali'], 1_204_862],
      ],
    )
    const spec = cartesian('BAR', answer)
    expect(spec.series[0]?.labels.spell(53_155)).toBe('53.155')
    // A number format alone takes the separators of the computer: "53,155" on an English one.
    const xml = finishChart(
      '<c:plotArea><c:barChart></c:barChart><c:catAx><c:axId val="1"/></c:catAx>' +
        '<c:valAx><c:axId val="2"/></c:valAx></c:plotArea>',
      spec,
      { lang: 'id-ID', ink: '#000000' },
    )
    const written = [...xml.matchAll(/<c:dLbl>[\s\S]*?<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1])
    expect(written).toEqual(['53.155', '1.204.862'])
  })

  it('draws an area with a line along its top that carries its name', () => {
    const spec = cartesian(
      'AREA',
      result(
        [dim('provinsi')],
        [
          [['Bali'], 10],
          [['Riau'], 4],
          [['Aceh'], 6],
        ],
      ),
    )
    expect(spec.series.map((s) => [s.mark, s.listed, s.twin])).toEqual([
      ['AREA', false, false],
      ['LINE', true, true],
    ])
    // Both read the same column of the workbook.
    expect(new Set(columnsOf(spec.series)).size).toBe(1)
    expect(kindsOf(spec).map((kind) => kind.mark)).toEqual(['AREA', 'LINE'])
  })

  it('keeps the parts left out of a ring in the whole', () => {
    const answer = result(
      [dim('provinsi')],
      [
        [['Bali'], 50],
        [['Riau'], 30],
      ],
      {
        masked: 1,
        totals: [100],
      },
    )
    const spec = slide('DONUT', answer) as DonutSpec
    expect(spec.slices.map((s) => [s.label, s.value])).toEqual([
      ['Bali', 50],
      ['Riau', 30],
      ['Tidak Ditampilkan', 20],
    ])
    expect(spec.slices[2]?.color).toBe(theme.muted)
    expect(spec.slices.map((s) => s.share)).toEqual([0.5, 0.3, 0.2])
    expect(spec.total).toBe('100')
    const ring = screen('DONUT', answer).series[0]
    expect(spec.slices.map((s) => s.color)).toEqual(ring?.data.map((d) => d.itemStyle?.color))
    expect((slide('DONUT', answer, { donut: { pie: true } }) as DonutSpec).total).toBeNull()
  })

  it('cuts a long ranking of bars into even parts on one axis', () => {
    const rows = Array.from({ length: 30 }, (_, i): [(string | null)[], number] => [
      [`Daerah ${i + 1}`],
      100 - i,
    ])
    const spec = cartesian('BAR_HORIZONTAL', result([dim('daerah')], rows))
    const most = mostCategories(spec, 800, 300)
    expect(most).toBe(15)
    const parts = partsOf(spec, most)
    expect(parts.map((part) => part.categories.length)).toEqual([15, 15])
    expect(parts[1]?.categories[0]).toBe('Daerah 16')
    expect(parts[1]?.series[0]?.values[0]).toBe(85)
    expect(parts.every((part) => part.axis === spec.axis)).toBe(true)
    // Periods and lines are never cut.
    const line = cartesian('LINE', result([dim('daerah')], rows))
    expect(mostCategories(line, 800, 300)).toBe(Infinity)
  })

  it('draws a reference line over columns and says it in words beside bars', () => {
    const answer = result(
      [dim('provinsi')],
      provinces.map((name, i): [(string | null)[], number] => [[name], i + 1]),
    )
    const reference = { value: 5, label: 'Target' }
    const columns = cartesian('BAR', answer, { reference })
    const line = columns.series.find((s) => s.reference)
    expect(line).toMatchObject({ mark: 'LINE', listed: false, name: 'Target' })
    expect(line?.values).toEqual(provinces.map(() => 5))
    expect(columns.reference).toBeNull()
    const bars = cartesian('BAR_HORIZONTAL', answer, { reference })
    expect(bars.series.some((s) => s.reference)).toBe(false)
    expect(bars.reference).toEqual({ name: 'Target', value: '5' })
  })

  it('leaves room beside the longest bar for its figure, also beside long names', () => {
    const bars = (names: string[]) =>
      cartesian(
        'BAR_HORIZONTAL',
        result(
          [dim('golongan')],
          names.map((name, i): [(string | null)[], number] => [[name], 3_500_000 - i * 400_000]),
        ),
      )
    const short = bars(['Manajer', 'Profesional', 'Operator'])
    const long = bars([
      'Manajer',
      'Profesional',
      'Pekerja Terampil Pertanian, Kehutanan, dan Perikanan',
    ])
    // Long names leave less room for the bars, so the axis reaches further past the longest.
    expect(long.axis.max).toBeGreaterThan(short.axis.max)
    expect(short.axis.max).toBeGreaterThan(3_500_000)
  })

  it('has no chart of its own for maps and heatmaps', () => {
    const answer = result([dim('provinsi')], [[['Bali'], 10]])
    expect(slide('MAP', answer)).toBeNull()
    expect(slide('HEATMAP', answer)).toBeNull()
  })
})
