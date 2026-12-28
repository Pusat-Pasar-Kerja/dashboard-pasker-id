import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { count, dashboard, publicDashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'
import { EmbedPage } from './EmbedPage'

/** A dashboard inside another website, often on a phone. Made-up dashboard only. */

onALaptop()

describe('the foot of an embedded dashboard', () => {
  it('gives both of its links room for a thumb', async () => {
    const bundle = dashboard()
    renderPages([{ path: '/embed/:slug', element: <EmbedPage /> }], {
      at: '/embed/lowongan-contoh',
      source: {
        getShare: () => Promise.resolve(publicDashboard({ bundle })),
        askShare: (_slug, body) => Promise.resolve(count(bundle, body)),
        countUse: () => Promise.resolve(undefined),
      },
    })
    const home = await screen.findByRole('link', {
      name: 'DashBoard oleh Pasker ID, buka situsnya di tab baru',
    })
    expect(home).toHaveClass('min-h-11')
    expect(screen.getByRole('link', { name: 'Buka Halaman Penuh' })).toHaveClass('min-h-11')
  })
})

describe('an embed set to Muat Semua', () => {
  it('shows the whole dashboard inside a box that can shrink it', async () => {
    const bundle = dashboard()
    const share = publicDashboard({ bundle })
    renderPages([{ path: '/embed/:slug', element: <EmbedPage /> }], {
      at: '/embed/lowongan-contoh',
      source: {
        getShare: () => Promise.resolve({ ...share, sizing: { ...share.sizing, fit: 'FIT' } }),
        askShare: (_slug, body) => Promise.resolve(count(bundle, body)),
        countUse: () => Promise.resolve(undefined),
      },
    })
    expect(await screen.findByRole('link', { name: 'Buka Halaman Penuh' })).toBeInTheDocument()
    const box = document.querySelector('[data-fit]')
    expect(box).not.toBeNull()
    // Everything fits here, so it stays at full size and comes into sight.
    expect(box).toHaveAttribute('data-fit', '1')
    await waitFor(() =>
      expect(box?.firstElementChild?.firstElementChild).toHaveClass('opacity-100'),
    )
  })
})
