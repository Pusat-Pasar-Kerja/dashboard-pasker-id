import {
  findProvince,
  formatNumber,
  type Locale,
  type NumberFormat,
  type PaletteName,
} from '@dashboard/shared'
import { rampAt, rampColors } from './palette'
import { figure, provinceFigures, regionFigures, type Shape } from './shape'
import { isPercent, shortFigure } from './text'
import type { ChartTheme } from './theme'

/**
 * Colours of the province map. Provinces fall into at most five classes of about as many
 * provinces each, so a few large figures do not leave the rest of the country pale.
 */
export const MOST_CLASSES = 5

/**
 * Where the classes sit on the ramp of the palette. The faintest starts a little in, so the
 * lowest provinces do not melt into the sea.
 */
const CLASS_PLACES = [0.16, 0.37, 0.58, 0.79, 1] as const

export function classColors(
  palette: PaletteName,
  theme: Pick<ChartTheme, 'dark' | 'surface'>,
): string[] {
  const ramp = rampColors(palette, theme.dark, theme.surface)
  return CLASS_PLACES.map((place) => rampAt(ramp, place))
}

/** A class edge that reads easily: 2.345 becomes 2.500, and whole figures stay whole. */
export function niceLimit(value: number, whole: boolean): number {
  if (value === 0 || !Number.isFinite(value)) return value
  const size = Math.abs(value)
  const power = 10 ** Math.floor(Math.log10(size))
  const half = (Math.round((size / power) * 2) / 2) * power
  const nice = whole ? Math.max(1, Math.round(half)) : half
  return Math.sign(value) * Number(nice.toPrecision(12))
}

/** The class of a figure: 0 below the first edge, one more for every edge it reaches. */
export const classOf = (value: number, breaks: readonly number[]) =>
  breaks.filter((limit) => value >= limit).length

/**
 * Lower edges of the classes above the first. Each class holds about as many provinces as the
 * next and none is empty; two different figures never share a single class.
 */
export function classBreaks(values: readonly number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const count = sorted.length
  const low = sorted[0]
  const high = sorted[count - 1]
  if (low === undefined || high === undefined || low === high) return []
  const whole = sorted.every(Number.isInteger)
  const classes = Math.min(MOST_CLASSES, new Set(sorted).size)
  const inside = (limit: number) => limit > low && limit <= high
  // A rounded edge that would leave the figures behind keeps its exact value.
  const edge = (raw: number) => {
    const nice = niceLimit(raw, whole)
    return inside(nice) ? nice : raw
  }
  let breaks = [
    ...new Set(
      Array.from({ length: classes - 1 }, (_, i) =>
        edge(sorted[Math.min(count - 1, Math.round(((i + 1) * count) / classes))] as number),
      ),
    ),
  ]
    .filter(inside)
    .sort((a, b) => a - b)
  if (breaks.length === 0) breaks = [edge(sorted.find((value) => value > low) as number)]
  // Rounding may leave a class without a single province: its edge goes.
  for (;;) {
    const sizes = new Array<number>(breaks.length + 1).fill(0)
    for (const value of sorted) {
      const at = classOf(value, breaks)
      sizes[at] = (sizes[at] ?? 0) + 1
    }
    const empty = sizes.findIndex((size, i) => i > 0 && size === 0)
    if (empty < 0) return breaks
    breaks = breaks.filter((_, i) => i !== empty - 1)
  }
}

export interface MapScale {
  breaks: number[]
  /** One colour per class, faint to strong. */
  colors: string[]
  colorOf: (value: number) => string
}

/** Fewer classes take the strong end of the colours, so the highest is always the darkest. */
export function mapScale(values: readonly number[], colors: readonly string[]): MapScale {
  const breaks = classBreaks(values)
  const used = values.length === 0 ? [] : colors.slice(colors.length - (breaks.length + 1))
  return {
    breaks,
    colors: used,
    colorOf: (value) => used[classOf(value, breaks)] ?? (colors.at(-1) as string),
  }
}

const decimalsOf = (value: number) =>
  (String(Number(value.toPrecision(12))).split('.')[1] ?? '').length

/** Class edges with one spelling for all: as many decimals as the finest edge needs. */
function edgeText(breaks: readonly number[], format: NumberFormat, locale: Locale) {
  const percent = isPercent(format)
  const short =
    format.style === 'COMPACT' || (!percent && Math.max(...breaks.map(Math.abs)) >= 10_000)
  const decimals = Math.min(
    2,
    Math.max(0, ...breaks.map((limit) => decimalsOf(percent ? limit * 100 : limit))),
  )
  return (value: number) => {
    if (percent) return formatNumber(value, { ...format, decimals }, locale)
    if (short) return shortFigure(value, format, locale)
    const style = format.style === 'CURRENCY' ? 'CURRENCY' : 'NUMBER'
    return formatNumber(value, { ...format, style, decimals }, locale)
  }
}

export interface MapClass {
  color: string
  label: string
}

/** What the colours mean: "< 1.000", "1.000–2.500" and so on, faint to strong. */
export function classLegend(
  scale: MapScale,
  values: readonly number[],
  format: NumberFormat,
  locale: Locale,
): MapClass[] {
  const { breaks, colors } = scale
  if (values.length === 0) return []
  if (breaks.length === 0) {
    const low = Math.min(...values)
    const high = Math.max(...values)
    const label =
      low === high
        ? figure(low, format, locale)
        : `${figure(low, format, locale)}–${figure(high, format, locale)}`
    return [{ color: colors[0] as string, label }]
  }
  const text = edgeText(breaks, format, locale)
  const labels = [
    `< ${text(breaks[0] as number)}`,
    ...breaks.slice(1).map((limit, i) => `${text(breaks[i] as number)}–${text(limit)}`),
    `≥ ${text(breaks.at(-1) as number)}`,
  ]
  return labels.map((label, i) => ({ color: colors[i] as string, label }))
}

/** The figures of the regions, one per region, without the ones that have none. */
export const figureValues = (figures: ReadonlyMap<string, { value: number | null }>): number[] =>
  [...figures.values()].flatMap((found) => (found.value === null ? [] : [found.value]))

/** The figures of the provinces, one per province, without the names that are none. */
export const provinceValues = (shape: Shape): number[] =>
  figureValues(provinceFigures(shape).figures)

/** The province a name means, by its code: how a province map finds its regions. */
export const provinceCode = (text: string): string | null => findProvince(text)?.code ?? null

/**
 * The colour of every member on the real map, for the table under it. A name that is no
 * region, or a region without a figure, has none. `codeOf` finds regencies on their map.
 */
export function regionColors(
  shape: Shape,
  palette: PaletteName,
  theme: Pick<ChartTheme, 'dark' | 'surface'>,
  codeOf: (text: string) => string | null = provinceCode,
): Map<string | null, string | null> {
  const { figures } = regionFigures(shape, codeOf)
  const scale = mapScale(figureValues(figures), classColors(palette, theme))
  return new Map(
    shape.members.map((member) => {
      const code = member.key === null ? null : codeOf(member.key)
      const value = code ? (figures.get(code)?.value ?? null) : null
      return [member.key, value === null ? null : scale.colorOf(value)]
    }),
  )
}

/** The rest of the map: sea, neighbouring countries, edges, and provinces without figures. */
export interface MapLook {
  sea: string
  land: string
  landEdge: string
  edge: string
  empty: string
  hatch: string
  /** Edge of the province under the pointer and of the chosen one. */
  focus: string
}

export function mapLook(theme: ChartTheme): MapLook {
  if (theme.contrast) {
    return {
      sea: '#e9edf2',
      land: '#cfd5dd',
      landEdge: '#4a5a6e',
      edge: '#111a26',
      empty: '#ffffff',
      hatch: '#4a5a6e',
      focus: '#000000',
    }
  }
  if (theme.dark) {
    return {
      sea: '#0b1624',
      land: '#203044',
      landEdge: '#2e4259',
      edge: theme.surface,
      empty: theme.surface,
      hatch: '#34506f',
      focus: theme.ink,
    }
  }
  return {
    sea: '#e4ebf3',
    land: '#d0d8e1',
    landEdge: '#bcc7d3',
    edge: '#ffffff',
    empty: '#ffffff',
    hatch: '#c3d0df',
    focus: theme.ink,
  }
}
