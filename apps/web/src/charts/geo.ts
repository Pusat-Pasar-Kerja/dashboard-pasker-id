import {
  findProvince,
  guessMapLevel,
  regencyFinder,
  type ChartStyle,
  type ChartType,
  type MapLevel,
  type MapShape,
  type QueryResult,
  type Regency,
  type RegencyFinder,
} from '@dashboard/shared'
import { readRegencyFile } from './regency-file'

/**
 * Borders for the maps. The provinces, and the regencies and cities, come with the site. A file
 * of the neighbouring countries may be put beside them; the maps work without it.
 */
export const PROVINCE_FILE = 'geo/indonesia-provinces.geojson'
export const NEIGHBOUR_FILE = 'geo/negara-tetangga.json'
/** The regencies and cities: loaded only when a map draws them. */
export const REGENCY_FILE = 'geo/indonesia-kabupaten-kota.json'

/** Neighbours are named apart from the provinces, so no name can ever mean both. */
export const NEIGHBOUR_MARK = '~'

export type Position = [number, number]
export type GeoGeometry =
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] }

export interface GeoFeature {
  type: 'Feature'
  properties: { name: string }
  geometry: GeoGeometry
}

export interface GeoCollection {
  type: 'FeatureCollection'
  features: GeoFeature[]
}

export interface Bounds {
  west: number
  south: number
  east: number
  north: number
}

export interface MapShapes {
  /** One collection for ECharts: the neighbours first, so the provinces lie on top. */
  collection: GeoCollection
  /** Codes of the provinces in the file, in its order. */
  provinces: string[]
  /** Names the neighbours are drawn under. */
  neighbours: string[]
  /** Around the provinces only: the map fits Indonesia, and the neighbours fill its edges. */
  bounds: Bounds
}

export interface RegencyShapes {
  /** One collection for ECharts: the neighbours first, so the regencies lie on top. */
  collection: GeoCollection
  /** The regencies and cities in the file, in its order; their shapes are named by code. */
  regencies: Regency[]
  /** Names the neighbours are drawn under. */
  neighbours: string[]
  /** Around all regencies: Indonesia. */
  bounds: Bounds
  /** Around the regencies of each province, by the province's code. */
  provinceBounds: ReadonlyMap<string, Bounds>
  /** The unit a value in the data means. */
  find: RegencyFinder
}

/** Left out = the real map: charts saved before the choice existed get it too. */
export const mapShapeOf = (style: ChartStyle): MapShape => style.map_shape ?? 'REGIONS'

/**
 * What a map colours: the choice in the editor, or else what the names in its data are.
 * Without the names (a layout that has no answer yet) an open choice counts as provinces.
 */
export const mapLevelOf = (style: ChartStyle, names?: Iterable<string | null> | null): MapLevel =>
  style.map_level ?? (names ? guessMapLevel(names) : 'PROVINCE')

/** The names a map colours: the first column of its answer, without "Lainnya". */
export const mapNames = (result: QueryResult): (string | null)[] =>
  result.rows.flatMap((row) => (row.o ? [] : [row.d[0] ?? null]))

/**
 * The real borders: chosen, or for regencies and cities, which have no squares of their own.
 * `names` are those of the answer; without them an open level counts as provinces.
 */
export const drawsRegions = (
  type: ChartType,
  style: ChartStyle,
  names?: Iterable<string | null> | null,
) => type === 'MAP' && (mapShapeOf(style) === 'REGIONS' || mapLevelOf(style, names) === 'REGENCY')

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isPosition = (value: unknown): value is Position =>
  Array.isArray(value) &&
  value.length >= 2 &&
  Number.isFinite(value[0]) &&
  Number.isFinite(value[1])

const isRing = (value: unknown): value is Position[] =>
  Array.isArray(value) && value.length >= 3 && value.every(isPosition)

const isPolygon = (value: unknown): value is Position[][] =>
  Array.isArray(value) && value.length > 0 && value.every(isRing)

function geometryOf(value: unknown): GeoGeometry | null {
  if (!isRecord(value)) return null
  const { type, coordinates } = value
  if (type === 'Polygon' && isPolygon(coordinates)) return { type: 'Polygon', coordinates }
  if (
    type === 'MultiPolygon' &&
    Array.isArray(coordinates) &&
    coordinates.length > 0 &&
    coordinates.every(isPolygon)
  ) {
    return { type: 'MultiPolygon', coordinates: coordinates as Position[][][] }
  }
  return null
}

const polygonsOf = (geometry: GeoGeometry): Position[][][] =>
  geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates

const featuresOf = (json: unknown): unknown[] | null =>
  isRecord(json) && json.type === 'FeatureCollection' && Array.isArray(json.features)
    ? json.features
    : null

function nameOf(feature: Record<string, unknown>): string | null {
  const name = isRecord(feature.properties) ? feature.properties.name : null
  return typeof name === 'string' && name.trim() ? name.trim() : null
}

/** Shapes under one name become one, so a click or a colour never sees half a place. */
function joinByName(features: readonly GeoFeature[]): GeoFeature[] {
  const byName = new Map<string, GeoFeature>()
  for (const feature of features) {
    const { name } = feature.properties
    const known = byName.get(name)
    byName.set(
      name,
      known
        ? {
            ...known,
            geometry: {
              type: 'MultiPolygon',
              coordinates: [...polygonsOf(known.geometry), ...polygonsOf(feature.geometry)],
            },
          }
        : feature,
    )
  }
  return [...byName.values()]
}

/**
 * The provinces of a border file, each under its code. A province in several pieces (a file
 * per regency, say) becomes one shape. `unknown` lists what is no province or has no shape.
 */
export function readProvinces(json: unknown): { features: GeoFeature[]; unknown: string[] } {
  const list = featuresOf(json)
  if (!list) throw new Error('MAP_FILE')
  const found: GeoFeature[] = []
  const unknown: string[] = []
  for (const item of list) {
    const name = isRecord(item) ? nameOf(item) : null
    const geometry = isRecord(item) ? geometryOf(item.geometry) : null
    const province = findProvince(name)
    if (province && geometry) {
      found.push({ type: 'Feature', properties: { name: province.code }, geometry })
    } else {
      unknown.push(name ?? '')
    }
  }
  const features = joinByName(found)
  if (features.length === 0) throw new Error('MAP_FILE')
  return { features, unknown }
}

/** Neighbouring countries: every shape in the file, never Indonesia or one of its provinces. */
export function readNeighbours(json: unknown): GeoFeature[] {
  const features = (featuresOf(json) ?? []).flatMap((item, at): GeoFeature[] => {
    if (!isRecord(item)) return []
    const geometry = geometryOf(item.geometry)
    const name = nameOf(item)
    // Indonesia itself would lie under the provinces and show along every coast.
    if (!geometry || name?.toLowerCase() === 'indonesia' || findProvince(name)) return []
    return [{ type: 'Feature', properties: { name: `${NEIGHBOUR_MARK}${name ?? at}` }, geometry }]
  })
  return joinByName(features)
}

export function boundsOf(features: readonly GeoFeature[]): Bounds {
  const out = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity }
  for (const feature of features) {
    for (const polygon of polygonsOf(feature.geometry)) {
      for (const ring of polygon) {
        for (const [x, y] of ring) {
          out.west = Math.min(out.west, x)
          out.east = Math.max(out.east, x)
          out.south = Math.min(out.south, y)
          out.north = Math.max(out.north, y)
        }
      }
    }
  }
  return out
}

export function joinShapes(provinceFile: unknown, neighbourFile: unknown): MapShapes {
  const { features } = readProvinces(provinceFile)
  const neighbours = readNeighbours(neighbourFile)
  return {
    collection: { type: 'FeatureCollection', features: [...neighbours, ...features] },
    provinces: features.map((feature) => feature.properties.name),
    neighbours: [...new Set(neighbours.map((feature) => feature.properties.name))],
    bounds: boundsOf(features),
  }
}

export function joinRegencies(regencyFile: unknown, neighbourFile: unknown): RegencyShapes {
  const { regencies, features } = readRegencyFile(regencyFile)
  const neighbours = readNeighbours(neighbourFile)
  const byProvince = new Map<string, GeoFeature[]>()
  regencies.forEach((regency, at) => {
    const feature = features[at] as GeoFeature
    byProvince.set(regency.province, [...(byProvince.get(regency.province) ?? []), feature])
  })
  return {
    collection: { type: 'FeatureCollection', features: [...neighbours, ...features] },
    regencies,
    neighbours: [...new Set(neighbours.map((feature) => feature.properties.name))],
    bounds: boundsOf(features),
    provinceBounds: new Map(
      [...byProvince].map(([province, list]) => [province, boundsOf(list)] as const),
    ),
    find: regencyFinder(regencies),
  }
}

/** Reads a file that comes with the site; null when it is not there. */
export type ReadFile = (path: string) => Promise<unknown>

export async function readSiteFile(path: string): Promise<unknown> {
  // Asking for JSON keeps the development server from answering a missing file with the page.
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`, {
    headers: { Accept: 'application/geo+json, application/json' },
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('MAP_FILE')
  if (response.headers.get('content-type')?.includes('text/html')) return null
  return response.json()
}

/**
 * Loads a border file and the neighbours once. A failed load is forgotten, so "Coba Lagi" can
 * ask again.
 */
function shapesLoader<T>(
  file: string,
  join: (main: unknown, neighbours: unknown) => T,
  read: ReadFile,
) {
  let loading: Promise<T> | null = null
  let ready: T | null = null
  return {
    load(): Promise<T> {
      loading ??= Promise.all([read(file), read(NEIGHBOUR_FILE).catch(() => null)])
        .then(([main, neighbours]) => {
          ready = join(main, neighbours)
          return ready
        })
        .catch((error: unknown) => {
          loading = null
          throw error
        })
      return loading
    },
    /** The borders once they are loaded; null before. */
    now: (): T | null => ready,
  }
}

/** Loads the borders of the provinces once. */
export const mapLoader = (read: ReadFile = readSiteFile) =>
  shapesLoader(PROVINCE_FILE, joinShapes, read)

/** Loads the borders of the regencies and cities once, when a map first needs them. */
export const regencyLoader = (read: ReadFile = readSiteFile) =>
  shapesLoader(REGENCY_FILE, joinRegencies, read)

const site = mapLoader()
export const loadMapShapes = site.load
export const mapShapesNow = site.now

const regencySite = regencyLoader()
export const loadRegencyShapes = regencySite.load
export const regencyShapesNow = regencySite.now

/**
 * Pictures and documents wait for the borders when one of their charts draws them. Give each
 * chart its answer: without it, a map that decides its level by its names waits for provinces.
 */
export async function mapsReadyFor(
  charts: readonly { chart_type: ChartType; style: ChartStyle; result?: QueryResult | null }[],
): Promise<void> {
  let provinces = false
  let regencies = false
  for (const chart of charts) {
    const names = chart.result ? mapNames(chart.result) : null
    if (!drawsRegions(chart.chart_type, chart.style, names)) continue
    if (mapLevelOf(chart.style, names) === 'REGENCY') regencies = true
    else provinces = true
  }
  // Without borders the file shows the squares or a note instead; that is no reason to fail.
  await Promise.all([
    provinces ? loadMapShapes().catch(() => undefined) : undefined,
    regencies ? loadRegencyShapes().catch(() => undefined) : undefined,
  ])
}
