import type { ChartStyle, NumberFormat, QueryResult } from '@dashboard/shared'
import { contrast, MARK_CONTRAST, mixOklab, strongEnough, themed } from './palette'
import type { Shape } from './shape'
import type { ChartTheme } from './theme'
import { TEXT_CONTRAST } from './tint'

/** Large text in WCAG terms: 18.66 px in bold (the figure is always extra bold). */
const LARGE_TEXT = 18.66

export interface KpiInk {
  value: string
  /** The square behind the icon, and the icon in it. */
  badge: string
  icon: string
}

/**
 * The figure in the chart's own colour ("Warna Utama"), when that stands out on the card: 3:1
 * as large text, 4.5:1 below that. Null keeps the usual ink, as does high contrast.
 */
export function kpiInk(style: ChartStyle, theme: ChartTheme, size: number): KpiInk | null {
  if (!style.color || theme.contrast) return null
  const value = themed(style.color, theme)
  const needed = size >= LARGE_TEXT ? MARK_CONTRAST : TEXT_CONTRAST
  if (contrast(value, theme.surface) < needed) return null
  const badge = mixOklab(value, theme.surface, 0.16)
  return { value, badge, icon: strongEnough(value, badge) }
}

export interface KpiFigure {
  value: number | null
  format: NumberFormat
  /** Change against the period before, as a share (0.12 = +12%). */
  change: number | null
  /** The period compared with. */
  before: string | null
  /** The period the value belongs to, for LAST. */
  period: string | null
  trend: (number | null)[]
}

/** What a key figure shows: the total, or the newest period, and how it moved. */
export function kpiFigure(result: QueryResult, shape: Shape, style: ChartStyle): KpiFigure {
  const settings = style.kpi ?? {}
  const values = shape.series[0]?.values ?? []
  const format = result.measures[0]?.format ?? {}
  const filled = values.flatMap((value, at) => (value === null ? [] : [{ value, at }]))
  const last = filled[filled.length - 1]
  const previous = filled[filled.length - 2]
  const hasTime = Boolean(shape.dim)
  const useLast = settings.value === 'LAST' && hasTime
  const value = useLast ? (last?.value ?? null) : (result.totals[0] ?? values[0] ?? null)
  const change =
    settings.compare && hasTime && last && previous && previous.value !== 0
      ? (last.value - previous.value) / Math.abs(previous.value)
      : null
  return {
    value,
    format,
    change,
    before: change === null || !previous ? null : (shape.members[previous.at]?.label ?? null),
    period: useLast && last ? (shape.members[last.at]?.label ?? null) : null,
    trend: settings.spark && hasTime ? values : [],
  }
}

/** Points of a small line in a box, one list per unbroken stretch. */
export function sparkLines(
  values: (number | null)[],
  width: number,
  height: number,
): { x: number; y: number }[][] {
  const known = values.filter((v): v is number => v !== null)
  if (known.length < 2) return []
  const low = Math.min(...known)
  const span = Math.max(...known) - low || 1
  const step = width / Math.max(1, values.length - 1)
  const lines: { x: number; y: number }[][] = []
  let line: { x: number; y: number }[] = []
  values.forEach((value, at) => {
    if (value === null) {
      if (line.length > 0) lines.push(line)
      line = []
      return
    }
    line.push({ x: at * step, y: height - ((value - low) / span) * height })
  })
  if (line.length > 0) lines.push(line)
  return lines
}
