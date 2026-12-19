import {
  GAP,
  moveBox,
  PROVINCE_COLUMNS,
  PROVINCE_ROWS,
  ROW_HEIGHT,
  type Box,
  type CanvasItem,
} from '@dashboard/shared'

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
 * Rows for a map that is as wide as a phone. The width decides how large its tiles are, so a
 * taller card would only be empty.
 */
export function mapRows(width: number, row: number, withNote: boolean): number {
  const tiles = Math.floor((width - 28) / PROVINCE_COLUMNS) * PROVINCE_ROWS
  const texts = ((withNote ? 170 : 130) * row) / ROW_HEIGHT
  return Math.ceil((tiles + texts + GAP) / (row + GAP))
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

/** Takes out rows nothing stands in (after leaving buttons out of a printed page). */
export function dropEmptyRows(placed: PlacedItem[]): PlacedItem[] {
  const rows = placed.reduce((max, { box }) => Math.max(max, box.y + box.h), 0)
  const used = Array.from({ length: rows }, (_, y) =>
    placed.some(({ box }) => box.y <= y && y < box.y + box.h),
  )
  const before = (y: number) => used.slice(0, y).filter((u) => !u).length
  return placed.map(({ item, box }) => ({ item, box: { ...box, y: box.y - before(box.y) } }))
}
