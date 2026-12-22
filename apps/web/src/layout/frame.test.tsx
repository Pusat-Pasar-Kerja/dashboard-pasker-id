import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EmbedPage } from '../pages/EmbedPage'
import { renderPages } from '../test/render'
import { PublicFrame, PublicSiteLayout } from './PublicSiteLayout'

const pages = [
  {
    element: <PublicFrame />,
    children: [
      {
        path: '/',
        element: (
          <PublicSiteLayout>
            <h1>Satu</h1>
            <Link to="/?urut=baru">Urutkan</Link>
            <Link to="/dua">Ke Halaman Dua</Link>
          </PublicSiteLayout>
        ),
      },
      {
        path: '/dua',
        element: (
          <PublicSiteLayout>
            <h1>Dua</h1>
            <Link to="/#bagian">Ke Bagian</Link>
          </PublicSiteLayout>
        ),
      },
    ],
  },
]

describe('the frame of the public pages', () => {
  let scrolled: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    scrolled = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  })
  afterEach(() => scrolled.mockRestore())

  it('stays in place from page to page: one header, one menu, one footer', async () => {
    renderPages(pages)
    expect(await screen.findByRole('heading', { name: 'Satu' })).toBeInTheDocument()
    const header = screen.getByRole('banner')
    const footer = screen.getByRole('contentinfo')
    expect(screen.getAllByRole('main')).toHaveLength(1)

    await userEvent.click(screen.getByRole('link', { name: 'Ke Halaman Dua' }))
    expect(await screen.findByRole('heading', { name: 'Dua' })).toBeInTheDocument()
    // The very same header and footer: only the page itself was changed.
    expect(screen.getByRole('banner')).toBe(header)
    expect(screen.getByRole('contentinfo')).toBe(footer)
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })

  it('starts a new page at the top at once, and keeps the place on the same page', async () => {
    renderPages(pages)
    await userEvent.click(await screen.findByRole('link', { name: 'Urutkan' }))
    expect(scrolled).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('link', { name: 'Ke Halaman Dua' }))
    expect(await screen.findByRole('heading', { name: 'Dua' })).toBeInTheDocument()
    expect(scrolled).toHaveBeenCalledTimes(1)
    expect(scrolled).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' })

    // An address with #part goes to that part instead.
    await userEvent.click(screen.getByRole('link', { name: 'Ke Bagian' }))
    expect(await screen.findByRole('heading', { name: 'Satu' })).toBeInTheDocument()
    expect(scrolled).toHaveBeenCalledTimes(1)
  })

  it('brings its own header and footer on a page outside the frame', async () => {
    renderPages([
      {
        path: '/',
        element: (
          <PublicSiteLayout>
            <h1>Sendiri</h1>
          </PublicSiteLayout>
        ),
      },
    ])
    expect(await screen.findByRole('heading', { name: 'Sendiri' })).toBeInTheDocument()
    expect(screen.getAllByRole('banner')).toHaveLength(1)
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1)
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })
})

describe('a dashboard inside another website', () => {
  it('keeps no room for a scroll bar while it is shown', () => {
    const { unmount } = renderPages([{ path: '/embed/:slug', element: <EmbedPage /> }], {
      at: '/embed/contoh',
      source: { getShare: () => new Promise(() => undefined) },
    })
    expect(document.documentElement).toHaveAttribute('data-embed')
    unmount()
    expect(document.documentElement).not.toHaveAttribute('data-embed')
  })
})
