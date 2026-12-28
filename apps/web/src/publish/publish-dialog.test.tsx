import type { ContentDetail, DashboardBundle } from '@dashboard/shared'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { dashboard } from '../test/board'
import { renderPages } from '../test/render'
import { PublishDialog } from './PublishDialog'

/** A made-up dashboard whose newest version 3 is the one the public sees. */
const detail = (
  more: Partial<ContentDetail<DashboardBundle>> = {},
): ContentDetail<DashboardBundle> => ({
  id: '12',
  kind: 'DASHBOARD',
  workspace_id: '1',
  bundle: dashboard(),
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  updated_by: null,
  can_edit: true,
  share: null,
  stamps: {},
  visibility_code: 'PUBLIC',
  current_version: 3,
  published_version: 3,
  published_at: '2026-12-02T03:00:00.000Z',
  pending: null,
  rejected: null,
  ...more,
})

function open(shown: ContentDetail<DashboardBundle>) {
  const requestPublish = vi.fn(() => Promise.resolve(shown))
  renderPages(
    [
      {
        path: '/',
        element: (
          <PublishDialog code="CONTOH" detail={shown} isAdmin={false} open onClose={vi.fn()} />
        ),
      },
    ],
    { source: { requestPublish } },
  )
  return { requestPublish, user: userEvent.setup() }
}

describe('the publishing dialog', () => {
  it('has nothing to ask while the public sees the newest version', () => {
    open(detail())
    expect(screen.getByText('Sudah Tayang untuk Publik')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Ajukan Tayang' })).toBeNull()
    expect(screen.queryByText('Ada Perubahan Baru')).toBeNull()
  })

  it('asks again once a column of the data changed after the newest version', async () => {
    const { requestPublish, user } = open(detail({ changed_since_version: true }))
    expect(screen.getByText('Ada Perubahan Baru')).toBeVisible()
    expect(screen.getByText(/^Kolom di datanya berubah sesudah versi 3/)).toBeVisible()
    expect(screen.queryByText('Sudah Tayang untuk Publik')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ajukan Tayang' }))
    await waitFor(() =>
      expect(requestPublish).toHaveBeenCalledWith('CONTOH', 'DASHBOARD', '12', ''),
    )
  })
})
