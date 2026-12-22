import { LOCALES, type RowRequestDto } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { rowRequest } from '../data/test-kit'
import { resources } from '../i18n'
import { ApiClientError } from '../services/api-client'
import type { DataSource } from '../services/data-source'
import { renderPages } from '../test/render'
import { expectSoundPage } from '../test/sound-page'
import { RowRequestsPage } from './admin/RowRequestsPage'
import { MyRequestsPage } from './MyRequestsPage'

/** Made-up requests, one of each kind an administrator meets. */
const ADMIN = { id: '2', display_name: 'Admin Contoh' }
const decided = { decided_by: ADMIN, decided_at: '2026-12-21T04:00:00.000Z' }
const people = rowRequest({
  id: '71',
  dataset: { id: '6', name: 'Pencaker Contoh', is_people: true },
  filters_text: null,
  filters: [],
  level: 'FULL',
  rows: 320,
  origin: 'Rekap Pencaker Contoh',
  // Read straight from a source table with NIK and names.
  has_identity: true,
})
const ready = rowRequest({
  id: '72',
  status: 'READY',
  ...decided,
  file_bytes: 204_800,
  ready_at: '2026-12-21T04:05:00.000Z',
  expires_at: '2026-12-28T04:05:00.000Z',
  downloads: 2,
})
const failed = rowRequest({
  id: '73',
  status: 'FAILED',
  ...decided,
  failure: 'SOURCE_UNREACHABLE',
})
const rejected = rowRequest({
  id: '74',
  status: 'REJECTED',
  ...decided,
  note: 'Tambahkan nomor surat permintaannya.',
})
const expired = rowRequest({
  id: '75',
  status: 'EXPIRED',
  ...decided,
  file_bytes: 204_800,
  ready_at: '2026-12-01T04:05:00.000Z',
  expires_at: '2026-12-08T04:05:00.000Z',
  downloads: 1,
})

const show = (page: ReactNode, source: Partial<DataSource>, locale: 'id' | 'en' = 'id') => {
  const user = userEvent.setup()
  return { user, ...renderPages([{ path: '/', element: page }], { source, locale }) }
}
const card = (heading: string, at = 0) =>
  screen.getAllByRole('heading', { level: 2, name: heading })[at]?.closest('li') as HTMLElement

describe('download requests for administrators', () => {
  it('lists the waiting ones first, with what is needed to decide', async () => {
    show(<RowRequestsPage />, {
      listRowRequests: () => Promise.resolve([people, rowRequest(), ready, failed, expired]),
    })
    // The first card, not the first step of the trail above the title.
    const [heading] = await screen.findAllByRole('heading', { level: 2 })
    const first = heading?.closest('li') as HTMLElement
    expect(within(first).getByRole('heading', { name: 'Pencaker Contoh' })).toBeInTheDocument()
    expect(within(first).getByText('Menunggu Keputusan')).toBeInTheDocument()
    expect(within(first).getByText('Tingkat 2')).toBeInTheDocument()
    expect(within(first).getByText('Pembaca Contoh (pembaca@example.test)')).toBeInTheDocument()
    expect(within(first).getByText('Bahan rapat evaluasi wilayah Januari')).toBeInTheDocument()
    expect(within(first).getByText('Semua baris, tanpa filter.')).toBeInTheDocument()
    expect(within(first).getByText('Rekap Pencaker Contoh')).toBeInTheDocument()
    expect(within(first).getByText('320 baris')).toBeInTheDocument()
    expect(within(first).getByText('21 Des 2026, 10.00 WIB')).toBeInTheDocument()

    const masked = card('Lowongan Contoh')
    expect(within(masked).getByText('Provinsi: Bali')).toBeInTheDocument()
    // The level only matters for data about people.
    expect(within(masked).queryByText('Tingkat 1')).not.toBeInTheDocument()

    const file = card('Lowongan Contoh', 1)
    expect(
      within(file).getByText(
        'Disetujui oleh Admin Contoh. Berkasnya bisa diunduh pengaju sampai 28 Des 2026, 11.05 WIB.',
      ),
    ).toBeInTheDocument()
    expect(within(file).getByText('200 KB')).toBeInTheDocument()
    expect(within(file).getByText('2 kali')).toBeInTheDocument()
    expect(within(file).queryByRole('button')).not.toBeInTheDocument()

    const gone = card('Lowongan Contoh', 3)
    expect(within(gone).getByText('Berkasnya sudah dihapus otomatis.')).toBeInTheDocument()
    expect(within(gone).getByText('8 Des 2026, 11.05 WIB')).toBeInTheDocument()
    expectSoundPage()
  })

  it('includes real NIK and names only when ticked, for level 2 on data about people', async () => {
    let list: RowRequestDto[] = [people]
    const decideRowRequest = vi
      .fn<DataSource['decideRowRequest']>()
      .mockImplementation((_id, input) => {
        list = [
          {
            ...people,
            status: 'BUILDING',
            real_identity: input.real_identity ?? false,
            ...decided,
          },
        ]
        return Promise.resolve(list[0] as RowRequestDto)
      })
    const { user } = show(<RowRequestsPage />, {
      listRowRequests: () => Promise.resolve(list),
      decideRowRequest,
    })
    await user.click(await screen.findByRole('button', { name: 'Setujui' }))
    const dialog = screen.getByRole('dialog', { name: 'Setujui unduhan Pencaker Contoh?' })
    expect(
      within(dialog).getByText(
        'Berkas berisi 320 baris segera disiapkan. Hanya Pembaca Contoh yang bisa mengunduhnya, sampai 7 hari setelah siap.',
      ),
    ).toBeInTheDocument()
    const real = within(dialog).getByRole('checkbox', { name: /^Sertakan NIK dan Nama Asli/ })
    expect(real).not.toBeChecked()
    await user.click(real)
    await user.click(within(dialog).getByRole('button', { name: 'Setujui' }))
    expect(decideRowRequest).toHaveBeenCalledWith('71', { approve: true, real_identity: true })
    expect(
      await screen.findByText('Pengajuan disetujui. Berkasnya sedang disiapkan.'),
    ).toBeInTheDocument()
    expect(await screen.findByText('Sedang Disiapkan')).toBeInTheDocument()
    expect(screen.getByText('Dengan NIK dan Nama Asli')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('offers no NIK and names for level 1 or for data without people', async () => {
    const decideRowRequest = vi
      .fn<DataSource['decideRowRequest']>()
      .mockResolvedValue(rowRequest({ status: 'BUILDING' }))
    const { user } = show(<RowRequestsPage />, {
      listRowRequests: () => Promise.resolve([rowRequest()]),
      decideRowRequest,
    })
    await user.click(await screen.findByRole('button', { name: 'Setujui' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Setujui' }))
    expect(decideRowRequest).toHaveBeenCalledWith('70', { approve: true, real_identity: false })
  })

  it('offers no NIK and names for level 2 on people data that is only a copy', async () => {
    const decideRowRequest = vi
      .fn<DataSource['decideRowRequest']>()
      .mockResolvedValue({ ...people, status: 'BUILDING', ...decided })
    const { user } = show(<RowRequestsPage />, {
      // A copy of the data never keeps NIK or names, so a tick would change nothing.
      listRowRequests: () => Promise.resolve([{ ...people, has_identity: false }]),
      decideRowRequest,
    })
    await user.click(await screen.findByRole('button', { name: 'Setujui' }))
    const dialog = screen.getByRole('dialog', { name: 'Setujui unduhan Pencaker Contoh?' })
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Setujui' }))
    expect(decideRowRequest).toHaveBeenCalledWith('71', { approve: true, real_identity: false })
  })

  it('turns a request down only with a note for the requester', async () => {
    const decideRowRequest = vi.fn<DataSource['decideRowRequest']>().mockResolvedValue(rejected)
    const { user } = show(<RowRequestsPage />, {
      listRowRequests: () => Promise.resolve([rowRequest()]),
      decideRowRequest,
    })
    await user.click(await screen.findByRole('button', { name: 'Tolak' }))
    const dialog = screen.getByRole('dialog', { name: 'Tolak unduhan Lowongan Contoh?' })
    expect(
      within(dialog).getByText('Pengaju membaca catatan ini di halaman Pengajuan Saya.'),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Tolak' }))
    expect(
      within(dialog).getByText('Tulis alasannya supaya pengaju tahu apa yang perlu diubah.'),
    ).toBeInTheDocument()
    expect(decideRowRequest).not.toHaveBeenCalled()

    await user.type(
      within(dialog).getByRole('textbox', { name: /^Catatan/ }),
      '  Tambahkan nomor surat permintaannya.  ',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Tolak' }))
    expect(decideRowRequest).toHaveBeenCalledWith('70', {
      approve: false,
      note: 'Tambahkan nomor surat permintaannya.',
    })
    expect(await screen.findByText('Pengajuan ditolak.')).toBeInTheDocument()
  })

  it('keeps the reason in view when somebody else answered first', async () => {
    const listRowRequests = vi
      .fn<DataSource['listRowRequests']>()
      .mockResolvedValueOnce([rowRequest()])
      .mockResolvedValue([rowRequest({ status: 'CANCELLED' })])
    const decideRowRequest = vi
      .fn<DataSource['decideRowRequest']>()
      .mockRejectedValue(
        new ApiClientError(422, 'VALIDATION_ERROR', 'Invalid', null, [
          { field: 'status', message: 'NOT_WAITING' },
        ]),
      )
    const { user } = show(<RowRequestsPage />, { listRowRequests, decideRowRequest })
    await user.click(await screen.findByRole('button', { name: 'Setujui' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Setujui' }))
    expect(
      await within(dialog).findByText(/Pengajuan ini sudah tidak menunggu keputusan/),
    ).toBeInTheDocument()
    expect(listRowRequests).toHaveBeenCalledTimes(1)

    await user.click(within(dialog).getByRole('button', { name: 'Batal' }))
    expect(await screen.findByText('Dibatalkan oleh pengajunya.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Setujui' })).not.toBeInTheDocument()
  })

  it('prepares a failed file again', async () => {
    const retryRowRequest = vi
      .fn<DataSource['retryRowRequest']>()
      .mockResolvedValue({ ...failed, status: 'BUILDING' })
    const { user } = show(<RowRequestsPage />, {
      listRowRequests: () => Promise.resolve([failed]),
      retryRowRequest,
    })
    expect(
      await screen.findByText(/Disetujui oleh Admin Contoh, tetapi berkasnya gagal disiapkan/),
    ).toBeInTheDocument()
    // The reason, so the administrator knows whether trying again can help.
    expect(screen.getByText('Database sumber tidak bisa dihubungi.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Coba Lagi' }))
    expect(retryRowRequest).toHaveBeenCalledWith('73')
    expect(await screen.findByText('Berkasnya disiapkan lagi.')).toBeInTheDocument()
  })

  it('says when nothing has been asked for, and when the list could not be read', async () => {
    show(<RowRequestsPage />, { listRowRequests: () => Promise.resolve([]) })
    expect(await screen.findByText('Belum Ada Pengajuan')).toBeInTheDocument()
    expectSoundPage()
  })

  it('offers to try again when the list could not be read', async () => {
    show(<RowRequestsPage />, {
      listRowRequests: () => Promise.reject(new ApiClientError(500, 'INTERNAL_ERROR', 'x', null)),
    })
    expect(await screen.findByRole('button', { name: 'Coba Lagi' })).toBeInTheDocument()
  })
})

describe('the requests of one person', () => {
  const mine = [
    rowRequest(),
    { ...rejected },
    rowRequest({ id: '76', status: 'CANCELLED' }),
    rowRequest({ id: '77', status: 'BUILDING', ...decided }),
    { ...ready, can_download: true },
    failed,
    expired,
  ]
  const fileUrl = (id: string) => `/api/v1/row-requests/${id}/file`

  it('say in words where each one stands', async () => {
    show(<MyRequestsPage />, {
      listMyRowRequests: () => Promise.resolve(mine),
      rowRequestFileUrl: fileUrl,
    })
    expect(
      await screen.findByText(
        'Menunggu keputusan Admin. Selama belum diputuskan, pengajuan ini bisa dibatalkan.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Admin menolak pengajuan ini.')).toBeInTheDocument()
    expect(screen.getByText('Tambahkan nomor surat permintaannya.')).toBeInTheDocument()
    expect(screen.getByText('Anda membatalkan pengajuan ini.')).toBeInTheDocument()
    expect(screen.getByText(/Berkasnya sedang disiapkan, dan halaman ini/)).toBeInTheDocument()
    expect(
      screen.getByText(
        'Berkasnya siap. Unduh sebelum 28 Des 2026, 11.05 WIB; setelah itu berkasnya dihapus otomatis.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText(/Berkasnya gagal disiapkan. Admin bisa/)).toBeInTheDocument()
    expect(screen.getByText(/Berkasnya sudah dihapus otomatis. Ajukan lagi/)).toBeInTheDocument()

    // Only the ready file downloads, and only a waiting request can be cancelled.
    expect(screen.getByRole('link', { name: 'Unduh Berkas' })).toHaveAttribute(
      'href',
      '/api/v1/row-requests/72/file',
    )
    expect(screen.getAllByRole('button', { name: 'Batalkan Pengajuan' })).toHaveLength(1)
    // A person's own list does not name the requester.
    expect(screen.queryByText(/pembaca@example.test/)).not.toBeInTheDocument()
    expectSoundPage()
  })

  it('cancels a waiting request after asking', async () => {
    let list = [rowRequest()]
    const cancelRowRequest = vi.fn<DataSource['cancelRowRequest']>().mockImplementation(() => {
      list = [rowRequest({ status: 'CANCELLED' })]
      return Promise.resolve(list[0] as RowRequestDto)
    })
    const { user } = show(<MyRequestsPage />, {
      listMyRowRequests: () => Promise.resolve(list),
      cancelRowRequest,
      rowRequestFileUrl: fileUrl,
    })
    await user.click(await screen.findByRole('button', { name: 'Batalkan Pengajuan' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Batalkan pengajuan ini?' })
    await user.click(within(dialog).getByRole('button', { name: 'Batalkan Pengajuan' }))
    expect(cancelRowRequest).toHaveBeenCalledWith('70')
    expect(await screen.findByText('Pengajuan dibatalkan.')).toBeInTheDocument()
    expect(await screen.findByText('Anda membatalkan pengajuan ini.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })

  it('says why a download link came back without a file', async () => {
    renderPages([{ path: '/', element: <MyRequestsPage /> }], {
      at: '/?galat=FILE_GONE',
      source: { listMyRowRequests: () => Promise.resolve([expired]) },
    })
    expect(
      await screen.findByText(/Berkas itu sudah tidak ada, mungkin karena sudah lewat 7 hari/),
    ).toBeInTheDocument()
    expectSoundPage()
  })

  it('ignores a reason it does not know', async () => {
    renderPages([{ path: '/', element: <MyRequestsPage /> }], {
      at: '/?galat=APA_SAJA',
      source: { listMyRowRequests: () => Promise.resolve([expired]) },
    })
    expect(await screen.findByText(/Berkasnya sudah dihapus otomatis/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('tells where requests come from while there are none', async () => {
    show(<MyRequestsPage />, { listMyRowRequests: () => Promise.resolve([]) })
    expect(await screen.findByText('Belum Ada Pengajuan')).toBeInTheDocument()
    expect(
      screen.getByText('Ajukan unduhan dari baris rinci di halaman data. Hasilnya tampil di sini.'),
    ).toBeInTheDocument()
    expectSoundPage()
  })
})

describe.each(LOCALES)('both request pages (%s)', (locale) => {
  it('are complete in this language', async () => {
    const texts = resources[locale].common
    show(<RowRequestsPage />, { listRowRequests: () => Promise.resolve([people, ready]) }, locale)
    expect(await screen.findByText(texts.data.rowRequest.status.WAITING)).toBeInTheDocument()
    expectSoundPage()
  })

  it('show one person their own in this language', async () => {
    const texts = resources[locale].common
    show(
      <MyRequestsPage />,
      {
        listMyRowRequests: () => Promise.resolve([rejected, { ...ready, can_download: true }]),
        rowRequestFileUrl: (id) => `/api/v1/row-requests/${id}/file`,
      },
      locale,
    )
    expect(await screen.findByText(texts.pages.myRequests.download)).toBeInTheDocument()
    expectSoundPage()
  })
})
