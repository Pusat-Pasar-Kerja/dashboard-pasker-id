import { act, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeDetails, useExitRef, type Overlay } from './exit'
import { EXIT_MS } from './use-presence'

function Box({ open, overlay }: { open: boolean; overlay?: Overlay }) {
  const ref = useExitRef<HTMLDivElement>({ overlay })
  return (
    <section>
      {open && (
        <div ref={ref} id="kotak" className="animate-pop-in">
          <input name="nama" defaultValue="" />
          Pesan
        </div>
      )}
    </section>
  )
}

describe('closing copies', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.reduceMotion
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('leaves a still copy that plays the closing animation, then goes', () => {
    const { container, rerender } = render(<Box open />)
    const input = container.querySelector('input')!
    input.value = 'Bu Sri'
    rerender(<Box open={false} />)

    const copy = container.querySelector<HTMLElement>('[data-closing]')!
    expect(copy).toHaveTextContent('Pesan')
    expect(copy).toHaveAttribute('aria-hidden', 'true')
    expect(copy.inert).toBe(true)
    // Never found by id, never part of a form; what was typed stays visible.
    expect(container.querySelector('#kotak')).toBeNull()
    const copied = copy.querySelector('input')!
    expect(copied).not.toHaveAttribute('name')
    expect(copied).toBeDisabled()
    expect(copied.value).toBe('Bu Sri')

    act(() => vi.advanceTimersByTime(EXIT_MS))
    expect(container.querySelector('[data-closing]')).toBeNull()
  })

  it('closes a dialog that holds a chosen file, with no file in its copy', () => {
    // "Unggah dan Pakai" closes the picture dialog while its field still holds the file.
    function Upload({ open }: { open: boolean }) {
      const ref = useExitRef<HTMLDivElement>()
      return (
        <section>
          {open && (
            <div ref={ref}>
              <input type="file" aria-label="Berkas Gambar" />
              Pilih Gambar
            </div>
          )}
        </section>
      )
    }
    const { container, rerender } = render(<Upload open />)
    const field = container.querySelector('input')!
    Object.defineProperty(field, 'value', { get: () => 'C:\\fakepath\\spanduk.jpg' })
    rerender(<Upload open={false} />)

    const copy = container.querySelector<HTMLElement>('[data-closing]')
    expect(copy).toHaveTextContent('Pilih Gambar')
    expect(copy?.querySelector('input')?.value).toBe('')
  })

  it('keeps a closing page where it was on screen, under the header', () => {
    const { container, rerender } = render(<Box open overlay="fixed" />)
    const box = container.querySelector<HTMLElement>('#kotak')!
    // A page scrolled down: its top is above the window.
    box.getBoundingClientRect = () => new DOMRect(16, -1125, 900, 2000)
    rerender(<Box open={false} overlay="fixed" />)

    const copy = container.querySelector<HTMLElement>('[data-closing]')!
    expect(copy.style.position).toBe('fixed')
    expect(copy.style.top).toBe('-1125px')
    expect(copy.style.left).toBe('16px')
    expect(copy.style.width).toBe('900px')
    expect(copy.style.zIndex).toBe('20')
  })

  it('leaves no copy when a mounted element is only attached again', async () => {
    // Development mode attaches every ref twice on mount; the page is still there.
    const { container } = render(
      <StrictMode>
        <Box open overlay="fixed" />
      </StrictMode>,
    )
    await act(async () => {
      await Promise.resolve()
    })
    expect(container.querySelector('#kotak')).not.toBeNull()
    expect(container.querySelector('[data-closing]')).toBeNull()
  })

  it('leaves nothing behind with reduced motion', () => {
    document.documentElement.dataset.reduceMotion = 'on'
    const { container, rerender } = render(<Box open />)
    rerender(<Box open={false} />)
    expect(container.querySelector('[data-closing]')).toBeNull()
  })

  it('closes a menu after its closing animation', () => {
    const details = document.createElement('details')
    details.open = true
    closeDetails(details)
    expect(details.open).toBe(true)
    expect(details.dataset.closing).toBe('')
    act(() => vi.advanceTimersByTime(EXIT_MS))
    expect(details.open).toBe(false)
    expect(details.dataset.closing).toBeUndefined()
  })
})
