import { PROVINCES } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { provinceNameSize, spread, textWidth, wrap } from './text'
import { chartTheme } from './theme'
import { boxText, treeBoxes } from './tiles'

const theme = chartTheme(null, { size: 12, motion: false })

describe('boxes of a treemap', () => {
  const place = { x: 0, y: 0, w: 600, h: 400 }

  it('fills the whole place with areas that follow the figures', () => {
    const values = [60, 40, 30, 20, 10, 5, 5]
    const boxes = treeBoxes(values, place, 0)
    const scale = (600 * 400) / 170
    boxes.forEach((box, i) => expect(box.w * box.h).toBeCloseTo((values[i] ?? 0) * scale, 3))
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(-0.001)
      expect(box.y).toBeGreaterThanOrEqual(-0.001)
      expect(box.x + box.w).toBeLessThanOrEqual(600.001)
      expect(box.y + box.h).toBeLessThanOrEqual(400.001)
    }
  })

  it('leaves its gap between boxes, never along the outer edge', () => {
    const boxes = treeBoxes([3, 2, 1], place, 4)
    expect(Math.min(...boxes.map((b) => b.x))).toBeCloseTo(0)
    expect(Math.max(...boxes.map((b) => b.x + b.w))).toBeCloseTo(600)
    const [first, second] = boxes
    expect((second?.x ?? 0) - ((first?.x ?? 0) + (first?.w ?? 0))).toBeCloseTo(4)
  })

  it('breaks names between words only and says nothing in a box that is too small', () => {
    const box = { x: 0, y: 0, w: 90, h: 90 }
    const text = boxText('Penjualan dan Pemasaran', 37_918, {}, 'id', box, theme)
    expect(text.lines.join(' ').replaceAll('…', '')).not.toMatch(/Penjuala n|Pemasara n/)
    expect(text.lines.every((line) => textWidth(line, 12, theme.font) <= 76)).toBe(true)
    expect(text.value).toBe('37.918')
    expect(boxText('Kasir', 9, {}, 'id', { ...box, w: 20 }, theme)).toEqual({
      lines: [],
      value: '',
    })
    // Not "Pen… / dan / Pem…": nobody can read that.
    expect(boxText('Penjualan dan Pemasaran', 9, {}, 'id', { ...box, w: 50 }, theme).lines).toEqual(
      [],
    )
    expect(
      boxText('Administrasi Perkantoran', 9, {}, 'id', { ...box, w: 78 }, theme).lines,
    ).toHaveLength(1)
  })
})

describe('names in little room', () => {
  it('ends with an ellipsis only where something is missing', () => {
    expect(wrap('Pertanian, Kehutanan, dan Perikanan', 400, 2, 12, theme.font)).toEqual([
      'Pertanian, Kehutanan, dan Perikanan',
    ])
    const lines = wrap('Pertanian, Kehutanan, dan Perikanan', 90, 2, 12, theme.font)
    expect(lines).toHaveLength(2)
    expect(lines[1]?.endsWith('…')).toBe(true)
  })

  it('writes every province at one size that fits its tile', () => {
    for (const tile of [30, 49, 76]) {
      const size = provinceNameSize(tile, theme.font)
      for (const { short } of PROVINCES) {
        expect(textWidth(short, size, theme.font, 600)).toBeLessThanOrEqual(tile - 3.9)
      }
    }
  })
})

describe('figures beside each other', () => {
  it('moves only those that are too close, and each as little as possible', () => {
    expect(spread([10, 50, 90], 16)).toEqual([10, 50, 90])
    expect(spread([50, 54, 120], 16)).toEqual([44, 60, 120])
    expect(spread([50, 50, 50], 10)).toEqual([40, 50, 60])
  })
})
