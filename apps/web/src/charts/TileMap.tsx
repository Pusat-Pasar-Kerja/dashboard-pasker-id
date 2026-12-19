import {
  PROVINCE_COLUMNS,
  PROVINCE_ROWS,
  PROVINCES,
  type ChartStyle,
  type Locale,
  type PaletteName,
  type QueryResult,
  type ResultDim,
} from '@dashboard/shared'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { inkOn, rampAt, rampColors } from './palette'
import { missingFigure } from './remarks'
import { figure, provinceFigures, type ChartWords, type Member, type Shape } from './shape'
import { axisFigure, fittingFigure, provinceNameSize } from './text'
import type { ChartTheme } from './theme'

const GAP = 2

/**
 * One equal square per province, roughly where it lies. DKI Jakarta and Papua are equally
 * easy to read, which a map with real outlines cannot offer. No data is hatched, never zero.
 */
export function TileMap({
  result,
  shape,
  style,
  palette,
  theme,
  locale,
  words,
  width,
  height,
  onPick,
  selected,
}: {
  result: QueryResult
  shape: Shape
  style: ChartStyle
  palette: PaletteName
  theme: ChartTheme
  locale: Locale
  words: ChartWords
  width: number
  height: number
  onPick?: (member: Member, dim: ResultDim) => void
  selected?: ReadonlySet<string | null> | null
}) {
  const { t } = useTranslation()
  const none = missingFigure(result, t)
  const [active, setActive] = useState<string | null>(null)
  const { figures } = useMemo(() => provinceFigures(shape), [shape])
  const format = result.measures[0]?.format ?? {}
  const values = [...figures.values()].flatMap((f) => (f.value === null ? [] : [f.value]))
  const low = values.length > 0 ? Math.min(...values) : 0
  const high = values.length > 0 ? Math.max(...values) : 0
  const ramp = rampColors(palette, theme.dark, theme.surface)
  const shareOf = (value: number) => (high > low ? (value - low) / (high - low) : 0.7)

  const legendHeight = 30
  const tile = Math.max(
    16,
    Math.min(
      76,
      Math.floor((width + GAP) / PROVINCE_COLUMNS) - GAP,
      Math.floor((height - legendHeight + GAP) / PROVINCE_ROWS) - GAP,
    ),
  )
  const step = tile + GAP
  const mapWidth = PROVINCE_COLUMNS * step - GAP
  const mapHeight = PROVINCE_ROWS * step - GAP
  const nameSize = provinceNameSize(tile, theme.font)
  const scale = { step: (high - low) / 10 || 1, high }
  const withNames = nameSize >= 7.5
  const withValues = style.labels !== false && tile >= 44
  const shown = PROVINCES.find((p) => p.code === active)
  const shownFigure = active ? figures.get(active) : undefined

  return (
    <div className="flex h-full flex-col items-center justify-center gap-2">
      <div className="relative" style={{ width: mapWidth, height: mapHeight }}>
        {PROVINCES.map((province) => {
          const found = figures.get(province.code)
          const value = found?.value ?? null
          const color = value === null ? null : rampAt(ramp, shareOf(value))
          const faded = selected && !(found && selected.has(found.key))
          const label = `${province.name}: ${value === null ? none : figure(value, format, locale)}`
          const look = {
            left: province.col * step,
            top: province.row * step,
            width: tile,
            height: tile,
            ...(color && { backgroundColor: color, color: inkOn(color) }),
          }
          const className = `absolute flex flex-col items-center justify-center overflow-hidden rounded-md leading-none font-semibold transition-opacity ${
            color ? '' : 'tile-empty text-ink-muted'
          } ${faded ? 'opacity-35' : ''}`
          const content = (
            <>
              {withNames && (
                <span aria-hidden="true" style={{ fontSize: nameSize }}>
                  {province.short}
                </span>
              )}
              {withValues && value !== null && (
                <span
                  aria-hidden="true"
                  className="mt-1 font-normal tabular-nums"
                  style={{ fontSize: Math.min(12, tile * 0.22) }}
                >
                  {fittingFigure(value, format, locale, tile - 6, tile * 0.22, theme.font)}
                </span>
              )}
            </>
          )
          const point = {
            onMouseEnter: () => setActive(province.code),
            onMouseLeave: () => setActive(null),
            onFocus: () => setActive(province.code),
            onBlur: () => setActive(null),
          }
          return onPick && found && shape.dim ? (
            <button
              key={province.code}
              type="button"
              aria-label={label}
              aria-pressed={selected?.has(found.key) ?? false}
              onClick={() =>
                onPick(
                  { key: found.key, other: false, label: province.name },
                  shape.dim as ResultDim,
                )
              }
              className={`${className} cursor-pointer hover:ring-2 hover:ring-ink`}
              style={look}
              {...point}
            >
              {content}
            </button>
          ) : (
            <div
              key={province.code}
              role="img"
              aria-label={label}
              className={className}
              style={look}
              {...point}
            >
              {content}
            </div>
          )
        })}
        {shown && (
          <div
            aria-hidden="true"
            className="chart-tip pointer-events-none absolute z-20 animate-fade-in rounded-[10px] border border-line-strong bg-surface shadow-lg"
            style={{
              ...(shown.col > PROVINCE_COLUMNS / 2
                ? { right: mapWidth - shown.col * step + 4 }
                : { left: (shown.col + 1) * step + 4 }),
              ...(shown.row > PROVINCE_ROWS / 2
                ? { bottom: mapHeight - (shown.row + 1) * step }
                : { top: shown.row * step }),
            }}
          >
            <p className="chart-tip-title whitespace-nowrap">{shown.name}</p>
            <p className="chart-tip-row whitespace-nowrap">
              <strong>
                {shownFigure && shownFigure.value !== null
                  ? figure(shownFigure.value, format, locale)
                  : none}
              </strong>
              {shownFigure && shownFigure.value !== null && (
                <span>{shape.series[0]?.label ?? words.rows}</span>
              )}
            </p>
          </div>
        )}
      </div>
      <div
        className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-ink-muted"
        style={{ minHeight: legendHeight - 12 }}
      >
        {values.length > 0 && (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            {axisFigure(low, format, locale, scale)}
            <span
              aria-hidden="true"
              className="h-2.5 w-24 rounded-full"
              style={{ backgroundImage: `linear-gradient(90deg, ${ramp.join(', ')})` }}
            />
            {axisFigure(high, format, locale, scale)}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="tile-empty size-3 rounded-sm" />
          {none}
        </span>
      </div>
    </div>
  )
}
