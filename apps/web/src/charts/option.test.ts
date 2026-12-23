import type { ChartStyle, ChartType, QueryResult, ResultDim } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { besideScrollBar, colorKey, drawChart, innerSize, type ChartInput } from './option'
import { contrast, MemberColors } from './palette'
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

function draw(
  type: ChartType,
  answer: QueryResult,
  size = { width: 480, height: 320 },
  {
    style = {},
    theme: look = null,
    colors = new MemberColors(),
  }: { style?: ChartStyle; theme?: 'dark' | 'contrast' | null; colors?: MemberColors } = {},
) {
  const theme = chartTheme(look, { size: 12, motion: false })
  const shape = shapeOf(answer, 'id', words, { fillTime: true })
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
    ...innerSize({ type, shape, style, theme }, size.width, size.height),
    colors,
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
        color?: string
        data: {
          value: number | null
          label?: { show?: boolean; formatter?: string; position?: string }
          row?: number
          name?: string
          itemStyle?: { color?: string }
        }[]
        label?: { show?: boolean }
      }[]
      xAxis: {
        axisLabel: {
          show?: boolean
          formatter: (value: never, at: number) => string
          interval?: (at: number) => boolean
          rotate?: number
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

  it('puts the list of a donut below the ring where the names beside it would be cut', () => {
    const answer = result(
      [dim('status')],
      [
        [['Tidak Aktif'], 40],
        [['Aktif'], 60],
      ],
    )
    const listOf = (width: number, height: number) =>
      (draw('DONUT', answer, { width, height }).option as unknown as { legend: { left: unknown } })
        .legend
    // A phone: beside the ring "Tidak Aktif" would keep about 40 px.
    expect(listOf(260, 200).left).toBe('center')
    // A card on a laptop has room beside it.
    expect(listOf(560, 300).left).toEqual(expect.any(Number))
  })

  it('names the periods of a trend that picked its own grain as that grain', () => {
    const labels = (grain: 'YEAR' | 'MONTH', keys: string[], locale: 'id' | 'en' = 'id') => {
      const answer = result(
        [dim('tanggal', { type: 'DATE', grain, auto: true })],
        keys.map((key, i) => [[key], 10 + i]),
      )
      return shapeOf(answer, locale, words, { fillTime: true }).members.map((m) => m.label)
    }
    expect(labels('YEAR', ['2024', '2025', '2027'])).toEqual(['2024', '2025', '2026', '2027'])
    expect(labels('MONTH', ['2026-01', '2026-02', '2026-04'])).toEqual([
      'Jan 2026',
      'Feb 2026',
      'Mar 2026',
      'Apr 2026',
    ])
    expect(labels('MONTH', ['2026-05'], 'en')).toEqual(['May 2026'])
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

  it('fits ten age groups in a phone, leaning their names steeply, and scrolls past that', () => {
    const ages = (count: number) =>
      result(
        [dim('umur')],
        Array.from({ length: count }, (_, i) => [[`${15 + i * 5}-${19 + i * 5}`], 1000 + i]),
      )
    const phone = draw('BAR', ages(10), { width: 266, height: 300 })
    expect(phone.input.width).toBe(266)
    expect(phone.option.xAxis.axisLabel.rotate).toBe(60)
    expect(draw('COMBO', ages(10), { width: 266, height: 300 }).input.width).toBe(266)
    // On a laptop the names lean gently, as before.
    expect(draw('BAR', ages(10), { width: 400, height: 300 }).option.xAxis.axisLabel.rotate).toBe(
      38,
    )
    // Fourteen are too many for a phone: the chart grows and scrolls inside its card.
    expect(draw('BAR', ages(14), { width: 266, height: 300 }).input.width).toBeGreaterThan(266)
  })

  it('draws two bars a little tighter instead of scrolling for the last pixels', () => {
    const two = result(
      [dim('jenis')],
      [
        [['Laki-laki'], 60],
        [['Perempuan'], 40],
      ],
    )
    // Two bars need 90 px; a card that gives 88 draws them in its own height.
    expect(draw('BAR_HORIZONTAL', two, { width: 300, height: 88 }).input.height).toBe(88)
    expect(draw('BAR_HORIZONTAL', two, { width: 300, height: 84 }).input.height).toBe(84)
    // Lacking more than a few pixels, the chart still grows and scrolls.
    expect(draw('BAR_HORIZONTAL', two, { width: 300, height: 70 }).input.height).toBe(90)
    expect(draw('BAR_HORIZONTAL', two, { width: 300, height: 200 }).input.height).toBe(200)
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

  it('keeps room for the whole last figure of a line that writes one on every point', () => {
    const YEAR = dim('tahun', { type: 'DATE', grain: 'YEAR' })
    const answer = result(
      [YEAR],
      [
        [['2024'], 1_204_862],
        [['2025'], 980_112],
        [['2026'], 418_943],
      ],
    )
    for (const width of [900, 343]) {
      const { option } = draw('LINE', answer, { width, height: 320 }, { style: { labels: true } })
      expect(option.series[0]?.data[2]?.label?.show).toBe(true)
      // Centred over the last point, half of "418.943" stands beside the plot.
      expect(option.grid.right).toBeGreaterThanOrEqual(24)
    }
    // Without figures on the points the plot keeps its usual edge.
    const plain = draw('LINE', answer, undefined, { style: { labels: false } })
    expect(plain.option.grid.right).toBe(10)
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

  it('turns a heat map on its side on a narrow card, so its long list runs down', () => {
    const names = Array.from({ length: 12 }, (_, i) => `Provinsi ${String(i + 1).padStart(2, '0')}`)
    const answer = result(
      [dim('provinsi'), dim('jenis')],
      names.flatMap((name, i): [(string | null)[], number][] => [
        [[name, 'Laki-laki'], 10 + i],
        [[name, 'Perempuan'], 50 + i],
      ]),
      { has_series: true },
    )
    const axis = (drawn: ReturnType<typeof draw>, which: 'xAxis' | 'yAxis') =>
      (drawn.option[which] as unknown as { data: string[] }).data
    const cells = (drawn: ReturnType<typeof draw>) =>
      drawn.option.series[0]?.data as unknown as { value: number[]; member: number; row: number }[]

    // A laptop has the room for twelve columns.
    const wide = draw('HEATMAP', answer, { width: 900, height: 320 })
    expect(wide.input.turned).toBeUndefined()
    expect(wide.pick).toBe('x')
    expect(axis(wide, 'xAxis')).toEqual(names)

    // A phone gets the provinces downwards and keeps its width.
    const phone = draw('HEATMAP', answer, { width: 330, height: 200 })
    expect(phone.input).toMatchObject({ turned: true, width: 330, height: 12 * 22 + 44 })
    expect(phone.pick).toBe('y')
    expect(axis(phone, 'xAxis')).toEqual(['Laki-laki', 'Perempuan'])
    expect(axis(phone, 'yAxis')).toEqual(names)
    // Every cell keeps its own figure, and a click still finds its province.
    const third = cells(phone).find((cell) => cell.member === 2 && cell.row === 1)
    expect(third?.value).toEqual([1, 2, 52])
    expect(phone.members[2]?.key).toBe('Provinsi 03')
    const tip = (
      phone.option as unknown as { tooltip: { formatter: (p: unknown) => HTMLElement } }
    ).tooltip.formatter({ data: third })
    expect(tip.textContent).toContain('Provinsi 03')
    expect(tip.textContent).toContain('Perempuan')

    // A short list stays as it is, also on a phone.
    const few = result(
      [dim('provinsi'), dim('jenis')],
      [
        [['Bali', 'Laki-laki'], 10],
        [['Bali', 'Perempuan'], 20],
        [['Riau', 'Laki-laki'], 30],
      ],
      { has_series: true },
    )
    expect(draw('HEATMAP', few, { width: 330, height: 320 }).input.turned).toBeUndefined()
  })

  it('draws a heat map a little tighter on a phone rather than scroll it sideways', () => {
    // Ten age groups down and six schools across, on a phone card of 313 px.
    const ages = [
      '15–19',
      '20–24',
      '25–29',
      '30–34',
      '35–39',
      '40–44',
      '45–49',
      '50–54',
      '55–59',
      '60+',
    ]
    const schools = ['SD', 'SMP', 'SMA', 'SMK', 'Diploma', 'Sarjana']
    const answer = result(
      [dim('sekolah'), dim('umur')],
      schools.flatMap((school, i): [(string | null)[], number][] =>
        ages.map((age, j) => [[school, age], 1000 * (i + 1) + j]),
      ),
      { has_series: true },
    )
    const phone = draw('HEATMAP', answer, { width: 313, height: 400 })
    expect(phone.input).toMatchObject({ width: 313 })
    expect(phone.input.turned).toBeUndefined()
    // Twelve months across fifteen provinces cannot be squeezed into a phone, and still scroll.
    const months = Array.from({ length: 12 }, (_, i) => `Bulan ${i + 1}`)
    const provinces = Array.from({ length: 15 }, (_, i) => `Provinsi ${i + 1}`)
    const year = result(
      [dim('bulan'), dim('provinsi')],
      months.flatMap((month, i): [(string | null)[], number][] =>
        provinces.map((province, j) => [[month, province], 100 * (i + 1) + j]),
      ),
      { has_series: true },
    )
    const wide = draw('HEATMAP', year, { width: 313, height: 400 }).input
    expect(wide.turned).toBeUndefined()
    expect(wide.width).toBe(12 * 30 + 140)
  })

  it('keeps the names along the edge of a scrolling chart clear of its scroll bar', () => {
    const box = { width: 280, height: 200 }
    // Sideways only: the bar sits along the bottom, so the chart is drawn that much lower.
    expect(besideScrollBar({ width: 350, height: 200 }, box, 15)).toEqual({
      width: 350,
      height: 185,
    })
    // Downwards only: the bar takes its room at the side.
    expect(besideScrollBar({ width: 280, height: 500 }, box, 15)).toEqual({
      width: 265,
      height: 500,
    })
    // Both ways, or neither, nothing is hidden behind a bar.
    expect(besideScrollBar({ width: 350, height: 500 }, box, 15)).toEqual({
      width: 350,
      height: 500,
    })
    expect(besideScrollBar(box, box, 15)).toEqual(box)
    // A phone draws its bars over the content.
    expect(besideScrollBar({ width: 350, height: 200 }, box, 0)).toEqual({
      width: 350,
      height: 200,
    })
  })

  it('never lets a figure of a heat map run into the next box', () => {
    const ages = ['15–19', '20–24', '25–29']
    const schools = ['SD', 'SMP', 'SMA', 'SMK', 'Diploma', 'Sarjana']
    const answer = result(
      [dim('sekolah'), dim('umur')],
      schools.flatMap((school, i): [(string | null)[], number][] =>
        ages.map((age, j) => [[school, age], i === 2 ? 172_800 + j : 9_420 + j]),
      ),
      { has_series: true },
    )
    const labels = (width: number) =>
      (
        draw('HEATMAP', answer, { width, height: 400 }).option.series[0]?.data as unknown as {
          label: { formatter: string }
        }[]
      ).map((cell) => cell.label.formatter)
    const phone = labels(313)
    expect(phone).toContain('9.420')
    // Six digits have no room on a phone, not even rounded; the tooltip and table have them.
    expect(phone.filter((text) => text === '')).toHaveLength(3)
    expect(labels(900)).toContain('172.800')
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

describe('colours the maker of a chart chose', () => {
  const provinces = result(
    [dim('provinsi')],
    [
      [['Bali'], 10],
      [['Riau'], 7],
      [['Banten'], 5],
    ],
  )
  const two = result(
    [dim('provinsi')],
    [
      [['Bali'], 10, 4],
      [['Riau'], 7, 3],
    ],
  )
  const colorsOf = (drawing: ReturnType<typeof draw>, id: string) =>
    drawing.option.series.find((s) => s.id === id)?.data.map((d) => d.itemStyle?.color)

  it('colour one series, or each figure side by side', () => {
    expect(
      draw('BAR', provinces, undefined, { style: { color: '#be123c' } }).option.series[0],
    ).toMatchObject({ color: '#be123c' })
    const figures = draw('LINE', two, undefined, { style: { measure_colors: [null, '#047857'] } })
    expect(figures.option.series.map((s) => s.color)).toEqual(['#1f6cbc', '#047857'])
    expect(colorKey(figures.input)).toEqual({ kind: 'figures', colors: ['#1f6cbc', '#047857'] })
    // The main colour stays with one series, as before figures had colours of their own.
    const before = draw('LINE', two, undefined, { style: { color: '#be123c' } })
    expect(before.option.series.map((s) => s.color)).toEqual(['#1f6cbc', '#10a493'])
  })

  it('give single bars colours of their own, the others keep the colour of the series', () => {
    const plain = draw('BAR', provinces)
    expect(colorKey(plain.input)).toBeNull()
    const bars = draw('BAR', provinces, undefined, { style: { colors: { Riau: '#be123c' } } })
    const id = bars.option.series[0]?.id ?? ''
    expect(colorsOf(bars, id)).toEqual([undefined, '#be123c', undefined])
    expect(colorKey(bars.input)).toEqual({
      kind: 'members',
      dim: 0,
      colors: new Map([
        ['Bali', '#1f6cbc'],
        ['Riau', '#be123c'],
        ['Banten', '#1f6cbc'],
      ]),
      other: '#1f6cbc',
    })
  })

  it('hold in their own chart only, and take no colour from the rest of the page', () => {
    const page = new MemberColors()
    const chosen = draw('DONUT', provinces, undefined, {
      style: { colors: { Bali: '#334155' } },
      colors: page,
    })
    expect(colorsOf(chosen, 'parts')).toEqual(['#334155', '#1f6cbc', '#10a493'])
    expect(colorKey(chosen.input)).toMatchObject({
      dim: 0,
      colors: new Map([
        ['Bali', '#334155'],
        ['Riau', '#1f6cbc'],
        ['Banten', '#10a493'],
      ]),
    })
    // Another chart of the page gives Bali the next colour that is still free there.
    expect(colorsOf(draw('DONUT', provinces, undefined, { colors: page }), 'parts')).toEqual([
      '#ea702c',
      '#1f6cbc',
      '#10a493',
    ])
  })

  it('follow the theme: their own dark step, and strong enough in high contrast', () => {
    const dark = draw('BAR', provinces, undefined, { style: { color: '#1e3a8a' }, theme: 'dark' })
    expect(dark.option.series[0]?.color).toBe('#8fb0f0')
    const strong = draw('DONUT', provinces, undefined, {
      style: { colors: { Bali: '#eda100' } },
      theme: 'contrast',
    })
    const [bali, riau, banten] = colorsOf(strong, 'parts') ?? []
    expect(contrast(bali ?? '', '#ffffff')).toBeGreaterThanOrEqual(3)
    expect(bali).not.toBe('#000000')
    // Colours that are already strong enough stay as they are.
    expect([riau, banten]).toEqual(['#1f6cbc', '#10a493'])
  })

  it('show up in the table of a chart split by colour', () => {
    const split = result(
      [dim('provinsi'), dim('kelamin')],
      [
        [['Bali', 'L'], 6],
        [['Bali', 'P'], 4],
        [['Riau', 'L'], 7],
      ],
      { has_series: true },
    )
    const drawing = draw('BAR', split, undefined, { style: { colors: { P: '#be123c' } } })
    expect(drawing.option.series.map((s) => s.color)).toEqual(['#1f6cbc', '#be123c'])
    expect(colorKey(drawing.input)).toEqual({
      kind: 'members',
      dim: 1,
      colors: new Map([
        ['L', '#1f6cbc'],
        ['P', '#be123c'],
      ]),
      other: null,
    })
  })
})

describe('figures written per figure', () => {
  /** Vacancies and wages per province: two figures side by side. */
  const two = result(
    [dim('provinsi')],
    [
      [['Bali'], 1200, 4.5],
      [['Riau'], 800, 3.9],
      [['Papua'], 300, 3.5],
    ],
  )
  const written = (drawing: ReturnType<typeof draw>) =>
    drawing.option.series.map((s) =>
      s.data.flatMap((d) =>
        d.label?.show !== false && d.label?.formatter ? d.label.formatter : [],
      ),
    )
  const plain = (drawing: ReturnType<typeof draw>) => JSON.stringify(drawing.option)

  it('leave charts without a choice of their own exactly as they were', () => {
    for (const type of ['COMBO', 'BAR', 'LINE', 'AREA', 'BAR_HORIZONTAL'] as const) {
      const before = plain(draw(type, two))
      expect(plain(draw(type, two, undefined, { style: { measure_labels: [] } })), type).toBe(
        before,
      )
      expect(
        plain(draw(type, two, undefined, { style: { measure_labels: [null, null] } })),
        type,
      ).toBe(before)
    }
    // A chart of one figure has the chart's switch only.
    const one = result(
      [dim('provinsi')],
      [
        [['Bali'], 1200],
        [['Riau'], 800],
      ],
    )
    expect(plain(draw('BAR', one, undefined, { style: { measure_labels: [false] } }))).toBe(
      plain(draw('BAR', one)),
    )
  })

  it('write the bars of bars with a line, or the line, as the maker chose', () => {
    expect(written(draw('COMBO', two))).toEqual([[], []])
    // The line runs through the bars, so their figures always ride above it on a quiet series.
    const bars = draw('COMBO', two, undefined, { style: { measure_labels: [true] } })
    expect(written(bars)).toEqual([[], [], ['1.200', '800', '300']])
    const line = draw('COMBO', two, undefined, { style: { measure_labels: [null, true] } })
    expect(written(line)).toEqual([[], ['4,5', '3,9', '3,5']])
    // The chart's switch on: the bar writes its figures by itself, and can still keep quiet.
    const on = { labels: true }
    expect(written(draw('COMBO', two, undefined, { style: on }))).toEqual([
      [],
      [],
      ['1.200', '800', '300'],
    ])
    expect(
      written(draw('COMBO', two, undefined, { style: { ...on, measure_labels: [false] } })),
    ).toEqual([[], []])
  })

  it('keep the figures of a bar above a line that writes its own', () => {
    const both = draw('COMBO', two, undefined, { style: { measure_labels: [true, true] } })
    // The bar's figures ride on a quiet series of their own, drawn above the line.
    expect(written(both)).toEqual([[], ['4,5', '3,9', '3,5'], ['1.200', '800', '300']])
    const [bars, line, above] = both.option.series as unknown as {
      name: string
      type: string
      z?: number
      label: { show: boolean; textBorderColor?: string; textBorderWidth?: number }
    }[]
    expect(bars?.label.show).toBe(false)
    expect(above).toMatchObject({
      type: 'scatter',
      name: bars?.name,
      silent: true,
      z: 4,
      tooltip: { show: false },
      labelLayout: { hideOverlap: true },
      label: { textBorderWidth: 3 },
    })
    // Both carry a rim in the colour of the card, so a bar or a line never runs through them.
    expect(line?.label.textBorderWidth).toBe(3)
    expect(line?.label.textBorderColor).toBe(above?.label.textBorderColor)
    // The legend still names each figure once, and hides the bar with its figures.
    const { legend } = both.option as unknown as { legend: { data: string[] } }
    expect(legend.data).toEqual([bars?.name, line?.name])
    // Only the line writes: the bars keep their own series, and their figures stay quiet.
    const line2 = draw('COMBO', two, undefined, { style: { measure_labels: [false, true] } })
    expect(line2.option.series).toHaveLength(2)
  })

  it('write one of several bars or lines, and keep the others quiet', () => {
    const bars = draw('BAR', two, undefined, { style: { measure_labels: [false, true] } })
    expect(written(bars)).toEqual([[], ['4,5', '3,9', '3,5']])
    expect(bars.option.series[1]).toMatchObject({ labelLayout: { hideOverlap: true } })
    // Lines end with their last figure by themselves; one may be left without it.
    expect(written(draw('LINE', two)).map((texts) => texts.length)).toEqual([1, 1])
    const quiet = draw('LINE', two, undefined, { style: { measure_labels: [false] } })
    expect(written(quiet)).toEqual([[], ['3,5']])
    const every = draw('LINE', two, undefined, { style: { measure_labels: [true, false] } })
    expect(written(every)).toEqual([['1.200', '800', '300'], []])
  })

  it('write the parts of a stack inside them, where they fit, in a colour that reads', () => {
    const parts = result(
      [dim('provinsi')],
      [
        [['Bali'], 900, 300],
        [['Riau'], 800, 4],
      ],
    )
    const stack = draw('BAR', parts, undefined, {
      style: { stack: 'STACK', measure_labels: [true, true] },
    })
    const [first, second] = stack.option.series as unknown as {
      label: { position: string; color: string }
      color: string
      data: { label?: { show?: boolean; formatter?: string } }[]
    }[]
    expect(first?.label.position).toBe('inside')
    expect(contrast(first?.label.color ?? '', first?.color ?? '')).toBeGreaterThanOrEqual(4.5)
    expect(written(stack)).toEqual([['900', '800'], ['300']])
    // The part of four is too thin to hold its figure.
    expect(second?.data[1]?.label).toEqual({ show: false })
  })
})
