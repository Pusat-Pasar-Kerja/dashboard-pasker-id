import type { Box, CanvasItem } from './content.js'

/** Canvas sizes by the width of the container, not of the screen: an iframe is small too. */
export const CANVAS = {
  lg: { columns: 12, from: 960 },
  md: { columns: 8, from: 600 },
  sm: { columns: 4, from: 0 },
} as const
export type CanvasSize = keyof typeof CANVAS

export const ROW_HEIGHT = 32
export const GAP = 12

/** Narrower than this, two small things side by side would break their words. */
const SINGLE_BELOW = 300

/** By the width in ordinary text: text of 140% makes the same screen that much smaller. */
export const canvasSize = (width: number): CanvasSize =>
  width >= CANVAS.lg.from ? 'lg' : width >= CANVAS.md.from ? 'md' : 'sm'

export const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

interface Placed {
  item: CanvasItem
  box: Box
}

/** What the places on a narrow screen are worked out from. */
export interface LayoutRules {
  isKpi: (item: CanvasItem) => boolean
  /** Rows a thing can fill at most; more would stay empty. */
  tallest?: (item: CanvasItem) => number
  /** Width of the canvas in ordinary text. */
  width?: number
}

/**
 * Figures, filters and buttons may sit side by side on narrow screens, each with their own
 * kind: a filter next to a figure looks like a mistake.
 */
const smallKind = (item: CanvasItem, kpi: boolean) =>
  kpi ? 'KPI' : item.type === 'FILTER' || item.type === 'BUTTON' ? item.type : null

/**
 * Places for a tablet or phone, worked out from the laptop layout: same reading order, full
 * width for charts, two figures per row. Rows are then stretched so cards line up.
 */
export function autoLayout(
  items: CanvasItem[],
  size: 'md' | 'sm',
  { isKpi, tallest, width: room = Infinity }: LayoutRules,
): Placed[] {
  const columns = CANVAS[size].columns
  const order = [...items].sort(
    (a, b) => a.layout.lg.y - b.layout.lg.y || a.layout.lg.x - b.layout.lg.x,
  )
  const width = (item: CanvasItem): number => {
    const lg = item.layout.lg
    const small = smallKind(item, isKpi(item)) !== null
    if (size === 'sm') return small && lg.w <= 6 && room >= SINGLE_BELOW ? 2 : 4
    if (small) return lg.w <= 2 ? 2 : lg.w <= 4 ? (lg.w === 4 ? 4 : 2) : lg.w <= 6 ? 4 : 8
    return lg.w <= 6 ? 4 : 8
  }
  const out: Placed[] = []
  let row: Placed[] = []
  let x = 0
  let y = 0
  const close = () => {
    if (row.length === 0) return
    const h = Math.max(...row.map((p) => p.box.h))
    const used = row.reduce((sum, p) => sum + p.box.w, 0)
    // Fill what is left of the row, so nothing floats next to an empty hole.
    let spare = columns - used
    let left = 0
    row.forEach((p, i) => {
      const extra = Math.floor(spare / (row.length - i))
      spare -= extra
      p.box = { x: left, y, w: p.box.w + extra, h }
      left += p.box.w
    })
    y += h
    x = 0
    row = []
  }
  for (const item of order) {
    const w = Math.min(columns, width(item))
    const tall = Math.min(item.layout.lg.h, tallest?.(item) ?? Infinity)
    const previous = row[0]
    const mixes =
      previous && smallKind(previous.item, isKpi(previous.item)) !== smallKind(item, isKpi(item))
    if (x + w > columns || mixes) close()
    const placed = { item, box: { x, y, w, h: tall } }
    row.push(placed)
    out.push(placed)
    x += w
  }
  close()
  return out
}

/** Where everything goes at this size, hand-made places first. */
export function layoutFor(items: CanvasItem[], size: CanvasSize, rules: LayoutRules): Placed[] {
  if (size === 'lg') return items.map((item) => ({ item, box: item.layout.lg }))
  if (items.length > 0 && items.every((item) => item.layout[size])) {
    return items.map((item) => ({ item, box: item.layout[size] as Box }))
  }
  return autoLayout(items, size, rules)
}

export const canvasRows = (boxes: Box[]) => boxes.reduce((max, b) => Math.max(max, b.y + b.h), 0)

/**
 * Takes out the rows that only the given boxes stood in and moves what was below them up, so
 * a thing left off a page leaves no hole. Rows the editor left empty elsewhere stay.
 */
export function closeRows<T extends { box: Box }>(kept: T[], gone: Box[]): T[] {
  const freed = new Set<number>()
  for (const box of gone) {
    for (let y = box.y; y < box.y + box.h; y += 1) {
      if (!kept.some(({ box: other }) => other.y <= y && y < other.y + other.h)) freed.add(y)
    }
  }
  if (freed.size === 0) return kept
  const above = (y: number) => [...freed].filter((row) => row < y).length
  return kept.map((placed) => ({
    ...placed,
    box: { ...placed.box, y: placed.box.y - above(placed.box.y) },
  }))
}

/** The same for the items of a page, at every screen size that keeps its own places. */
export function closeItemRows(kept: CanvasItem[], gone: CanvasItem[]): CanvasItem[] {
  let out = kept
  for (const size of ['lg', 'md', 'sm'] as const) {
    const boxes = gone.flatMap((item) => {
      const box = item.layout[size]
      return box ? [box] : []
    })
    // A size without places of its own is laid out afresh, which leaves no hole.
    if (boxes.length === 0 || !out.every((item) => item.layout[size])) continue
    out = closeRows(
      out.map((item) => ({ item, box: item.layout[size] as Box })),
      boxes,
    ).map(({ item, box }) => ({ ...item, layout: { ...item.layout, [size]: box } }))
  }
  return out
}

/** Move everything up into free space, keeping the order (after a drag or delete). */
export function compact(boxes: Map<string, Box>, fixed?: string): Map<string, Box> {
  const out = new Map<string, Box>()
  const entries = [...boxes.entries()].sort(([ka, a], [kb, b]) =>
    a.y !== b.y ? a.y - b.y : ka === fixed ? -1 : kb === fixed ? 1 : a.x - b.x,
  )
  for (const [key, box] of entries) {
    const placed = [...out.values()]
    let y = box.y
    while (y > 0 && !placed.some((p) => overlaps({ ...box, y: y - 1 }, p))) y -= 1
    while (placed.some((p) => overlaps({ ...box, y }, p))) y += 1
    out.set(key, { ...box, y })
  }
  return out
}

/** Put one thing at a new place and push what is in the way down. */
export function moveBox(boxes: Map<string, Box>, key: string, to: Box): Map<string, Box> {
  const next = new Map(boxes)
  next.set(key, to)
  const queue = [key]
  for (let guard = 0; queue.length > 0 && guard < 2000; guard += 1) {
    const current = queue.shift() as string
    const box = next.get(current) as Box
    for (const [other, place] of next) {
      if (other === current || !overlaps(box, place)) continue
      if (other === key) continue
      next.set(other, { ...place, y: box.y + box.h })
      queue.push(other)
    }
  }
  return compact(next, key)
}

/**
 * A place at the top for a new filter: beside the filters and buttons that already stand
 * there while a row has room, else in a new row right below them. Everything from that row
 * down moves by the same height, so the rest of the page keeps its arrangement.
 */
export function topPlace(
  items: readonly { box: Box; top: boolean }[],
  w: number,
  h: number,
): { box: Box; boxes: Box[] } {
  const boxes = items.map((item) => item.box)
  // The band: filters and buttons above the first thing of another kind.
  const below = Math.min(Infinity, ...items.filter((item) => !item.top).map((item) => item.box.y))
  const band = items.filter((item) => item.top && item.box.y < below)
  const bottom = Math.max(0, ...band.map(({ box }) => box.y + box.h))
  for (let y = 0; y + h <= bottom; y += 1) {
    for (let x = 0; x + w <= CANVAS.lg.columns; x += 1) {
      const box = { x, y, w, h }
      if (!boxes.some((b) => overlaps(b, box))) return { box, boxes }
    }
  }
  // A new row may not cut through anything, or that thing would land on top of it: go up
  // to where it starts instead (row 0 cuts through nothing).
  const cutAt = (line: number) => boxes.filter((b) => b.y < line && line < b.y + b.h)
  let at = bottom
  let cut = cutAt(at)
  while (cut.length > 0) {
    at = Math.min(...cut.map((b) => b.y))
    cut = cutAt(at)
  }
  return {
    box: { x: 0, y: at, w, h },
    boxes: boxes.map((b) => (b.y >= at ? { ...b, y: b.y + h } : b)),
  }
}

/** First free place for a new thing of this size. */
export function freePlace(boxes: Box[], w: number, h: number): Box {
  const rows = canvasRows(boxes)
  for (let y = 0; y <= rows; y += 1) {
    for (let x = 0; x + w <= CANVAS.lg.columns; x += 1) {
      const box = { x, y, w, h }
      if (!boxes.some((b) => overlaps(b, box))) return box
    }
  }
  return { x: 0, y: rows, w, h }
}
