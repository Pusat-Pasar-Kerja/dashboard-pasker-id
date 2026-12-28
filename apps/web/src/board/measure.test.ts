import { afterEach, describe, expect, it, vi } from 'vitest'
import { layoutHeight } from './measure'

/** An element drawn `drawn` wide and high on screen, laid out `laid` pixels wide. */
function element(drawn: { width: number; height: number }, laid: number): HTMLElement {
  const node = document.createElement('div')
  vi.spyOn(node, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ x: 0, y: 0, width: drawn.width, height: drawn.height }),
  )
  vi.spyOn(node, 'offsetWidth', 'get').mockReturnValue(laid)
  return node
}

describe('the height a card needs', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('is the height on screen when nothing around it is shrunk', () => {
    expect(layoutHeight(element({ width: 600, height: 412.4 }, 600))).toBe(412.4)
  })

  it('is the full height inside an embed shrunk to fit its frame', () => {
    // Muat Semua drew the page at 0.4: the canvas still lays it out at full size.
    expect(layoutHeight(element({ width: 240, height: 160 }, 600))).toBeCloseTo(400)
  })

  it('does not take whole-pixel rounding for a shrink', () => {
    expect(layoutHeight(element({ width: 600.4, height: 300.6 }, 600))).toBe(300.6)
  })

  it('stays the height on screen for something laid out without width', () => {
    expect(layoutHeight(element({ width: 0, height: 0 }, 0))).toBe(0)
  })
})
