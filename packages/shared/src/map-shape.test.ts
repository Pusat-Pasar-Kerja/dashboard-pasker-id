import { describe, expect, it } from 'vitest'
import { chartStyleSchema, MAP_LEVELS, MAP_SHAPES } from './content.js'

describe('the shape of a province map', () => {
  it('is one of the two shapes on offer', () => {
    for (const shape of MAP_SHAPES) {
      expect(chartStyleSchema.parse({ map_shape: shape })).toEqual({ map_shape: shape })
    }
    for (const shape of ['regions', 'KOTAK', '', 1, null]) {
      expect(chartStyleSchema.safeParse({ map_shape: shape }).success, String(shape)).toBe(false)
    }
  })

  it('is left out of charts saved before it existed', () => {
    expect(chartStyleSchema.parse({ palette: 'PASKER' })).toEqual({ palette: 'PASKER' })
  })
})

describe('the level of a map', () => {
  it('is provinces or regencies, or left out for the names in the data to decide', () => {
    for (const level of MAP_LEVELS) {
      expect(chartStyleSchema.parse({ map_level: level })).toEqual({ map_level: level })
    }
    for (const level of ['regency', 'KABUPATEN', 'AUTO', '', 1, null]) {
      expect(chartStyleSchema.safeParse({ map_level: level }).success, String(level)).toBe(false)
    }
    expect(chartStyleSchema.parse({ map_shape: 'TILES' })).toEqual({ map_shape: 'TILES' })
  })
})
