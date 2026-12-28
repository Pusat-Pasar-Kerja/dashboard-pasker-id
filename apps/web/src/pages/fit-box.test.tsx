import { render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FitBox } from './FitBox'

/** The content's own height and the frame's, as a browser would measure them. */
function lay(content: number, frame: number) {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(content)
  vi.stubGlobal('innerHeight', frame)
  // jsdom has none; the box measures again on its timers anyway.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const box = () => document.querySelector('[data-fit]')
/** What the box scrolls over: the shrunk content's room, not its full height. */
const room = () => box()?.firstElementChild

describe('Muat Semua', () => {
  it('leaves no empty room to scroll into once the content is shrunk', async () => {
    lay(1800, 600)
    render(
      <FitBox>
        <p>Isi contoh</p>
      </FitBox>,
    )
    await waitFor(() => expect(box()).toHaveAttribute('data-fit', '0.333'), { timeout: 10_000 })
    expect(room()).toHaveStyle({ height: '100%', overflow: 'hidden' })
  })

  it('scrolls only as far as the shrunk content reaches when the smallest size is too high', async () => {
    lay(5000, 600)
    render(
      <FitBox>
        <p>Isi contoh</p>
      </FitBox>,
    )
    await waitFor(() => expect(box()).toHaveAttribute('data-fit', '0.2'), { timeout: 10_000 })
    expect(room()).toHaveStyle({ height: '1000px', overflow: 'hidden' })
  })
})
