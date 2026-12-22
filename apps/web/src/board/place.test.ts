import type { Box, CanvasItem } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { dropEmptyRows, growToFit, mapRows, rowsKey, withRows } from './place'
import { blocksOf, firstLine, plainText } from './rich-text'

const item = (key: string, box: Box) => ({
  item: { type: 'TEXT', config: { key }, layout: { lg: box } } as CanvasItem,
  box,
})

describe('growToFit', () => {
  const placed = [
    item('judul', { x: 0, y: 0, w: 12, h: 1 }),
    item('kiri', { x: 0, y: 1, w: 6, h: 4 }),
    item('kanan', { x: 6, y: 1, w: 6, h: 4 }),
  ]

  it('leaves everything alone when there is room', () => {
    expect(growToFit(placed, { judul: 30 }, 32).map((p) => p.box)).toEqual(placed.map((p) => p.box))
  })

  it('gives a long text more rows and moves the rest down', () => {
    const next = growToFit(placed, { judul: 100 }, 32)
    expect(next.map((p) => [p.item.config.key, p.box.y, p.box.h])).toEqual([
      ['judul', 0, 3],
      ['kiri', 3, 4],
      ['kanan', 3, 4],
    ])
  })
})

describe('growToFit in a row of cards', () => {
  it('keeps things that stand side by side equally high', () => {
    const row = [
      item('tahun', { x: 0, y: 0, w: 2, h: 2 }),
      item('provinsi', { x: 2, y: 0, w: 2, h: 2 }),
      item('grafik', { x: 0, y: 2, w: 4, h: 6 }),
    ]
    const next = growToFit(row, { tahun: 118 }, 32)
    expect(next.map((p) => [p.item.config.key, p.box.y, p.box.h])).toEqual([
      ['tahun', 0, 3],
      ['provinsi', 0, 3],
      ['grafik', 3, 6],
    ])
  })
})

describe('withRows', () => {
  // Four rows of 32 px with three gaps of 12: a card of 164 px.
  const placed = [item('ringkasan', { x: 0, y: 0, w: 4, h: 4 })]

  it('gives a table that a narrow card cuts off the room for its last rows', () => {
    const needs = withRows(placed, { [rowsKey('ringkasan')]: 224 }, 32)
    expect(needs.ringkasan).toBe(224)
    expect(growToFit(placed, needs, 32).map((p) => p.box.h)).toEqual([6])
  })

  it('lets a long list keep scrolling inside its card', () => {
    expect(withRows(placed, { [rowsKey('ringkasan')]: 2400 }, 32).ringkasan).toBeUndefined()
  })

  it('leaves a table that fits, and keeps what the card itself needs', () => {
    expect(withRows(placed, { [rowsKey('ringkasan')]: 120 }, 32).ringkasan).toBeUndefined()
    expect(withRows(placed, { ringkasan: 300, [rowsKey('ringkasan')]: 200 }, 32).ringkasan).toBe(
      300,
    )
    expect(withRows(placed, {}, 32)).toEqual({})
  })
})

describe('mapRows', () => {
  it('follows the width of the phone and the size of the text', () => {
    expect(mapRows(343, 32, false)).toBe(8)
    expect(mapRows(560, 32, false)).toBeGreaterThan(8)
    expect(mapRows(343, 32, true)).toBe(9)
    // Larger text: higher rows, so about as many of them.
    expect(mapRows(343, 48, false)).toBe(7)
  })

  it('leaves the real map room for its buttons, its key and the source of its borders', () => {
    expect(mapRows(343, 32, false, true)).toBe(9)
    expect(mapRows(343, 32, true, true)).toBe(10)
    expect(mapRows(560, 32, false, true)).toBeGreaterThan(9)
    expect(mapRows(343, 48, false, true)).toBe(10)
  })
})

describe('dropEmptyRows', () => {
  it('closes the rows a button left behind, and only those', () => {
    const next = dropEmptyRows([
      item('a', { x: 0, y: 0, w: 4, h: 2 }),
      item('b', { x: 4, y: 4, w: 4, h: 2 }),
      item('c', { x: 0, y: 5, w: 4, h: 1 }),
    ])
    expect(next.map((p) => p.box.y)).toEqual([0, 2, 3])
  })
})

describe('text boxes', () => {
  it('reads headings, lists and paragraphs', () => {
    expect(blocksOf('# Judul\nIsi baris satu\nbaris dua\n\n- satu\n- dua\nlanjutan')).toEqual([
      { kind: 'heading', text: 'Judul' },
      { kind: 'paragraph', text: 'Isi baris satu\nbaris dua' },
      { kind: 'list', items: ['satu', 'dua'] },
      { kind: 'paragraph', text: 'lanjutan' },
    ])
  })

  it('calls a text by its heading or its first line', () => {
    expect(firstLine('# Judul **Bagian**\nTulis penjelasannya di sini.')).toBe('Judul Bagian')
    expect(firstLine('- satu\n- dua')).toBe('satu')
    expect(firstLine('  ')).toBe('')
  })

  it('takes the marks out for pictures', () => {
    expect(plainText('**Penting**: lihat [Karirhub](https://karirhub.kemnaker.go.id)')).toBe(
      'Penting: lihat Karirhub',
    )
  })
})
