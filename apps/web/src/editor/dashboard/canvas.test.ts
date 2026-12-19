import type { Box } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { nudge, shifted } from './moves'

const boxes = (): Map<string, Box> =>
  new Map([
    ['atas', { x: 0, y: 0, w: 6, h: 4 }],
    ['kanan', { x: 6, y: 0, w: 6, h: 4 }],
    ['bawah', { x: 0, y: 4, w: 6, h: 4 }],
  ])

describe('moving things on the canvas', () => {
  it('stays inside the twelve columns', () => {
    const from = { x: 8, y: 2, w: 4, h: 4 }
    expect(shifted(from, 'MOVE', 5, -9, 'WORKSHEET')).toEqual({ x: 8, y: 0, w: 4, h: 4 })
    expect(shifted(from, 'SIZE', 5, 99, 'WORKSHEET')).toEqual({ x: 8, y: 2, w: 4, h: 60 })
    expect(shifted(from, 'SIZE', -9, -9, 'WORKSHEET')).toEqual({ x: 8, y: 2, w: 2, h: 2 })
  })

  it('passes a neighbour with one key press', () => {
    const down = nudge(boxes(), 'atas', 'MOVE', [0, 1], 'WORKSHEET')
    expect(down?.get('atas')?.y).toBe(4)
    expect(down?.get('bawah')?.y).toBe(0)
    const up = down && nudge(down, 'atas', 'MOVE', [0, -1], 'WORKSHEET')
    expect(up?.get('atas')?.y).toBe(0)
  })

  it('says when there is nowhere to go', () => {
    expect(nudge(boxes(), 'atas', 'MOVE', [-1, 0], 'WORKSHEET')).toBeNull()
    expect(nudge(boxes(), 'kanan', 'SIZE', [1, 0], 'WORKSHEET')).toBeNull()
    expect(nudge(boxes(), 'bawah', 'MOVE', [0, 1], 'WORKSHEET')).toBeNull()
  })
})
