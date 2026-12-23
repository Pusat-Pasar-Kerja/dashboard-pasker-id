import type {
  ChartStyle,
  ChartType,
  DateGrain,
  Locale,
  NumberFormat,
  PaletteName,
  QueryResult,
} from '@dashboard/shared'
import type { EChartsCoreOption } from './echarts'
import { drawsRegions, mapLevelOf } from './geo'
import { regionColors } from './map-colors'
import {
  chosenFigureColor,
  forTheme,
  inkOn,
  MAX_COLORS,
  otherColor,
  paletteColors,
  rampAt,
  rampColors,
  themed,
  type MemberColors,
} from './palette'
import {
  type ChartWords,
  dimLabel,
  figure,
  foldSeries,
  isTime,
  type Member,
  memberText,
  ownFigureLabels,
  type Series,
  type Shape,
  showsLabels,
  slicesOf,
} from './shape'
import {
  axisFigure,
  axisStep,
  clip,
  figuresThatFit,
  fittingFigure,
  shortFigure,
  spread,
  textWidth,
  wrap,
} from './text'
import type { ChartTheme } from './theme'
import { boxText, treeBoxes, type TreeBox } from './tiles'
import { tipElement, type TipRow } from './tip'

export interface MeasureLook {
  axis?: 'LEFT' | 'RIGHT'
  mark?: 'BAR' | 'LINE' | 'AREA'
}

/** Everything a drawing depends on. Plain data in, ECharts option out. */
export interface ChartInput {
  type: ChartType
  result: QueryResult
  shape: Shape
  style: ChartStyle
  /** Per measure: left or right axis, bar or line (COMBO). */
  marks: MeasureLook[]
  palette: PaletteName
  theme: ChartTheme
  locale: Locale
  words: ChartWords
  width: number
  height: number
  colors: MemberColors
  /** Stable name of a field, so a member has one colour in every chart. */
  fieldName: (id: string) => string
  /** Members chosen as a filter; the others step back. */
  selected: ReadonlySet<string | null> | null
  /** A picture for a file: no movement, no pointer. */
  still?: boolean
  /** A heat map turned on its side, so its long list runs down a narrow card (innerSize). */
  turned?: boolean
}

export interface Drawing {
  option: EChartsCoreOption
  /** How a click finds its member: along an axis, or by the mark itself. */
  pick: 'x' | 'y' | 'item' | null
  /** Members in the order of the axis or the marks. */
  members: Member[]
  /** Series that did not get a colour and are only in the table. */
  left: number
}

const isStacked = (style: ChartStyle) => style.stack === 'STACK' || style.stack === 'PERCENT'

/**
 * Pixels a chart may lack before it scrolls: two bars that need 90 px of an 88 px card are
 * drawn a little tighter, which reads better than a scroll bar for 2 px.
 */
const SLACK = 6
const fitsIn = (room: number, need: number) => (need <= room + SLACK ? room : need)

/** Cards narrower than this are a phone's or half a tablet's. */
const NARROW = 600

/** Room a heat map needs across and down for so many columns and rows. */
const heatWidth = (columns: number) => columns * 30 + 140
const heatHeight = (rows: number) => rows * 22 + 44

/** A chart with more marks than its card can hold grows, and scrolls inside the card. */
export function innerSize(
  input: Pick<ChartInput, 'type' | 'shape' | 'style' | 'theme'>,
  width: number,
  height: number,
): { width: number; height: number; turned?: boolean } {
  const { shape, type, theme, style } = input
  const n = shape.members.length
  const beside =
    type === 'COMBO' || isStacked(style) ? 1 : Math.min(MAX_COLORS, shape.series.length)
  if (type === 'BAR_HORIZONTAL') {
    const row = Math.max(22, theme.size * 1.9, beside > 1 ? beside * 12 + 10 : 0)
    return { width, height: fitsIn(height, Math.round(n * row + 44)) }
  }
  if (type === 'BAR' || type === 'COMBO') {
    const time = isTime(shape.dim)
    const needs = (least: number, each: number) =>
      Math.round(n * Math.max(least, beside * each + each - 2)) + 48
    // A little less room per column is better than a chart whose last column is out of sight:
    // ten columns still fit a phone's 266 px, their names leaning more steeply.
    if (width + SLACK >= (time ? needs(9, 5) : needs(21, 10))) return { width, height }
    return { width: time ? needs(12, 7) : needs(34, 10), height }
  }
  if (type === 'HEATMAP') {
    const rows = shape.series.length
    // Its figures shorten or hide in smaller boxes, so a heat map is drawn up to a tenth
    // tighter before it scrolls sideways: six columns fit a phone without a scroll bar.
    const across = (need: number) => (need <= width * 1.1 ? width : need)
    // On a narrow card the longer list runs down, so the card scrolls the way a phone does.
    const turned = width < NARROW && n > rows && across(heatWidth(n)) > width
    const [wide, down] = turned ? [rows, n] : [n, rows]
    return {
      width: across(heatWidth(wide)),
      height: fitsIn(height, heatHeight(down)),
      ...(turned && { turned }),
    }
  }
  return { width, height }
}

/**
 * A scroll bar takes its room from the box. A chart that scrolls one way only is drawn that much
 * smaller the other way, so the names along its edge stay in sight.
 */
export function besideScrollBar(
  inner: { width: number; height: number },
  box: { width: number; height: number },
  bar: number,
): { width: number; height: number } {
  const across = inner.width > box.width
  const down = inner.height > box.height
  return {
    width: down && !across ? inner.width - bar : inner.width,
    height: across && !down ? inner.height - bar : inner.height,
  }
}

let barThickness: number | undefined

/** How thick a scroll bar is here: none where it floats over the content, as on a phone. */
export function scrollBarThickness(): number {
  if (barThickness !== undefined) return barThickness
  if (typeof document === 'undefined' || !document.body) return 0
  const probe = document.createElement('div')
  probe.style.cssText = 'position:absolute;top:-999px;width:100px;height:100px;overflow:scroll'
  document.body.appendChild(probe)
  barThickness = Math.max(0, probe.offsetHeight - probe.clientHeight)
  probe.remove()
  return barThickness
}

// ---------------------------------------------------------------------------- shared parts

/** What the colours of a chart depend on. */
type ColorParts = Pick<ChartInput, 'theme' | 'style' | 'colors' | 'fieldName' | 'palette'>

/** The colour an editor chose for this member in this chart, as the theme draws it. */
const chosenFor = (input: ColorParts, member: Member | null | undefined): string | null => {
  const chosen = member && !member.other ? input.style.colors?.[member.key ?? ''] : undefined
  return chosen ? themed(chosen, input.theme) : null
}

function colorsFor(input: ColorParts, dimId: string | null, members: (Member | null)[]): string[] {
  const { theme, style, colors, fieldName } = input
  const palette = paletteColors(input.palette, theme.dark)
  if (members.every((m) => m === null)) {
    // Figures side by side: the colour chosen for each, or the palette's in their order.
    return members.map((_, i) =>
      themed(
        chosenFigureColor(style, i, members.length) ?? (palette[i % palette.length] as string),
        theme,
      ),
    )
  }
  const field = dimId ? fieldName(dimId) : ''
  const out = members.map((member): string | null => {
    if (!member || member.other) return otherColor(theme.dark)
    const fixed = style.colors?.[member.key ?? '']
    // A colour chosen here holds in this chart only, so the member takes no place of the page.
    if (fixed) return forTheme(fixed, theme.dark)
    return palette[colors.slot(field, member.key ?? '\u0000')] ?? null
  })
  // A late arrival takes a colour nobody in this chart is using.
  const free = palette.filter((color) => !out.includes(color))
  return out.map((color) => themed(color ?? free.shift() ?? otherColor(theme.dark), theme))
}

/** How long a drawing takes to move to new figures; a zoomed map glides as long (map-roam.ts). */
export const UPDATE_MS = 320

/** What every drawing shares; the province map (region-map.ts) uses it too. */
export const base = (input: Pick<ChartInput, 'still' | 'theme'>): EChartsCoreOption => ({
  animation: !input.still && input.theme.motion,
  animationDuration: 420,
  animationDurationUpdate: UPDATE_MS,
  animationEasing: 'cubicOut',
  backgroundColor: 'transparent',
  textStyle: { fontFamily: input.theme.font, fontSize: input.theme.size, color: input.theme.ink },
})

export const tooltip = (
  input: Pick<ChartInput, 'still' | 'theme'>,
  extra: Record<string, unknown>,
) =>
  input.still
    ? { show: false }
    : {
        confine: true,
        backgroundColor: input.theme.surface,
        borderColor: input.theme.axis,
        borderWidth: 1,
        padding: 0,
        transitionDuration: input.theme.motion ? 0.15 : 0,
        textStyle: { color: input.theme.ink, fontFamily: input.theme.font, fontSize: 13 },
        extraCssText: 'border-radius:10px;max-width:280px;white-space:normal;',
        ...extra,
      }

const dimmed = (input: ChartInput, member: Member | undefined) =>
  Boolean(input.selected && member && (member.other || !input.selected.has(member.key)))

/**
 * The room of the plot. Names on the axes make it smaller where they would leave the picture;
 * on the right they may stand in the room kept for the figures beside the lines.
 */
const grid = (left: number, right: number, top: number, bottom: number) => ({
  left,
  right,
  top,
  bottom,
  outerBounds: { left, right: Math.min(right, 2), top, bottom },
  outerBoundsContain: 'axisLabel',
})

function legend(input: ChartInput, names: string[], icon: string) {
  const { style, theme } = input
  if (names.length < 2 || style.legend === 'NONE') return { show: false }
  return {
    show: true,
    type: 'scroll',
    data: names,
    left: 0,
    ...(style.legend === 'BOTTOM' ? { bottom: 0 } : { top: 0 }),
    icon,
    itemWidth: 10,
    itemHeight: 10,
    itemGap: 14,
    textStyle: { color: theme.ink, fontSize: theme.size, width: 190, overflow: 'truncate' },
    pageIconColor: theme.muted,
    pageIconInactiveColor: theme.grid,
    pageTextStyle: { color: theme.muted },
    tooltip: { show: false },
  }
}

function reference(input: ChartInput, axis: 'xAxis' | 'yAxis') {
  const line = input.style.reference
  if (!line) return undefined
  const { theme, locale } = input
  const name = (locale === 'en' && line.label_en) || line.label
  const value = figure(line.value, input.shape.series[0]?.format ?? {}, locale)
  return {
    silent: true,
    symbol: 'none',
    animation: false,
    data: [{ [axis]: line.value }],
    lineStyle: { color: theme.muted, width: 1.5, type: 'dashed' },
    label: {
      formatter: name ? `${name}: ${value}` : value,
      color: theme.muted,
      fontSize: theme.size,
      position: axis === 'yAxis' ? 'insideEndTop' : 'end',
    },
  }
}

/** Lowest and highest figure; of the sums where series are stacked. */
function extentOf(lists: (number | null)[][], stacked = false): { low: number; high: number } {
  const longest = lists.reduce((most, list) => Math.max(most, list.length), 0)
  const figures = stacked
    ? Array.from({ length: longest }, (_, at) => lists.reduce((sum, l) => sum + (l[at] ?? 0), 0))
    : lists.flat()
  let low = Infinity
  let high = -Infinity
  for (const value of figures) {
    if (value === null) continue
    low = Math.min(low, value)
    high = Math.max(high, value)
  }
  return high >= low ? { low, high } : { low: 0, high: 1 }
}

/** Ends and step of a value axis, as ECharts is going to round them. */
function axisOf(extent: { low: number; high: number }, lines: number, fromLowest: boolean) {
  const splitNumber = Math.max(2, Math.min(5, Math.round(lines)))
  const low = fromLowest ? extent.low : Math.min(0, extent.low)
  const high = fromLowest ? extent.high : Math.max(0, extent.high)
  const step = axisStep(high - low, splitNumber)
  return {
    splitNumber,
    step,
    from: Math.floor(low / step) * step,
    to: Math.ceil(high / step) * step,
    high: Math.max(Math.abs(low), Math.abs(high)),
  }
}

function valueAxis(
  input: ChartInput,
  format: NumberFormat,
  options: {
    shown: boolean
    title?: string
    extent: { low: number; high: number }
    /** The axis runs from left to right. */
    flat?: boolean
    /** Starts at the lowest figure instead of at zero. */
    fromLowest?: boolean
  },
) {
  const { theme, locale, style } = input
  const { extent, fromLowest = false } = options
  const axis = axisOf(extent, options.flat ? input.width / 110 : input.height / 70, fromLowest)
  return {
    type: 'value',
    scale: fromLowest,
    name: options.title ?? '',
    nameLocation: 'end',
    nameGap: 10,
    nameTextStyle: { color: theme.muted, fontSize: theme.size, align: 'left' },
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: {
      show: options.shown,
      color: theme.muted,
      fontSize: theme.size,
      hideOverlap: true,
      formatter: (value: number) => axisFigure(value, format, locale, axis),
    },
    splitNumber: axis.splitNumber,
    splitLine: {
      show: options.shown && style.grid !== false,
      lineStyle: { color: theme.grid, width: 1 },
    },
  }
}

// ---------------------------------------------------------------------------- bars and lines

/** Rounded where the bar ends, square where it starts. */
function radius(horizontal: boolean, negative: boolean, size: number) {
  const r = Math.min(4, Math.max(0, size / 3))
  if (horizontal) return negative ? [r, 0, 0, r] : [0, r, r, 0]
  return negative ? [0, 0, r, r] : [r, r, 0, 0]
}

/** A point between two gaps has no line, so it needs its own dot. */
const isLonely = (figures: (number | null)[], at: number) =>
  figures[at] !== null && (figures[at - 1] ?? null) === null && (figures[at + 1] ?? null) === null

/** A figure stands where its line is not: below a valley, above everything else. */
function placeOf(figures: (number | null)[], at: number): 'top' | 'bottom' {
  const value = figures[at] ?? 0
  const around = [figures[at - 1], figures[at + 1]].filter((v): v is number => v != null)
  return around.length > 0 && around.every((v) => v > value) ? 'bottom' : 'top'
}

/**
 * Names along the axis. Beside horizontal bars they take only the room they need; below
 * columns they break into lines, or lean when a single word is wider than its column.
 */
function axisNames(input: ChartInput, members: Member[], band: number, horizontal: boolean) {
  const { theme, width } = input
  const { size, font } = theme
  const lineHeight = Math.round(size * 1.2)
  if (horizontal) {
    const room = Math.min(230, Math.round(width * 0.4))
    const most = Math.max(1, Math.min(3, Math.floor((band - 3) / lineHeight)))
    const names = members.map((m) => wrap(m.label, room, most, size, font).join('\n'))
    return { interval: 0, lineHeight, formatter: (_: string, at: number) => names[at] ?? '' }
  }
  const room = Math.max(24, band - 6)
  const leaning = members.some((m) =>
    m.label.split(' ').some((word) => textWidth(word, size, font) > room),
  )
  const names = members.map((m) =>
    leaning ? clip(m.label, 120, size, font) : wrap(m.label, room, 3, size, font).join('\n'),
  )
  return {
    interval: 0,
    lineHeight,
    // In narrow columns a gentle slope would lay each name over the next.
    ...(leaning && { rotate: band < 26 ? 60 : 38 }),
    formatter: (_: string, at: number) => names[at] ?? '',
  }
}

/** Spacings that read easily: quarters and years instead of "every fifth month". */
const SPACINGS: Partial<Record<DateGrain, readonly number[]>> = {
  YEAR: [1, 2, 5, 10, 20, 50],
  QUARTER: [1, 2, 4, 8, 12, 20, 40],
  MONTH: [1, 2, 3, 6, 12, 24, 36, 60, 120],
  WEEK: [1, 2, 4, 8, 13, 26, 52, 104],
  DAY: [1, 2, 7, 14, 28, 56, 91, 182, 364],
}

/** Periods under the axis: as many as fit side by side, evenly spread from the first one. */
function periodNames(input: ChartInput, members: Member[], band: number) {
  const { size, font } = input.theme
  const widest = Math.max(0, ...members.map((m) => textWidth(m.label, size, font)))
  const needed = Math.max(1, Math.ceil((widest + size) / Math.max(1, band)))
  const grain = input.shape.dim?.grain
  const every = (grain && SPACINGS[grain]?.find((n) => n >= needed)) || needed
  return { interval: (at: number) => at % every === 0 }
}

/** All series at the place of the pointer. */
function axisTip(
  input: ChartInput,
  members: Member[],
  series: Series[],
  colors: string[],
  percent: boolean,
  /** Bars of one series in colours of their own: the colour of the bar under the pointer. */
  barColors: (string | null)[] | null,
) {
  return (points: { dataIndex: number }[]) => {
    const index = points[0]?.dataIndex ?? 0
    const total = percent ? series.reduce((sum, s) => sum + (s.values[index] ?? 0), 0) : 0
    return tipElement(
      members[index]?.label ?? '',
      series.map((s, i): TipRow => {
        const value = s.values[index] ?? null
        const share =
          value !== null && total > 0
            ? ` (${figure(value / total, { style: 'PERCENT' }, input.locale)})`
            : ''
        return {
          color: barColors
            ? (barColors[index] ?? colors[i])
            : series.length > 1
              ? colors[i]
              : undefined,
          value: figure(value, s.format, input.locale) + share,
          label: s.label,
        }
      }),
    )
  }
}

/**
 * A single series of bars may give its categories colours of their own; the others keep the
 * colour of the series. Null when no category has one, so the chart stays in one colour.
 */
function barColorsOf(
  input: ColorParts & Pick<ChartInput, 'type'>,
  shape: Shape,
): (string | null)[] | null {
  const bars = input.type === 'BAR' || input.type === 'BAR_HORIZONTAL'
  if (!bars || shape.seriesDim || shape.series.length !== 1) return null
  const colors = shape.members.map((member) => chosenFor(input, member))
  return colors.some((color) => color !== null) ? colors : null
}

/** The last figure of a line, and where it stands. */
interface Ending {
  at: number
  place: 'margin' | 'right' | 'top' | 'bottom'
  text: string
  y: number
  shift: number
}

function cartesian(input: ChartInput): Drawing {
  const { theme, locale, style, result, type, marks } = input
  const horizontal = type === 'BAR_HORIZONTAL'
  const combo = type === 'COMBO'
  const additive = result.measures[0]?.additive ?? false
  const { shape, left } = foldSeries(input.shape, MAX_COLORS, additive, input.words)
  const { members, series } = shape
  const colors = colorsFor(
    input,
    shape.seriesDim?.field ?? null,
    series.map((s) => s.member),
  )
  const barColors = barColorsOf(input, shape)
  const stacked = !combo && series.length > 1 && isStacked(style)
  const percent = stacked && style.stack === 'PERCENT'
  const isBar = (i: number) =>
    combo ? (marks[i]?.mark ?? (i === 0 ? 'BAR' : 'LINE')) === 'BAR' : type === 'BAR' || horizontal
  const isArea = (i: number) => (combo ? marks[i]?.mark === 'AREA' : type === 'AREA')
  const barCount = series.filter((_, i) => isBar(i)).length

  const withLabels = showsLabels(type, style)
  // Of several figures, each may show or hide its values by itself; null follows the chart.
  const perFigure = { measures: result.measures, series: shape.seriesDim }
  const own = (i: number): boolean | null =>
    ownFigureLabels(type, style, perFigure, series[i]?.measure ?? -1)
  const size = theme.size
  const count = Math.max(1, members.length)
  // A figure on every bar, all spelled alike, or on none of them.
  const barAt = barCount === 1 && !stacked ? series.findIndex((_, i) => isBar(i)) : -1
  const barSeries = barAt >= 0 && own(barAt) !== false ? series[barAt] : undefined
  const barTexts =
    (withLabels || own(barAt) === true) && barSeries
      ? figuresThatFit(
          barSeries.values,
          barSeries.format,
          locale,
          horizontal
            ? input.width * 0.32 - 12
            : (input.width - (series.length === 1 ? 10 : 60)) / count - 4,
          size,
          theme.font,
        )
      : null
  // Such figures say more than an axis, so the axis then steps aside.
  const axisShown = !(barTexts && series.length === 1)
  // Room for one category.
  const band = (horizontal ? input.height - 30 : input.width - (axisShown ? 60 : 10)) / count
  const thickest = horizontal ? 24 : 30
  const barSize = Math.min(thickest, (band * 0.7) / (stacked ? 1 : Math.max(1, barCount)))

  const shareOf = (s: Series, i: number): number | null => {
    const value = s.values[i] ?? null
    if (!percent || value === null) return value
    const total = series.reduce((sum, other) => sum + (other.values[i] ?? 0), 0)
    return total > 0 ? value / total : null
  }
  const onRight = (i: number) => combo && marks[i]?.axis === 'RIGHT'
  const hasRight = series.some((_, i) => onRight(i)) && series.some((_, i) => !onRight(i))

  const drawnFigures = series.map((s) => members.map((_, at) => shareOf(s, at)))
  const title = axisShown ? (locale === 'en' && style.axis_title_en) || style.axis_title : ''
  const legendSpace = series.length > 1 && style.legend !== 'NONE' ? 30 : 0
  const onTop = style.legend !== 'BOTTOM'
  const top =
    6 + (onTop ? legendSpace : 0) + (title && !horizontal ? 22 : 0) + (horizontal ? 0 : 14)
  const bottom = onTop ? 2 : legendSpace
  const fromLowest = style.zero === false && barCount === 0
  const plot = input.height - top - bottom - size * 1.9
  const scale = axisOf(extentOf(drawnFigures, stacked), input.height / 70, fromLowest)

  // Lines that reach the end carry their last figure beside it, in the margin. One that stops
  // earlier has it beside its last point when nothing runs there, otherwise above or below.
  const endings = new Map<number, Ending>()
  if (withLabels && !percent && !combo && series.length > 1 && series.length <= 4) {
    const heightOf = (value: number) => (plot * (scale.to - value)) / (scale.to - scale.from)
    const freeAfter = (i: number, at: number, y: number, text: string) => {
      const steps = Math.ceil((textWidth(text, size, theme.font, 600) + 12) / band)
      return drawnFigures.every((list, other) => {
        if (other === i) return true
        const passing = list.slice(at, at + steps + 1).filter((value) => value !== null)
        const gaps = passing.map((value) => heightOf(value) - y)
        return gaps.every((gap) => gap > size * 0.75) || gaps.every((gap) => gap < -size * 0.75)
      })
    }
    series.forEach((s, i) => {
      const figures = drawnFigures[i] as (number | null)[]
      const at = figures.findLastIndex((value) => value !== null)
      const value = figures[at]
      // A figure that chose for itself is written as it chose, below.
      if (isBar(i) || own(i) !== null || value === null || value === undefined) return
      const there = drawnFigures.flatMap((list) => list[at] ?? [])
      const text = fittingFigure(value, s.format, locale, 90, size, theme.font)
      const reached = stacked
        ? drawnFigures.slice(0, i + 1).reduce((sum, list) => sum + (list[at] ?? 0), 0)
        : value
      const y = heightOf(reached)
      const place =
        at === members.length - 1
          ? 'margin'
          : !stacked && freeAfter(i, at, y, text)
            ? 'right'
            : value === Math.max(...there)
              ? 'top'
              : value === Math.min(...there)
                ? 'bottom'
                : null
      if (place) endings.set(i, { at, place, text, y, shift: 0 })
    })
    const beside = [...endings.values()].filter((ending) => ending.place === 'margin')
    beside.sort((a, b) => a.y - b.y)
    const free = spread(
      beside.map((ending) => ending.y),
      size * 1.3,
    )
    beside.forEach((ending, i) => {
      ending.shift = (free[i] ?? ending.y) - ending.y
    })
  }

  // Bars whose maker asked for their figures where the chart would not write them by itself:
  // beside or above every bar, or inside the parts of a stack.
  const asked = new Map<number, string[]>()
  series.forEach((s, i) => {
    if (!isBar(i) || own(i) !== true || s === barSeries) return
    const room = stacked
      ? horizontal
        ? input.width
        : barSize - 4
      : horizontal
        ? input.width * 0.32 - 12
        : band / Math.max(1, barCount) - 4
    asked.set(
      i,
      figuresThatFit(s.values, s.format, locale, room, size, theme.font) ??
        s.values.map((value) => (value === null ? '' : shortFigure(value, s.format, locale, 0))),
    )
  })
  const span = Math.max(1e-9, scale.to - scale.from)
  /** A figure inside a part of a stack only where that part is large enough to hold it. */
  const fitsInside = (share: number, text: string) => {
    const length = (Math.abs(share) / span) * (horizontal ? input.width * 0.55 : plot)
    return horizontal
      ? length >= textWidth(text, size, theme.font, 600) + 8 && barSize >= size * 1.2
      : length >= size * 1.4 && textWidth(text, size, theme.font, 600) <= barSize - 2
  }

  // A line runs above the bars and through their figures. Those figures then ride on a quiet
  // series of their own above every line, with a rim in the colour of the card; a line's own
  // figures get the same rim where they stand on a bar.
  const linesRun = barCount > 0 && series.some((_, i) => !isBar(i))
  const lifted = linesRun && barSeries !== undefined && barTexts !== null ? barSeries : undefined
  const rim = { textBorderColor: theme.surface, textBorderWidth: 3 }
  // Without bars a line runs from edge to edge, so a figure centred over its last point needs
  // half its width beside the plot.
  let lastHalf = 0

  const drawn = series.map((s, i) => {
    const figures = drawnFigures[i] as (number | null)[]
    const common = {
      id: s.id,
      name: s.label,
      color: colors[i],
      ...(hasRight && { yAxisIndex: onRight(i) ? 1 : 0 }),
      ...(stacked && { stack: 'all' }),
      ...(i === 0 && { markLine: reference(input, horizontal ? 'xAxis' : 'yAxis') }),
      emphasis: { focus: series.length > 1 ? 'series' : 'none' },
      blur: { itemStyle: { opacity: 0.35 }, lineStyle: { opacity: 0.35 } },
    }
    if (isBar(i)) {
      const texts = s === lifted ? null : s === barSeries ? barTexts : (asked.get(i) ?? null)
      const inside = stacked && texts !== null
      return {
        ...common,
        type: 'bar',
        barMaxWidth: thickest,
        barMinWidth: 2,
        barGap: '12%',
        barCategoryGap: '28%',
        itemStyle: stacked
          ? { borderColor: theme.surface, borderWidth: 1 }
          : { borderRadius: radius(horizontal, false, barSize) },
        label: {
          show: texts !== null,
          color: inside ? inkOn(colors[i] ?? theme.ink) : theme.ink,
          fontSize: size,
          fontWeight: 600,
          distance: 5,
          position: inside ? 'inside' : horizontal ? 'right' : 'top',
        },
        ...(asked.has(i) && { labelLayout: { hideOverlap: true } }),
        data: figures.map((value, at) => ({
          value,
          itemStyle: {
            ...(barColors?.[at] ? { color: barColors[at] } : {}),
            opacity: dimmed(input, members[at]) ? 0.3 : 1,
            ...(!stacked &&
              (value ?? 0) < 0 && { borderRadius: radius(horizontal, true, barSize) }),
          },
          ...(texts &&
            value !== null &&
            (inside && !fitsInside(value, texts[at] ?? '')
              ? { label: { show: false } }
              : {
                  label: {
                    formatter: texts[at],
                    ...(value < 0 && !inside && { position: horizontal ? 'left' : 'bottom' }),
                  },
                })),
        })),
      }
    }
    const known = figures.filter((value) => value !== null).length
    const last = figures.findLastIndex((value) => value !== null)
    // A line that asked for its figures gets them as a line alone does.
    const asks = own(i) === true
    const alone = (series.length === 1 && withLabels) || asks
    // Few points: a figure on each. Many: only where the line ends.
    const everyPoint = alone && known <= 14 && band >= 34
    const ending = endings.get(i)
    const lastFigure = figures[members.length - 1]
    if (everyPoint && barCount === 0 && lastFigure !== null && lastFigure !== undefined) {
      const text = fittingFigure(lastFigure, s.format, locale, band - 4, size, theme.font)
      lastHalf = Math.max(lastHalf, Math.ceil(textWidth(text, size, theme.font, 600) / 2) + 4)
    }
    return {
      ...common,
      type: 'line',
      smooth: style.smooth ? 0.3 : false,
      connectNulls: false,
      symbol: 'circle',
      symbolSize: 8,
      showSymbol: known <= 36 || figures.some((_, at) => isLonely(figures, at)),
      showAllSymbol: true,
      lineStyle: { width: 2, cap: 'round', join: 'round' },
      itemStyle: { borderColor: theme.surface, borderWidth: 2 },
      ...(isArea(i) && { areaStyle: { opacity: stacked ? 0.45 : 0.12 } }),
      label: {
        show: false,
        color: theme.ink,
        fontSize: size,
        fontWeight: 600,
        position: 'top',
        ...(asks && barCount > 0 && rim),
      },
      labelLayout: { hideOverlap: everyPoint || asks, dy: ending?.shift ?? 0 },
      data: figures.map((value, at) => ({
        value,
        itemStyle: { opacity: dimmed(input, members[at]) ? 0.35 : 1 },
        ...(ending?.at === at && {
          label: {
            show: true,
            formatter: ending.text,
            position: ending.place === 'margin' ? 'right' : ending.place,
            ...((ending.place === 'margin' || ending.place === 'right') && { distance: 8 }),
          },
        }),
        ...(value !== null &&
          (everyPoint || (alone && at === last)) && {
            label: {
              show: true,
              formatter: fittingFigure(
                value,
                s.format,
                locale,
                everyPoint ? band - 4 : 90,
                size,
                theme.font,
              ),
              position: placeOf(figures, at),
              ...(!everyPoint && at > 0 && { align: 'right' }),
            },
          }),
      })),
    }
  })
  const liftedAt = lifted ? series.indexOf(lifted) : -1
  // Same name as its bars, so the legend hides both at once; no tooltip, clicks or fading.
  const above = (lifted && barTexts ? [lifted] : []).map((s) => ({
    id: `${s.id}:figures`,
    name: s.label,
    type: 'scatter',
    silent: true,
    z: 4,
    symbolSize: 0,
    ...(hasRight && { yAxisIndex: onRight(liftedAt) ? 1 : 0 }),
    tooltip: { show: false },
    emphasis: { disabled: true },
    blur: { label: { opacity: 1 } },
    label: {
      show: true,
      color: theme.ink,
      fontSize: size,
      fontWeight: 600,
      distance: 5,
      position: 'top',
      ...rim,
    },
    labelLayout: { hideOverlap: true },
    data: (drawnFigures[liftedAt] ?? []).map((value, at) =>
      value === null
        ? { value }
        : {
            value,
            // Faded with its bar, as a bar's own figure would be.
            itemStyle: { opacity: dimmed(input, members[at]) ? 0.3 : 1 },
            label: {
              formatter: barTexts?.[at],
              ...(value < 0 && { position: 'bottom' }),
            },
          },
    ),
  }))

  const beside = horizontal
    ? [...(barTexts ?? []), ...(stacked ? [] : [...asked.values()].flat())]
    : [...endings.values()].flatMap((e) => (e.place === 'margin' ? e.text : []))
  const longest = Math.max(0, ...beside.map((text) => textWidth(text, size, theme.font, 600)))
  const categories = {
    type: 'category',
    data: members.map((m) => m.label),
    inverse: horizontal,
    axisLine: { show: true, lineStyle: { color: theme.axis } },
    axisTick: { show: false },
    boundaryGap: barCount > 0 || members.length < 2,
    axisLabel: {
      color: theme.ink,
      fontSize: size,
      ...(isTime(shape.dim) && !horizontal
        ? periodNames(input, members, band)
        : axisNames(input, members, band, horizontal)),
    },
  }

  const whole = percent ? { max: 1 } : {}
  const isSecond = (i: number) => hasRight && onRight(i)
  const mainFormat = series.find((_, i) => !isSecond(i))?.format ?? {}
  const main = {
    ...valueAxis(input, percent ? { style: 'PERCENT' } : mainFormat, {
      shown: axisShown,
      title: title || undefined,
      extent: percent
        ? { low: 0, high: 1 }
        : extentOf(
            drawnFigures.filter((_, i) => !isSecond(i)),
            stacked,
          ),
      flat: horizontal,
      fromLowest,
    }),
    ...whole,
  }
  const second = {
    ...valueAxis(input, series.find((_, i) => isSecond(i))?.format ?? {}, {
      shown: true,
      extent: extentOf(drawnFigures.filter((_, i) => isSecond(i))),
    }),
    splitLine: { show: false },
    position: 'right',
  }
  const right =
    longest > 0 ? Math.max(longest + 16, lastHalf) : hasRight ? 0 : Math.max(10, lastHalf)

  return {
    option: {
      ...base(input),
      grid: grid(0, right, top, bottom),
      legend: legend(
        input,
        series.map((s) => s.label),
        barCount === series.length ? 'roundRect' : 'circle',
      ),
      tooltip: tooltip(input, {
        trigger: 'axis',
        axisPointer: {
          type: barCount > 0 ? 'shadow' : 'line',
          shadowStyle: {
            color: theme.dark ? 'rgba(143,194,243,0.08)' : 'rgba(31,108,188,0.06)',
          },
          lineStyle: { color: theme.axis, width: 1 },
        },
        formatter: axisTip(input, members, series, colors, percent, barColors),
      }),
      xAxis: horizontal ? main : categories,
      yAxis: horizontal ? categories : hasRight ? [main, second] : main,
      series: [...drawn, ...above],
    },
    pick: shape.dim ? (horizontal ? 'y' : 'x') : null,
    members,
    left,
  }
}

// ---------------------------------------------------------------------------- parts of a whole

function donut(input: ChartInput): Drawing {
  const { theme, locale, style, result, width, height, words } = input
  const measure = result.measures[0]
  const format = measure?.format ?? {}
  const { slices, left } = slicesOf(input.shape, MAX_COLORS, measure?.additive ?? false, words)
  const shown = slices.filter((slice) => (slice.value ?? 0) > 0)
  // Parts that are left out, for privacy or by a limit, still belong to the whole: without them
  // the total in the middle and every share would be wrong.
  const incomplete =
    result.masked > 0 || (!result.rows.some((row) => row.o) && result.rows.length < result.members)
  const rest = (result.totals[0] ?? 0) - shown.reduce((sum, slice) => sum + (slice.value ?? 0), 0)
  const withRest = Boolean(measure?.additive && incomplete && rest > 0)
  if (withRest) {
    shown.push({ member: { key: null, other: true, label: words.hidden }, value: rest })
  }
  const colors = colorsFor(
    input,
    input.shape.dim?.field ?? null,
    shown.map((s) => s.member),
  )
  if (withRest) colors[shown.length - 1] = theme.muted
  const total = shown.reduce((sum, slice) => sum + (slice.value ?? 0), 0)
  const percentOf = (value: number | null) =>
    figure(total > 0 ? (value ?? 0) / total : 0, { style: 'PERCENT' }, locale)

  // Ring and list side by side where the card is wide, below each other where it is tall,
  // and below as well where the names beside the ring would be cut to a stub ("Tidak…").
  const size = theme.size
  const withList = style.legend !== 'NONE'
  const longest = Math.max(0, ...shown.map((s) => textWidth(s.member.label, size, theme.font)))
  const roomBeside = width - Math.max(60, Math.min(height - 12, width * 0.46)) - 100
  const beside =
    withList && width >= height * 1.2 && width >= 250 && roomBeside >= Math.min(longest, 90)
  const listHeight = withList && !beside ? Math.min(height * 0.48, shown.length * (size + 11)) : 0
  const diameter = Math.max(
    60,
    beside
      ? Math.min(height - 12, width * 0.46)
      : Math.min(width - 12, height - listHeight - (listHeight ? 20 : 10)),
  )
  const outer = diameter / 2
  const center = beside ? [outer + 4, height / 2] : [width / 2, outer + 4]
  const nameRoom = Math.max(40, Math.min(210, (beside ? width - diameter - 24 : width - 12) - 76))
  const solid = Boolean(style.donut?.pie)
  const withTotal = !solid && style.donut?.center !== 'NONE' && Boolean(measure?.additive)
  const big = Math.min(size * 1.7, outer * 0.34)

  return {
    option: {
      ...base(input),
      tooltip: tooltip(input, {
        trigger: 'item',
        formatter: ({ dataIndex }: { dataIndex: number }) => {
          const slice = shown[dataIndex]
          if (!slice) return ''
          return tipElement(slice.member.label, [
            {
              color: colors[dataIndex],
              value: figure(slice.value, format, locale),
              label: percentOf(slice.value),
            },
          ])
        },
      }),
      legend: withList
        ? {
            type: 'scroll',
            orient: 'vertical',
            selectedMode: false,
            ...(beside
              ? { left: diameter + 18, top: 'middle', height: height - 4 }
              : { left: 'center', top: diameter + 14, height: listHeight }),
            icon: 'roundRect',
            itemWidth: 10,
            itemHeight: 10,
            itemGap: 10,
            data: shown.map((s) => s.member.label),
            formatter: (name: string) => {
              const slice = shown.find((s) => s.member.label === name)
              const text = clip(name, nameRoom, size, theme.font)
              return `{n|${text}}{v|${percentOf(slice?.value ?? 0)}}`
            },
            textStyle: {
              color: theme.ink,
              fontSize: size,
              rich: {
                n: { width: nameRoom, color: theme.ink, fontSize: size },
                v: {
                  width: size * 4,
                  align: 'right',
                  color: theme.ink,
                  fontWeight: 700,
                  fontSize: size,
                },
              },
            },
            pageIconColor: theme.muted,
            pageTextStyle: { color: theme.muted },
          }
        : { show: false },
      series: [
        {
          id: 'parts',
          type: 'pie',
          radius: solid ? [0, outer] : [outer * 0.66, outer],
          center,
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          itemStyle: { borderColor: theme.surface, borderWidth: 2, borderRadius: 3 },
          emphasis: { scale: !input.still, scaleSize: 4 },
          data: shown.map((slice, i) => ({
            name: slice.member.label,
            value: slice.value,
            itemStyle: { color: colors[i], opacity: dimmed(input, slice.member) ? 0.3 : 1 },
          })),
        },
        ...(withTotal
          ? [
              {
                id: 'center',
                type: 'pie',
                radius: [0, 1],
                center,
                silent: true,
                tooltip: { show: false },
                itemStyle: { color: 'transparent' },
                emphasis: { disabled: true },
                label: {
                  show: true,
                  position: 'center',
                  formatter: `{v|${fittingFigure(total, format, locale, outer * 1.1, big, theme.font)}}\n{t|${words.total}}`,
                  rich: {
                    v: {
                      fontSize: big,
                      fontWeight: 700,
                      color: theme.ink,
                      lineHeight: big * 1.25,
                    },
                    t: { fontSize: size, color: theme.muted, lineHeight: size * 1.3 },
                  },
                },
                labelLine: { show: false },
                data: [{ name: '', value: 1 }],
              },
            ]
          : []),
      ],
    },
    pick: 'item',
    members: shown.map((s) => s.member),
    left,
  }
}

/** The boxes of a tree map, largest first; empty ones take no room. */
export const treeOrder = (shape: Shape) =>
  shape.members
    .map((member, index) => ({
      member,
      index,
      value: shape.series.reduce((sum, s) => sum + (s.values[index] ?? 0), 0),
    }))
    .filter((entry) => entry.value > 0)
    .sort((a, b) => b.value - a.value)

/**
 * One box per member, sized by its figure. With a second category every member is a framed
 * group under its own name, so nobody has to learn the colours.
 */
function treemap(input: ChartInput): Drawing {
  const { theme, locale, result, shape, words, width, height } = input
  const measure = result.measures[0]
  const format = measure?.format ?? {}
  const valueName = (measure && dimLabel(measure, locale)) || words.rows
  const order = treeOrder(shape)
  const colors = colorsFor(
    input,
    shape.dim?.field ?? null,
    order.slice(0, MAX_COLORS).map((entry) => entry.member),
  )
  const nested = Boolean(shape.seriesDim)
  const line = Math.round(theme.size * 1.25)
  const heads: { name: string; x: number; y: number }[] = []
  const tiles: (TreeBox & { row: number; name: string; value: number; color: string })[] = []
  const all = treeBoxes(
    order.map((entry) => entry.value),
    { x: 0, y: 0, w: width, h: height },
    nested ? 10 : 2,
  )
  order.forEach((entry, row) => {
    const box = all[row] as TreeBox
    // Past the eighth box only a colour chosen for it stands out from the grey.
    const color =
      colors[row] ?? chosenFor(input, entry.member) ?? themed(otherColor(theme.dark), theme)
    if (!nested) {
      tiles.push({ ...box, row, name: entry.member.label, value: entry.value, color })
      return
    }
    const head = box.w >= 44 && box.h >= line * 2 ? line + 3 : 0
    if (head) {
      heads.push({
        name: clip(entry.member.label, box.w, theme.size, theme.font, 600),
        x: box.x,
        y: box.y,
      })
    }
    const parts = shape.series
      .map((s) => ({ name: s.label, value: s.values[entry.index] ?? 0 }))
      .filter((part) => part.value > 0)
      .sort((a, b) => b.value - a.value)
    const inside = { x: box.x, y: box.y + head, w: box.w, h: box.h - head }
    treeBoxes(
      parts.map((part) => part.value),
      inside,
      2,
    ).forEach((place, i) => {
      const part = parts[i]
      if (part) tiles.push({ ...place, row, ...part, color })
    })
  })
  const font = (weight: number) => `${weight} ${theme.size}px ${theme.font}`
  return {
    option: {
      ...base(input),
      tooltip: tooltip(input, {
        trigger: 'item',
        formatter: ({ dataIndex }: { dataIndex: number }) => {
          const tile = tiles[dataIndex]
          if (!tile) return ''
          const group = nested ? order[tile.row]?.member.label : undefined
          return tipElement(group ?? tile.name, [
            {
              color: tile.color,
              value: figure(tile.value, format, locale),
              label: group ? tile.name : valueName,
            },
          ])
        },
      }),
      series: [
        {
          id: 'tree',
          type: 'custom',
          coordinateSystem: 'none',
          data: tiles.map((tile) => ({ name: tile.name, value: tile.value, row: tile.row })),
          renderItem: ({ dataIndex }: { dataIndex: number }) => {
            const tile = tiles[dataIndex] as (typeof tiles)[number]
            const ink = inkOn(tile.color)
            const { lines, value } = boxText(tile.name, tile.value, format, locale, tile, theme)
            return {
              type: 'group',
              children: [
                {
                  type: 'rect',
                  shape: { x: tile.x, y: tile.y, width: tile.w, height: tile.h, r: 4 },
                  style: {
                    fill: tile.color,
                    opacity: dimmed(input, order[tile.row]?.member) ? 0.3 : 1,
                  },
                  emphasis: { style: { stroke: theme.ink, lineWidth: 1.5 } },
                },
                ...[lines.join('\n'), value].map((text, i) => ({
                  type: 'text',
                  silent: true,
                  style: {
                    text,
                    x: tile.x + 7,
                    y: tile.y + 6 + (i === 0 ? 0 : lines.length * line),
                    fill: ink,
                    font: font(i === 0 ? 600 : 400),
                    lineHeight: line,
                  },
                })),
              ],
            }
          },
        },
        {
          id: 'heads',
          type: 'custom',
          coordinateSystem: 'none',
          silent: true,
          tooltip: { show: false },
          data: heads.map((head) => ({ name: head.name, value: 0 })),
          renderItem: ({ dataIndex }: { dataIndex: number }) => ({
            type: 'text',
            style: {
              text: heads[dataIndex]?.name,
              x: heads[dataIndex]?.x,
              y: heads[dataIndex]?.y,
              fill: theme.ink,
              font: font(600),
            },
          }),
        },
      ],
    },
    pick: 'item',
    members: order.map((entry) => entry.member),
    left: 0,
  }
}

// ---------------------------------------------------------------------------- two directions

function heatmap(input: ChartInput): Drawing {
  const { theme, locale, shape, result, width, height, turned = false } = input
  const format = result.measures[0]?.format ?? {}
  const ramp = rampColors(input.palette, theme.dark, theme.surface)
  // Turned on its side, the members are the rows and the series the columns.
  const series: Member[] = shape.series.map((s) => ({ key: s.id, other: false, label: s.label }))
  const across = turned ? series : shape.members
  const down = turned ? shape.members : series
  const cells = shape.series.flatMap((s, row) =>
    s.values.flatMap((value, member) =>
      value === null
        ? []
        : [
            turned
              ? { x: row, y: member, member, row, value }
              : { x: member, y: row, member, row, value },
          ],
    ),
  )
  const low = cells.reduce((min, cell) => Math.min(min, cell.value), 0)
  const high = cells.reduce((max, cell) => Math.max(max, cell.value), low + 1e-9)
  const { size, font } = theme
  const names = down.map((d) => clip(d.label, Math.min(190, width * 0.36), size, font))
  const beside = Math.max(0, ...names.map((name) => textWidth(name, size, font))) + 14
  const cellWidth = (width - beside) / Math.max(1, across.length)
  const cellHeight = (height - 30) / Math.max(1, down.length)
  const labels = input.style.labels !== false && cellWidth >= 34 && cellHeight >= 16
  const bare = { axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false } }
  return {
    option: {
      ...base(input),
      grid: grid(0, 4, 4, 2),
      tooltip: tooltip(input, {
        formatter: ({
          data,
        }: {
          data: { member: number; row: number; value: [number, number, number] }
        }) =>
          tipElement(shape.members[data.member]?.label ?? '', [
            {
              value: figure(data.value[2], format, locale),
              label: shape.series[data.row]?.label ?? '',
            },
          ]),
      }),
      xAxis: {
        type: 'category',
        data: across.map((m) => m.label),
        ...bare,
        axisLabel: {
          color: theme.ink,
          fontSize: theme.size,
          ...(!turned && isTime(shape.dim)
            ? { hideOverlap: true }
            : axisNames(input, across, cellWidth, false)),
        },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: down.map((d) => d.label),
        ...bare,
        axisLabel: {
          color: theme.ink,
          fontSize: theme.size,
          interval: 0,
          formatter: (_: string, at: number) => names[at] ?? '',
        },
      },
      // ECharts draws no heatmap without one; every cell brings its own colour all the same.
      visualMap: { show: false, min: low, max: high, dimension: 2, inRange: { color: ramp } },
      series: [
        {
          id: 'cells',
          type: 'heatmap',
          itemStyle: { borderColor: theme.surface, borderWidth: 2, borderRadius: 4 },
          emphasis: { itemStyle: { borderColor: theme.ink, borderWidth: 1 } },
          data: cells.map(({ x, y, member, row, value }) => {
            const color = rampAt(ramp, (value - low) / (high - low))
            const room = cellWidth - 6
            const text = fittingFigure(value, format, locale, room, theme.size, theme.font)
            return {
              value: [x, y, value],
              member,
              row,
              itemStyle: { color, opacity: dimmed(input, shape.members[member]) ? 0.3 : 1 },
              label: {
                show: labels,
                color: inkOn(color),
                fontSize: theme.size,
                // A figure wider than its box would run into the next one: the tooltip and
                // the table still have it.
                formatter: textWidth(text, theme.size, theme.font, 600) <= room ? text : '',
              },
            }
          }),
        },
      ],
    },
    pick: turned ? 'y' : 'x',
    members: shape.members,
    left: 0,
  }
}

/** Points of a scatter chart per member of the split (one group without a split). */
function scatterGroups(result: QueryResult, locale: Locale, words: ChartWords) {
  const seriesDim = result.has_series ? result.dims[result.dims.length - 1] : undefined
  const groups = new Map<string | null, { member: Member | null; rows: number[] }>()
  result.rows.forEach((row, at) => {
    if ((row.m[0] ?? null) === null || (row.m[1] ?? null) === null) return
    const key = seriesDim ? (row.d[row.d.length - 1] ?? null) : null
    let group = groups.get(key)
    if (!group) {
      const member = seriesDim && {
        key,
        other: false,
        label: memberText(seriesDim, key, locale, words),
      }
      group = { member: member ?? null, rows: [] }
      groups.set(key, group)
    }
    group.rows.push(at)
  })
  return [...groups.values()]
}

function scatter(input: ChartInput): Drawing {
  const { theme, locale, result, words, style } = input
  const dim = result.has_series && result.dims.length < 2 ? null : (result.dims[0] ?? null)
  const seriesDim = result.has_series ? result.dims[result.dims.length - 1] : undefined
  const [across, up, sized] = result.measures
  const members: Member[] = result.rows.map((row) => ({
    key: row.d[0] ?? null,
    other: Boolean(row.o),
    label: row.o
      ? words.other
      : dim
        ? memberText(dim, row.d[0] ?? null, locale, words)
        : words.total,
  }))
  const largest = result.rows.reduce((max, row) => Math.max(max, Math.abs(row.m[2] ?? 0)), 1e-9)
  const groups = scatterGroups(result, locale, words)
  const list = groups.slice(0, MAX_COLORS)
  const colors = colorsFor(
    input,
    seriesDim?.field ?? null,
    list.map((g) => g.member),
  )
  const points = list.reduce((sum, g) => sum + g.rows.length, 0)
  const nameOf = (m: typeof across) => (m && dimLabel(m, locale)) || words.rows
  const axis = (m: typeof across, at: 0 | 1) =>
    valueAxis(input, m?.format ?? {}, {
      shown: true,
      title: nameOf(m),
      extent: extentOf([result.rows.map((row) => row.m[at] ?? null)]),
      flat: at === 0,
      fromLowest: style.zero !== true,
    })
  return {
    option: {
      ...base(input),
      grid: grid(0, 16, (list.length > 1 && style.legend !== 'NONE' ? 30 : 4) + 22, 24),
      legend: legend(
        input,
        list.map((g) => g.member?.label ?? ''),
        'circle',
      ),
      tooltip: tooltip(input, {
        formatter: ({ data, seriesIndex }: { data: { row: number }; seriesIndex: number }) => {
          const row = result.rows[data.row]
          // With several groups the dot says which group the point belongs to.
          const color = list.length > 1 ? colors[seriesIndex] : undefined
          return row
            ? tipElement(
                members[data.row]?.label ?? '',
                [across, up, sized].flatMap((m, i) =>
                  m
                    ? [
                        {
                          ...(i === 0 && color ? { color } : {}),
                          value: figure(row.m[i], m.format, locale),
                          label: nameOf(m),
                        },
                      ]
                    : [],
                ),
              )
            : ''
        },
      }),
      xAxis: {
        ...axis(across, 0),
        nameLocation: 'middle',
        nameGap: 26,
        nameTextStyle: { color: theme.muted, fontSize: theme.size },
      },
      yAxis: axis(up, 1),
      series: list.map((group, i) => ({
        id: `g${i}`,
        name: group.member?.label ?? '',
        type: 'scatter',
        color: colors[i],
        itemStyle: { borderColor: theme.surface, borderWidth: 2, opacity: 0.9 },
        label: {
          show: style.labels !== false && points <= 40,
          position: 'top',
          color: theme.ink,
          fontSize: theme.size,
          formatter: ({ data }: { data: { row: number } }) => members[data.row]?.label ?? '',
        },
        labelLayout: { hideOverlap: true },
        data: group.rows.map((at) => {
          const row = result.rows[at]
          return {
            value: [row?.m[0], row?.m[1]],
            row: at,
            symbolSize: sized ? 8 + 32 * Math.sqrt(Math.abs(row?.m[2] ?? 0) / largest) : 11,
            itemStyle: { opacity: dimmed(input, members[at]) ? 0.25 : 0.9 },
          }
        }),
      })),
    },
    pick: dim ? 'item' : null,
    members,
    left: groups.length - list.length,
  }
}

/** The colours the table of a chart repeats, so a row can be found in the picture. */
export type ColorKey =
  | {
      kind: 'members'
      /** Place of the coloured column among the categories of the answer. */
      dim: number
      /** Colour per member; null for a member that is not in the picture. */
      colors: ReadonlyMap<string | null, string | null>
      /** Members inside "Lainnya", and the row "Lainnya" itself; null when they are not drawn. */
      other: string | null
    }
  | { kind: 'figures'; colors: string[] }

/** Null when the chart has one colour, or none that stands for a row (heat map, map of squares). */
export function colorKey(
  input: ColorParts &
    Pick<ChartInput, 'type' | 'result' | 'shape' | 'words' | 'locale'> & {
      /** How a map of regencies finds them; until their list is loaded it has no colours. */
      regencyCode?: ((text: string) => string | null) | null
    },
): ColorKey | null {
  const { type, result, words, theme } = input
  const additive = result.measures[0]?.additive ?? false
  const grey = themed(otherColor(theme.dark), theme)
  const members = (
    dim: number,
    list: (Member | null)[],
    colors: (string | null)[],
    other: string | null,
  ): ColorKey => ({
    kind: 'members',
    dim,
    colors: new Map(
      list.flatMap((member, i) =>
        member && !member.other ? [[member.key, colors[i] ?? null] as const] : [],
      ),
    ),
    other,
  })
  switch (type) {
    case 'BAR':
    case 'BAR_HORIZONTAL':
    case 'LINE':
    case 'AREA':
    case 'COMBO': {
      const { shape } = foldSeries(input.shape, MAX_COLORS, additive, words)
      const list = shape.series.map((s) => s.member)
      const colors = colorsFor(input, shape.seriesDim?.field ?? null, list)
      if (shape.seriesDim) {
        const folded = list.some((member) => member?.other)
        return members(result.dims.length - 1, list, colors, folded ? grey : null)
      }
      if (shape.series.length > 1) return { kind: 'figures', colors }
      const bars = barColorsOf(input, shape)
      const main = colors[0] ?? grey
      return bars
        ? members(
            0,
            shape.members,
            bars.map((color) => color ?? main),
            main,
          )
        : null
    }
    case 'DONUT': {
      const { slices } = slicesOf(input.shape, MAX_COLORS, additive, words)
      const shown = slices.filter((slice) => (slice.value ?? 0) > 0).map((slice) => slice.member)
      const colors = colorsFor(input, input.shape.dim?.field ?? null, shown)
      const slice = new Map(shown.map((member, i) => [member, colors[i] ?? null]))
      const kept = new Set(slices.map((part) => part.member))
      const folded = shown.some((member) => member.other) ? grey : null
      const list = input.shape.members
      // A member that is no slice of its own is inside "Lainnya", unless it was left out.
      const all = list.map((member) => slice.get(member) ?? (kept.has(member) ? null : folded))
      return members(0, list, all, folded)
    }
    case 'TREEMAP': {
      const order = treeOrder(input.shape)
      const colors = colorsFor(
        input,
        input.shape.dim?.field ?? null,
        order.slice(0, MAX_COLORS).map((entry) => entry.member),
      )
      const boxes = new Map(
        order.map((entry, i) => [entry.index, colors[i] ?? chosenFor(input, entry.member) ?? grey]),
      )
      const list = input.shape.members
      return members(
        0,
        list,
        list.map((_, i) => boxes.get(i) ?? null),
        grey,
      )
    }
    case 'SCATTER': {
      if (!result.has_series) return null
      const list = scatterGroups(result, input.locale, words)
        .slice(0, MAX_COLORS)
        .map((group) => group.member)
      const field = result.dims[result.dims.length - 1]?.field ?? null
      return members(result.dims.length - 1, list, colorsFor(input, field, list), null)
    }
    case 'MAP': {
      // The real map has no names on it: the table tells which class each region is in.
      const names = input.shape.members.map((member) => member.key)
      if (!drawsRegions(type, input.style, names)) return null
      const regencies = mapLevelOf(input.style, names) === 'REGENCY'
      if (regencies && !input.regencyCode) return null
      const colors = regionColors(
        input.shape,
        input.palette,
        theme,
        regencies ? (input.regencyCode ?? undefined) : undefined,
      )
      const list = input.shape.members
      return members(
        0,
        list,
        list.map((member) => colors.get(member.key) ?? null),
        null,
      )
    }
    default:
      return null
  }
}

/** Null for the kinds that are drawn without ECharts (KPI, TABLE, MAP). */
export function drawChart(input: ChartInput): Drawing | null {
  switch (input.type) {
    case 'BAR':
    case 'BAR_HORIZONTAL':
    case 'LINE':
    case 'AREA':
    case 'COMBO':
      return cartesian(input)
    case 'DONUT':
      return donut(input)
    case 'TREEMAP':
      return treemap(input)
    case 'HEATMAP':
      return heatmap(input)
    case 'SCATTER':
      return scatter(input)
    default:
      return null
  }
}
