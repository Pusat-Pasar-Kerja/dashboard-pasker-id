import { describe, expect, it } from 'vitest'
import type { Box, CanvasItem, ItemType } from './index.js'
import {
  autoLayout,
  CANVAS,
  closeItemRows,
  closeRows,
  compact,
  freePlace,
  layoutFor,
  moveBox,
  overlaps,
  topPlace,
} from './layout.js'

const item = (key: string, type: ItemType, lg: Box, sm?: Box): CanvasItem => ({
  type,
  worksheet_id: type === 'WORKSHEET' ? '1' : null,
  file_id: null,
  config: { key },
  layout: { lg, ...(sm && { sm }) },
})
const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
const isKpi = ({ config }: CanvasItem) => config.key.startsWith('angka')

/** A page as editors make them: filters, figures, then charts. */
const page = [
  item('saringan-1', 'FILTER', box(0, 0, 3, 2)),
  item('saringan-2', 'FILTER', box(3, 0, 3, 2)),
  item('saringan-3', 'FILTER', box(6, 0, 3, 2)),
  item('angka-1', 'WORKSHEET', box(0, 2, 3, 4)),
  item('angka-2', 'WORKSHEET', box(3, 2, 3, 4)),
  item('angka-3', 'WORKSHEET', box(6, 2, 3, 4)),
  item('angka-4', 'WORKSHEET', box(9, 2, 3, 4)),
  item('grafik-1', 'WORKSHEET', box(6, 6, 6, 9)),
  item('grafik-2', 'WORKSHEET', box(0, 6, 6, 8)),
]

/** Every row is as wide as the canvas, and its cards are equally high. */
function expectFullRows(places: { box: Box }[], columns: number) {
  for (const y of new Set(places.map(({ box: b }) => b.y))) {
    const row = places.map(({ box: b }) => b).filter((b) => b.y === y)
    expect(row.reduce((sum, b) => sum + b.w, 0)).toBe(columns)
    expect(new Set(row.map((b) => b.h)).size).toBe(1)
  }
  places.forEach((a, i) =>
    places.slice(i + 1).forEach((b) => expect(overlaps(a.box, b.box)).toBe(false)),
  )
}

describe('places on a narrow screen', () => {
  it('follow the reading order of the laptop', () => {
    expect(autoLayout(page, 'sm', { isKpi }).map((p) => p.item.config.key)).toEqual([
      'saringan-1',
      'saringan-2',
      'saringan-3',
      'angka-1',
      'angka-2',
      'angka-3',
      'angka-4',
      'grafik-2',
      'grafik-1',
    ])
  })

  it('fill every row and never overlap', () => {
    for (const size of ['md', 'sm'] as const) {
      expectFullRows(autoLayout(page, size, { isKpi }), CANVAS[size].columns)
    }
  })

  it('take no more rows than a thing can fill', () => {
    const tallest = ({ config }: CanvasItem) => (config.key === 'grafik-2' ? 5 : 20)
    const places = layoutFor(page, 'sm', { isKpi, tallest })
    expectFullRows(places, 4)
    expect(places.slice(-2).map((p) => p.box.h)).toEqual([5, 9])
  })

  it('stand alone where two would break their words', () => {
    const places = autoLayout(page, 'sm', { isKpi, width: 245 })
    expect(places.every(({ box: b }) => b.w === 4)).toBe(true)
    expectFullRows(places, 4)
  })

  it('put only things of one kind side by side', () => {
    const places = autoLayout(page, 'sm', { isKpi })
    const rowOf = (key: string) =>
      places.find(({ item: { config } }) => config.key === key)?.box ?? box(0, -1, 0, 0)
    // The third filter has no partner: it gets the whole row instead of a figure beside it.
    expect(rowOf('saringan-3').w).toBe(4)
    expect(rowOf('angka-1').y).toBeGreaterThan(rowOf('saringan-3').y)
    expect(rowOf('angka-2').y).toBe(rowOf('angka-1').y)
  })

  it('made by hand win, but only when every thing has one', () => {
    const own = [
      item('grafik-1', 'WORKSHEET', box(0, 0, 6, 9), box(0, 5, 4, 5)),
      item('grafik-2', 'WORKSHEET', box(6, 0, 6, 9), box(0, 0, 4, 5)),
    ]
    expect(layoutFor(own, 'sm', { isKpi }).map((p) => p.box.y)).toEqual([5, 0])
    const half = [...own, item('grafik-3', 'WORKSHEET', box(0, 9, 12, 9))]
    expectFullRows(layoutFor(half, 'sm', { isKpi }), 4)
  })
})

describe('moving things on the canvas', () => {
  const boxes = () =>
    new Map([
      ['a', box(0, 0, 6, 4)],
      ['b', box(6, 0, 6, 4)],
      ['c', box(0, 4, 12, 4)],
    ])

  it('pushes away what is in the way', () => {
    const moved = moveBox(boxes(), 'a', box(6, 0, 6, 4))
    expect(moved.get('a')).toEqual(box(6, 0, 6, 4))
    expect(moved.get('b')).toEqual(box(6, 4, 6, 4))
    expect(moved.get('c')).toEqual(box(0, 8, 12, 4))
  })

  it('closes the gap something leaves behind', () => {
    const left = boxes()
    left.delete('a')
    left.delete('b')
    expect(compact(left).get('c')).toEqual(box(0, 0, 12, 4))
  })

  it('finds the first hole that is large enough', () => {
    const taken = [box(0, 0, 4, 4), box(8, 0, 4, 4)]
    expect(freePlace(taken, 4, 4)).toEqual(box(4, 0, 4, 4))
    expect(freePlace(taken, 5, 2)).toEqual(box(0, 4, 5, 2))
    expect(freePlace([], 12, 9)).toEqual(box(0, 0, 12, 9))
  })
})

describe('a new filter', () => {
  const on = (items: CanvasItem[]) =>
    items.map((i) => ({ box: i.layout.lg, top: i.type === 'FILTER' || i.type === 'BUTTON' }))
  const expectApart = (boxes: Box[]) =>
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)))

  it('joins the filters at the top while their row has room', () => {
    const placed = topPlace(on(page), 3, 2)
    expect(placed.box).toEqual(box(9, 0, 3, 2))
    expect(placed.boxes).toEqual(page.map((i) => i.layout.lg))
  })

  it('opens a new row below them once their row is full, and moves the rest down', () => {
    const full = [...page, item('tombol-1', 'BUTTON', box(9, 0, 3, 2))]
    const placed = topPlace(on(full), 3, 2)
    expect(placed.box).toEqual(box(0, 2, 3, 2))
    // Everything below keeps its arrangement, just lower.
    expect(placed.boxes.slice(3, 9)).toEqual(
      page.slice(3).map(({ layout: { lg } }) => ({ ...lg, y: lg.y + 2 })),
    )
    expectApart([...placed.boxes, placed.box])
  })

  it('comes first on a page that starts with a chart', () => {
    const charts = [
      item('grafik-1', 'WORKSHEET', box(0, 0, 6, 9)),
      item('grafik-2', 'WORKSHEET', box(6, 0, 6, 9)),
      item('saringan-1', 'FILTER', box(0, 9, 3, 2)),
    ]
    const placed = topPlace(on(charts), 3, 2)
    expect(placed.box).toEqual(box(0, 0, 3, 2))
    expect(placed.boxes).toEqual([box(0, 2, 6, 9), box(6, 2, 6, 9), box(0, 11, 3, 2)])
    expect(topPlace([], 3, 2)).toEqual({ box: box(0, 0, 3, 2), boxes: [] })
  })

  it('never lands on something that reaches into its row', () => {
    // A chart starts beside the filters and goes on below them.
    const mixed = [
      item('saringan-1', 'FILTER', box(6, 0, 3, 2)),
      item('saringan-2', 'FILTER', box(9, 0, 3, 2)),
      item('grafik-1', 'WORKSHEET', box(0, 1, 6, 9)),
      item('grafik-2', 'WORKSHEET', box(6, 2, 6, 8)),
    ]
    const placed = topPlace(on(mixed), 3, 2)
    expect(placed.box).toEqual(box(0, 0, 3, 2))
    expectApart([...placed.boxes, placed.box])
    expect(placed.boxes.map((b) => b.y)).toEqual([2, 2, 3, 4])
  })
})

describe('a thing left off a page', () => {
  it('leaves no hole: what stood below it moves up', () => {
    const kept = [{ box: box(0, 0, 12, 2) }, { box: box(0, 12, 12, 4) }]
    // The table stood in rows 2 to 9; rows 10 and 11 the editor left empty on purpose.
    expect(closeRows(kept, [box(0, 2, 12, 8)]).map((p) => p.box)).toEqual([
      box(0, 0, 12, 2),
      box(0, 4, 12, 4),
    ])
  })

  it('keeps the rows another thing still stands in', () => {
    const kept = [{ box: box(6, 2, 6, 4) }, { box: box(0, 10, 12, 2) }]
    // Rows 2 to 5 hold the chart beside the table; only rows 6 to 9 were the table's alone.
    expect(closeRows(kept, [box(0, 2, 6, 8)]).map((p) => p.box.y)).toEqual([2, 6])
    expect(closeRows(kept, [])).toBe(kept)
  })

  it('closes up every screen size that keeps places of its own', () => {
    const text = item('teks', 'TEXT', box(0, 0, 12, 2), box(0, 0, 4, 3))
    const table = item('tabel', 'ROWS', box(0, 2, 12, 8), box(0, 3, 4, 9))
    const chart = item('grafik', 'WORKSHEET', box(0, 10, 12, 6), box(0, 12, 4, 6))
    const [first, last] = closeItemRows([text, chart], [table])
    expect(first?.layout).toEqual(text.layout)
    expect(last?.layout).toEqual({ lg: box(0, 2, 12, 6), sm: box(0, 3, 4, 6) })
    // A size without places of its own is laid out afresh, which leaves no hole anyway.
    const loose = { ...chart, layout: { lg: chart.layout.lg } }
    expect(closeItemRows([text, loose], [table])[1]?.layout).toEqual({ lg: box(0, 2, 12, 6) })
  })
})
