import { canvasRows, GAP, moveBox, type Box, type CanvasItem } from '@dashboard/shared'
import { Copy, Grip, Scaling, Trash2 } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { NeedsContext, useNeeds, useWidth } from '../../board/measure'
import { boxStyle, canvasHeight, growToFit, rowHeightFor } from '../../board/place'
import { useChartTheme } from '../../charts/theme'
import { COLUMNS, nudge, sameBox, shifted, type Boxes, type Mode } from './moves'

interface Drag {
  key: string
  mode: Mode
  pointer: number
  /** Where it began, in px of the page, so scrolling while dragging counts too. */
  x: number
  y: number
  from: Box
  base: Boxes
  to: Box
}

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

const HANDLE =
  'inline-flex size-8 items-center justify-center rounded-lg text-ink-muted hover:bg-brand-50 hover:text-brand-700 pointer-coarse:size-11'

/** The page being put together: things are dragged, stretched, or moved with the arrow keys. */
export function EditCanvas({
  items,
  selected,
  nameOf,
  onSelect,
  onPlace,
  onCopy,
  onRemove,
  empty,
  children,
}: {
  items: CanvasItem[]
  selected: string | null
  /** "Grafik: Lowongan per Provinsi". */
  nameOf: (item: CanvasItem) => string
  onSelect: (key: string | null) => void
  onPlace: (boxes: Boxes) => void
  onCopy: (key: string) => void
  onRemove: (key: string) => void
  /** Shown while there is nothing on the page. */
  empty: ReactNode
  children: (item: CanvasItem) => ReactNode
}) {
  const { t } = useTranslation()
  const helpId = useId()
  const { ref, width } = useWidth()
  const row = rowHeightFor(useChartTheme().size)
  const columnWidth = (width - GAP * (COLUMNS - 1)) / COLUMNS
  const { needs, report } = useNeeds()
  const [drag, setDrag] = useState<Drag | null>(null)
  const [said, setSaid] = useState('')

  const placed = useMemo(
    () =>
      growToFit(
        items.map((item) => ({ item, box: item.layout.lg })),
        needs,
        row,
      ),
    [items, needs, row],
  )
  const still = useMemo(() => new Map(placed.map((p) => [p.item.config.key, p.box])), [placed])
  const boxes = useMemo(() => (drag ? moveBox(drag.base, drag.key, drag.to) : still), [drag, still])

  const tell = useCallback(
    (name: string, box: Box) =>
      setSaid(
        t('editor.canvas.placed', { name, row: box.y + 1, column: box.x + 1, w: box.w, h: box.h }),
      ),
    [t],
  )

  // ---- pointer
  const last = useRef({ x: 0, y: 0 })
  const follow = useCallback(() => {
    setDrag((now) => {
      if (!now) return now
      const item = items.find((i) => i.config.key === now.key)
      if (!item) return now
      const dx = Math.round((last.current.x + window.scrollX - now.x) / (columnWidth + GAP))
      const dy = Math.round((last.current.y + window.scrollY - now.y) / (row + GAP))
      const to = shifted(now.from, now.mode, dx, dy, item.type)
      return sameBox(to, now.to) ? now : { ...now, to }
    })
  }, [items, columnWidth, row])

  const dragging = drag !== null
  useEffect(() => {
    if (!dragging) return
    let frame = 0
    const scroll = () => {
      const { y } = last.current
      const edge = 70
      const by = y < edge + 70 ? -10 : y > window.innerHeight - edge ? 10 : 0
      if (by !== 0) {
        window.scrollBy(0, by)
        follow()
      }
      frame = requestAnimationFrame(scroll)
    }
    frame = requestAnimationFrame(scroll)
    return () => cancelAnimationFrame(frame)
  }, [dragging, follow])

  const begin = (event: PointerEvent<HTMLElement>, key: string, mode: Mode) => {
    if (event.button !== 0) return
    const from = still.get(key)
    if (!from) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    last.current = { x: event.clientX, y: event.clientY }
    onSelect(key)
    setDrag({
      key,
      mode,
      pointer: event.pointerId,
      x: event.clientX + window.scrollX,
      y: event.clientY + window.scrollY,
      from,
      base: still,
      to: from,
    })
  }
  const pointer = {
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!drag || event.pointerId !== drag.pointer) return
      last.current = { x: event.clientX, y: event.clientY }
      follow()
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (!drag || event.pointerId !== drag.pointer) return
      if (!sameBox(drag.from, drag.to)) onPlace(boxes)
      setDrag(null)
    },
    onPointerCancel: () => setDrag(null),
  }

  // ---- keyboard
  const onKey = (event: KeyboardEvent<HTMLElement>, item: CanvasItem) => {
    if (event.target !== event.currentTarget) return
    const { key } = item.config
    const arrow = ARROWS[event.key]
    if (arrow) {
      event.preventDefault()
      const next = nudge(still, key, event.shiftKey ? 'SIZE' : 'MOVE', arrow, item.type)
      if (!next) return
      onPlace(next)
      tell(nameOf(item), next.get(key) as Box)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(key)
    } else if (event.key === 'Escape') {
      onSelect(null)
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onRemove(key)
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault()
      onCopy(key)
    }
  }

  const rows = canvasRows([...boxes.values()])
  return (
    // Room above the first row for the small toolbar of a chosen card, and beside the last
    // column for the resize handles, which stand 6 px out and would scroll the canvas sideways.
    <div className="-mt-4 overflow-x-auto px-2 pt-5 pb-2">
      <p id={helpId} className="sr-only">
        {t('editor.canvas.help')}
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
      {/* A click beside the things lets go of the chosen one; Escape does the same. */}
      <div
        ref={ref}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) onSelect(null)
        }}
        className="canvas-grid relative min-w-[44rem] rounded-xl"
        style={{
          height: Math.max(canvasHeight(rows, row) + 3 * (row + GAP), 420),
          backgroundSize: `${columnWidth + GAP}px ${row + GAP}px`,
          backgroundPosition: `-${GAP / 2}px -${GAP / 2}px`,
        }}
      >
        {items.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center p-6">{empty}</div>
        )}
        <NeedsContext value={report}>
          {width > 0 &&
            placed.map(({ item }) => {
              const { key } = item.config
              const box = boxes.get(key) ?? item.layout.lg
              const chosen = key === selected
              const held = drag?.key === key
              const name = nameOf(item)
              return (
                <div
                  key={key}
                  role="group"
                  tabIndex={0}
                  aria-label={`${name}${chosen ? `, ${t('editor.canvas.chosen')}` : ''}`}
                  aria-describedby={helpId}
                  data-item={key}
                  onKeyDown={(event) => onKey(event, item)}
                  onPointerDown={(event) => {
                    // A finger on a card scrolls the page; its handle moves the card.
                    if (event.pointerType === 'mouse') begin(event, key, 'MOVE')
                    else onSelect(key)
                  }}
                  {...pointer}
                  className={`group/item absolute cursor-move rounded-2xl outline-offset-2 ${
                    held
                      ? 'z-20 opacity-90 shadow-lg'
                      : 'transition-[left,top,width,height] duration-200'
                  } ${
                    chosen
                      ? 'z-10 ring-2 ring-brand-600 ring-offset-2 ring-offset-canvas'
                      : 'hover:ring-2 hover:ring-brand-300'
                  }`}
                  style={boxStyle(box, columnWidth, row)}
                >
                  <div inert className="size-full overflow-hidden rounded-2xl select-none">
                    {children(item)}
                  </div>
                  {chosen && (
                    <div className="absolute -top-4 right-3 flex animate-fade-in rounded-xl border border-line bg-surface p-0.5 shadow-sm">
                      <span
                        aria-hidden="true"
                        title={t('editor.canvas.move')}
                        onPointerDown={(event) => begin(event, key, 'MOVE')}
                        {...pointer}
                        className={`${HANDLE} cursor-move touch-none`}
                      >
                        <Grip className="size-4" />
                      </span>
                      <button
                        type="button"
                        title={t('actions.duplicate')}
                        aria-label={`${t('actions.duplicate')}: ${name}`}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => onCopy(key)}
                        className={HANDLE}
                      >
                        <Copy aria-hidden="true" className="size-4" />
                      </button>
                      <button
                        type="button"
                        title={t('actions.removeThis')}
                        aria-label={`${t('actions.removeThis')}: ${name}`}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => onRemove(key)}
                        className={`${HANDLE} hover:bg-danger-soft hover:text-danger`}
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  )}
                  <span
                    aria-hidden="true"
                    title={t('editor.canvas.resize')}
                    onPointerDown={(event) => begin(event, key, 'SIZE')}
                    {...pointer}
                    className={`absolute -right-1.5 -bottom-1.5 inline-flex size-7 cursor-nwse-resize pointer-coarse:size-11 touch-none items-center justify-center rounded-full border border-line bg-surface text-brand-700 shadow-sm ${
                      chosen ? '' : 'opacity-0 group-hover/item:opacity-100'
                    }`}
                  >
                    <Scaling className="size-3.5" />
                  </span>
                  {held && (
                    <span className="absolute bottom-2 left-2 rounded-full bg-brand-800 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
                      {t('editor.canvas.size', { w: box.w, h: box.h })}
                    </span>
                  )}
                </div>
              )
            })}
        </NeedsContext>
      </div>
    </div>
  )
}
