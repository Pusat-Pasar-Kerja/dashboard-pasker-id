import type { Locale, PaletteName, QueryResult, ResultDim } from '@dashboard/shared'
import { Map as MapIcon, Minus, Plus, RotateCcw, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CardMessage } from './CardMessage'
import { echarts, type EChartsType } from './echarts'
import { loadMapShapes, mapShapesNow, type MapShapes } from './geo'
import { classColors, classLegend, mapLook, mapScale, provinceValues } from './map-colors'
import { registerShapes } from './map-echarts'
import { MapSkeleton } from './MapSkeleton'
import { mapBox, regionMapOption, ZOOM, zoomStep } from './region-map'
import { missingFigure } from './remarks'
import type { ChartWords, Member, Shape } from './shape'
import type { ChartTheme } from './theme'

export interface RegionMapProps {
  result: QueryResult
  shape: Shape
  palette: PaletteName
  theme: ChartTheme
  locale: Locale
  words: ChartWords
  width: number
  height: number
  /** What a screen reader hears for the picture; the table view has every figure. */
  label: string
  onPick?: (member: Member, dim: ResultDim) => void
  selected?: ReadonlySet<string | null> | null
}

/** From this width the buttons stand on the sea south of Sumatra; on a phone above the map. */
const BUTTONS_ON_MAP = 640
/** The licence of the borders asks for a link to its text wherever a link can be given. */
const LICENCE = 'CC BY 4.0'
const LICENCE_URL = 'https://creativecommons.org/licenses/by/4.0/'
const BUTTON_ROW = 44 + 8
const GAP = 8

/** The real map of the provinces; loads the borders first. */
export default function RegionMap(props: RegionMapProps) {
  const { t } = useTranslation()
  const [shapes, setShapes] = useState<MapShapes | null>(mapShapesNow)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (shapes) return
    let live = true
    loadMapShapes().then(
      (loaded) => {
        if (live) setShapes(loaded)
      },
      () => {
        if (live) setFailed(true)
      },
    )
    return () => {
      live = false
    }
  }, [shapes, attempt])

  if (failed) {
    return (
      <CardMessage
        icon={MapIcon}
        body={t('chart.map.failed')}
        alert
        action={
          <button
            type="button"
            onClick={() => {
              setFailed(false)
              setAttempt((count) => count + 1)
            }}
            className="inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold text-brand-700 hover:bg-brand-50 pointer-coarse:min-h-11"
          >
            {t('actions.retry')}
          </button>
        }
      />
    )
  }
  if (!shapes) return <MapSkeleton width={props.width} height={props.height} theme={props.theme} />
  return <MapDrawing {...props} shapes={shapes} />
}

/** The credit of the borders, with the name of the licence as a link to it. */
function SourceLine({ text }: { text: string }) {
  const at = text.indexOf(LICENCE)
  if (at < 0) return text
  return (
    <>
      {text.slice(0, at)}
      <a
        href={LICENCE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2"
      >
        {LICENCE}
      </a>
      {text.slice(at + LICENCE.length)}
    </>
  )
}

function ZoomButton({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
  disabled: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      onClick={onClick}
      disabled={disabled}
      className="header-tip inline-flex size-11 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink shadow-xs hover:bg-neutral-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface"
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  )
}

/** Height of an element that only its width decides, such as wrapping words. */
function useHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => setHeight(box.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return { ref, height }
}

function MapDrawing({
  result,
  shape,
  palette,
  theme,
  locale,
  words,
  width,
  height,
  label,
  onPick,
  selected,
  shapes,
}: RegionMapProps & { shapes: MapShapes }) {
  const { t } = useTranslation()
  const holder = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsType | null>(null)
  const picks = useRef<(Member | null)[]>([])
  /** Where the reader dragged the map to. Kept out of state: a drag must not redraw it. */
  const center = useRef<number[] | undefined>(undefined)
  const [zoom, setZoom] = useState<number>(ZOOM.least)
  const { ref: footer, height: footerHeight } = useHeight<HTMLDivElement>()
  const none = missingFigure(result, t)
  const look = mapLook(theme)

  const room = Math.max(0, height - footerHeight - GAP)
  const wide = mapBox(width, room).width >= BUTTONS_ON_MAP
  const box = wide ? mapBox(width, room) : mapBox(width, room - BUTTON_ROW)

  const legend = useMemo(() => {
    const values = provinceValues(shape)
    const scale = mapScale(values, classColors(palette, theme))
    return classLegend(scale, values, result.measures[0]?.format ?? {}, locale)
  }, [shape, palette, theme, result, locale])

  useEffect(() => {
    if (!holder.current) return
    const instance = echarts.init(holder.current, undefined, { renderer: 'svg' })
    chart.current = instance
    // Remember where a drag left the map, so the next drawing starts there.
    instance.on('georoam', () => {
      const series = (instance.getOption() as { series?: { center?: number[] }[] }).series
      center.current = series?.[0]?.center
    })
    return () => {
      chart.current = null
      instance.dispose()
    }
  }, [])

  useEffect(() => {
    const instance = chart.current
    if (!instance || box.width === 0) return
    const drawing = regionMapOption({
      result,
      shape,
      palette,
      theme,
      locale,
      words,
      none,
      shapes,
      mapName: registerShapes(shapes),
      width: box.width,
      height: box.height,
      selected: selected ?? null,
      view: { zoom, center: center.current },
    })
    picks.current = drawing.picks
    instance.resize({ width: box.width, height: box.height, silent: true })
    // A new drawing each time: what the reader moved is in `view`, not in the old one.
    instance.setOption(drawing.option, { notMerge: true })
  }, [
    result,
    shape,
    palette,
    theme,
    locale,
    words,
    none,
    shapes,
    box.width,
    box.height,
    selected,
    zoom,
  ])

  const dim = shape.dim
  useEffect(() => {
    const instance = chart.current
    if (!instance || !onPick || !dim) return
    // ECharts sends no click when the pointer moved between press and release (a drag).
    const onClick = (params: unknown) => {
      const { dataIndex } = params as { dataIndex?: number }
      const member = dataIndex === undefined ? null : picks.current[dataIndex]
      if (member) onPick(member, dim)
    }
    instance.on('click', onClick)
    return () => {
      if (!instance.isDisposed()) instance.off('click', onClick)
    }
  }, [onPick, dim])

  const zoomTo = (next: number) => {
    if (next === ZOOM.least) center.current = undefined
    setZoom(next)
  }
  const buttons = (
    <div role="group" aria-label={t('chart.map.zoom')} className="flex gap-1">
      <ZoomButton
        icon={Plus}
        label={t('chart.map.zoomIn')}
        onClick={() => zoomTo(zoomStep(zoom, 1))}
        disabled={zoom >= ZOOM.most}
      />
      <ZoomButton
        icon={Minus}
        label={t('chart.map.zoomOut')}
        onClick={() => zoomTo(zoomStep(zoom, -1))}
        disabled={zoom <= ZOOM.least}
      />
      <ZoomButton
        icon={RotateCcw}
        label={t('chart.map.zoomReset')}
        onClick={() => zoomTo(ZOOM.least)}
        disabled={zoom <= ZOOM.least}
      />
    </div>
  )

  return (
    <div className="flex h-full flex-col items-center justify-center-safe" style={{ gap: GAP }}>
      <div className="relative shrink-0" style={{ width: box.width }}>
        {!wide && <div className="pb-2">{buttons}</div>}
        <div
          role="img"
          aria-label={label}
          className="overflow-hidden rounded-xl"
          style={{ width: box.width, height: box.height, backgroundColor: look.sea }}
        >
          <div
            ref={holder}
            aria-hidden="true"
            // Its own layer: the tooltip inside never rises above a dialog or a menu.
            className={zoom > ZOOM.least ? 'isolate cursor-grab active:cursor-grabbing' : 'isolate'}
            style={{ width: box.width, height: box.height }}
          />
        </div>
        {wide && <div className="absolute bottom-2 left-2">{buttons}</div>}
      </div>
      <div ref={footer} className="w-full shrink-0 text-center">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-ink-muted">
          {legend.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5 tabular-nums">
              <span
                aria-hidden="true"
                className="size-3 rounded-sm"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="tile-empty size-3 rounded-sm" />
            {none}
          </span>
        </div>
        <p className="mt-1 text-[0.6875rem] leading-snug text-ink-muted">
          <SourceLine text={t('chart.map.source')} />
          {/* Natural Earth asks for no credit, but every shape on the map says where it is from. */}
          {shapes.neighbours.length > 0 && ` ${t('chart.map.neighbourSource')}`}
        </p>
      </div>
    </div>
  )
}
