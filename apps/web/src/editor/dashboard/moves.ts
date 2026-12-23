import { CANVAS, moveBox, type Box, type ItemType } from '@dashboard/shared'

export const COLUMNS = CANVAS.lg.columns
export const MOST_ROWS = 60
const SMALLEST: Record<ItemType, { w: number; h: number }> = {
  WORKSHEET: { w: 2, h: 2 },
  FILTER: { w: 2, h: 2 },
  TEXT: { w: 2, h: 1 },
  IMAGE: { w: 1, h: 1 },
  BUTTON: { w: 2, h: 1 },
  ROWS: { w: 4, h: 4 },
}

/** The lowest a thing of this kind may be, in rows. */
export const fewestRows = (type: ItemType) => SMALLEST[type].h

export type Boxes = Map<string, Box>
export type Mode = 'MOVE' | 'SIZE'

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
export const sameBox = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h

/** The box after moving it, or its corner, by whole cells. */
export function shifted(from: Box, mode: Mode, dx: number, dy: number, type: ItemType): Box {
  if (mode === 'MOVE') {
    return { ...from, x: clamp(from.x + dx, 0, COLUMNS - from.w), y: Math.max(0, from.y + dy) }
  }
  const least = SMALLEST[type]
  return {
    ...from,
    w: clamp(from.w + dx, Math.min(least.w, COLUMNS - from.x), COLUMNS - from.x),
    h: clamp(from.h + dy, least.h, MOST_ROWS),
  }
}

/**
 * One step with the arrow keys. Things always close up towards the top, so one row down may
 * change nothing: the step goes on until the thing has really passed its neighbour.
 */
export function nudge(
  boxes: Boxes,
  key: string,
  mode: Mode,
  [dx, dy]: readonly [number, number],
  type: ItemType,
): Boxes | null {
  const from = boxes.get(key)
  if (!from) return null
  for (let times = 1; times <= (mode === 'MOVE' && dy !== 0 ? MOST_ROWS : 1); times += 1) {
    const to = shifted(from, mode, dx * times, dy * times, type)
    if (sameBox(to, from)) return null
    const next = moveBox(boxes, key, to)
    if (!sameBox(next.get(key) as Box, from)) return next
  }
  return null
}
