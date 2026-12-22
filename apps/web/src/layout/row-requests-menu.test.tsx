import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DataSource } from '../services/data-source'
import { person, renderPages } from '../test/render'
import { SidebarNav } from './SidebarNav'
import { UserMenu } from './UserMenu'

describe('the way to requests for files of detail rows', () => {
  it('counts the waiting ones in the administrators’ menu', async () => {
    const listRowRequests = vi.fn<DataSource['listRowRequests']>()
    renderPages([{ path: '/admin/*', element: <SidebarNav /> }], {
      at: '/admin/unduhan',
      source: {
        getAdminSummary: () =>
          Promise.resolve({
            pending_requests: 0,
            held_snapshots: 0,
            open_recovery: 0,
            waiting_row_requests: 2,
          }),
        listRowRequests,
      },
    })
    const link = await screen.findByRole('link', { name: /^Pengajuan Unduhan/ })
    await waitFor(() => expect(link).toHaveTextContent(/2 menunggu$/))
    expect(link).toHaveAttribute('href', '/admin/unduhan')
    expect(link).toHaveAttribute('aria-current', 'page')
    // The count comes with the summary; the list itself is not asked for.
    expect(listRowRequests).not.toHaveBeenCalled()
  })

  it('leads every signed-in person to their own requests', async () => {
    renderPages([{ path: '/', element: <UserMenu /> }], {
      source: { getCurrentUser: () => Promise.resolve(person()) },
    })
    await userEvent.setup().click(await screen.findByLabelText(/Sari Contoh/))
    expect(screen.getByRole('link', { name: 'Pengajuan Saya' })).toHaveAttribute(
      'href',
      '/pengajuan-saya',
    )
  })
})
