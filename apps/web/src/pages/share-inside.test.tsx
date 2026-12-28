import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { person } from '../data/test-kit'
import { ApiClientError } from '../services/api-client'
import type { DataSource } from '../services/data-source'
import { renderPages } from '../test/render'
import { ShareInsidePage } from './ShareInsidePage'

/** "Masuk untuk Melihat Semua" under a public table: every row, in the workspace. */

function open(source: Partial<DataSource>) {
  return renderPages(
    [
      { path: '/lihat/:slug/semua', element: <ShareInsidePage /> },
      { path: '/lihat/:slug', element: <h1>Halaman Publik</h1> },
      { path: '/login', element: <h1>Halaman Masuk</h1> },
      { path: '/ruang/:code/dashboard/:id', element: <h1>Dashboard di Ruang Kerja</h1> },
    ],
    { at: '/lihat/lowongan-contoh/semua', source },
  )
}

describe('every row of a public table', () => {
  it('opens the same dashboard in the workspace of a member', async () => {
    const shareInside = vi
      .fn<DataSource['shareInside']>()
      .mockResolvedValue({ path: '/ruang/CONTOH/dashboard/12' })
    open({ getCurrentUser: () => Promise.resolve(person(false)), shareInside })
    expect(
      await screen.findByRole('heading', { name: 'Dashboard di Ruang Kerja' }),
    ).toBeInTheDocument()
    expect(shareInside).toHaveBeenCalledExactlyOnceWith('lowongan-contoh')
  })

  it('asks a visitor to sign in first, and comes back here after', async () => {
    const shareInside = vi.fn<DataSource['shareInside']>()
    const { address } = open({ getCurrentUser: () => Promise.resolve(null), shareInside })
    expect(await screen.findByRole('heading', { name: 'Halaman Masuk' })).toBeInTheDocument()
    expect(address()).toBe(`/login?next=${encodeURIComponent('/lihat/lowongan-contoh/semua')}`)
    expect(shareInside).not.toHaveBeenCalled()
  })

  it('tells someone outside the workspace whom to ask, and leads back', async () => {
    open({
      getCurrentUser: () => Promise.resolve(person(false)),
      shareInside: () =>
        Promise.reject(new ApiClientError(403, 'FORBIDDEN', 'Not a member.', null)),
    })
    expect(
      await screen.findByRole('heading', { name: 'Belum Menjadi Anggota Ruang Kerja' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Minta Admin menambahkan akun Anda/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Kembali ke Dashboard' })).toHaveAttribute(
      'href',
      '/lihat/lowongan-contoh',
    )
    expect(document.title).toBe('Belum Menjadi Anggota Ruang Kerja · DashBoard oleh Pasker ID')
  })
})
