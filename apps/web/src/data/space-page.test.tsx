import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderPages } from '../test/render'
import { SpacePage } from './SpacePage'

describe('a workspace page while its workspace loads', () => {
  it('shows the shape of its header first, so the title does not jump', async () => {
    renderPages([{ path: '/ruang/:code', element: <SpacePage>{() => <h1>Data</h1>}</SpacePage> }], {
      at: '/ruang/contoh',
      source: { getWorkspace: () => new Promise(() => {}) },
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Memuat')
    expect(screen.getByTestId('header-skeleton')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })
})
