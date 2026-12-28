import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { person, renderPages } from '../test/render'
import { AppShell } from './AppShell'
import { SidebarNav } from './SidebarNav'

/** The public gallery, one step away from the work in a workspace. */

describe('the way to the gallery', () => {
  it('stands in the top bar of every workspace page, beside the guide', async () => {
    renderPages([{ path: '/ruang/:code/*', element: <AppShell /> }], {
      at: '/ruang/CONTOH/data',
      source: { getCurrentUser: () => Promise.resolve(person()) },
    })
    const bar = await screen.findByRole('banner')
    const gallery = within(bar).getByRole('link', { name: 'Galeri' })
    expect(gallery).toHaveAttribute('href', '/')
    // Too narrow for it on a phone: there it waits in the menu.
    expect(gallery).toHaveClass('hidden', 'sm:inline-flex', 'h-11')
    expect(within(bar).getByRole('link', { name: 'Panduan' })).toHaveAttribute('href', '/panduan')
  })

  it('waits in the menu of a phone, inside a workspace and in the administration', async () => {
    for (const at of ['/ruang/CONTOH/data', '/admin/pengajuan']) {
      const view = renderPages(
        [
          { path: '/ruang/:code/*', element: <SidebarNav code="CONTOH" /> },
          { path: '/admin/*', element: <SidebarNav /> },
        ],
        { at, source: { getCurrentUser: () => Promise.resolve(person()) } },
      )
      const gallery = await screen.findByRole('link', { name: 'Galeri' })
      expect(gallery).toHaveAttribute('href', '/')
      expect(gallery.closest('.sm\\:hidden')).not.toBeNull()
      expect(screen.getByRole('link', { name: 'Panduan' })).toHaveAttribute('href', '/panduan')
      view.unmount()
    }
  })
})
