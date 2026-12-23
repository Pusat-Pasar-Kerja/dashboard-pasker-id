import type { ChartType, Locale, QueryResult } from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { figure, type Shape } from './shape'

/** One sentence for people who cannot see the drawing: what it is, its highest and lowest. */
export function describeChart({
  t,
  title,
  type,
  result,
  shape,
  locale,
  kind,
}: {
  t: TFunction
  title: string
  type: ChartType
  result: QueryResult
  shape: Shape
  locale: Locale
  /** What the chart is, when its type alone says it wrong: a map of regencies, not provinces. */
  kind?: string
}): string {
  const parts = [`${title}. ${kind ?? t(`chart.types.${type}`)}`]
  const first = shape.series[0]
  if (first && shape.series.length === 1 && shape.members.length > 1) {
    const known = first.values.flatMap((value, at) => (value === null ? [] : [{ value, at }]))
    const top = known.reduce((a, b) => (b.value > a.value ? b : a), known[0] ?? { value: 0, at: 0 })
    const low = known.reduce((a, b) => (b.value < a.value ? b : a), known[0] ?? { value: 0, at: 0 })
    if (known.length > 1) {
      parts.push(
        t('chart.describe', {
          count: shape.members.length,
          top: shape.members[top.at]?.label ?? '',
          topValue: figure(top.value, result.measures[0]?.format ?? {}, locale),
          low: shape.members[low.at]?.label ?? '',
          lowValue: figure(low.value, result.measures[0]?.format ?? {}, locale),
        }),
      )
    }
  } else if (shape.series.length > 1) {
    parts.push(
      t('chart.describeSeries', {
        count: shape.series.length,
        names: shape.series
          .slice(0, 8)
          .map((s) => s.label)
          .join(', '),
      }),
    )
  }
  parts.push(t('chart.describeTable'))
  return parts.join('. ')
}
