import { PALETTES, type QueryResult, type ResultDim } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  classBreaks,
  classColors,
  classLegend,
  classOf,
  mapLook,
  mapScale,
  niceLimit,
  provinceValues,
  regionColors,
} from './map-colors'
import { contrast } from './palette'
import { shapeOf, type ChartWords } from './shape'
import { shortFigure } from './text'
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

/** Made-up figures per province name. */
function provinces(rows: [string, number | null][]): QueryResult {
  const dim = { field: 'provinsi', label: 'Provinsi', label_en: null, type: 'TEXT', grain: null }
  return {
    dims: [dim as ResultDim],
    has_series: false,
    measures: [
      {
        label: 'Lowongan',
        label_en: null,
        agg: 'SUM',
        field: null,
        calc: null,
        format: {},
        additive: true,
      },
    ],
    rows: rows.map(([name, value]) => ({ d: [name], m: [value] })),
    totals: [],
    members: rows.length,
    masked: 0,
    truncated: false,
    source_rows: rows.length,
    stamp: { as_of: null, refreshed_at: null },
  } as QueryResult
}

const light = chartTheme(null, { size: 12, motion: false })
const sizes = (values: number[], breaks: number[]) => {
  const out = new Array<number>(breaks.length + 1).fill(0)
  for (const value of values) out[classOf(value, breaks)] = (out[classOf(value, breaks)] ?? 0) + 1
  return out
}

describe('class edges', () => {
  it('read easily: half steps of the leading figure, whole figures stay whole', () => {
    expect(niceLimit(2345, true)).toBe(2500)
    expect(niceLimit(16_000, true)).toBe(15_000)
    expect(niceLimit(2.345, false)).toBe(2.5)
    expect(niceLimit(0.35000000000000003, false)).toBe(0.35)
    expect(niceLimit(0.4, true)).toBe(1)
    expect(niceLimit(-2345, true)).toBe(-2500)
    expect(niceLimit(0, true)).toBe(0)
  })

  it('split the provinces into five classes of about as many each', () => {
    const values = Array.from({ length: 38 }, (_, i) => (i + 1) * 1000)
    const breaks = classBreaks(values)
    expect(breaks).toEqual([9000, 15_000, 25_000, 30_000])
    expect(sizes(values, breaks)).toEqual([8, 6, 10, 5, 9])
  })

  it('never leave a class empty, keeping an exact edge where rounding would', () => {
    const values = [0.12, 0.5, 1.25, 2.4, 3.3, 4.75]
    const breaks = classBreaks(values)
    expect(breaks).toEqual([0.5, 1.5, 4.75])
    expect(sizes(values, breaks).every((size) => size > 0)).toBe(true)
  })

  it('give fewer classes when the figures are few or alike', () => {
    expect(classBreaks([5, 5, 5, 5, 5, 5, 5, 5, 9])).toEqual([9])
    expect(classBreaks([7, 7, 7])).toEqual([])
    expect(classBreaks([42])).toEqual([])
    expect(classBreaks([])).toEqual([])
  })
})

describe('class colours', () => {
  it('end on the strongest colour, however many classes there are', () => {
    const colors = ['c0', 'c1', 'c2', 'c3', 'c4']
    expect(mapScale([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], colors).colors).toEqual(colors)
    const two = mapScale([5, 5, 9], colors)
    expect(two.colors).toEqual(['c3', 'c4'])
    expect([two.colorOf(5), two.colorOf(9)]).toEqual(['c3', 'c4'])
    expect(mapScale([7, 7], colors).colorOf(7)).toBe('c4')
  })

  it('go from faint to strong in every palette and theme, each class apart', () => {
    for (const look of [null, 'dark', 'contrast'] as const) {
      const theme = chartTheme(look, { size: 12, motion: false })
      const map = mapLook(theme)
      for (const palette of PALETTES) {
        const colors = classColors(palette, theme)
        expect(colors).toHaveLength(5)
        colors.slice(1).forEach((color, i) => {
          expect(contrast(color, colors[i] as string), `${look} ${palette} ${i}`).toBeGreaterThan(
            1.25,
          )
        })
        // The strongest class stands out from the sea like a line on a chart.
        expect(contrast(colors[4] as string, map.sea), `${look} ${palette}`).toBeGreaterThan(3)
        expect(contrast(colors[0] as string, map.sea), `${look} ${palette}`).toBeGreaterThan(1.1)
      }
    }
  })

  it('keep the sea, the neighbours and the stripes of no data apart', () => {
    for (const look of [null, 'dark', 'contrast'] as const) {
      const theme = chartTheme(look, { size: 12, motion: false })
      const map = mapLook(theme)
      expect(contrast(map.sea, theme.surface), String(look)).toBeGreaterThan(1.1)
      expect(contrast(map.land, map.sea), String(look)).toBeGreaterThan(1.1)
      expect(contrast(map.hatch, map.empty), String(look)).toBeGreaterThan(1.5)
    }
  })
})

describe('the key of the colours', () => {
  const colors = classColors('PASKER', light)
  const key = (values: number[], format = {}) =>
    classLegend(mapScale(values, colors), values, format, 'id').map((item) => item.label)

  it('names each class by its edges', () => {
    expect(key([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toEqual(['< 3', '3–5', '5–7', '7–9', '≥ 9'])
    expect(key([0.12, 0.5, 1.25, 2.4, 3.3, 4.75])).toEqual([
      '< 0,50',
      '0,50–1,50',
      '1,50–4,75',
      '≥ 4,75',
    ])
  })

  it('writes large figures short and shares as percentages', () => {
    const thousands = Array.from({ length: 38 }, (_, i) => (i + 1) * 1000)
    const short = (value: number) => shortFigure(value, {}, 'id')
    expect(key(thousands)).toEqual([
      `< ${short(9000)}`,
      `${short(9000)}–${short(15_000)}`,
      `${short(15_000)}–${short(25_000)}`,
      `${short(25_000)}–${short(30_000)}`,
      `≥ ${short(30_000)}`,
    ])
    const shares = Array.from({ length: 10 }, (_, i) => (i + 1) * 0.05)
    expect(key(shares, { style: 'PERCENT' })).toEqual([
      '< 15%',
      '15%–25%',
      '25%–35%',
      '35%–45%',
      '≥ 45%',
    ])
  })

  it('shows one class for one figure, and nothing without figures', () => {
    const one = classLegend(mapScale([7, 7], colors), [7, 7], {}, 'id')
    expect(one).toEqual([{ color: colors[4], label: '7' }])
    expect(key([])).toEqual([])
  })
})

describe('the colours in the table of the map', () => {
  it('follow the class of each province; other names and empty figures have none', () => {
    const answer = provinces([
      ['Jawa Barat', 100],
      ['Prov. DKI Jakarta', 300],
      ['Bali', null],
      ['Luar Negeri', 50],
    ])
    const shape = shapeOf(answer, 'id', words, { fillTime: false })
    expect(provinceValues(shape).sort()).toEqual([100, 300])
    const colors = classColors('PASKER', light)
    const found = regionColors(shape, 'PASKER', light)
    expect(found.get('Jawa Barat')).toBe(colors[3])
    expect(found.get('Prov. DKI Jakarta')).toBe(colors[4])
    expect(found.get('Bali')).toBeNull()
    expect(found.get('Luar Negeri')).toBeNull()
  })
})
