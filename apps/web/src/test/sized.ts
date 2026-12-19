import { afterAll, beforeAll, vi } from 'vitest'

/**
 * Dashboards lay themselves out for the width of their box, and jsdom gives every box the
 * width 0. With this, the tests of one file see a laptop.
 */
export function onALaptop(width = 1200, height = 400) {
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
}
