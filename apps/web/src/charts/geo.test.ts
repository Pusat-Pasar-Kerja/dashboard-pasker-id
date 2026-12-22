import { PROVINCES } from '@dashboard/shared'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  boundsOf,
  drawsRegions,
  joinShapes,
  mapLoader,
  mapShapeOf,
  mapsReadyFor,
  NEIGHBOUR_FILE,
  PROVINCE_FILE,
  readNeighbours,
  readProvinces,
  readSiteFile,
  type GeoFeature,
} from './geo'

const provinceFile: unknown = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public', PROVINCE_FILE), 'utf8'),
)
const neighbourText = readFileSync(resolve(process.cwd(), 'public', NEIGHBOUR_FILE), 'utf8')
const neighbourFile: unknown = JSON.parse(neighbourText)

/** A made-up square, enough for a shape. */
const square = (x: number, y: number, size = 1) => [
  [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
    [x, y],
  ],
]
const feature = (name: string | null, geometry: unknown) => ({
  type: 'Feature',
  properties: name === null ? {} : { name },
  geometry,
})
const collection = (...features: unknown[]) => ({ type: 'FeatureCollection', features })

/** Two made-up provinces, one of them under an older name. */
const tinyProvinces = collection(
  feature('Prov. Jawa Barat', { type: 'Polygon', coordinates: square(106, -7) }),
  feature('D.I. Yogyakarta', { type: 'Polygon', coordinates: square(110, -8, 0.5) }),
)

/** A made-up neighbour file: two pieces of one country, Indonesia itself, and junk. */
const tinyNeighbours = collection(
  feature('Negeri Contoh', { type: 'Polygon', coordinates: square(100, 2) }),
  feature('Negeri Contoh', { type: 'MultiPolygon', coordinates: [square(103, 3)] }),
  feature('Negara Pulau', { type: 'Polygon', coordinates: square(125, -9) }),
  feature('Indonesia', { type: 'Polygon', coordinates: square(95, -11, 40) }),
  feature('Jawa Barat', { type: 'Polygon', coordinates: square(106, -7) }),
  feature('Garis Saja', {
    type: 'LineString',
    coordinates: [
      [1, 1],
      [2, 2],
    ],
  }),
  feature('Rusak', {
    type: 'Polygon',
    coordinates: [
      [
        [1, 1],
        ['a', 2],
      ],
    ],
  }),
)

const names = (features: GeoFeature[]) => features.map((item) => item.properties.name)

describe('the province borders that come with the site', () => {
  it('hold all 38 provinces, each found by its name', () => {
    const { features, unknown } = readProvinces(provinceFile)
    expect(unknown).toEqual([])
    expect(names(features).sort()).toEqual(PROVINCES.map((province) => province.code).sort())
  })

  it('reach Daerah Istimewa Yogyakarta through its other name', () => {
    const raw = provinceFile as { features: { properties: { name: string } }[] }
    expect(raw.features.map((item) => item.properties.name)).toContain('Daerah Istimewa Yogyakarta')
    expect(names(readProvinces(provinceFile).features)).toContain('34')
  })

  it('cover Indonesia from Sabang to Merauke', () => {
    const bounds = boundsOf(readProvinces(provinceFile).features)
    expect(bounds.west).toBeGreaterThan(94)
    expect(bounds.west).toBeLessThan(96)
    expect(bounds.east).toBeGreaterThan(140)
    expect(bounds.east).toBeLessThan(142)
    expect(bounds.south).toBeLessThan(-10)
    expect(bounds.north).toBeGreaterThan(5)
  })
})

describe('the neighbouring countries that come with the site', () => {
  it('stay small, so the map does not wait for them', () => {
    expect(new TextEncoder().encode(neighbourText).length).toBeLessThan(100_000)
  })

  it('hold the countries around Indonesia, never Indonesia or a province', () => {
    const features = readNeighbours(neighbourFile)
    const raw = (neighbourFile as { features: { properties: { name: string } }[] }).features
    expect(features).toHaveLength(raw.length)
    expect(names(features)).toEqual(
      expect.arrayContaining(['~Malaysia', '~Timor-Leste', '~Papua New Guinea', '~Australia']),
    )
    expect(names(features).every((name) => name.startsWith('~'))).toBe(true)
  })

  it('reach no farther than the box around Indonesia', () => {
    const bounds = boundsOf(readNeighbours(neighbourFile))
    expect(bounds.west).toBeGreaterThanOrEqual(90)
    expect(bounds.east).toBeLessThanOrEqual(150)
    expect(bounds.south).toBeGreaterThanOrEqual(-15)
    expect(bounds.north).toBeLessThanOrEqual(12)
  })

  it('leave the map fitted to the provinces', () => {
    const shapes = joinShapes(provinceFile, neighbourFile)
    expect(shapes.neighbours.length).toBeGreaterThan(10)
    expect(shapes.bounds).toEqual(boundsOf(readProvinces(provinceFile).features))
  })
})

describe('reading a border file', () => {
  it('names each province by its code and joins its pieces', () => {
    const split = collection(
      ...tinyProvinces.features,
      feature('Jawa Barat', { type: 'Polygon', coordinates: square(108, -7) }),
    )
    const { features, unknown } = readProvinces(split)
    expect(unknown).toEqual([])
    expect(names(features)).toEqual(['32', '34'])
    expect(features[0]?.geometry.type).toBe('MultiPolygon')
    expect(features[0]?.geometry.coordinates).toHaveLength(2)
  })

  it('lists what is no province, and refuses a file without any', () => {
    const odd = collection(
      ...tinyProvinces.features,
      feature('Luar Negeri', { type: 'Polygon', coordinates: square(0, 0) }),
      feature('Bali', { type: 'Point', coordinates: [115, -8] }),
      feature(null, { type: 'Polygon', coordinates: square(0, 0) }),
    )
    expect(readProvinces(odd).unknown).toEqual(['Luar Negeri', 'Bali', ''])
    expect(() => readProvinces(collection(feature('Luar Negeri', null)))).toThrow('MAP_FILE')
    expect(() => readProvinces({ type: 'Feature' })).toThrow('MAP_FILE')
    expect(() => readProvinces(null)).toThrow('MAP_FILE')
  })

  it('takes the neighbours apart from the provinces, one shape per country', () => {
    const neighbours = readNeighbours(tinyNeighbours)
    expect(names(neighbours)).toEqual(['~Negeri Contoh', '~Negara Pulau'])
    expect(neighbours[0]?.geometry).toEqual({
      type: 'MultiPolygon',
      coordinates: [square(100, 2), square(103, 3)],
    })
    expect(readNeighbours(null)).toEqual([])
    expect(readNeighbours('<!doctype html>')).toEqual([])
  })

  it('lays the provinces over the neighbours and fits the map to the provinces only', () => {
    const shapes = joinShapes(tinyProvinces, tinyNeighbours)
    expect(names(shapes.collection.features)).toEqual([
      '~Negeri Contoh',
      '~Negara Pulau',
      '32',
      '34',
    ])
    expect(shapes.provinces).toEqual(['32', '34'])
    expect(shapes.neighbours).toEqual(['~Negeri Contoh', '~Negara Pulau'])
    expect(shapes.bounds).toEqual({ west: 106, south: -8, east: 110.5, north: -6 })
    expect(joinShapes(tinyProvinces, null).neighbours).toEqual([])
  })
})

describe('loading the borders', () => {
  const files = (neighbours: () => Promise<unknown>) =>
    vi.fn((path: string) =>
      path === PROVINCE_FILE ? Promise.resolve(tinyProvinces) : neighbours(),
    )

  it('asks for each file once and keeps the answer', async () => {
    const read = files(() => Promise.resolve(tinyNeighbours))
    const loader = mapLoader(read)
    expect(loader.now()).toBeNull()
    const first = await loader.load()
    expect(await loader.load()).toBe(first)
    expect(loader.now()).toBe(first)
    expect(read.mock.calls.map(([path]) => path).sort()).toEqual(
      [NEIGHBOUR_FILE, PROVINCE_FILE].sort(),
    )
    expect(first.neighbours).toHaveLength(2)
  })

  it('works without the neighbours, missing or broken', async () => {
    for (const neighbours of [
      () => Promise.resolve(null),
      () => Promise.reject(new Error('MAP_FILE')),
    ]) {
      const shapes = await mapLoader(files(neighbours)).load()
      expect(shapes.provinces).toEqual(['32', '34'])
      expect(shapes.neighbours).toEqual([])
    }
  })

  it('forgets a failed load, so trying again asks again', async () => {
    let fail = true
    const loader = mapLoader((path) => {
      if (path !== PROVINCE_FILE) return Promise.resolve(null)
      return fail ? Promise.reject(new Error('down')) : Promise.resolve(tinyProvinces)
    })
    await expect(loader.load()).rejects.toThrow('down')
    expect(loader.now()).toBeNull()
    fail = false
    await expect(loader.load()).resolves.toMatchObject({ provinces: ['32', '34'] })
  })

  it('refuses a province file that is missing', async () => {
    await expect(mapLoader(() => Promise.resolve(null)).load()).rejects.toThrow('MAP_FILE')
  })
})

describe('reading a file of the site', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const answer = (status: number, body: string, type: string) =>
    vi.fn(() =>
      Promise.resolve(
        new Response(status === 404 ? null : body, { status, headers: { 'content-type': type } }),
      ),
    )

  it('asks under the base path of the app, for JSON', async () => {
    const fetch = answer(200, '{"type":"FeatureCollection","features":[]}', 'application/json')
    vi.stubGlobal('fetch', fetch)
    await expect(readSiteFile(PROVINCE_FILE)).resolves.toEqual({
      type: 'FeatureCollection',
      features: [],
    })
    expect(fetch).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}${PROVINCE_FILE}`, {
      headers: { Accept: 'application/geo+json, application/json' },
    })
  })

  it('takes a missing file, or a page in its place, as no file', async () => {
    vi.stubGlobal('fetch', answer(404, '', 'text/plain'))
    await expect(readSiteFile(NEIGHBOUR_FILE)).resolves.toBeNull()
    vi.stubGlobal('fetch', answer(200, '<!doctype html><title>x</title>', 'text/html'))
    await expect(readSiteFile(NEIGHBOUR_FILE)).resolves.toBeNull()
  })

  it('fails when the server fails', async () => {
    vi.stubGlobal('fetch', answer(500, 'no', 'text/plain'))
    await expect(readSiteFile(PROVINCE_FILE)).rejects.toThrow('MAP_FILE')
  })
})

describe('the shape of a province map', () => {
  it('is the real map unless the squares were chosen', () => {
    expect(mapShapeOf({})).toBe('REGIONS')
    expect(drawsRegions('MAP', {})).toBe(true)
    expect(drawsRegions('MAP', { map_shape: 'REGIONS' })).toBe(true)
    expect(drawsRegions('MAP', { map_shape: 'TILES' })).toBe(false)
    expect(drawsRegions('BAR', {})).toBe(false)
  })

  it('makes files wait for the borders only when a chart draws them', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('offline')))
    vi.stubGlobal('fetch', fetch)
    await mapsReadyFor([{ chart_type: 'MAP', style: { map_shape: 'TILES' } }])
    expect(fetch).not.toHaveBeenCalled()
    // Without borders a file shows the squares, so a failure is no reason to stop.
    await expect(mapsReadyFor([{ chart_type: 'MAP', style: {} }])).resolves.toBeUndefined()
    expect(fetch).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
