import {
  GAP,
  moveBox,
  PROVINCE_COLUMNS,
  PROVINCE_ROWS,
  ROW_HEIGHT,
  type Box,
  type CanvasItem,
} from '@dashboard/shared'
import { MAP_RATIO } from '../charts/region-map'

export interface PlacedItem {
  item: CanvasItem
  box: Box
}

/** Rows grow with the text size the reader chose. */
export const rowHeightFor = (textSize: number) => Math.round((ROW_HEIGHT * textSize) / 12)

/** Boxes of the canvas in px. */
export function boxStyle(box: Box, columnWidth: number, row: number) {
  return {
    left: box.x * (columnWidth + GAP),
    top: box.y * (row + GAP),
    width: box.w * columnWidth + (box.w - 1) * GAP,
    height: box.h * row + (box.h - 1) * GAP,
  }
}

export const canvasHeight = (rows: number, row: number) =>
  rows > 0 ? rows * row + (rows - 1) * GAP : 0

/**
 * Rows for a map that is as wide as a phone. The width decides how large its tiles or its
 * borders are drawn, so a taller card would only be empty.
 */
export function mapRows(width: number, row: number, withNote: boolean, regions = false): number {
  const scale = row / ROW_HEIGHT
  const inner = width - 28
  // Lines that the key of the colours and the source of the borders wrap into.
  const lines = (long: number) => Math.ceil((long * scale) / inner)
  const picture = regions
    ? Math.floor(inner / MAP_RATIO) + (60 + lines(480) * 20 + lines(640) * 15) * scale
    : Math.floor(inner / PROVINCE_COLUMNS) * PROVINCE_ROWS
  // The squares keep a line of their own for the key; the real map counted it above.
  const texts = ((withNote ? 170 : 130) - (regions ? 30 : 0)) * scale
  return Math.ceil((picture + texts + GAP) / (row + GAP))
}

/**
 * Gives things that need more height their rows and pushes what is below them down. What
 * stood beside them at the same height grows along, so a row of cards stays even.
 */
export function growToFit(
  placed: PlacedItem[],
  needs: Readonly<Record<string, number>>,
  row: number,
): PlacedItem[] {
  let boxes = new Map(placed.map(({ item, box }) => [item.config.key, box]))
  const line = (box: Box) => `${box.y}/${box.h}`
  const rows = new Map<string, number>()
  for (const { item, box } of placed) {
    const need = Math.ceil(((needs[item.config.key] ?? 0) + GAP) / (row + GAP))
    rows.set(line(box), Math.max(rows.get(line(box)) ?? box.h, need))
  }
  for (const { item, box: before } of placed) {
    const key = item.config.key
    const box = boxes.get(key)
    const h = rows.get(line(before)) ?? before.h
    if (box && h > box.h) boxes = moveBox(boxes, key, { ...box, h })
  }
  return placed
    .map(({ item, box }) => ({ item, box: boxes.get(item.config.key) ?? box }))
    .sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
}

/**
 * On a phone a row of key figures is as tall as the content of its tallest card, no longer
 * as tall as on a laptop, and everything below moves with it. A row keeps its height until
 * every card in it has told what it needs, and when something else stands beside it.
 */
export function fitKpiRows(
  placed: PlacedItem[],
  needs: Readonly<Record<string, number>>,
  row: number,
  isKpi: (item: CanvasItem) => boolean,
): PlacedItem[] {
  const tops = [...new Set(placed.map(({ box }) => box.y))].sort((a, b) => a - b)
  // How far each row moves, and the new height of the rows of figures.
  const moves = new Map<number, { by: number; h?: number }>()
  let by = 0
  for (const top of tops) {
    const line = placed.filter(({ box }) => box.y === top)
    const sizes = line.map(({ item }) => needs[item.config.key] ?? 0)
    const h = line[0]?.box.h ?? 0
    // Only a row that has its rows to itself: nothing above reaches into it and nothing starts
    // beside it. Moving everything below by the same rows then never lays boxes over each other.
    const alone = placed.every(({ box }) =>
      box.y < top ? box.y + box.h <= top : box.y === top || box.y >= top + h,
    )
    const fits =
      alone &&
      line.every(({ item, box }) => isKpi(item) && box.h === h) &&
      sizes.every((need) => need > 0)
    if (!fits) {
      moves.set(top, { by })
      continue
    }
    const rows = Math.max(1, ...sizes.map((need) => Math.ceil((need + GAP) / (row + GAP))))
    moves.set(top, { by, h: rows })
    by += rows - h
  }
  return placed.map(({ item, box }) => {
    const move = moves.get(box.y)
    return move ? { item, box: { ...box, y: box.y + move.by, h: move.h ?? box.h } } : { item, box }
  })
}

/** Where a table reports the height it needs for every row, apart from its card's own. */
export const rowsKey = (key: string) => `${key}#rows`

/**
 * On a phone or tablet a table that its card cuts off gets the room for its last rows, as
 * long as that at most doubles the card: a summary keeps its last line in sight, and a long
 * list keeps scrolling inside its card. Laptops keep the sizes the editor chose.
 */
export function withRows(
  placed: PlacedItem[],
  needs: Readonly<Record<string, number>>,
  row: number,
): Record<string, number> {
  const out: Record<string, number> = { ...needs }
  for (const { item, box } of placed) {
    const key = item.config.key
    const rows = needs[rowsKey(key)] ?? 0
    const height = box.h * row + (box.h - 1) * GAP
    if (rows > height && rows <= height * 2) out[key] = Math.max(out[key] ?? 0, rows)
  }
  return out
}

/** Takes out rows nothing stands in (after leaving buttons out of a printed page). */
export function dropEmptyRows(placed: PlacedItem[]): PlacedItem[] {
  const rows = placed.reduce((max, { box }) => Math.max(max, box.y + box.h), 0)
  const used = Array.from({ length: rows }, (_, y) =>
    placed.some(({ box }) => box.y <= y && y < box.y + box.h),
  )
  const before = (y: number) => used.slice(0, y).filter((u) => !u).length
  return placed.map(({ item, box }) => ({ item, box: { ...box, y: box.y - before(box.y) } }))
}
