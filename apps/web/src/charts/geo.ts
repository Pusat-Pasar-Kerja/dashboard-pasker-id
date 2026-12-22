import { findProvince, type ChartStyle, type ChartType, type MapShape } from '@dashboard/shared'

/**
 * Borders for the province map. The provinces come with the site. A file of the neighbouring
 * countries may be put beside it; the map works without it.
 */
export const PROVINCE_FILE = 'geo/indonesia-provinces.geojson'
export const NEIGHBOUR_FILE = 'geo/negara-tetangga.json'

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

/** Left out = the real map: charts saved before the choice existed get it too. */
export const mapShapeOf = (style: ChartStyle): MapShape => style.map_shape ?? 'REGIONS'

export const drawsRegions = (type: ChartType, style: ChartStyle) =>
  type === 'MAP' && mapShapeOf(style) === 'REGIONS'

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

/** Loads the borders once. A failed load is forgotten, so "Coba Lagi" can ask again. */
export function mapLoader(read: ReadFile = readSiteFile) {
  let loading: Promise<MapShapes> | null = null
  let ready: MapShapes | null = null
  return {
    load(): Promise<MapShapes> {
      loading ??= Promise.all([read(PROVINCE_FILE), read(NEIGHBOUR_FILE).catch(() => null)])
        .then(([provinces, neighbours]) => {
          ready = joinShapes(provinces, neighbours)
          return ready
        })
        .catch((error: unknown) => {
          loading = null
          throw error
        })
      return loading
    },
    /** The borders once they are loaded; null before. */
    now: (): MapShapes | null => ready,
  }
}

const site = mapLoader()
export const loadMapShapes = site.load
export const mapShapesNow = site.now

/** Pictures and documents wait for the borders when one of their charts draws them. */
export async function mapsReadyFor(
  charts: readonly { chart_type: ChartType; style: ChartStyle }[],
): Promise<void> {
  if (!charts.some((chart) => drawsRegions(chart.chart_type, chart.style))) return
  // Without borders the file shows the squares instead; that is no reason to fail.
  await loadMapShapes().catch(() => undefined)
}
