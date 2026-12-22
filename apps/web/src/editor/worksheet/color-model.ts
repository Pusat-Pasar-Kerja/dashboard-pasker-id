import { MOST_MEMBER_COLORS, type ChartStyle } from '@dashboard/shared'
import { chosenFigureColor, contrast, forTheme, MARK_CONTRAST } from '../../charts/palette'
import { chartTheme } from '../../charts/theme'
import type { WorksheetDraft } from './model'

const SURFACE = { light: chartTheme('light').surface, dark: chartTheme('dark').surface }

/** Members listed with a colour of their own at most; the others keep the colour they have. */
export const MOST_LISTED = 30

/** Whose colours a chart lets the editor choose: members of the split, slices, boxes, bars. */
export type MemberList = 'series' | 'slices' | 'boxes' | 'bars'

export interface ColorPlan {
  /** One colour for the whole series ("Warna Utama"). */
  main: boolean
  /** One colour per figure side by side. */
  figures: boolean
  members: MemberList | null
}

/**
 * Which colours this kind of chart can take. Heat maps and maps show size with the shades of
 * one colour, and key figures have colours of their own meaning, so neither offers any.
 */
export function colorPlan({
  chart_type: type,
  query,
  style,
}: Pick<WorksheetDraft, 'chart_type' | 'query' | 'style'>): ColorPlan {
  const none: ColorPlan = { main: false, figures: false, members: null }
  const several = query.measures.length > 1
  switch (type) {
    case 'DONUT':
      return { ...none, members: 'slices' }
    case 'TREEMAP':
      return { ...none, members: 'boxes' }
    case 'SCATTER':
      return query.series ? { ...none, members: 'series' } : { ...none, main: true }
    case 'TABLE':
      if (!style.table?.bars) return none
      return several ? { ...none, figures: true } : { ...none, main: true }
    case 'BAR':
    case 'BAR_HORIZONTAL':
    case 'LINE':
    case 'AREA':
    case 'COMBO':
      if (query.series) return { ...none, members: 'series' }
      if (several) return { ...none, figures: true }
      return {
        ...none,
        main: true,
        members: type === 'BAR' || type === 'BAR_HORIZONTAL' ? 'bars' : null,
      }
    default:
      return none
  }
}

export interface WeakSpot {
  theme: 'light' | 'dark'
  ratio: number
}

/** Where a chosen colour is too faint against the chart, with its contrast there (3:1 needed). */
export function weakSpots(color: string): WeakSpot[] {
  return (['light', 'dark'] as const)
    .map((theme) => ({
      theme,
      ratio: contrast(forTheme(color, theme === 'dark'), SURFACE[theme]),
    }))
    .filter((spot) => spot.ratio < MARK_CONTRAST)
}

/** Leaves out what is not set, so a style without choices stays {}. */
function tidy(style: ChartStyle): ChartStyle {
  const next: ChartStyle = { ...style }
  const list = [...(next.measure_colors ?? [])]
  while (list.length > 0 && list[list.length - 1] === null) list.pop()
  if (list.length > 0) next.measure_colors = list
  else delete next.measure_colors
  const labels = [...(next.measure_labels ?? [])]
  while (labels.length > 0 && labels[labels.length - 1] === null) labels.pop()
  if (labels.length > 0) next.measure_labels = labels
  else delete next.measure_labels
  if (!next.color) delete next.color
  if (next.colors && Object.keys(next.colors).length === 0) delete next.colors
  return next
}

/**
 * The colour of figure `at` of `count` chosen, or taken back with null. A figure alone keeps
 * its colour in "Warna Utama" (color), as charts did before figures had colours of their own.
 */
export function withFigureColor(
  style: ChartStyle,
  at: number,
  count: number,
  color: string | null,
): ChartStyle {
  if (count <= 1) {
    const { measure_colors: _figures, ...rest } = style
    return tidy({ ...rest, color: color ?? undefined })
  }
  const list = Array.from({ length: count }, (_, i) => style.measure_colors?.[i] ?? null)
  list[at] = color
  return tidy({ ...style, measure_colors: list })
}

/**
 * The figures of figure `at` of `count` written on the chart, or not. Kept only where it
 * differs from what the chart does by itself, so charts without a choice stay as they were.
 */
export function withFigureLabels(
  style: ChartStyle,
  at: number,
  count: number,
  on: boolean,
  byDefault: boolean,
): ChartStyle {
  const list = Array.from({ length: count }, (_, i) => style.measure_labels?.[i] ?? null)
  list[at] = on === byDefault ? null : on
  return tidy({ ...style, measure_labels: list })
}

/**
 * Figure colours and the figures' own choice of labels go along when figures move, leave or
 * arrive: `from[i]` is the place figure i had among the `count` before, null for a new one.
 */
export function followFigures(
  style: ChartStyle,
  from: readonly (number | null)[],
  count: number,
): ChartStyle {
  const before = Array.from({ length: count }, (_, i) => chosenFigureColor(style, i, count))
  const after = from.map((at) => (at === null ? null : (before[at] ?? null)))
  // The figures' own choice of labels goes along too; a figure alone has the chart's switch.
  const labels = from.map((at) => (at === null ? null : (style.measure_labels?.[at] ?? null)))
  if (after.length > 1) {
    return tidy({ ...style, measure_colors: after, measure_labels: labels })
  }
  // One figure left: its colour is "Warna Utama" again, unless it brings one of its own.
  const own = after[0] ?? null
  const { measure_colors: _figures, measure_labels: _labels, ...rest } = style
  return tidy(own && own !== style.color ? { ...rest, measure_colors: [own] } : rest)
}

/**
 * A colour for one member chosen, or taken back with null. A style stays small: past the
 * limit, colours of members this chart no longer shows go first.
 */
export function withMemberColor(
  style: ChartStyle,
  key: string,
  color: string | null,
  shown: readonly string[],
): ChartStyle {
  const { [key]: _old, ...rest } = style.colors ?? {}
  const colors: Record<string, string> = color ? { ...rest, [key]: color } : rest
  const keys = Object.keys(colors)
  const visible = new Set(shown)
  for (const old of keys.filter((name) => !visible.has(name) && name !== key)) {
    if (Object.keys(colors).length <= MOST_MEMBER_COLORS) break
    delete colors[old]
  }
  return tidy({ ...style, colors })
}
