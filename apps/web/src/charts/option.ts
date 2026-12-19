import type {
  ChartStyle,
  ChartType,
  Locale,
  NumberFormat,
  PaletteName,
  QueryResult,
} from '@dashboard/shared'
import type { EChartsCoreOption } from './echarts'
import {
  forTheme,
  inkOn,
  MAX_COLORS,
  otherColor,
  paletteColors,
  rampAt,
  rampColors,
  type MemberColors,
} from './palette'
import {
  dimLabel,
  figure,
  foldSeries,
  isTime,
  memberText,
  slicesOf,
  type ChartWords,
  type Member,
  type Series,
  type Shape,
} from './shape'
import { axisFigure, clip, fittingFigure, textWidth, wrap } from './text'
import type { ChartTheme } from './theme'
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

/** A chart with more marks than its card can hold grows, and scrolls inside the card. */
export function innerSize(
  input: Pick<ChartInput, 'type' | 'shape' | 'style' | 'theme'>,
  width: number,
  height: number,
): { width: number; height: number } {
  const { shape, type, theme, style } = input
  const n = shape.members.length
  const beside =
    type === 'COMBO' || isStacked(style) ? 1 : Math.min(MAX_COLORS, shape.series.length)
  if (type === 'BAR_HORIZONTAL') {
    const row = Math.max(22, theme.size * 1.9, beside > 1 ? beside * 12 + 10 : 0)
    return { width, height: Math.max(height, Math.round(n * row + 44)) }
  }
  if (type === 'BAR' || type === 'COMBO') {
    const least = isTime(shape.dim) ? 12 : 46
    const column = Math.max(least, beside * 10 + 8)
    return { width: Math.max(width, Math.round(n * column) + 48), height }
  }
  if (type === 'HEATMAP') {
    return {
      width: Math.max(width, n * 30 + 140),
      height: Math.max(height, shape.series.length * 22 + 44),
    }
  }
  return { width, height }
}

// ---------------------------------------------------------------------------- shared parts

function colorsFor(input: ChartInput, dimId: string | null, members: (Member | null)[]): string[] {
  const { theme, style, colors, fieldName } = input
  const palette = paletteColors(input.palette, theme.dark)
  if (members.every((m) => m === null)) {
    return members.map((_, i) =>
      members.length === 1 && style.color
        ? forTheme(style.color, theme.dark)
        : (palette[i % palette.length] as string),
    )
  }
  const field = dimId ? fieldName(dimId) : ''
  const out = members.map((member): string | null => {
    if (!member || member.other) return otherColor(theme.dark)
    const fixed = style.colors?.[member.key ?? '']
    if (fixed) return forTheme(fixed, theme.dark)
    return palette[colors.slot(field, member.key ?? '\u0000')] ?? null
  })
  // A late arrival takes a colour nobody in this chart is using.
  const free = palette.filter((color) => !out.includes(color))
  return out.map((color) => color ?? free.shift() ?? otherColor(theme.dark))
}

const base = (input: ChartInput): EChartsCoreOption => ({
  animation: !input.still && input.theme.motion,
  animationDuration: 420,
  animationDurationUpdate: 320,
  animationEasing: 'cubicOut',
  backgroundColor: 'transparent',
  textStyle: { fontFamily: input.theme.font, fontSize: input.theme.size, color: input.theme.ink },
})

const tooltip = (input: ChartInput, extra: Record<string, unknown>) =>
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

const grid = (left: number, right: number, top: number, bottom: number) => ({
  left,
  right,
  top,
  bottom,
  outerBoundsMode: 'same',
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

function valueAxis(
  input: ChartInput,
  format: NumberFormat,
  options: { shown: boolean; title?: string },
) {
  const { theme, locale, style } = input
  const isBar = ['BAR', 'BAR_HORIZONTAL', 'COMBO'].includes(input.type)
  return {
    type: 'value',
    scale: style.zero === false && !isBar,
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
      formatter: (value: number) => axisFigure(value, format, locale),
    },
    splitNumber: Math.max(2, Math.min(5, Math.round(input.height / 70))),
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
    ...(leaning && { rotate: 38 }),
    formatter: (_: string, at: number) => names[at] ?? '',
  }
}

/** All series at the place of the pointer. */
function axisTip(
  input: ChartInput,
  members: Member[],
  series: Series[],
  colors: string[],
  percent: boolean,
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
          color: series.length > 1 ? colors[i] : undefined,
          value: figure(value, s.format, input.locale) + share,
          label: s.label,
        }
      }),
    )
  }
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
  const stacked = !combo && series.length > 1 && isStacked(style)
  const percent = stacked && style.stack === 'PERCENT'
  const isBar = (i: number) =>
    combo ? (marks[i]?.mark ?? (i === 0 ? 'BAR' : 'LINE')) === 'BAR' : type === 'BAR' || horizontal
  const isArea = (i: number) => (combo ? marks[i]?.mark === 'AREA' : type === 'AREA')
  const barCount = series.filter((_, i) => isBar(i)).length

  // Room for one category, to decide which figures fit.
  const band = (horizontal ? input.height - 30 : input.width - 60) / Math.max(1, members.length)
  const thickest = horizontal ? 24 : 30
  const barSize = Math.min(thickest, (band * 0.7) / (stacked ? 1 : Math.max(1, barCount)))
  const withLabels = style.labels !== false
  const barLabels = withLabels && barCount === 1 && !stacked && (horizontal || band >= 26)
  const size = theme.size
  const labelOf = (value: number, format: NumberFormat) =>
    horizontal
      ? figure(value, format, locale)
      : fittingFigure(value, format, locale, band - 6, size, theme.font)

  const shareOf = (s: Series, i: number): number | null => {
    const value = s.values[i] ?? null
    if (!percent || value === null) return value
    const total = series.reduce((sum, other) => sum + (other.values[i] ?? 0), 0)
    return total > 0 ? value / total : null
  }
  const onRight = (i: number) => combo && marks[i]?.axis === 'RIGHT'
  const hasRight = series.some((_, i) => onRight(i)) && series.some((_, i) => !onRight(i))

  const drawn = series.map((s, i) => {
    const figures = members.map((_, at) => shareOf(s, at))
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
          show: barLabels,
          color: theme.ink,
          fontSize: size,
          fontWeight: 600,
          distance: 5,
          position: horizontal ? 'right' : 'top',
        },
        data: figures.map((value, at) => ({
          value,
          itemStyle: {
            opacity: dimmed(input, members[at]) ? 0.3 : 1,
            ...(!stacked &&
              (value ?? 0) < 0 && { borderRadius: radius(horizontal, true, barSize) }),
          },
          ...(barLabels &&
            value !== null && {
              label: {
                formatter: labelOf(value, s.format),
                ...(value < 0 && { position: horizontal ? 'left' : 'bottom' }),
              },
            }),
        })),
      }
    }
    const known = figures.filter((value) => value !== null).length
    const last = figures.reduce<number>((found, value, at) => (value === null ? found : at), -1)
    // Few points: a figure on each. Many: only where the line ends.
    const everyPoint = series.length === 1 && known <= 14 && band >= 34
    const atEnd = series.length <= 4 && !combo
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
      },
      labelLayout: { hideOverlap: true },
      data: figures.map((value, at) => ({
        value,
        itemStyle: { opacity: dimmed(input, members[at]) ? 0.35 : 1 },
        ...(value !== null &&
          withLabels &&
          !percent &&
          (everyPoint || (atEnd && at === last)) && {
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

  const first = series[0]
  const longest =
    horizontal && barLabels && first
      ? Math.max(
          0,
          ...first.values.map((v) =>
            v === null ? 0 : textWidth(labelOf(v, first.format), size, theme.font, 600),
          ),
        )
      : 0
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
        ? { hideOverlap: true }
        : axisNames(input, members, band, horizontal)),
    },
  }

  // A figure on every bar says more than an axis, so the axis then steps aside.
  const axisShown = !(barLabels && series.length === 1)
  const title = axisShown ? (locale === 'en' && style.axis_title_en) || style.axis_title : ''
  const whole = percent ? { max: 1 } : {}
  const leftFormat = series.find((_, i) => !onRight(i))?.format ?? first?.format ?? {}
  const main = {
    ...valueAxis(input, percent ? { style: 'PERCENT' } : leftFormat, {
      shown: axisShown,
      title: title || undefined,
    }),
    ...whole,
  }
  const second = {
    ...valueAxis(input, series.find((_, i) => onRight(i))?.format ?? {}, { shown: true }),
    splitLine: { show: false },
    position: 'right',
  }
  const legendSpace = series.length > 1 && style.legend !== 'NONE' ? 30 : 0
  const onTop = style.legend !== 'BOTTOM'
  const right =
    horizontal && barLabels ? Math.min(input.width * 0.32, longest + 10) : hasRight ? 0 : 10
  const top =
    6 + (onTop ? legendSpace : 0) + (title && !horizontal ? 22 : 0) + (horizontal ? 0 : 14)

  return {
    option: {
      ...base(input),
      grid: grid(0, right, top, onTop ? 2 : legendSpace),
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
        formatter: axisTip(input, members, series, colors, percent),
      }),
      xAxis: horizontal ? main : categories,
      yAxis: horizontal ? categories : hasRight ? [main, second] : main,
      series: drawn,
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
  const colors = colorsFor(
    input,
    input.shape.dim?.field ?? null,
    shown.map((s) => s.member),
  )
  const total = shown.reduce((sum, slice) => sum + (slice.value ?? 0), 0)
  const percentOf = (value: number | null) =>
    figure(total > 0 ? (value ?? 0) / total : 0, { style: 'PERCENT' }, locale)

  // Ring and list side by side where the card is wide, below each other where it is tall.
  const size = theme.size
  const withList = style.legend !== 'NONE'
  const beside = withList && width >= height * 1.2 && width >= 250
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

function treemap(input: ChartInput): Drawing {
  const { theme, locale, result, shape, words } = input
  const measure = result.measures[0]
  const format = measure?.format ?? {}
  const nested = Boolean(shape.seriesDim)
  const order = shape.members
    .map((member, index) => ({
      member,
      index,
      value: shape.series.reduce((sum, s) => sum + (s.values[index] ?? 0), 0),
    }))
    .filter((entry) => entry.value > 0)
    .sort((a, b) => b.value - a.value)
  const colors = colorsFor(
    input,
    shape.dim?.field ?? null,
    order.slice(0, MAX_COLORS).map((entry) => entry.member),
  )
  const labelled = (color: string, label: string, value: number | null) => ({
    color: inkOn(color),
    fontSize: theme.size,
    fontWeight: 600,
    formatter: `${label.replace(/[{}|]/g, ' ')}\n${figure(value, format, locale)}`,
  })
  return {
    option: {
      ...base(input),
      tooltip: tooltip(input, {
        formatter: (point: { name: string; value: number; treePathInfo?: { name: string }[] }) => {
          const path = (point.treePathInfo ?? []).map((p) => p.name).filter(Boolean)
          return tipElement(path.join(' · ') || point.name, [
            {
              value: figure(point.value, format, locale),
              label: (measure && dimLabel(measure, locale)) || words.rows,
            },
          ])
        },
      }),
      series: [
        {
          id: 'tree',
          type: 'treemap',
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          itemStyle: { borderColor: theme.surface, borderWidth: 0, gapWidth: 2, borderRadius: 4 },
          levels: [{ itemStyle: { gapWidth: 2, borderWidth: 0 } }, { itemStyle: { gapWidth: 1 } }],
          label: { show: true, overflow: 'break', padding: [4, 6], position: 'insideTopLeft' },
          data: order.map((entry, i) => {
            const color = colors[i] ?? otherColor(theme.dark)
            const itemStyle = { color, opacity: dimmed(input, entry.member) ? 0.3 : 1 }
            const tile = {
              name: entry.member.label,
              value: entry.value,
              itemStyle,
              label: labelled(color, entry.member.label, entry.value),
            }
            if (!nested) return tile
            return {
              ...tile,
              children: shape.series
                .map((s) => ({ name: s.label, value: s.values[entry.index] ?? 0 }))
                .filter((child) => child.value > 0)
                .map((child) => ({
                  ...child,
                  itemStyle,
                  label: labelled(color, child.name, child.value),
                })),
            }
          }),
        },
      ],
    },
    pick: nested ? null : 'item',
    members: order.map((entry) => entry.member),
    left: 0,
  }
}

// ---------------------------------------------------------------------------- two directions

function heatmap(input: ChartInput): Drawing {
  const { theme, locale, shape, result, width, height } = input
  const format = result.measures[0]?.format ?? {}
  const ramp = rampColors(input.palette, theme.dark, theme.surface)
  const cells = shape.series.flatMap((s, y) =>
    s.values.flatMap((value, x) => (value === null ? [] : [{ x, y, value }])),
  )
  const low = cells.reduce((min, cell) => Math.min(min, cell.value), 0)
  const high = cells.reduce((max, cell) => Math.max(max, cell.value), low + 1e-9)
  const { size, font } = theme
  const names = shape.series.map((s) => clip(s.label, Math.min(190, width * 0.36), size, font))
  const beside = Math.max(0, ...names.map((name) => textWidth(name, size, font))) + 14
  const cellWidth = (width - beside) / Math.max(1, shape.members.length)
  const cellHeight = (height - 30) / Math.max(1, shape.series.length)
  const labels = input.style.labels !== false && cellWidth >= 34 && cellHeight >= 16
  const bare = { axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false } }
  return {
    option: {
      ...base(input),
      grid: grid(0, 4, 4, 2),
      tooltip: tooltip(input, {
        formatter: ({ data }: { data: { value: [number, number, number] } }) => {
          const [x, y, value] = data.value
          return tipElement(shape.members[x]?.label ?? '', [
            { value: figure(value, format, locale), label: shape.series[y]?.label ?? '' },
          ])
        },
      }),
      xAxis: {
        type: 'category',
        data: shape.members.map((m) => m.label),
        ...bare,
        axisLabel: { color: theme.ink, fontSize: theme.size, hideOverlap: true },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: shape.series.map((s) => s.label),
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
          data: cells.map(({ x, y, value }) => {
            const color = rampAt(ramp, (value - low) / (high - low))
            return {
              value: [x, y, value],
              itemStyle: { color, opacity: dimmed(input, shape.members[x]) ? 0.3 : 1 },
              label: {
                show: labels,
                color: inkOn(color),
                fontSize: theme.size,
                formatter: fittingFigure(
                  value,
                  format,
                  locale,
                  cellWidth - 6,
                  theme.size,
                  theme.font,
                ),
              },
            }
          }),
        },
      ],
    },
    pick: 'x',
    members: shape.members,
    left: 0,
  }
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
  const list = [...groups.values()].slice(0, MAX_COLORS)
  const colors = colorsFor(
    input,
    seriesDim?.field ?? null,
    list.map((g) => g.member),
  )
  const points = list.reduce((sum, g) => sum + g.rows.length, 0)
  const nameOf = (m: typeof across) => (m && dimLabel(m, locale)) || words.rows
  const axis = (m: typeof across) => ({
    ...valueAxis(input, m?.format ?? {}, { shown: true, title: nameOf(m) }),
    scale: style.zero !== true,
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
        formatter: ({ data }: { data: { row: number } }) => {
          const row = result.rows[data.row]
          return row
            ? tipElement(
                members[data.row]?.label ?? '',
                [across, up, sized].flatMap((m, i) =>
                  m ? [{ value: figure(row.m[i], m.format, locale), label: nameOf(m) }] : [],
                ),
              )
            : ''
        },
      }),
      xAxis: {
        ...axis(across),
        nameLocation: 'middle',
        nameGap: 26,
        nameTextStyle: { color: theme.muted, fontSize: theme.size },
      },
      yAxis: axis(up),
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
    left: groups.size - list.length,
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
