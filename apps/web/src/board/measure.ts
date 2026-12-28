import type { DashboardBundle, CanvasItem, CanvasSize } from '@dashboard/shared'
import {
  createContext,
  type RefObject,
  useLayoutEffect,
  useContext,
  useState,
  useCallback,
  useRef,
} from 'react'

/** What an item reports when it has nothing to show this reader: the page closes up around it. */
export const LEAVE_OUT = -1
/** Texts and rows of buttons need more height on a narrow screen; they say how much. */
export const NeedsContext = createContext<(key: string, height: number) => void>(() => undefined)
/** The size the canvas is laid out for; outside a canvas, a laptop's. */
export const CanvasSizeContext = createContext<CanvasSize>('lg')
/**
 * The height an element takes in the layout, before any shrinking around it: an embed set to
 * Muat Semua draws the whole page smaller, while the canvas is still laid out at full size.
 */
export function layoutHeight(element: HTMLElement): number {
  const box = element.getBoundingClientRect()
  const ratio = element.offsetWidth > 0 ? box.width / element.offsetWidth : 1
  // offsetWidth is rounded to whole pixels: only a real shrink is undone.
  return Math.abs(ratio - 1) < 0.01 ? box.height : box.height / ratio
}
/** Reports the height the content of `ref` really needs. */
export function useNeededHeight(key: string, ref: RefObject<HTMLElement | null>) {
  const tell = useContext(NeedsContext)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => tell(key, Math.ceil(layoutHeight(element)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [key, ref, tell])
}
/** The heights reported by the things of one canvas. */
export function useNeeds() {
  const [needs, setNeeds] = useState<Record<string, number>>({})
  const report = useCallback(
    (key: string, height: number) =>
      setNeeds((now) => (now[key] === height ? now : { ...now, [key]: height })),
    [],
  )
  return { needs, report }
}
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => setWidth(element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}
export const isKpiIn = (bundle: DashboardBundle) => (item: CanvasItem) =>
  Boolean(item.worksheet_id && bundle.worksheets[item.worksheet_id]?.chart_type === 'KPI')
