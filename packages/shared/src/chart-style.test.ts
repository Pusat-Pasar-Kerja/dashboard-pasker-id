import { describe, expect, it } from 'vitest'
import { chartStyleSchema, MOST_MEMBER_COLORS } from './content.js'

const valid = (style: unknown) => chartStyleSchema.safeParse(style).success

describe('the colours a chart keeps', () => {
  it('are colour codes of six digits', () => {
    expect(
      valid({ color: '#1f6cbc', colors: { Bali: '#BE123C' }, measure_colors: [null, '#047857'] }),
    ).toBe(true)
    for (const color of ['#abc', '1f6cbc', 'merah', '#1f6cbc80', '']) {
      expect(valid({ color }), color).toBe(false)
      expect(valid({ colors: { Bali: color } }), color).toBe(false)
      expect(valid({ measure_colors: [color] }), color).toBe(false)
    }
  })

  it('stay few enough to keep a chart small', () => {
    const many = (count: number) =>
      Object.fromEntries(Array.from({ length: count }, (_, i) => [`Anggota ${i}`, '#1f6cbc']))
    expect(valid({ colors: many(MOST_MEMBER_COLORS) })).toBe(true)
    expect(valid({ colors: many(MOST_MEMBER_COLORS + 1) })).toBe(false)
    expect(valid({ colors: { ['x'.repeat(501)]: '#1f6cbc' } })).toBe(false)
    expect(valid({ measure_colors: Array.from({ length: 12 }, () => null) })).toBe(true)
    expect(valid({ measure_colors: Array.from({ length: 13 }, () => null) })).toBe(false)
  })

  it('leave a chart without them as it was', () => {
    expect(chartStyleSchema.parse({})).toEqual({})
    expect(chartStyleSchema.parse({ color: '#1f6cbc' })).toEqual({ color: '#1f6cbc' })
  })
})
