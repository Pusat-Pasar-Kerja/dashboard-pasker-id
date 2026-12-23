import type { QueryResult } from '@dashboard/shared'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { regencyFile } from '../test/regencies'
import {
  drawsRegions,
  joinRegencies,
  mapLevelOf,
  mapNames,
  mapsReadyFor,
  NEIGHBOUR_FILE,
  PROVINCE_FILE,
  REGENCY_FILE,
  regencyLoader,
} from './geo'
import { classColors, mapLook } from './map-colors'
import { colorKey } from './option'
import { MemberColors } from './palette'
import {
  mapFrame,
  mapHome,
  regionMapOption,
  regionsOf,
  ZOOM,
  zoomLimits,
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

/** Made-up vacancies by regency and city, written as data often writes them. */
function answerOf(rows: [string | null, number | null][]): QueryResult {
  return {
    dims: [
      { field: 'kabupaten', label: 'Kabupaten/Kota', label_en: null, type: 'TEXT', grain: null },
    ],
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
  } as unknown as QueryResult
}

const answer = answerOf([
  ['KAB. BANDUNG', 100],
  ['Kota Bandung', 300],
  ['Kabupaten Sleman', null],
  ['Kota Antah Berantah', 50],
])

const neighbours = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Negeri Contoh' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [100, 0],
            [101, 0],
            [101, 1],
            [100, 0],
          ],
        ],
      },
    },
  ],
}

const shapes = joinRegencies(regencyFile, neighbours)
const realShapes = joinRegencies(
  JSON.parse(readFileSync(resolve(process.cwd(), 'public', REGENCY_FILE), 'utf8')),
  null,
)

describe('joining the regency borders', () => {
  it('lays the regencies over the neighbours, each named by its code', () => {
    expect(shapes.collection.features.map((feature) => feature.properties.name)).toEqual([
      '~Negeri Contoh',
      '32.04',
      '32.73',
      '34.04',
      '34.71',
    ])
    expect(shapes.neighbours).toEqual(['~Negeri Contoh'])
    expect(shapes.regencies.map((regency) => regency.code)).toEqual([
      '32.04',
      '32.73',
      '34.04',
      '34.71',
    ])
    expect(joinRegencies(regencyFile, null).neighbours).toEqual([])
  })

  it('fits the map to the regencies, and knows the box of each province', () => {
    const near = (bounds: { west: number; south: number; east: number; north: number }) =>
      [bounds.west, bounds.south, bounds.east, bounds.north].map((value) => value.toFixed(2))
    expect(near(shapes.bounds)).toEqual(['106.00', '-8.00', '110.60', '-5.90'])
    expect(near(shapes.provinceBounds.get('32') ?? shapes.bounds)).toEqual([
      '106.00',
      '-8.00',
      '106.40',
      '-7.80',
    ])
    expect(near(shapes.provinceBounds.get('34') ?? shapes.bounds)).toEqual([
      '110.00',
      '-7.00',
      '110.60',
      '-5.90',
    ])
  })

  it('finds the units however the data writes them', () => {
    expect(shapes.find('KAB. BANDUNG')?.code).toBe('32.04')
    expect(shapes.find('Bandung')?.code).toBe('32.04')
    expect(shapes.find('Kota Bandung')?.code).toBe('32.73')
    expect(shapes.find('Yogyakarta')?.code).toBe('34.71')
    expect(shapes.find('Kota Antah Berantah')).toBeNull()
  })

  it('loads the regency file and the neighbours once, only when asked', async () => {
    const read = vi.fn((path: string) =>
      Promise.resolve(path === REGENCY_FILE ? regencyFile : neighbours),
    )
    const loader = regencyLoader(read)
    expect(read).not.toHaveBeenCalled()
    expect(loader.now()).toBeNull()
    const first = await loader.load()
    expect(await loader.load()).toBe(first)
    expect(loader.now()).toBe(first)
    expect(read.mock.calls.map(([path]) => path).sort()).toEqual(
      [NEIGHBOUR_FILE, REGENCY_FILE].sort(),
    )
  })

  it('refuses a regency file that is missing', async () => {
    await expect(regencyLoader(() => Promise.resolve(null)).load()).rejects.toThrow('MAP_FILE')
  })
})

describe('the level of a map', () => {
  const provinces = ['Jawa Barat', 'DI Yogyakarta', 'Bali']
  const units = ['Kab. Bogor', 'KOTA BANDUNG', 'Kota Adm. Jakarta Pusat', '32.04']

  it('follows the names in the data while the choice is left open', () => {
    expect(mapLevelOf({}, provinces)).toBe('PROVINCE')
    expect(mapLevelOf({}, units)).toBe('REGENCY')
    expect(mapLevelOf({}, mapNames(answer))).toBe('REGENCY')
    // More regencies than provinces decide it; names that are neither do not count.
    expect(mapLevelOf({}, ['Kab. Bogor', 'Jawa Barat', 'Kota Bandung', 'Luar Negeri'])).toBe(
      'REGENCY',
    )
    expect(mapLevelOf({}, ['Kab. Bogor', 'Jawa Barat'])).toBe('PROVINCE')
    expect(mapLevelOf({}, [null, 'Luar Negeri'])).toBe('PROVINCE')
  })

  it('keeps provinces for charts saved before the choice, when the names are not known', () => {
    expect(mapLevelOf({})).toBe('PROVINCE')
    expect(mapLevelOf({}, null)).toBe('PROVINCE')
  })

  it('takes the choice of the editor over the names', () => {
    expect(mapLevelOf({ map_level: 'PROVINCE' }, units)).toBe('PROVINCE')
    expect(mapLevelOf({ map_level: 'REGENCY' }, provinces)).toBe('REGENCY')
    expect(mapLevelOf({ map_level: 'REGENCY' })).toBe('REGENCY')
  })

  it('draws regencies on the real map even when squares were chosen', () => {
    expect(drawsRegions('MAP', { map_shape: 'TILES' }, units)).toBe(true)
    expect(drawsRegions('MAP', { map_shape: 'TILES', map_level: 'REGENCY' })).toBe(true)
    expect(drawsRegions('MAP', { map_shape: 'TILES' }, provinces)).toBe(false)
    expect(drawsRegions('MAP', { map_shape: 'TILES', map_level: 'PROVINCE' }, units)).toBe(false)
    expect(drawsRegions('MAP', {}, units)).toBe(true)
    expect(drawsRegions('BAR', { map_level: 'REGENCY' }, units)).toBe(false)
  })
})

describe('files that wait for the borders', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const asked = async (charts: Parameters<typeof mapsReadyFor>[0]) => {
    const fetch = vi.fn((_path: string) => Promise.reject(new Error('offline')))
    vi.stubGlobal('fetch', fetch)
    // Without borders a file shows a note instead, so a failure is no reason to stop.
    await expect(mapsReadyFor(charts)).resolves.toBeUndefined()
    const base = import.meta.env.BASE_URL
    return [...new Set(fetch.mock.calls.map(([path]) => String(path).replace(base, '')))]
      .filter((path) => path !== NEIGHBOUR_FILE)
      .sort()
  }

  it('wait for the regency borders when the answer holds regencies', async () => {
    expect(await asked([{ chart_type: 'MAP', style: {}, result: answer }])).toEqual([REGENCY_FILE])
    expect(
      await asked([{ chart_type: 'MAP', style: { map_shape: 'TILES' }, result: answer }]),
    ).toEqual([REGENCY_FILE])
    expect(await asked([{ chart_type: 'MAP', style: { map_level: 'REGENCY' } }])).toEqual([
      REGENCY_FILE,
    ])
  })

  it('wait for the province borders otherwise, as before', async () => {
    const provinceAnswer = answerOf([['Jawa Barat', 1]])
    expect(await asked([{ chart_type: 'MAP', style: {}, result: provinceAnswer }])).toEqual([
      PROVINCE_FILE,
    ])
    expect(
      await asked([{ chart_type: 'MAP', style: { map_level: 'PROVINCE' }, result: answer }]),
    ).toEqual([PROVINCE_FILE])
    expect(
      await asked([{ chart_type: 'MAP', style: { map_shape: 'TILES' }, result: provinceAnswer }]),
    ).toEqual([])
    expect(
      await asked([
        { chart_type: 'MAP', style: {}, result: provinceAnswer },
        { chart_type: 'MAP', style: {}, result: answer },
        { chart_type: 'BAR', style: {}, result: answer },
      ]),
    ).toEqual([REGENCY_FILE, PROVINCE_FILE].sort())
  })
})

function draw(more: Partial<RegionMapInput> = {}) {
  const result = more.result ?? answer
  const theme = more.theme ?? chartTheme(null, { size: 12, motion: true })
  const drawing = regionMapOption({
    result,
    shape: shapeOf(result, 'id', words, { fillTime: false }),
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
    tooltip: { formatter?: (item: { dataIndex: number }) => unknown }
    series: {
      zoom: number
      roam: boolean | string
      boundingCoords: number[][]
      scaleLimit: { min: number; max: number }
      data: {
        name: string
        value?: number | null
        cursor?: string
        itemStyle: { areaColor: string; decal?: { color: string } }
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

describe('the drawing of the regency map', () => {
  it('colours each unit by its class, as the province map does', () => {
    const { series, theme } = draw()
    expect(series.data.map((data) => data.name)).toEqual([
      '~Negeri Contoh',
      '32.04',
      '32.73',
      '34.04',
      '34.71',
    ])
    const colors = classColors('PASKER', theme)
    expect(byName(series, '32.04').itemStyle.areaColor).toBe(colors[3])
    expect(byName(series, '32.73').itemStyle.areaColor).toBe(colors[4])
    // "Tidak Ada Data" is not zero: Sleman has no figure, Kota Yogyakarta is not in the data.
    for (const code of ['34.04', '34.71']) {
      const empty = byName(series, code)
      expect(empty.value).toBeNull()
      expect(empty.itemStyle.areaColor).toBe(mapLook(theme).empty)
      expect(empty.itemStyle.decal?.color).toBe(mapLook(theme).hatch)
    }
    expect(byName(series, '34.04').cursor).toBe('pointer')
    expect(byName(series, '34.71').cursor).toBe('default')
  })

  it('names each unit in full on hover, and picks the name the data wrote', () => {
    const { option, picks } = draw()
    const tip = (index: number) => option.tooltip.formatter?.({ dataIndex: index }) as Node
    expect(option.tooltip.formatter?.({ dataIndex: 0 })).toBe('')
    expect(tip(1).textContent).toContain('Kabupaten Bandung')
    expect(tip(1).textContent).toContain('100')
    expect(tip(2).textContent).toContain('Kota Bandung')
    expect(tip(3).textContent).toContain('Kabupaten Sleman')
    expect(tip(3).textContent).toContain('Tidak Ada Data')
    expect(tip(4).textContent).toContain('Kota Yogyakarta')
    expect(picks).toEqual([
      null,
      { key: 'KAB. BANDUNG', other: false, label: 'Kabupaten Bandung' },
      { key: 'Kota Bandung', other: false, label: 'Kota Bandung' },
      { key: 'Kabupaten Sleman', other: false, label: 'Kabupaten Sleman' },
      null,
    ])
  })

  it('opens around the provinces that have figures', () => {
    // Figures in both provinces: all of the map.
    expect(draw().series.boundingCoords).toEqual([
      [shapes.bounds.west, shapes.bounds.north],
      [shapes.bounds.east, shapes.bounds.south],
    ])
    // Figures in one: the map opens around it, and the button goes back there.
    const sleman = answerOf([['Sleman', 5]])
    const around = shapes.provinceBounds.get('34')
    expect(draw({ result: sleman }).series.boundingCoords).toEqual([
      [around?.west, around?.north],
      [around?.east, around?.south],
    ])
    const frame = mapFrame(shapes, shapeOf(sleman, 'id', words, { fillTime: false }), 490, 200)
    expect(frame.fitted).toBe(true)
    expect(frame.home).toBe(around)
    expect(
      mapFrame(shapes, shapeOf(answer, 'id', words, { fillTime: false }), 490, 200).fitted,
    ).toBe(false)
  })

  it('fits only when that brings the land at least half again closer', () => {
    const java = ['32', '33', '34', '35', '36']
    const codesIn = (provinces: string[]) =>
      realShapes.regencies
        .filter((regency) => provinces.includes(regency.province))
        .map((regency) => regency.code)
    expect(mapHome(realShapes, codesIn(['34']), 1200, 490)).toBe(
      realShapes.provinceBounds.get('34'),
    )
    expect(mapHome(realShapes, codesIn(java), 1200, 490)).not.toBe(realShapes.bounds)
    // Aceh and Papua Selatan lie at both ends of Indonesia: no closer than the whole country.
    expect(mapHome(realShapes, codesIn(['11', '93']), 1200, 490)).toBe(realShapes.bounds)
    expect(mapHome(realShapes, [], 1200, 490)).toBe(realShapes.bounds)
    const provinceLayer = { provinces: ['34'], neighbours: [], bounds: realShapes.bounds }
    expect(mapHome(provinceLayer, ['34.71'], 1200, 490)).toBe(realShapes.bounds)
  })

  it('zooms in doubles until a small city of Java can be pointed at', () => {
    // A laptop: 32 times brings Kota Magelang, 0.04 degrees wide, to some 26 pixels.
    const laptop = zoomLimits('REGENCY', realShapes.bounds, 1200, 490)
    expect(laptop).toEqual({ least: 1, most: 32, step: 2 })
    // A phone needs more, up to 128 times.
    expect(zoomLimits('REGENCY', realShapes.bounds, 343, 140)).toEqual({
      least: 1,
      most: 128,
      step: 2,
    })
    // Opened around one small province, two times is still there.
    const jakarta = realShapes.provinceBounds.get('31')
    if (!jakarta) throw new Error('no Jakarta')
    expect(zoomLimits('REGENCY', jakarta, 1200, 490).most).toBeGreaterThanOrEqual(2)
    // Provinces keep their eight times.
    expect(zoomLimits('PROVINCE', realShapes.bounds, 1200, 490)).toBe(ZOOM)
    const steps = [1]
    while (steps.length < 7) steps.push(zoomStep(steps.at(-1) as number, 1, laptop))
    expect(steps).toEqual([1, 2, 4, 8, 16, 32, 32])
    expect(zoomStep(2, -1, laptop)).toBe(1)
    const near = draw({ view: { zoom: 4 } })
    expect(near.series).toMatchObject({ zoom: 4, roam: 'move' })
    expect(near.series.scaleLimit.min).toBe(1)
  })

  it('reads regencies as the names of its regions, provinces as before', () => {
    const regions = regionsOf(shapes)
    expect(regions.level).toBe('REGENCY')
    expect(regions.codes).toEqual(['32.04', '32.73', '34.04', '34.71'])
    expect(regions.name('34.04')).toBe('Kabupaten Sleman')
    expect(regions.codeOf('Kab. Sleman')).toBe('34.04')
    const provinces = regionsOf({ provinces: ['34'], neighbours: [], bounds: shapes.bounds })
    expect(provinces.level).toBe('PROVINCE')
    expect(provinces.name('34')).toBe('DI Yogyakarta')
    expect(provinces.codeOf('Daerah Istimewa Yogyakarta')).toBe('34')
  })

  it('gives its colours to the table once the list of units is loaded', () => {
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
      style: {},
    }
    const regencyCode = (text: string) => shapes.find(text)?.code ?? null
    const key = colorKey({ ...parts, regencyCode })
    const colors = classColors('PASKER', theme)
    if (key?.kind !== 'members') throw new Error('no key')
    expect(key.colors.get('KAB. BANDUNG')).toBe(colors[3])
    expect(key.colors.get('Kota Bandung')).toBe(colors[4])
    expect(key.colors.get('Kabupaten Sleman')).toBeNull()
    expect(key.colors.get('Kota Antah Berantah')).toBeNull()
    // Before the list is there, the table has no colours rather than wrong ones.
    expect(colorKey(parts)).toBeNull()
    expect(colorKey({ ...parts, regencyCode: null })).toBeNull()
  })
})
