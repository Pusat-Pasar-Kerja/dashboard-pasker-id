import { PROVINCES, type Locale, type PaletteName, type QueryResult } from '@dashboard/shared'
import type { EChartsCoreOption } from './echarts'
import type { MapShapes } from './geo'
import { classColors, mapLook, mapScale, provinceValues, type MapLook } from './map-colors'
import { base, tooltip } from './option'
import { figure, provinceFigures, type ChartWords, type Member, type Shape } from './shape'
import type { ChartTheme } from './theme'
import { tipElement, type TipRow } from './tip'

/** The box of the map: about as wide as Indonesia, with a little sea around it (as IPK Hijau). */
export const MAP_RATIO = 2.45
/** Sea between the land and the edge of the box, as a share of the box. */
const SEA_EDGE = 0.03

export const ZOOM = { least: 1, most: 8, step: 1.6 } as const

/** One press of + or −: from 1 to 8 times, in steps of 1.6. */
export function zoomStep(zoom: number, direction: 1 | -1): number {
  const next = direction > 0 ? zoom * ZOOM.step : zoom / ZOOM.step
  // 1.6 times 1.6 is not exactly 2.56 in floating point; twelve digits are plenty.
  return Number(Math.min(ZOOM.most, Math.max(ZOOM.least, next)).toPrecision(12))
}

/** The largest box at MAP_RATIO that fits; whole pixels, so the drawing stays sharp. */
export function mapBox(width: number, height: number): { width: number; height: number } {
  const wide = Math.floor(Math.max(0, Math.min(width, height * MAP_RATIO)))
  return { width: wide, height: Math.floor(Number((wide / MAP_RATIO).toPrecision(12))) }
}

export interface MapView {
  zoom: number
  /** Where the reader dragged the map to; left out = the whole country in the middle. */
  center?: number[]
}

export interface RegionMapInput {
  result: QueryResult
  shape: Shape
  palette: PaletteName
  theme: ChartTheme
  locale: Locale
  words: ChartWords
  /** "Tidak Ada Data", or with "atau Disamarkan" for figures about people. */
  none: string
  shapes: Pick<MapShapes, 'provinces' | 'neighbours' | 'bounds'>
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
}

const byCode = new Map(PROVINCES.map((province) => [province.code, province]))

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

/** Width of Indonesia inside its box, leaving a little sea on every side. */
export function landWidth(bounds: MapShapes['bounds'], width: number, height: number): number {
  const aspect = (bounds.east - bounds.west) / (bounds.north - bounds.south)
  return Math.max(1, Math.min(width * (1 - 2 * SEA_EDGE), height * (1 - 2 * SEA_EDGE) * aspect))
}

/** The province map: one colour class per province, the neighbours in grey, the sea around. */
export function regionMapOption(input: RegionMapInput): RegionDrawing {
  const { result, shape, theme, locale, words, none, shapes, view, selected } = input
  const look = mapLook(theme)
  const format = result.measures[0]?.format ?? {}
  const label = shape.series[0]?.label ?? words.rows
  const { figures } = provinceFigures(shape)
  const scale = mapScale(provinceValues(shape), classColors(input.palette, theme))
  const tips: { name: string; rows: TipRow[] }[] = []
  const picks: (Member | null)[] = []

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

  const provinces = shapes.provinces.map((code) => {
    const province = byCode.get(code)
    const found = figures.get(code)
    const value = found?.value ?? null
    const color = value === null ? null : scale.colorOf(value)
    const chosen = Boolean(found && selected?.has(found.key))
    const name = province?.name ?? code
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
        // The others step back while a province is chosen, as on every other chart.
        opacity: selected && !chosen ? 0.35 : 1,
        ...(color === null && { decal: hatch(look) }),
      },
      emphasis: {
        itemStyle: { areaColor: fill, borderColor: look.focus, borderWidth: chosen ? 2.5 : 1.5 },
        label: { show: false },
      },
    }
  })

  const { bounds } = shapes
  const zoomed = !input.still && view.zoom > ZOOM.least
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
          // The map fits Indonesia; the neighbours only fill what is left of the box.
          boundingCoords: [
            [bounds.west, bounds.north],
            [bounds.east, bounds.south],
          ],
          layoutCenter: ['50%', '50%'],
          layoutSize: landWidth(bounds, input.width, input.height),
          // Dragging starts once zoomed in, and the wheel never zooms, so a phone can still
          // scroll the page past the map.
          roam: zoomed ? 'move' : false,
          zoom: input.still ? 1 : view.zoom,
          ...(zoomed && view.center && { center: view.center }),
          scaleLimit: { min: ZOOM.least, max: ZOOM.most },
          selectedMode: false,
          label: { show: false },
          itemStyle: { areaColor: look.empty, borderColor: look.edge, borderWidth: 0.6 },
          emphasis: { label: { show: false } },
          data: [...neighbours, ...provinces],
        },
      ],
    },
    picks,
  }
}
