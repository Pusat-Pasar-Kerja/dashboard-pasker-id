import { formatNumber, type ChartStyle, type Locale, type QueryResult } from '@dashboard/shared'
import { Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { KPI_ICONS } from './icons'
import { kpiFigure, sparkLines } from './kpi'
import { dimLabel, type ChartWords, type Shape } from './shape'
import { textWidth } from './text'
import type { ChartTheme } from './theme'

/** One figure, large enough to read from the back of a meeting room. */
export function KpiView({
  result,
  shape,
  style,
  locale,
  words,
  theme,
  color,
  width,
  height,
}: {
  result: QueryResult
  shape: Shape
  style: ChartStyle
  locale: Locale
  words: ChartWords
  theme: ChartTheme
  color: string
  width: number
  height: number
}) {
  const { t } = useTranslation()
  const figure = kpiFigure(result, shape, style)
  // In a narrow card the figure itself gets all the room.
  const Icon = style.kpi?.icon && width >= 210 ? KPI_ICONS[style.kpi.icon] : undefined
  const text = formatNumber(figure.value, figure.format, locale)
  const room = width - (Icon ? 60 : 0)
  // As large as the card allows. Small cards stand side by side, so they share a smaller limit.
  const widest = textWidth(text, 40, theme.font, 800)
  const size = Math.max(
    14,
    Math.min(width < 190 ? 28 : 40, (39 * room) / Math.max(1, widest), height * 0.5),
  )
  const good = style.kpi?.good ?? 'NONE'
  const up = (figure.change ?? 0) > 0
  const flat = figure.change === 0
  const tone =
    good === 'NONE' || flat
      ? 'bg-neutral-soft text-ink-muted'
      : up === (good === 'UP')
        ? 'bg-success-soft text-success'
        : 'bg-danger-soft text-danger'
  const Arrow = flat ? Minus : up ? TrendingUp : TrendingDown
  const others = result.measures.slice(1, 4).map((measure, i) => ({
    label: dimLabel(measure, locale) || words.rows,
    value: formatNumber(result.totals[i + 1], measure.format, locale),
  }))
  const sparkHeight = Math.min(44, height - size * 1.3 - 30)
  const lines = sparkHeight >= 16 ? sparkLines(figure.trend, width - 8, sparkHeight - 8) : []

  return (
    <div className="flex h-full flex-col justify-center gap-1.5">
      <div className="flex items-center gap-3">
        {Icon && (
          <span
            aria-hidden="true"
            className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"
          >
            <Icon className="size-6" />
          </span>
        )}
        <p
          className="leading-tight font-extrabold tracking-tight whitespace-nowrap text-brand-800"
          style={{ fontSize: size }}
        >
          {text}
        </p>
      </div>
      {(figure.change !== null || figure.period) && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
          {figure.period && <span className="font-semibold">{figure.period}</span>}
          {figure.change !== null && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${tone}`}
            >
              <Arrow aria-hidden="true" className="size-3.5" />
              {figure.change > 0 ? '+' : ''}
              {formatNumber(figure.change, { style: 'PERCENT', decimals: 1 }, locale)}
            </span>
          )}
          {figure.before && <span>{t('chart.kpi.against', { period: figure.before })}</span>}
        </p>
      )}
      {others.length > 0 && (
        <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
          {others.map((other) => (
            <div key={other.label} className="flex gap-1">
              <dt className="text-ink-muted">{other.label}</dt>
              <dd className="font-semibold tabular-nums">{other.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {lines.length > 0 && (
        <svg
          aria-hidden="true"
          width={width}
          height={sparkHeight}
          className="max-w-full overflow-visible"
        >
          <g transform="translate(4 4)">
            {lines.map((line, i) => (
              <polyline
                key={i}
                points={line.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {(() => {
              const end = lines[lines.length - 1]?.at(-1)
              return end ? (
                <circle
                  cx={end.x}
                  cy={end.y}
                  r={4}
                  fill={color}
                  stroke={theme.surface}
                  strokeWidth={2}
                />
              ) : null
            })()}
          </g>
        </svg>
      )}
    </div>
  )
}
