import type { Locale, MapLevel, PaletteName, QueryResult, ResultDim } from '@dashboard/shared'
import { Map as MapIcon, Minus, Plus, RotateCcw, type LucideIcon } from 'lucide-react'
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CardMessage } from './CardMessage'
import { echarts, type EChartsType } from './echarts'
import {
  loadMapShapes,
  loadRegencyShapes,
  mapShapesNow,
  regencyShapesNow,
  type MapShapes,
  type RegencyShapes,
} from './geo'
import { classColors, classLegend, figureValues, mapLook, mapScale } from './map-colors'
import { registerRegencies, registerShapes } from './map-echarts'
import { dragToMove, drawnCenter, settle, shareStripes, zoomDrawn } from './map-roam'
import { MapSkeleton } from './MapSkeleton'
import {
  isRegencyLayer,
  mapBox,
  mapFrame,
  regionMapOption,
  regionsOf,
  zoomStep,
} from './region-map'
import { missingFigure } from './remarks'
import { regionFigures, type ChartWords, type Member, type Shape } from './shape'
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
  /** Provinces, or regencies and cities; left out = provinces. */
  level?: MapLevel
}

/** From this width the buttons stand on the sea south of Sumatra; on a phone above the map. */
const BUTTONS_ON_MAP = 640
/** The licence of the province borders asks for a link to its text wherever one can be given. */
const LICENCE = 'CC BY 4.0'
const LICENCE_URL = 'https://creativecommons.org/licenses/by/4.0/'
/** The regency borders have no such licence; their maker is named, with a link to its portal. */
const BIG = 'Badan Informasi Geospasial'
const BIG_URL = 'https://tanahair.indonesia.go.id/'
const BUTTON_ROW = 44 + 8
const GAP = 8

type Shapes = MapShapes | RegencyShapes

/** The borders of the level, loaded when they are not yet. */
function useShapes(level: MapLevel, attempt: number) {
  const regencies = level === 'REGENCY'
  const now = regencies ? regencyShapesNow : mapShapesNow
  const [loaded, setLoaded] = useState<{ level: MapLevel; shapes: Shapes } | null>(null)
  const [failed, setFailed] = useState<{ level: MapLevel; attempt: number } | null>(null)
  const ready = now() ?? (loaded?.level === level ? loaded.shapes : null)

  useEffect(() => {
    if (ready) return
    let live = true
    const load: () => Promise<Shapes> = regencies ? loadRegencyShapes : loadMapShapes
    load().then(
      (shapes) => {
        if (live) setLoaded({ level, shapes })
      },
      () => {
        if (live) setFailed({ level, attempt })
      },
    )
    return () => {
      live = false
    }
  }, [ready, regencies, level, attempt])

  return {
    shapes: ready,
    failed: !ready && failed?.level === level && failed.attempt === attempt,
  }
}

/** The real map of the provinces, or of the regencies and cities; loads the borders first. */
export default function RegionMap(props: RegionMapProps) {
  const { t } = useTranslation()
  const [attempt, setAttempt] = useState(0)
  const { shapes, failed } = useShapes(props.level ?? 'PROVINCE', attempt)

  if (failed) {
    return (
      <CardMessage
        icon={MapIcon}
        body={t('chart.map.failed')}
        alert
        action={
          <button
            type="button"
            onClick={() => setAttempt((count) => count + 1)}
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

/** The credit of the borders, with the name of the licence, or of the maker, as a link. */
function SourceLine({ text, link, url }: { text: string; link: string; url: string }) {
  const at = text.indexOf(link)
  if (at < 0) return text
  return (
    <>
      {text.slice(0, at)}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2"
      >
        {link}
      </a>
      {text.slice(at + link.length)}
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
}: RegionMapProps & { shapes: Shapes }) {
  const { t } = useTranslation()
  const holder = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsType | null>(null)
  const picks = useRef<(Member | null)[]>([])
  /** The zoom of the drawing on screen: a press of + or − moves that drawing there. */
  const shown = useRef<number | null>(null)
  const { ref: footer, height: footerHeight } = useHeight<HTMLDivElement>()
  const none = missingFigure(result, t)
  const look = mapLook(theme)
  const regencies = isRegencyLayer(shapes)

  const room = Math.max(0, height - footerHeight - GAP)
  const wide = mapBox(width, room).width >= BUTTONS_ON_MAP
  const box = wide ? mapBox(width, room) : mapBox(width, room - BUTTON_ROW)

  const frame = useMemo(
    () => mapFrame(shapes, shape, box.width, box.height),
    [shapes, shape, box.width, box.height],
  )
  const { limits } = frame
  // A map that opens somewhere else (other figures, another filter) starts there again.
  const home = `${frame.home.west},${frame.home.south},${frame.home.east},${frame.home.north}`
  const [view, setView] = useState({ home, zoom: limits.least })
  const zoom = view.home === home ? Math.min(view.zoom, limits.most) : limits.least

  const legend = useMemo(() => {
    const values = figureValues(regionFigures(shape, regionsOf(shapes).codeOf).figures)
    const scale = mapScale(values, classColors(palette, theme))
    return classLegend(scale, values, result.measures[0]?.format ?? {}, locale)
  }, [shape, shapes, palette, theme, result, locale])

  // Read when they are needed, so a press of + or − never starts a new drawing.
  const zoomedIn = useEffectEvent(() => zoom > limits.least)
  const viewNow = useEffectEvent((instance: EChartsType) => ({
    zoom,
    // Not zoomed in, a drawing opens on its home, wherever the map was dragged before.
    center: zoom > limits.least ? drawnCenter(instance) : undefined,
  }))
  const zoomShown = useEffectEvent((next: number) => {
    const instance = chart.current
    const from = shown.current
    if (!instance || from === null || from === next || box.width === 0) return
    shown.current = next
    const { west, south, east, north } = frame.home
    zoomDrawn(
      instance,
      {
        from,
        to: next,
        middle: [box.width / 2, box.height / 2],
        home: next <= limits.least ? [(west + east) / 2, (south + north) / 2] : null,
      },
      // With "Kurangi Gerakan" on, the map stands at once where the press takes it.
      theme.motion,
    )
  })

  useEffect(() => {
    if (!holder.current) return
    const instance = echarts.init(holder.current, undefined, { renderer: 'svg' })
    chart.current = instance
    dragToMove(instance, () => zoomedIn())
    return () => {
      chart.current = null
      settle(instance)
      instance.dispose()
    }
  }, [])

  useEffect(() => {
    const instance = chart.current
    if (!instance || box.width === 0) return
    const view = viewNow(instance)
    const drawing = regionMapOption({
      result,
      shape,
      palette,
      theme,
      locale,
      words,
      none,
      shapes,
      mapName: isRegencyLayer(shapes) ? registerRegencies(shapes) : registerShapes(shapes),
      width: box.width,
      height: box.height,
      selected: selected ?? null,
      view,
    })
    picks.current = drawing.picks
    shareStripes(drawing.stripes)
    // A glide eases toward the middle of the box it began in.
    settle(instance)
    instance.resize({ width: box.width, height: box.height, silent: true })
    // A new drawing each time: where the reader zoomed and moved to is in `view`.
    instance.setOption(drawing.option, { notMerge: true })
    shown.current = view.zoom
  }, [result, shape, palette, theme, locale, words, none, shapes, box.width, box.height, selected])

  useEffect(() => zoomShown(zoom), [zoom])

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

  const zoomTo = (next: number) => setView({ home, zoom: next })
  const buttons = (
    <div role="group" aria-label={t('chart.map.zoom')} className="flex gap-1">
      <ZoomButton
        icon={Plus}
        label={t('chart.map.zoomIn')}
        onClick={() => zoomTo(zoomStep(zoom, 1, limits))}
        disabled={zoom >= limits.most}
      />
      <ZoomButton
        icon={Minus}
        label={t('chart.map.zoomOut')}
        onClick={() => zoomTo(zoomStep(zoom, -1, limits))}
        disabled={zoom <= limits.least}
      />
      <ZoomButton
        icon={RotateCcw}
        // Opened around a few provinces, the map goes back there, not to all of Indonesia.
        label={frame.fitted ? t('chart.map.zoomHome') : t('chart.map.zoomReset')}
        onClick={() => zoomTo(limits.least)}
        disabled={zoom <= limits.least}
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
            className={
              zoom > limits.least ? 'isolate cursor-grab active:cursor-grabbing' : 'isolate'
            }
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
          {regencies ? (
            <SourceLine text={t('chart.map.regencySource')} link={BIG} url={BIG_URL} />
          ) : (
            <SourceLine text={t('chart.map.source')} link={LICENCE} url={LICENCE_URL} />
          )}
          {/* Natural Earth asks for no credit, but every shape on the map says where it is from. */}
          {shapes.neighbours.length > 0 && ` ${t('chart.map.neighbourSource')}`}
        </p>
      </div>
    </div>
  )
}
