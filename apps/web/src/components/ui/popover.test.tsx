import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ActionMenu } from './Popover'

/** jsdom lays nothing out: a button 40 px high at this height, and a menu of 300 px. */
const openMenuAt = async (top: number) => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ x: 400, y: top, width: 40, height: 40 }),
  )
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300)
  render(
    <ActionMenu
      label="Unduh"
      trigger={(props) => (
        <button type="button" {...props}>
          Unduh
        </button>
      )}
      actions={[{ label: 'Gambar (PNG)', onSelect: () => undefined }]}
    />,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Unduh' }))
  return screen.getByRole('group', { name: 'Unduh' })
}

describe('where a menu opens', () => {
  afterEach(() => vi.restoreAllMocks())

  it('opens under its button', async () => {
    expect(await openMenuAt(100)).toHaveClass('top-full')
  })

  it('opens upwards low in the window, where its last choices would not show', async () => {
    expect(window.innerHeight).toBe(768)
    expect(await openMenuAt(600)).toHaveClass('bottom-full')
  })

  it('stays under its button when there is no room above either', async () => {
    vi.stubGlobal('innerHeight', 420)
    expect(await openMenuAt(200)).toHaveClass('top-full')
    vi.unstubAllGlobals()
  })
})
