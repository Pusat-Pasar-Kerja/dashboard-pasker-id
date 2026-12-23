import {
  PROVINCES,
  regencyName,
  type Locale,
  type MapLevel,
  type PaletteName,
  type QueryResult,
} from '@dashboard/shared'
import type { EChartsCoreOption } from './echarts'
import type { Bounds, MapShapes, RegencyShapes } from './geo'
import {
  classColors,
  figureValues,
  mapLook,
  mapScale,
  provinceCode,
  type MapLook,
} from './map-colors'
import { base, tooltip } from './option'
import { figure, regionFigures, type ChartWords, type Member, type Shape } from './shape'
import type { ChartTheme } from './theme'
import { tipElement, type TipRow } from './tip'

/** The box of the map: about as wide as Indonesia, with a little sea around it (as IPK Hijau). */
export const MAP_RATIO = 2.45
/** Sea between the land and the edge of the box, as a share of the box. */
const SEA_EDGE = 0.03

export interface ZoomLimits {
  least: number
  most: number
  step: number
}

/** The province map: from 1 to 8 times, in steps of 1.6. */
export const ZOOM = { least: 1, most: 8, step: 1.6 } as const

/**
 * Degrees per pixel a regency map reaches at its closest zoom, or fewer: the smallest cities of
 * Java, such as Kota Magelang and Kota Mojokerto, are then at least 25 pixels across, on a
 * laptop as on a phone.
 */
const CLOSEST = 0.0015
/** A regency map opens around the provinces with figures when that is this much closer. */
const FIT_GAIN = 1.5

/** One press of + or −, within the limits of the map. */
export function zoomStep(zoom: number, direction: 1 | -1, limits: ZoomLimits = ZOOM): number {
  const next = direction > 0 ? zoom * limits.step : zoom / limits.step
  // 1.6 times 1.6 is not exactly 2.56 in floating point; twelve digits are plenty.
  return Number(Math.min(limits.most, Math.max(limits.least, next)).toPrecision(12))
}

/** The largest box at MAP_RATIO that fits; whole pixels, so the drawing stays sharp. */
export function mapBox(width: number, height: number): { width: number; height: number } {
  const wide = Math.floor(Math.max(0, Math.min(width, height * MAP_RATIO)))
  return { width: wide, height: Math.floor(Number((wide / MAP_RATIO).toPrecision(12))) }
}

export interface MapView {
  zoom: number
  /** Where the reader dragged the map to; left out = the whole map in the middle. */
  center?: number[]
}

/** What a province map draws. */
export type ProvinceLayer = Pick<MapShapes, 'provinces' | 'neighbours' | 'bounds'>
/** What a regency map draws: the regencies and cities instead of the provinces. */
export type RegencyLayer = Pick<
  RegencyShapes,
  'regencies' | 'neighbours' | 'bounds' | 'provinceBounds' | 'find'
>

export const isRegencyLayer = (shapes: ProvinceLayer | RegencyLayer): shapes is RegencyLayer =>
  'regencies' in shapes

export interface RegionMapInput {
  result: QueryResult
  shape: Shape
  palette: PaletteName
  theme: ChartTheme
  locale: Locale
  words: ChartWords
  /** "Tidak Ada Data", or with "atau Disamarkan" for figures about people. */
  none: string
  shapes: ProvinceLayer | RegencyLayer
  /** Under which the borders are registered with ECharts. */
  mapName: string
  width: number
  height: number
  selected: ReadonlySet<string | null> | null
  view: MapView
  /** A picture for a file: no movement, no pointer. */
  still?: boolean
}

export interface RegionDrawing {
  option: EChartsCoreOption
  /** Per data item: the member a click picks; null for the sea's neighbours. */
  picks: (Member | null)[]
  /** The stripes all regions without figures share (see `shareStripes`). */
  stripes: object
}

/** The regions of a map: their codes in the file's order, their names, how data finds them. */
export interface MapRegions {
  level: MapLevel
  codes: readonly string[]
  name: (code: string) => string
  codeOf: (text: string) => string | null
}

const provinceNames = new Map(PROVINCES.map((province) => [province.code, province.name]))

export function regionsOf(shapes: ProvinceLayer | RegencyLayer): MapRegions {
  if (!isRegencyLayer(shapes)) {
    return {
      level: 'PROVINCE',
      codes: shapes.provinces,
      name: (code) => provinceNames.get(code) ?? code,
      codeOf: provinceCode,
    }
  }
  const names = new Map(shapes.regencies.map((regency) => [regency.code, regencyName(regency)]))
  return {
    level: 'REGENCY',
    codes: shapes.regencies.map((regency) => regency.code),
    name: (code) => names.get(code) ?? code,
    codeOf: (text) => shapes.find(text)?.code ?? null,
  }
}

/** "Tidak ada data" is not zero: stripes like the squares of the tile map, never a colour. */
const hatch = (look: MapLook) => ({
  symbol: 'rect',
  symbolSize: 1,
  color: look.hatch,
  backgroundColor: look.empty,
  dashArrayX: [1, 0],
  dashArrayY: [2, 4],
  rotation: Math.PI / 4,
})

const aspectOf = (bounds: Bounds) => (bounds.east - bounds.west) / (bounds.north - bounds.south)

/**
 * The size ECharts lays the land out by, leaving a little sea on every side: its width, or its
 * height when the land is taller than wide.
 */
export function landWidth(bounds: Bounds, width: number, height: number): number {
  const aspect = aspectOf(bounds)
  const wide = Math.max(
    1,
    Math.min(width * (1 - 2 * SEA_EDGE), height * (1 - 2 * SEA_EDGE) * aspect),
  )
  return aspect > 1 ? wide : Math.max(1, wide / aspect)
}

/** Pixels per degree when the map shows `bounds` in a box of this size. */
const pixelsPerDegree = (bounds: Bounds, width: number, height: number) => {
  const size = landWidth(bounds, width, height)
  return aspectOf(bounds) > 1
    ? size / (bounds.east - bounds.west)
    : size / (bounds.north - bounds.south)
}

/**
 * Where a map opens. A regency map whose figures lie in a few provinces (a province filter,
 * say) opens around those provinces; otherwise, and for provinces, on all of Indonesia.
 */
export function mapHome(
  shapes: ProvinceLayer | RegencyLayer,
  codes: Iterable<string>,
  width: number,
  height: number,
): Bounds {
  if (!isRegencyLayer(shapes)) return shapes.bounds
  const provinces = new Set<string>()
  for (const code of codes) provinces.add(code.slice(0, 2))
  let around: Bounds | null = null
  for (const province of provinces) {
    const box = shapes.provinceBounds.get(province)
    if (!box) continue
    around = around
      ? {
          west: Math.min(around.west, box.west),
          south: Math.min(around.south, box.south),
          east: Math.max(around.east, box.east),
          north: Math.max(around.north, box.north),
        }
      : box
  }
  if (!around || width <= 0 || height <= 0) return shapes.bounds
  const gain =
    pixelsPerDegree(around, width, height) / pixelsPerDegree(shapes.bounds, width, height)
  return gain >= FIT_GAIN ? around : shapes.bounds
}

/**
 * How far the map zooms. Regencies go on in doubles until the small cities of Java can be
 * pointed at; the provinces keep their eight times.
 */
export function zoomLimits(
  level: MapLevel,
  home: Bounds,
  width: number,
  height: number,
): ZoomLimits {
  if (level === 'PROVINCE' || width <= 0 || height <= 0) return ZOOM
  const needed = 1 / (CLOSEST * pixelsPerDegree(home, width, height))
  // Whole doubles, so + and − retrace the same steps; 128 times is enough on a phone's width.
  const most = Math.min(128, Math.max(2, 2 ** Math.ceil(Math.log2(Math.max(1, needed)))))
  return { least: 1, most, step: 2 }
}

export interface MapFrame {
  /** The land the map opens on. */
  home: Bounds
  /** True when that is a few provinces, not all of Indonesia. */
  fitted: boolean
  limits: ZoomLimits
}

/** Where the map opens and how far it zooms: the same for the drawing and its buttons. */
export function mapFrame(
  shapes: ProvinceLayer | RegencyLayer,
  shape: Shape,
  width: number,
  height: number,
): MapFrame {
  const regions = regionsOf(shapes)
  const { figures } = regionFigures(shape, regions.codeOf)
  return frameOf(shapes, regions, figures.keys(), width, height)
}

function frameOf(
  shapes: ProvinceLayer | RegencyLayer,
  regions: MapRegions,
  codes: Iterable<string>,
  width: number,
  height: number,
): MapFrame {
  const home = mapHome(shapes, codes, width, height)
  return {
    home,
    fitted: home !== shapes.bounds,
    limits: zoomLimits(regions.level, home, width, height),
  }
}

/** The map: one colour class per region, the neighbours in grey, the sea around. */
export function regionMapOption(input: RegionMapInput): RegionDrawing {
  const { result, shape, theme, locale, words, none, shapes, view, selected } = input
  const regions = regionsOf(shapes)
  const look = mapLook(theme)
  const format = result.measures[0]?.format ?? {}
  const label = shape.series[0]?.label ?? words.rows
  const { figures } = regionFigures(shape, regions.codeOf)
  const scale = mapScale(figureValues(figures), classColors(input.palette, theme))
  const tips: { name: string; rows: TipRow[] }[] = []
  const picks: (Member | null)[] = []
  const stripes = hatch(look)

  const neighbours = shapes.neighbours.map((name) => {
    tips.push({ name: '', rows: [] })
    picks.push(null)
    return {
      name,
      silent: true,
      itemStyle: { areaColor: look.land, borderColor: look.landEdge, borderWidth: 0.5 },
      emphasis: { disabled: true },
    }
  })

  const areas = regions.codes.map((code) => {
    const found = figures.get(code)
    const value = found?.value ?? null
    const color = value === null ? null : scale.colorOf(value)
    const chosen = Boolean(found && selected?.has(found.key))
    const name = regions.name(code)
    tips.push({
      name,
      rows:
        value === null || color === null
          ? [{ value: none, label: '' }]
          : [{ color, value: figure(value, format, locale), label }],
    })
    picks.push(found && shape.dim ? { key: found.key, other: false, label: name } : null)
    const fill = color ?? look.empty
    return {
      name: code,
      value,
      cursor: found && shape.dim ? 'pointer' : 'default',
      itemStyle: {
        areaColor: fill,
        borderColor: chosen ? look.focus : look.edge,
        borderWidth: chosen ? 2.5 : 0.6,
        // The others step back while a region is chosen, as on every other chart.
        opacity: selected && !chosen ? 0.35 : 1,
        ...(color === null && { decal: stripes }),
      },
      emphasis: {
        itemStyle: { areaColor: fill, borderColor: look.focus, borderWidth: chosen ? 2.5 : 1.5 },
        label: { show: false },
      },
    }
  })

  const { home, limits } = frameOf(shapes, regions, figures.keys(), input.width, input.height)
  const zoomed = !input.still && view.zoom > limits.least
  return {
    option: {
      ...base(input),
      tooltip: tooltip(input, {
        trigger: 'item',
        formatter: ({ dataIndex }: { dataIndex: number }) => {
          const tip = tips[dataIndex]
          return tip?.name ? tipElement(tip.name, tip.rows) : ''
        },
      }),
      series: [
        {
          id: 'map',
          type: 'map',
          map: input.mapName,
          // Lat and long are equally long this close to the equator.
          aspectScale: 1,
          // The map fits Indonesia, or the provinces with figures; the rest fills the box.
          boundingCoords: [
            [home.west, home.north],
            [home.east, home.south],
          ],
          layoutCenter: ['50%', '50%'],
          layoutSize: landWidth(home, input.width, input.height),
          // The page moves the map itself (map-roam.ts): a drag once zoomed in, never the
          // wheel, so a phone can still scroll the page past the map.
          roam: false,
          zoom: input.still ? 1 : view.zoom,
          ...(zoomed && view.center && { center: view.center }),
          scaleLimit: { min: limits.least, max: limits.most },
          selectedMode: false,
          label: { show: false },
          itemStyle: { areaColor: look.empty, borderColor: look.edge, borderWidth: 0.6 },
          emphasis: { label: { show: false } },
          data: [...neighbours, ...areas],
        },
      ],
    },
    picks,
    stripes,
  }
}
