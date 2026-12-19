import type { Locale, NumberFormat } from '@dashboard/shared'
import { fittingFigure, textWidth, wrap } from './text'
import type { ChartTheme } from './theme'

export interface TreeBox {
  x: number
  y: number
  w: number
  h: number
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** How far the worst box of a row is from a square. */
function worst(areas: number[], side: number): number {
  const total = sum(areas)
  return Math.max(
    (side * side * Math.max(...areas)) / (total * total),
    (total * total) / (side * side * Math.min(...areas)),
  )
}

/**
 * Places for a treemap, as close to squares as possible. `values` run from large to small and
 * are above zero. The gap lies between the boxes only, so the outer edges stay straight.
 */
export function treeBoxes(values: number[], place: TreeBox, gap: number): TreeBox[] {
  let { x, y } = { x: place.x - gap / 2, y: place.y - gap / 2 }
  let { w, h } = { w: place.w + gap, h: place.h + gap }
  const scale = (w * h) / sum(values)
  const out: TreeBox[] = []
  const lay = (row: number[]) => {
    const upright = w >= h
    const deep = sum(row) / (upright ? h : w)
    let along = upright ? y : x
    for (const area of row) {
      const long = area / deep
      out.push(upright ? { x, y: along, w: deep, h: long } : { x: along, y, w: long, h: deep })
      along += long
    }
    if (upright) {
      x += deep
      w -= deep
    } else {
      y += deep
      h -= deep
    }
  }
  let row: number[] = []
  for (const value of values) {
    const area = value * scale
    const side = Math.min(w, h)
    if (row.length > 0 && worst([...row, area], side) > worst(row, side)) {
      lay(row)
      row = []
    }
    row.push(area)
  }
  if (row.length > 0) lay(row)
  return out.map((box) => ({
    x: box.x + gap / 2,
    y: box.y + gap / 2,
    w: Math.max(0, box.w - gap),
    h: Math.max(0, box.h - gap),
  }))
}

/** What fits inside a box: the name over whole lines, then its figure; or nothing at all. */
export function boxText(
  name: string,
  value: number,
  format: NumberFormat,
  locale: Locale,
  box: TreeBox,
  theme: ChartTheme,
): { lines: string[]; value: string } {
  const { size, font } = theme
  const room = box.w - 14
  const most = Math.floor((box.h - 10) / Math.round(size * 1.25))
  if (most < 1 || room < size * 2.6) return { lines: [], value: '' }
  const text = fittingFigure(value, format, locale, room, size, font)
  const withValue = most >= 2 && textWidth(text, size, font) <= room
  const all = wrap(name, room, Math.min(3, withValue ? most - 1 : most), size, font)
  // One shortened word is enough, and a stub of a few letters tells nobody anything.
  const cut = all.findIndex((line) => line.endsWith('…'))
  const lines = cut < 0 ? all : all.slice(0, cut + 1)
  if (cut === 0 && all[0]!.length < 6) return { lines: [], value: '' }
  return { lines, value: withValue ? text : '' }
}
