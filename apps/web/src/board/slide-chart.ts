import {
  affixesOf,
  formatNumber,
  type ChartStyle,
  type ChartType,
  type Locale,
  type NumberFormat,
  type PaletteName,
  type QueryResult,
} from '@dashboard/shared'
import {
  chosenFigureColor,
  forTheme,
  inkOn,
  MAX_COLORS,
  otherColor,
  paletteColors,
  themed,
  type MemberColors,
} from '../charts/palette'
import {
  dimLabel,
  foldSeries,
  isTime,
  ownFigureLabels,
  showsLabels,
  slicesOf,
  type ChartWords,
  type Member,
  type Series,
  type Shape,
} from '../charts/shape'
import { axisStep, fittingFigure, shortFigure, textWidth } from '../charts/text'
import type { ChartTheme } from '../charts/theme'

/**
 * A chart of the dashboard as PowerPoint draws it itself: categories, series, colours, labels
 * and axes, decided the way charts/option.ts decides them on screen. Plain data in, plain data
 * out; save-slides.ts turns it into a chart the owner can still change.
 */

/** Slides are written in the owner's slide face (Segoe UI); figures are measured in points. */
export const SLIDE_FONT = 'Segoe UI'
/** The smallest text on a slide: names along an axis and figures beside the marks. */
export const LABEL_SIZE = 14

/** Charts PowerPoint has of its own. The others become pictures. */
export const NATIVE_TYPES: readonly ChartType[] = [
  'BAR',
  'BAR_HORIZONTAL',
  'LINE',
  'AREA',
  'COMBO',
  'DONUT',
]
export const isNative = (type: ChartType) => NATIVE_TYPES.includes(type)

export type Mark = 'BAR' | 'LINE' | 'AREA'
export type LabelPlace = 't' | 'b' | 'r' | 'ctr' | 'outEnd'

/** Which points of a series carry their figure, and how it is written. */
export interface SeriesLabels {
  at: 'ALL' | 'LAST' | 'NONE'
  /** Where the figures stand; per point where they differ (above or below a line). */
  place: LabelPlace | null
  places: LabelPlace[] | null
  /** Excel number format of the figures, for a label that someone resets in PowerPoint. */
  code: string
  /**
   * The figure as the dashboard writes it. Each label carries this text: a number format
   * follows the separators of the computer that opens the deck, and writes "53,155" on one
   * set to English.
   */
  spell: (value: number) => string
  color: string
  /** Points left without a figure although `at` is ALL: too small a part of a stack. */
  skip: number[]
  /** "Target: 50" instead of "50". */
  named: boolean
}

export interface SlideSeries {
  name: string
  /** Null where there is no figure: an empty point in PowerPoint, never 0. */
  values: (number | null)[]
  color: string
  mark: Mark
  /** On the second axis, at the right. */
  right: boolean
  /** Bars in colours of their own (a series alone); null keeps the colour of the series. */
  points: (string | null)[] | null
  labels: SeriesLabels
  /** The dashed line of a reference value: no dots and no entry in the legend. */
  reference: boolean
  /** The line along the top of an area: same figures, same column of the workbook. */
  twin: boolean
  /** Named in the legend. */
  listed: boolean
  /** A line with many points goes without dots, as on screen. */
  dots: boolean
}

export interface ValueAxis {
  min: number
  max: number
  step: number
  /** Excel number format of the figures along it. */
  code: string
  shown: boolean
  grid: boolean
  title: string
}

export interface CartesianSpec {
  kind: 'CARTESIAN'
  horizontal: boolean
  categories: string[]
  series: SlideSeries[]
  stack: 'NONE' | 'STACK' | 'PERCENT'
  axis: ValueAxis
  /** The axis at the right of a chart of bars and lines; null without one. */
  second: ValueAxis | null
  legend: 'TOP' | 'BOTTOM' | null
  smooth: boolean
  /** The room between groups of bars as a share of one bar (PowerPoint's gap width). */
  gap: number
  /** Periods along the axis: such a chart is never cut over several slides. */
  timed: boolean
  /** Series past the eight colours that could not be added up into "Lainnya". */
  left: number
  /** A reference value the chart cannot draw (beside bars, over stacks), to say in words. */
  reference: { name: string | null; value: string } | null
}

export interface DonutSlice {
  label: string
  value: number
  color: string
  share: number
}

export interface DonutSpec {
  kind: 'DONUT'
  pie: boolean
  name: string
  slices: DonutSlice[]
  /** The whole in the middle of the ring; null for a pie or for parts that do not add up. */
  total: string | null
  /** The list beside the ring: name, figure and share, as the list beside it on screen. */
  list: boolean
  format: NumberFormat
  left: number
}

export type SlideChart = CartesianSpec | DonutSpec

export interface SlideChartInput {
  type: ChartType
  result: QueryResult
  shape: Shape
  style: ChartStyle
  /** Per figure: bar or line, left or right axis (COMBO). */
  marks: readonly { axis?: 'LEFT' | 'RIGHT'; mark?: Mark }[]
  palette: PaletteName
  theme: ChartTheme
  locale: Locale
  words: ChartWords
  colors: MemberColors
  fieldName: (id: string) => string
  /** The plot, in points: how many figures fit beside each other. */
  width: number
  height: number
  /** The name of a reference line that has none of its own. */
  referenceName: string
}

/** The chart for a slide, or null where PowerPoint has nothing like it (maps, heatmaps). */
export function slideChart(input: SlideChartInput): SlideChart | null {
  if (input.type === 'DONUT') return donutSpec(input)
  if (isNative(input.type)) return cartesianSpec(input)
  return null
}

// ------------------------------------------------------------------------- number formats

const quote = (text: string) => (text ? `"${text.replaceAll('"', '')}"` : '')
const places = (count: number) => (count > 0 ? `.${'0'.repeat(count)}` : '')
const known = (values: readonly (number | null)[]) =>
  values.filter((value): value is number => value !== null && Number.isFinite(value))

/** The fewest decimals (up to `most`) that write every figure as the screen rounds it. */
export function decimalsFor(values: readonly (number | null)[], most: number, scale = 1): number {
  let need = 0
  for (const value of known(values)) {
    let units = Math.round(Math.abs(value) * scale * 10 ** most)
    let zeros = 0
    while (zeros < most && units % 10 === 0) {
      units /= 10
      zeros += 1
    }
    need = Math.max(need, most - zeros)
    if (need === most) break
  }
  return need
}

/** Units of short figures, with the commas that make Excel divide by them. */
const UNITS = [
  { step: 1e12, commas: 4 },
  { step: 1e9, commas: 3 },
  { step: 1e6, commas: 2 },
  { step: 1e3, commas: 1 },
] as const

/** " jt", "M": the word the screen writes after a short figure of this size. */
const unitWord = (step: number, locale: Locale) =>
  formatNumber(step, { style: 'COMPACT', decimals: 0 }, locale).replace(/^1/, '')

/** Full figures with this many decimals, in the words around them. */
function fullCode(format: NumberFormat, locale: Locale, decimals: number): string {
  const { prefix, suffix } = affixesOf(format, locale)
  const money = format.style === 'CURRENCY' ? quote('Rp') : ''
  return `${quote(prefix)}${money}#,##0${places(decimals)}${quote(suffix)}`
}

/**
 * Short figures ("1,2 jt"), as shortFigure() writes them, for the two largest units the
 * figures reach: Excel allows two conditions in one format. Negative figures keep the full
 * spelling, since a condition cannot look past the sign.
 */
export function compactCode(
  format: NumberFormat,
  locale: Locale,
  values: readonly (number | null)[],
  most?: number,
  options: { plainZero?: boolean } = {},
): string {
  const figures = known(values)
  if (figures.some((value) => value < 0)) {
    return fullCode(format, locale, decimalsFor(figures, most ?? 0))
  }
  const { prefix, suffix } = affixesOf(format, locale)
  const money = format.style === 'CURRENCY' ? quote('Rp') : ''
  const section = (core: string) => `${quote(prefix)}${money}${core}${quote(suffix)}`
  const high = Math.max(0, ...figures)
  const used = UNITS.filter((unit) => unit.step <= high).slice(0, 2)
  const parts = used.map((unit, i) => {
    const upper = i === 0 ? Infinity : (used[i - 1]?.step ?? Infinity)
    const inside = figures.filter((value) => value >= unit.step && value < upper)
    const decimals = decimalsFor(inside, most ?? 1, 1 / unit.step)
    const scaled = `#,##0${places(decimals)}${','.repeat(unit.commas)}`
    return `[>=${unit.step}]${section(`${scaled}${quote(unitWord(unit.step, locale))}`)}`
  })
  const smallest = used.at(-1)?.step ?? Infinity
  const below = figures.filter((value) => value < smallest)
  // The foot of an axis reads plainly: "0", not "Rp0".
  const plain =
    options.plainZero && below.every((value) => value === 0)
      ? '0'
      : section(`#,##0${places(decimalsFor(below, most ?? 0))}`)
  return [...parts, plain].join(';')
}

/** The Excel number format that writes figures as the dashboard does, as far as Excel can. */
export function formatCode(
  format: NumberFormat,
  locale: Locale,
  values: readonly (number | null)[],
): string {
  const style = format.style ?? 'NUMBER'
  if (style === 'COMPACT') return compactCode(format, locale, values, format.decimals)
  if (style === 'PERCENT') {
    const { prefix, suffix } = affixesOf(format, locale)
    const decimals = format.decimals ?? decimalsFor(values, 1, 100)
    return `${quote(prefix)}#,##0${places(decimals)}%${quote(suffix)}`
  }
  if (style === 'CURRENCY') return fullCode(format, locale, format.decimals ?? 0)
  return fullCode(format, locale, format.decimals ?? decimalsFor(values, 2))
}

/** The short spelling, as shortFigure() writes it: whole percents, or "1,2 jt". */
export function shortCode(
  format: NumberFormat,
  locale: Locale,
  values: readonly (number | null)[],
  most?: number,
): string {
  if (format.style === 'PERCENT') return formatCode({ ...format, decimals: 0 }, locale, values)
  return compactCode(format, locale, values, most)
}

interface Scale {
  from: number
  to: number
  step: number
  /** The largest figure, from zero: decides between full and short figures. */
  high: number
}

const ticksOf = (scale: Scale) =>
  Array.from(
    { length: Math.round((scale.to - scale.from) / scale.step) + 1 },
    (_, i) => Math.round((scale.from + i * scale.step) * 1e9) / 1e9,
  )

/** The figures along an axis, as axisFigure() writes them on screen. */
export function axisCode(format: NumberFormat, locale: Locale, scale: Scale): string {
  const percent = format.style === 'PERCENT'
  const step = percent ? scale.step * 100 : scale.step
  const decimals = Math.max(0, Math.min(2, Math.ceil(-Math.log10(step) - 1e-9)))
  if (percent) return `#,##0${places(decimals)}%`
  const ticks = ticksOf(scale)
  if (scale.high < 10_000 && decimals === 0 && ticks.every((tick) => tick >= 0)) {
    // The thousands mark of the dashboard, written out: a number format would take the one of
    // the computer that opens the deck ("2,000" on one set to English).
    const { prefix, suffix } = affixesOf(format, locale)
    const money = format.style === 'CURRENCY' ? quote('Rp') : ''
    const around = (core: string) => `${quote(prefix)}${money}${core}${quote(suffix)}`
    const mark = locale === 'en' ? ',' : '.'
    return `[>=1000]${around(`#"${mark}"##0`)};[>0]${around('0')};0`
  }
  if (scale.high < 10_000 || ticks.some((tick) => tick < 0)) {
    const code = fullCode(format, locale, scale.high < 10_000 ? decimals : 0)
    return `${code};-${code};0`
  }
  return compactCode(format, locale, ticks, undefined, { plainZero: true })
}

/** How the figures of a series are written: the number format and the text itself. */
type Spelling = Pick<SeriesLabels, 'code' | 'spell'>

/** The first spelling in which every figure fits its room; null when none does. */
function fittingSpelling(
  values: readonly (number | null)[],
  format: NumberFormat,
  locale: Locale,
  room: number,
): Spelling | null {
  // A shorter spelling may round, but never turn a figure into zero that was not zero in full.
  const bare = { ...format, prefix: '', suffix: '', prefix_en: '', suffix_en: '' }
  const shown = (text: string) => /[1-9]/.test(text)
  const full = values.map((value) => value !== null && shown(formatNumber(value, bare, locale)))
  const spellings = [
    {
      code: () => formatCode(format, locale, values),
      spell: (value: number, as: NumberFormat) => formatNumber(value, as, locale),
    },
    {
      code: () => shortCode(format, locale, values),
      spell: (value: number, as: NumberFormat) => shortFigure(value, as, locale),
    },
    {
      code: () => shortCode(format, locale, values, 0),
      spell: (value: number, as: NumberFormat) => shortFigure(value, as, locale, 0),
    },
  ]
  for (const { code, spell } of spellings) {
    const keeps = values.every(
      (value, i) => value === null || !full[i] || shown(spell(value, bare)),
    )
    const fits = values.every(
      (value) =>
        value === null || textWidth(spell(value, format), LABEL_SIZE, SLIDE_FONT, 700) <= room,
    )
    if (keeps && fits) return { code: code(), spell: (value: number) => spell(value, format) }
  }
  return null
}

// ---------------------------------------------------------------------------------- colours

type ColorParts = Pick<SlideChartInput, 'theme' | 'style' | 'colors' | 'fieldName' | 'palette'>

/** The colour an editor chose for this member in this chart (charts/option.ts). */
const chosenFor = (input: ColorParts, member: Member | null | undefined): string | null => {
  const chosen = member && !member.other ? input.style.colors?.[member.key ?? ''] : undefined
  return chosen ? themed(chosen, input.theme) : null
}

/** The colours of the marks, as charts/option.ts gives them on screen. */
export function colorsFor(
  input: ColorParts,
  dimId: string | null,
  members: (Member | null)[],
): string[] {
  const { theme, style, colors, fieldName } = input
  const palette = paletteColors(input.palette, theme.dark)
  if (members.every((m) => m === null)) {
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
    if (fixed) return forTheme(fixed, theme.dark)
    return palette[colors.slot(field, member.key ?? '\u0000')] ?? null
  })
  const free = palette.filter((color) => !out.includes(color))
  return out.map((color) => themed(color ?? free.shift() ?? otherColor(theme.dark), theme))
}

/** A single series of bars may give its categories colours of their own. */
function barColorsOf(input: ColorParts & { type: ChartType }, shape: Shape) {
  const bars = input.type === 'BAR' || input.type === 'BAR_HORIZONTAL'
  if (!bars || shape.seriesDim || shape.series.length !== 1) return null
  const colors = shape.members.map((member) => chosenFor(input, member))
  return colors.some((color) => color !== null) ? colors : null
}

// ------------------------------------------------------------------------- bars and lines

const isStacked = (style: ChartStyle) => style.stack === 'STACK' || style.stack === 'PERCENT'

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

/** Ends and step of a value axis, rounded as on screen. */
function scaleOf(extent: { low: number; high: number }, lines: number, fromLowest: boolean): Scale {
  const split = Math.max(2, Math.min(5, Math.round(lines)))
  const low = fromLowest ? extent.low : Math.min(0, extent.low)
  const high = fromLowest ? extent.high : Math.max(0, extent.high)
  const step = axisStep(high - low, split)
  const from = Math.floor(low / step) * step
  const to = Math.ceil(high / step) * step
  return {
    step,
    from,
    to: to > from ? to : from + step,
    high: Math.max(Math.abs(low), Math.abs(high)),
  }
}

/** The figures written above their mark (or past the end of a bar). */
function labelledAbove(labels: SeriesLabels, values: (number | null)[]): number[] {
  const last = values.findLastIndex((value) => value !== null)
  return values.flatMap((value, at) => {
    if (value === null || labels.at === 'NONE' || labels.skip.includes(at)) return []
    if (labels.at === 'LAST' && at !== last) return []
    const place = labels.places?.[at] ?? labels.place
    return place === 't' || place === 'outEnd' ? [value] : []
  })
}

const isLonely = (figures: (number | null)[], at: number) =>
  figures[at] !== null && (figures[at - 1] ?? null) === null && (figures[at + 1] ?? null) === null

/** Above a point, or below it where both neighbours stand higher (charts/option.ts). */
function placeOf(figures: (number | null)[], at: number): 't' | 'b' {
  const value = figures[at] ?? 0
  const around = [figures[at - 1], figures[at + 1]].filter((v): v is number => v != null)
  return around.length > 0 && around.every((v) => v > value) ? 'b' : 't'
}

function cartesianSpec(input: SlideChartInput): CartesianSpec {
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
  const markOf = (i: number): Mark =>
    combo
      ? (marks[i]?.mark ?? (i === 0 ? 'BAR' : 'LINE'))
      : type === 'BAR' || horizontal
        ? 'BAR'
        : type === 'AREA'
          ? 'AREA'
          : 'LINE'
  const isBar = (i: number) => markOf(i) === 'BAR'
  const barCount = series.filter((_, i) => isBar(i)).length

  const withLabels = showsLabels(type, style)
  const perFigure = { measures: result.measures, series: shape.seriesDim }
  const own = (i: number): boolean | null =>
    ownFigureLabels(type, style, perFigure, series[i]?.measure ?? -1)
  const count = Math.max(1, members.length)
  const { width, height } = input

  // A figure on every bar, all spelled alike, or on none of them.
  const barAt = barCount === 1 && !stacked ? series.findIndex((_, i) => isBar(i)) : -1
  const barSeries = barAt >= 0 && own(barAt) !== false ? series[barAt] : undefined
  const barSpelling =
    (withLabels || own(barAt) === true) && barSeries
      ? fittingSpelling(
          barSeries.values,
          barSeries.format,
          locale,
          horizontal ? width * 0.32 - 12 : (width - (series.length === 1 ? 10 : 60)) / count - 4,
        )
      : null
  // Such figures say more than an axis, so the axis then steps aside.
  const axisShown = !(barSpelling && series.length === 1)
  const band = (horizontal ? height - 30 : width - (axisShown ? 60 : 10)) / count
  const beside = stacked ? 1 : Math.max(1, barCount)
  // A slide is seen from further away than a screen: bars may be a little fuller.
  const barSize = Math.min(horizontal ? 34 : 44, (band * 0.7) / beside)
  // PowerPoint sizes bars by the room between groups, as a share of one bar.
  const gap = Math.round(Math.max(30, Math.min(500, ((band - beside * barSize) / barSize) * 100)))

  const shareOf = (s: Series, i: number): number | null => {
    const value = s.values[i] ?? null
    if (!percent || value === null) return value
    const total = series.reduce((sum, other) => sum + (other.values[i] ?? 0), 0)
    return total > 0 ? value / total : null
  }
  const onRight = (i: number) => combo && marks[i]?.axis === 'RIGHT'
  const hasRight = series.some((_, i) => onRight(i)) && series.some((_, i) => !onRight(i))
  const isSecond = (i: number) => hasRight && onRight(i)
  const drawn = series.map((s) => members.map((_, at) => shareOf(s, at)))
  const fromLowest = style.zero === false && barCount === 0
  const lines = horizontal ? width / 110 : height / 70

  // The reference value: a dashed line across columns and lines; in words beside bars and
  // over stacked lines, where PowerPoint cannot draw it.
  const line = style.reference
  const format = input.shape.series[0]?.format ?? {}
  const named = line ? (locale === 'en' && line.label_en) || line.label || '' : ''
  const drawsLine = Boolean(line) && !horizontal && !(stacked && barCount === 0)
  const mainLists = drawn.filter((_, i) => !isSecond(i))
  const main = scaleOf(
    percent
      ? { low: 0, high: 1 }
      : extentOf(
          drawsLine && line && !isSecond(0) ? [...mainLists, [line.value]] : mainLists,
          stacked,
        ),
    lines,
    fromLowest,
  )
  const span = Math.max(1e-9, main.to - main.from)
  const plot = height - 40
  const ink = theme.ink
  const endings = withLabels && !percent && !combo && series.length > 1 && series.length <= 4

  const labelsOf = (s: Series, i: number): SeriesLabels => {
    const none: SeriesLabels = {
      at: 'NONE',
      place: null,
      places: null,
      code: formatCode(s.format, locale, s.values),
      spell: (value) => formatNumber(value, s.format, locale),
      color: ink,
      skip: [],
      named: false,
    }
    if (isBar(i)) {
      if (s === barSeries) {
        return barSpelling ? { ...none, at: 'ALL', place: 'outEnd', ...barSpelling } : none
      }
      if (own(i) !== true) return none
      // Bars whose maker asked for their figures: beside every bar, or inside the parts.
      const room = stacked
        ? horizontal
          ? width
          : barSize - 4
        : horizontal
          ? width * 0.32 - 12
          : band / Math.max(1, barCount) - 4
      const spelling = fittingSpelling(s.values, s.format, locale, room) ?? {
        code: shortCode(s.format, locale, s.values, 0),
        spell: (value: number) => shortFigure(value, s.format, locale, 0),
      }
      if (!stacked) return { ...none, at: 'ALL', place: 'outEnd', ...spelling }
      const { spell } = spelling
      const skip = s.values.flatMap((value, at) => {
        const part = drawn[i]?.[at] ?? null
        if (value === null || part === null) return []
        const wide = textWidth(spell(value), LABEL_SIZE, SLIDE_FONT, 700)
        const length = (Math.abs(part) / span) * (horizontal ? width * 0.55 : plot)
        const fits = horizontal
          ? length >= wide + 8 && barSize >= LABEL_SIZE * 1.2
          : length >= LABEL_SIZE * 1.4 && wide <= barSize - 2
        return fits ? [] : [at]
      })
      return { ...none, at: 'ALL', place: 'ctr', ...spelling, color: inkOn(colors[i] ?? ink), skip }
    }
    if (own(i) === false) return none
    const figures = s.values.filter((value) => value !== null).length
    const asks = own(i) === true
    const alone = (series.length === 1 && withLabels) || asks
    // Few points: a figure on each. Many: only where the line ends.
    const everyPoint = alone && figures <= 14 && band >= 34
    const spelled = (room: number): Spelling =>
      s.values.every(
        (value) =>
          value === null ||
          fittingFigure(value, s.format, locale, room, LABEL_SIZE, SLIDE_FONT) ===
            formatNumber(value, s.format, locale),
      )
        ? { code: none.code, spell: none.spell }
        : {
            code: shortCode(s.format, locale, s.values),
            spell: (value) => shortFigure(value, s.format, locale),
          }
    if (everyPoint) {
      const points = drawn[i] ?? []
      return {
        ...none,
        at: 'ALL',
        places: s.values.map((_, at) => placeOf(points, at)),
        ...spelled(band - 4),
      }
    }
    if (alone) return { ...none, at: 'LAST', place: 't', ...spelled(90) }
    if (endings && own(i) === null) {
      const last = s.values.findLastIndex((value) => value !== null)
      return {
        ...none,
        at: 'LAST',
        place: last === members.length - 1 ? 'r' : 't',
        ...spelled(90),
      }
    }
    return none
  }

  const out: SlideSeries[] = []
  series.forEach((s, i) => {
    const mark = markOf(i)
    const labels = labelsOf(s, i)
    const drawnSeries: SlideSeries = {
      name: s.label,
      values: s.values,
      color: colors[i] ?? ink,
      mark,
      right: isSecond(i),
      points: mark === 'BAR' && barColors ? barColors.map((c) => c ?? colors[i] ?? null) : null,
      labels,
      reference: false,
      twin: false,
      listed: true,
      dots:
        s.values.filter((value) => value !== null).length <= 36 ||
        s.values.some((_, at) => isLonely(s.values, at)),
    }
    if (mark !== 'AREA') {
      out.push(drawnSeries)
      return
    }
    // An area cannot draw only its top edge in PowerPoint, so a line in its colour runs along
    // it, as on screen, and carries its figures and its name in the legend.
    out.push({ ...drawnSeries, labels: { ...labels, at: 'NONE' }, listed: false })
    out.push({ ...drawnSeries, mark: 'LINE', twin: true })
  })
  const valueText = line ? formatNumber(line.value, format, locale) : ''
  if (line && drawsLine) {
    out.push({
      name: named || input.referenceName,
      values: members.map(() => line.value),
      color: theme.muted,
      mark: 'LINE',
      right: isSecond(0),
      points: null,
      labels: {
        at: 'LAST',
        place: 't',
        places: null,
        code: formatCode(format, locale, [line.value]),
        spell: (value) => formatNumber(value, format, locale),
        color: theme.muted,
        skip: [],
        named: Boolean(named),
      },
      reference: true,
      twin: false,
      listed: false,
      dots: false,
    })
  }

  // Figures above the marks need room under the top of the chart, or PowerPoint sets them on
  // the marks: the axis then reaches a step further or, where it is hidden, just far enough.
  const roomAbove = (scale: Scale, right: boolean, shown: boolean): Scale => {
    if (percent) return scale
    const tops: number[] = []
    let widest = 0
    out.forEach((drawnSeries) => {
      if (drawnSeries.right !== right) return
      for (const value of labelledAbove(drawnSeries.labels, drawnSeries.values)) {
        tops.push(value)
        // Beside horizontal bars the figure needs its width, as the label writes it.
        if (horizontal) {
          const text = drawnSeries.labels.spell(value)
          widest = Math.max(widest, textWidth(text, LABEL_SIZE, SLIDE_FONT, 700))
        }
      }
    })
    const top = stacked ? scale.high : Math.max(-Infinity, ...tops)
    if (tops.length === 0 || top <= 0) return scale
    const span = scale.to - scale.from
    // The names beside horizontal bars take their width from the chart, up to two fifths of it.
    const names = Math.min(
      width * 0.4,
      Math.max(0, ...members.map((m) => textWidth(m.label, LABEL_SIZE, SLIDE_FONT))) + 12,
    )
    const need = horizontal
      ? (span * (widest + 12)) / Math.max(60, width - names - 16)
      : (span * LABEL_SIZE * 1.7) / Math.max(60, height - 40)
    if (top + need <= scale.to) return scale
    const to = shown ? Math.ceil((top + need) / scale.step - 1e-9) * scale.step : top + need
    return { ...scale, to }
  }

  const title = axisShown ? (locale === 'en' && style.axis_title_en) || style.axis_title || '' : ''
  const mainFormat = series.find((_, i) => !isSecond(i))?.format ?? {}
  const mainScale = roomAbove(main, false, axisShown)
  const axis: ValueAxis = {
    min: mainScale.from,
    max: mainScale.to,
    step: mainScale.step,
    code: axisCode(percent ? { style: 'PERCENT' } : mainFormat, locale, mainScale),
    shown: axisShown,
    grid: axisShown && style.grid !== false,
    title,
  }
  const secondScale = hasRight
    ? roomAbove(scaleOf(extentOf(drawn.filter((_, i) => isSecond(i))), lines, false), true, true)
    : null
  const second: ValueAxis | null = secondScale
    ? {
        min: secondScale.from,
        max: secondScale.to,
        step: secondScale.step,
        code: axisCode(series.find((_, i) => isSecond(i))?.format ?? {}, locale, secondScale),
        shown: true,
        grid: false,
        title: '',
      }
    : null

  return {
    kind: 'CARTESIAN',
    horizontal,
    categories: members.map((m) => m.label),
    series: out,
    stack: stacked ? (percent ? 'PERCENT' : 'STACK') : 'NONE',
    axis,
    second,
    legend:
      series.length > 1 && style.legend !== 'NONE'
        ? style.legend === 'BOTTOM'
          ? 'BOTTOM'
          : 'TOP'
        : null,
    smooth: Boolean(style.smooth),
    gap,
    timed: isTime(shape.dim),
    left,
    reference: line && !drawsLine ? { name: named || null, value: valueText } : null,
  }
}

/**
 * How many categories one slide holds: horizontal bars need a line for every name, columns
 * a little width each. Periods are never cut, nor lines and combinations.
 */
export function mostCategories(spec: CartesianSpec, plotWidth: number, plotHeight: number) {
  if (spec.timed || spec.series.some((s) => s.mark !== 'BAR' && !s.reference)) return Infinity
  const beside =
    spec.stack === 'NONE' ? Math.max(1, spec.series.filter((s) => s.mark === 'BAR').length) : 1
  if (spec.horizontal) {
    return Math.max(4, Math.floor(plotHeight / Math.max(20, beside * 10 + 8)))
  }
  return Math.max(6, Math.floor(plotWidth / Math.max(36, beside * 14 + 8)))
}

/** A ranking longer than a slide is cut in even parts, all on the same axis. */
export function partsOf(spec: CartesianSpec, most: number): CartesianSpec[] {
  const total = spec.categories.length
  if (total <= most) return [spec]
  const count = Math.ceil(total / most)
  const size = Math.ceil(total / count)
  return Array.from({ length: count }, (_, part) => {
    const from = part * size
    const to = Math.min(total, from + size)
    return {
      ...spec,
      categories: spec.categories.slice(from, to),
      series: spec.series.map((s) => ({
        ...s,
        values: s.values.slice(from, to),
        points: s.points?.slice(from, to) ?? null,
        labels: {
          ...s.labels,
          places: s.labels.places?.slice(from, to) ?? null,
          skip: s.labels.skip.filter((at) => at >= from && at < to).map((at) => at - from),
        },
      })),
    }
  }).filter((part) => part.categories.length > 0)
}

// ---------------------------------------------------------------------------- parts of a whole

function donutSpec(input: SlideChartInput): DonutSpec {
  const { theme, locale, style, result, words } = input
  const measure = result.measures[0]
  const format = measure?.format ?? {}
  const { slices, left } = slicesOf(input.shape, MAX_COLORS, measure?.additive ?? false, words)
  const shown = slices.filter((slice) => (slice.value ?? 0) > 0)
  // Parts left out, for privacy or by a limit, still belong to the whole (charts/option.ts).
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
  const pie = Boolean(style.donut?.pie)
  const withTotal = !pie && style.donut?.center !== 'NONE' && Boolean(measure?.additive)
  return {
    kind: 'DONUT',
    pie,
    name: measure ? dimLabel(measure, locale) || words.rows : words.rows,
    slices: shown.map((slice, i) => ({
      label: slice.member.label,
      value: slice.value ?? 0,
      color: colors[i] ?? theme.muted,
      share: total > 0 ? (slice.value ?? 0) / total : 0,
    })),
    total: withTotal ? formatNumber(total, format, locale) : null,
    list: style.legend !== 'NONE',
    format,
    left,
  }
}
