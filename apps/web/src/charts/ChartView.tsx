import type {
  ChartQuery,
  ChartStyle,
  ChartType,
  PaletteName,
  QueryResult,
  ResultDim,
} from '@dashboard/shared'
import { ChartNoAxesColumn, DatabaseZap, ShieldCheck } from 'lucide-react'
import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorBoundary } from '../components/ui/ErrorBoundary'
import { useLocale } from '../i18n/use-locale'
import { DataTable } from './DataTable'
import { describeChart } from './describe'
import { KpiView } from './KpiView'
import { innerSize, type ChartInput } from './option'
import { forTheme, MAX_COLORS, MemberColors, paletteColors } from './palette'
import { isTime, provinceFigures, shapeOf, type Member } from './shape'
import { useChartTheme } from './theme'
import { TileMap } from './TileMap'
import { useChartWords } from './words'

const EChart = lazy(() => import('./EChart'))

export interface ChartViewProps {
  type: ChartType
  result: QueryResult
  query: Pick<ChartQuery, 'measures'>
  style: ChartStyle
  palette: PaletteName
  title: string
  /** Shared by the charts of one page, so a member keeps its colour. */
  colors?: MemberColors
  fieldName?: (id: string) => string
  selected?: ReadonlySet<string | null> | null
  onPick?: (member: Member, dim: ResultDim) => void
  /** "Lihat Tabel": the same figures as rows. */
  asTable?: boolean
  /** Newer figures are on their way; the old ones stay visible, a little lighter. */
  busy?: boolean
}

const sameName = (id: string) => id
const ownColors = new WeakMap<QueryResult, MemberColors>()

/** Size of the box the chart may fill; follows the card, not the window. */
function useBoxSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = box
      setSize((now) => (now.width === width && now.height === height ? now : { width, height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return { ref, size }
}

/** Any chart of the site, drawn from a finished answer of the engine. Fills its box. */
export function ChartView(props: ChartViewProps) {
  const { type, result, query, style, palette, title, selected, onPick, asTable, busy } = props
  const { t } = useTranslation()
  const locale = useLocale()
  const words = useChartWords()
  const theme = useChartTheme()
  const { ref, size } = useBoxSize()
  const fieldName = props.fieldName ?? sameName

  let colors = props.colors ?? ownColors.get(result)
  if (!colors) {
    colors = new MemberColors()
    ownColors.set(result, colors)
  }
  const timed = type === 'LINE' || type === 'AREA' || type === 'COMBO' || type === 'BAR'
  const shape = useMemo(
    () => shapeOf(result, locale, words, { fillTime: timed }),
    [result, locale, words, timed],
  )
  const main = style.color
    ? forTheme(style.color, theme.dark)
    : (paletteColors(palette, theme.dark)[0] as string)

  const empty = result.source_rows === 0 || (result.rows.length === 0 && result.masked === 0)
  const hidden =
    !empty && type !== 'KPI' && result.rows.every((row) => row.m.every((value) => value === null))
  const plain = asTable || type === 'TABLE'
  const drawn = !plain && type !== 'KPI' && type !== 'MAP'

  const input = useMemo((): ChartInput | null => {
    if (!drawn || size.width === 0 || size.height === 0) return null
    const inner = innerSize({ type, shape, style, theme }, size.width, size.height)
    return {
      type,
      result,
      shape,
      style,
      marks: query.measures,
      palette,
      theme,
      locale,
      words,
      width: inner.width,
      height: inner.height,
      colors: colors as MemberColors,
      fieldName,
      selected: selected ?? null,
    }
  }, [
    drawn,
    size,
    type,
    shape,
    style,
    theme,
    result,
    query.measures,
    palette,
    locale,
    words,
    colors,
    fieldName,
    selected,
  ])
  const dim = shape.dim
  const pick = useCallback(
    (member: Member) => {
      if (dim) onPick?.(member, dim)
    },
    [dim, onPick],
  )

  const notes: string[] = []
  if (!empty && result.masked > 0) notes.push(t('chart.masked', { count: result.masked }))
  if (result.truncated) notes.push(t('chart.truncated', { count: result.rows.length }))
  if (!plain && type === 'MAP') {
    const { unknown } = provinceFigures(shape)
    if (unknown.length > 0) {
      const names = unknown.slice(0, 3).join(', ')
      notes.push(t('chart.unknownProvinces', { count: unknown.length, names }))
    }
  }
  const additive = result.measures[0]?.additive ?? false
  if (drawn && !additive && shape.seriesDim && shape.series.length > MAX_COLORS) {
    notes.push(t('chart.seriesLeft', { count: shape.series.length - MAX_COLORS }))
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        ref={ref}
        className={`relative min-h-0 flex-1 transition-opacity duration-200 ${busy ? 'opacity-55' : ''}`}
      >
        {empty ? (
          <Nothing icon={DatabaseZap} title={t('chart.empty')} body={t('chart.emptyBody')} />
        ) : hidden && !plain ? (
          <Nothing
            icon={ShieldCheck}
            title={t('chart.allMasked')}
            body={t('chart.allMaskedBody')}
          />
        ) : size.width === 0 ? null : plain ? (
          <DataTable
            result={result}
            style={style}
            locale={locale}
            words={words}
            caption={title}
            color={main}
            onPick={onPick}
            selected={selected}
          />
        ) : type === 'KPI' ? (
          <KpiView
            result={result}
            shape={shape}
            style={style}
            locale={locale}
            words={words}
            theme={theme}
            color={main}
            width={size.width}
            height={size.height}
          />
        ) : type === 'MAP' ? (
          <TileMap
            result={result}
            shape={shape}
            style={style}
            palette={palette}
            theme={theme}
            locale={locale}
            words={words}
            width={size.width}
            height={size.height}
            onPick={onPick}
            selected={selected}
          />
        ) : (
          input && (
            <div
              role="img"
              aria-label={describeChart({ t, title, type, result, shape, locale })}
              className="size-full"
              style={{
                overflowX: input.width > size.width ? 'auto' : 'hidden',
                overflowY: input.height > size.height ? 'auto' : 'hidden',
              }}
            >
              <ErrorBoundary
                retryOn={input}
                fallback={
                  <Nothing
                    icon={ChartNoAxesColumn}
                    title={t('chart.broken')}
                    body={t('chart.brokenBody')}
                  />
                }
              >
                <Suspense fallback={<ChartSkeleton />}>
                  <EChart input={input} onPick={onPick && dim ? pick : undefined} />
                </Suspense>
              </ErrorBoundary>
            </div>
          )
        )}
      </div>
      {notes.length > 0 && (
        <p className="shrink-0 pt-1.5 text-xs leading-snug text-ink-muted">{notes.join(' ')}</p>
      )}
      {isTime(dim) && busy ? <span className="sr-only">{t('states.loading')}</span> : null}
    </div>
  )
}

export function ChartSkeleton() {
  return (
    <div aria-hidden="true" className="flex h-full items-end gap-2 p-1">
      {[45, 70, 35, 85, 60, 50, 75].map((height, i) => (
        <span
          key={i}
          className="flex-1 animate-soft-pulse rounded-t bg-line"
          style={{ height: `${height}%` }}
        />
      ))}
    </div>
  )
}

function Nothing({
  icon: Icon,
  title,
  body,
}: {
  icon: typeof DatabaseZap
  title: string
  body: string
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 px-3 text-center">
      <span
        aria-hidden="true"
        className="inline-flex size-9 items-center justify-center rounded-full bg-neutral-soft text-ink-muted"
      >
        <Icon className="size-5" />
      </span>
      <p className="text-sm font-bold text-brand-800">{title}</p>
      <p className="max-w-xs text-xs text-ink-muted">{body}</p>
    </div>
  )
}
