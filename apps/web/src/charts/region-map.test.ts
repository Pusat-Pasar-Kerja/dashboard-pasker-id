import type { QueryResult } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { classColors, mapLook } from './map-colors'
import { colorKey } from './option'
import { MemberColors } from './palette'
import {
  landWidth,
  MAP_RATIO,
  mapBox,
  regionMapOption,
  ZOOM,
  zoomStep,
  type RegionMapInput,
} from './region-map'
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

/** Made-up figures: Bali has none, and one name is no province. */
const answer = {
  dims: [{ field: 'provinsi', label: 'Provinsi', label_en: null, type: 'TEXT', grain: null }],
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
  rows: [
    { d: ['Jawa Barat'], m: [100] },
    { d: ['DI Yogyakarta'], m: [300] },
    { d: ['Bali'], m: [null] },
    { d: ['Luar Negeri'], m: [50] },
  ],
  totals: [],
  members: 4,
  masked: 0,
  truncated: false,
  source_rows: 4,
  stamp: { as_of: null, refreshed_at: null },
} as unknown as QueryResult

/** Nusa Tenggara Barat (52) is not in the figures at all. */
const shapes = {
  provinces: ['32', '34', '51', '52'],
  neighbours: ['~Negeri Contoh'],
  bounds: { west: 100, south: -10, east: 120, north: 0 },
}

function draw(more: Partial<RegionMapInput> = {}) {
  const theme = more.theme ?? chartTheme(null, { size: 12, motion: true })
  const drawing = regionMapOption({
    result: answer,
    shape: shapeOf(answer, 'id', words, { fillTime: false }),
    palette: 'PASKER',
    theme,
    locale: 'id',
    words,
    none: 'Tidak Ada Data',
    shapes,
    mapName: 'peta-uji',
    width: 490,
    height: 200,
    selected: null,
    view: { zoom: 1 },
    ...more,
  })
  const option = drawing.option as {
    animation: boolean
    tooltip: { show?: boolean; formatter?: (item: { dataIndex: number }) => unknown }
    series: {
      map: string
      roam: boolean | string
      zoom: number
      center?: number[]
      boundingCoords: number[][]
      layoutSize: number
      data: {
        name: string
        value?: number | null
        silent?: boolean
        cursor?: string
        itemStyle: {
          areaColor: string
          borderColor: string
          borderWidth: number
          opacity?: number
          decal?: { color: string }
        }
      }[]
    }[]
  }
  const series = option.series[0]
  if (!series) throw new Error('no map')
  return { ...drawing, option, series, theme }
}

const byName = (series: ReturnType<typeof draw>['series'], name: string) => {
  const item = series.data.find((data) => data.name === name)
  if (!item) throw new Error(name)
  return item
}

describe('zoom buttons', () => {
  it('go from 1 to 8 times in steps of 1.6, and back', () => {
    const up = [1]
    while (up.length < 8) up.push(zoomStep(up.at(-1) as number, 1))
    expect(up).toEqual([1, 1.6, 2.56, 4.096, 6.5536, 8, 8, 8])
    const down = [ZOOM.most as number]
    while (down.length < 8) down.push(zoomStep(down.at(-1) as number, -1))
    expect(down).toEqual([8, 5, 3.125, 1.953125, 1.220703125, 1, 1, 1])
    expect(zoomStep(1.6, -1)).toBe(1)
  })
})

describe('the box of the map', () => {
  it('keeps the shape of Indonesia, whatever the room', () => {
    expect(mapBox(980, 1000)).toEqual({ width: 980, height: 400 })
    expect(mapBox(1000, 200)).toEqual({ width: 490, height: 200 })
    expect(mapBox(0, 300)).toEqual({ width: 0, height: 0 })
    expect(MAP_RATIO).toBe(2.45)
  })

  it('leaves a little sea around the land', () => {
    // 20 by 10 degrees: the height decides, less a sea edge on both sides.
    expect(landWidth(shapes.bounds, 490, 200)).toBeCloseTo(376)
    expect(landWidth(shapes.bounds, 300, 200)).toBeCloseTo(282)
  })
})

describe('the drawing of the province map', () => {
  it('draws the neighbours first, in grey, deaf to the pointer', () => {
    const { series, picks, theme } = draw()
    expect(series.data.map((data) => data.name)).toEqual(['~Negeri Contoh', '32', '34', '51', '52'])
    const neighbour = byName(series, '~Negeri Contoh')
    expect(neighbour.silent).toBe(true)
    expect(neighbour.itemStyle.areaColor).toBe(mapLook(theme).land)
    expect(picks[0]).toBeNull()
  })

  it('colours each province by its class and stripes the ones without figures', () => {
    const { series, picks, theme, stripes } = draw()
    const colors = classColors('PASKER', theme)
    expect(byName(series, '32').itemStyle.areaColor).toBe(colors[3])
    expect(byName(series, '34').itemStyle.areaColor).toBe(colors[4])
    for (const code of ['51', '52']) {
      const empty = byName(series, code)
      expect(empty.value).toBeNull()
      expect(empty.itemStyle.areaColor).toBe(mapLook(theme).empty)
      expect(empty.itemStyle.decal?.color).toBe(mapLook(theme).hatch)
      // One object for all of them, so ECharts makes the stripes once (map-roam.ts).
      expect(empty.itemStyle.decal).toBe(stripes)
    }
    // Bali is in the figures, if empty, so it can still be chosen; as on the squares.
    expect(byName(series, '51').cursor).toBe('pointer')
    expect(byName(series, '52').cursor).toBe('default')
    expect(picks.map((member) => member?.key ?? null)).toEqual([
      null,
      'Jawa Barat',
      'DI Yogyakarta',
      'Bali',
      null,
    ])
    expect(picks[1]?.label).toBe('Jawa Barat')
  })

  it('tells the figure on hover, and "Tidak Ada Data" where there is none', () => {
    const { option } = draw()
    const tip = (index: number) => option.tooltip.formatter?.({ dataIndex: index })
    expect(tip(0)).toBe('')
    const west = tip(1) as HTMLElement
    expect(west.textContent).toContain('Jawa Barat')
    expect(west.textContent).toContain('100')
    expect(west.textContent).toContain('Lowongan')
    expect((tip(3) as HTMLElement).textContent).toContain('Bali')
    expect((tip(3) as HTMLElement).textContent).toContain('Tidak Ada Data')
    expect((tip(4) as HTMLElement).textContent).toContain('Nusa Tenggara Barat')
  })

  it('marks the chosen province with a thick edge and lets the others step back', () => {
    const { series, theme } = draw({ selected: new Set(['DI Yogyakarta']) })
    const chosen = byName(series, '34').itemStyle
    expect(chosen.borderColor).toBe(mapLook(theme).focus)
    expect(chosen.borderWidth).toBeGreaterThanOrEqual(2.5)
    expect(chosen.opacity).toBe(1)
    expect(byName(series, '32').itemStyle.opacity).toBe(0.35)
    expect(byName(draw().series, '32').itemStyle.opacity).toBe(1)
  })

  it('starts from where the reader left it, and leaves moving it to the page', () => {
    const whole = draw()
    expect(whole.series.roam).toBe(false)
    expect(whole.series.zoom).toBe(1)
    expect(whole.series.center).toBeUndefined()
    expect(whole.series.map).toBe('peta-uji')
    expect(whole.series.boundingCoords).toEqual([
      [100, 0],
      [120, -10],
    ])
    const near = draw({ view: { zoom: 2.56, center: [110, -7] } })
    // The page moves the map (map-roam.ts): ECharts' own dragging could not be switched on
    // without drawing again, and would hold a finger that scrolls the page.
    expect(near.series.roam).toBe(false)
    expect(near.series.zoom).toBe(2.56)
    expect(near.series.center).toEqual([110, -7])
    // Back to the whole country: a centre left from a drag no longer counts.
    expect(draw({ view: { zoom: 1, center: [110, -7] } }).series.center).toBeUndefined()
  })

  it('stays still for files and with reduced motion', () => {
    const file = draw({ still: true, view: { zoom: 4, center: [110, -7] } })
    expect(file.option.animation).toBe(false)
    expect(file.option.tooltip.show).toBe(false)
    expect(file.series.roam).toBe(false)
    expect(file.series.zoom).toBe(1)
    const calm = draw({ theme: chartTheme(null, { size: 12, motion: false }) })
    expect(calm.option.animation).toBe(false)
    expect(draw().option.animation).toBe(true)
  })

  it('gives its colours to the table of the chart, not those of the squares', () => {
    const theme = chartTheme(null, { size: 12, motion: false })
    const parts = {
      type: 'MAP' as const,
      result: answer,
      shape: shapeOf(answer, 'id', words, { fillTime: false }),
      palette: 'PASKER' as const,
      theme,
      words,
      locale: 'id' as const,
      colors: new MemberColors(),
      fieldName: (id: string) => id,
    }
    const key = colorKey({ ...parts, style: {} })
    const colors = classColors('PASKER', theme)
    expect(key).toMatchObject({ kind: 'members', dim: 0 })
    if (key?.kind !== 'members') throw new Error('no key')
    expect(key.colors.get('Jawa Barat')).toBe(colors[3])
    expect(key.colors.get('DI Yogyakarta')).toBe(colors[4])
    expect(key.colors.get('Bali')).toBeNull()
    expect(key.colors.get('Luar Negeri')).toBeNull()
    expect(colorKey({ ...parts, style: { map_shape: 'TILES' } })).toBeNull()
  })

  it('draws in the dark and high contrast themes too', () => {
    for (const look of ['dark', 'contrast'] as const) {
      const theme = chartTheme(look, { size: 12, motion: false })
      const { series } = draw({ theme })
      expect(byName(series, '32').itemStyle.areaColor).toBe(classColors('PASKER', theme)[3])
      expect(byName(series, '32').itemStyle.borderColor).toBe(mapLook(theme).edge)
    }
  })
})
