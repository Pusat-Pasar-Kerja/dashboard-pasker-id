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
import { CardMessage } from './CardMessage'
import { DataTable } from './DataTable'
import { describeChart } from './describe'
import { drawsRegions, mapLevelOf } from './geo'
import { KpiView } from './KpiView'
import { MapSkeleton } from './MapSkeleton'
import { besideScrollBar, colorKey, innerSize, scrollBarThickness, type ChartInput } from './option'
import { mainColor, MAX_COLORS, MemberColors, themed } from './palette'
import { noFigures, noRows, withheldNotes } from './remarks'
import { isTime, provinceFigures, regionFigures, shapeOf, type Member } from './shape'
import { useCardTheme } from './theme'
import { TileMap } from './TileMap'
import { useRegencyShapes } from './use-regencies'
import { useChartWords } from './words'

const EChart = lazy(() => import('./EChart'))
const RegionMap = lazy(() => import('./RegionMap'))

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
  /** Key figures tell how much height their texts take; every other chart fits its box. */
  onNeed?: (height: number) => void
  /** What a table needs to show every row (board/place.ts withRows decides). */
  onRows?: (height: number) => void
  /** A key figure as tall as its content, on a phone. */
  natural?: boolean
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
  // A chart in a tinted card is drawn on that tint: rims, slice borders and the 3:1 of marks.
  const theme = useCardTheme()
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
  const main = themed(mainColor(style, palette), theme)
  // A map colours provinces, or regencies and cities: chosen, or told by the names in the data.
  const mapNames = useMemo(
    () => (type === 'MAP' ? shape.members.map((member) => member.key) : null),
    [type, shape],
  )
  const regencyMap = type === 'MAP' && mapLevelOf(style, mapNames) === 'REGENCY'
  const regencies = useRegencyShapes(regencyMap)
  const regencyCode = useMemo(
    () => (regencies ? (text: string) => regencies.find(text)?.code ?? null : null),
    [regencies],
  )

  const plain = asTable || type === 'TABLE'
  const figureColors = result.measures.map((_, i) => {
    const chosen = style.measure_colors?.[i]
    return chosen ? themed(chosen, theme) : main
  })
  // The table of a chart repeats its colours, so each row can be found in the picture.
  const key = useMemo(
    () =>
      asTable && type !== 'TABLE'
        ? colorKey({
            type,
            result,
            shape,
            style,
            palette,
            theme,
            words,
            locale,
            colors: colors as MemberColors,
            fieldName,
            regencyCode,
          })
        : null,
    [
      asTable,
      type,
      result,
      shape,
      style,
      palette,
      theme,
      words,
      locale,
      colors,
      fieldName,
      regencyCode,
    ],
  )
  // A table still has its names, and a key figure writes a dash of its own.
  const hasSomething = type === 'KPI' || (plain && result.rows.length > 0)
  const nothing = noRows(result, t) ?? (hasSomething ? null : noFigures(result, t))
  const drawn = !plain && type !== 'KPI' && type !== 'MAP'

  const input = useMemo((): ChartInput | null => {
    if (!drawn || size.width === 0 || size.height === 0) return null
    const inner = innerSize({ type, shape, style, theme }, size.width, size.height)
    const room = besideScrollBar(inner, size, scrollBarThickness())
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
      width: room.width,
      height: room.height,
      turned: inner.turned,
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

  const notes = withheldNotes(result, t)
  if (result.truncated) notes.push(t('chart.truncated', { count: result.rows.length }))
  if (!plain && type === 'MAP' && !regencyMap) {
    const { unknown } = provinceFigures(shape)
    if (unknown.length > 0) {
      const names = unknown.slice(0, 3).join(', ')
      notes.push(t('chart.unknownProvinces', { count: unknown.length, names }))
    }
  }
  // Known once the list of regencies and cities has come with their borders.
  if (!plain && regencyMap && regencyCode) {
    const { unknown } = regionFigures(shape, regencyCode)
    if (unknown.length > 0) {
      const names = unknown.slice(0, 3).join(', ')
      notes.push(t('chart.unknownRegencies', { count: unknown.length, names }))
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
        {nothing ? (
          <CardMessage
            icon={nothing.withheld ? ShieldCheck : DatabaseZap}
            title={nothing.title}
            body={nothing.body}
            small={type === 'KPI'}
            onNeed={props.onNeed}
          />
        ) : size.width === 0 ? null : plain ? (
          <DataTable
            result={result}
            style={style}
            locale={locale}
            words={words}
            caption={title}
            colors={figureColors}
            colorKey={key}
            onPick={onPick}
            selected={selected}
            onNeed={type === 'TABLE' ? props.onRows : undefined}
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
            onNeed={props.onNeed}
            natural={props.natural}
          />
        ) : type === 'MAP' && drawsRegions(type, style, mapNames) ? (
          <ErrorBoundary
            retryOn={result}
            fallback={
              <CardMessage
                icon={ChartNoAxesColumn}
                title={t('chart.broken')}
                body={t('chart.brokenBody')}
              />
            }
          >
            <Suspense
              fallback={<MapSkeleton width={size.width} height={size.height} theme={theme} />}
            >
              <RegionMap
                result={result}
                shape={shape}
                palette={palette}
                theme={theme}
                locale={locale}
                words={words}
                width={size.width}
                height={size.height}
                label={describeChart({
                  t,
                  title,
                  type,
                  result,
                  shape,
                  locale,
                  kind: regencyMap ? t('chart.map.regencyKind') : undefined,
                })}
                onPick={onPick}
                selected={selected}
                level={regencyMap ? 'REGENCY' : 'PROVINCE'}
              />
            </Suspense>
          </ErrorBoundary>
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
                  <CardMessage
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
