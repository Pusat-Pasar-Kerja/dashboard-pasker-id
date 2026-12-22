import type { DatasetListItem, RowsPage } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ApiClientError } from '../../services/api-client'
import type { DataSource } from '../../services/data-source'
import { listItem, person, rowRequest, rowsPage, showPage } from '../test-kit'
import { RowsView } from './RowsView'

/** Made-up rows of a live table: NIK and names are kept back until level 2 opens them. */
const NIK = '90000000000000000001'
const NAME = '90000000000000000002'
const PROVINCE = '90000000000000000003'
const live = (revealed: boolean): RowsPage =>
  rowsPage({
    columns: [
      { id: NIK, label: 'NIK', label_en: null, type: 'TEXT', format: {} },
      { id: NAME, label: 'Nama', label_en: null, type: 'TEXT', format: {} },
      { id: PROVINCE, label: 'Provinsi', label_en: null, type: 'TEXT', format: {} },
    ],
    rows: revealed ? [['CONTOH-0001', 'Nama Contoh', 'Bali']] : [[null, null, 'Bali']],
    total: 1,
    level: 'FULL',
    hidden_identity: revealed ? [] : [NIK, NAME],
    revealed,
    sortable: false,
    has_identity: true,
  })

/** The same people, from a copy of the data: it never keeps NIK or names. */
const copy = () => rowsPage({ level: 'FULL', has_identity: false })

const show = (
  answers: Partial<DataSource>,
  { admin = false, ...data }: Partial<DatasetListItem> & { admin?: boolean } = {},
) =>
  showPage(
    '/ruang/:code/data/:id',
    <RowsView code="CONTOH" dataset={listItem(data)} />,
    '/ruang/CONTOH/data/5',
    { getCurrentUser: () => Promise.resolve(person(admin)), ...answers },
    { elsewhere: ['/pengajuan-saya'] },
  )

describe('how much of the rows a person sees', () => {
  it('keeps NIK and names behind a switch at level 2, and logs every opening', async () => {
    const getRows = vi
      .fn<DataSource['getRows']>()
      .mockImplementation((_code, _id, input) => Promise.resolve(live(input.reveal === true)))
    const { user } = show({ getRows }, { is_people: true })
    const table = await screen.findByRole('table', { name: 'Baris rinci Lowongan Contoh' })
    expect(screen.getByText('Tingkat 2')).toBeInTheDocument()
    expect(
      screen.getByText('Anda melihat semua baris tanpa disamarkan. Setiap pembukaan tercatat.'),
    ).toBeInTheDocument()
    expect(
      within(table).getByRole('columnheader', { name: 'NIK (disembunyikan)' }),
    ).toBeInTheDocument()
    // Hidden columns cannot be filtered on: a search would tell what is in them.
    const column = screen.getByRole('combobox', { name: /^Kolom/ })
    expect(
      within(column)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Provinsi'])
    // Read straight from the source: in its own order, with no sorting buttons.
    expect(within(table).queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByText(/urutannya mengikuti sumbernya/)).toBeInTheDocument()

    const reveal = screen.getByRole('switch', { name: 'Tampilkan NIK dan Nama' })
    expect(reveal).toHaveAccessibleDescription(/Kolom NIK, Nama disembunyikan/)
    expect(getRows).toHaveBeenLastCalledWith('CONTOH', '5', {
      filters: [],
      sort: null,
      page: 1,
      page_size: 50,
    })
    await user.click(reveal)
    expect(await within(table).findByText('Nama Contoh')).toBeInTheDocument()
    expect(getRows.mock.lastCall?.[2]).toMatchObject({ reveal: true })
    expect(reveal).toHaveAccessibleDescription(/sedang ditampilkan/)

    // Once shown they can be filtered on; hidden again, that filter goes with them.
    await user.selectOptions(screen.getByRole('combobox', { name: /^Kolom/ }), NIK)
    await user.type(screen.getByRole('textbox', { name: /^Isi/ }), '0001')
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await waitFor(() =>
      expect(getRows.mock.lastCall?.[2]).toMatchObject({
        filters: [{ field: NIK, op: 'CONTAINS', values: ['0001'] }],
        reveal: true,
      }),
    )
    await user.click(reveal)
    await waitFor(() =>
      expect(getRows).toHaveBeenLastCalledWith('CONTOH', '5', {
        filters: [],
        sort: null,
        page: 1,
        page_size: 50,
      }),
    )
  })

  it('shows level 1 masked, without a switch', async () => {
    show(
      {
        getRows: () => Promise.resolve(rowsPage({ masked: true, withheld: 3, level: 'MASKED' })),
      },
      { is_people: true },
    )
    expect(await screen.findByText('Tingkat 1')).toBeInTheDocument()
    expect(screen.getByText(/Anda melihat baris yang disamarkan, tanpa NIK dan nama/)).toBeVisible()
    expect(screen.getByText(/3 orang tidak ditampilkan/)).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('tells an administrator that they see everything', async () => {
    show(
      { getRows: () => Promise.resolve(rowsPage({ level: 'FULL' })) },
      { is_people: true, admin: true },
    )
    expect(await screen.findByText('Admin')).toBeInTheDocument()
    expect(screen.getByText(/Admin melihat semua baris tanpa disamarkan/)).toBeInTheDocument()
  })

  it('leaves the level out where it changes nothing', async () => {
    show({ getRows: () => Promise.resolve(rowsPage()) })
    await screen.findByRole('table', { name: 'Baris rinci Lowongan Contoh' })
    expect(screen.queryByText('Tingkat 1')).not.toBeInTheDocument()
    // Rows from a copy of the data can be sorted.
    expect(screen.getByRole('button', { name: 'Provinsi' })).toBeInTheDocument()
  })

  it('says which filters the source table could not follow', async () => {
    show({ getRows: () => Promise.resolve(rowsPage({ ignored: ['Provinsi', 'Status'] })) })
    expect(
      await screen.findByText(
        /tidak bisa diterapkan ke tabel sumbernya, jadi tidak dipakai: Provinsi, Status\./,
      ),
    ).toBeInTheDocument()
  })

  it('names the rule that stops the rows, instead of only "no permission"', async () => {
    const refused = new ApiClientError(403, 'FORBIDDEN', 'No permission for detail rows.', null, [
      { field: 'rules', message: 'RULE_UNREADABLE|Provinsi' },
    ])
    show({ getRows: () => Promise.reject(refused) })
    expect(
      await screen.findByText(/Batas baris pada kolom Provinsi tidak bisa diterapkan/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Coba Lagi' })).toBeInTheDocument()
  })
})

describe('a file of the rows', () => {
  it('is asked for with a purpose, and an administrator decides', async () => {
    const getRows = vi.fn<DataSource['getRows']>().mockResolvedValue(rowsPage({ total: 1250 }))
    const requestRows = vi.fn<DataSource['requestRows']>().mockResolvedValue(rowRequest())
    const { user, router } = show({ getRows, requestRows })
    await user.type(await screen.findByRole('textbox', { name: /^Isi/ }), 'bali')
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await waitFor(() => expect(getRows).toHaveBeenCalledTimes(2))

    await user.click(screen.getByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog', { name: 'Ajukan Unduhan Lowongan Contoh' })
    expect(within(dialog).getByText('Provinsi berisi “bali”')).toBeInTheDocument()
    expect(within(dialog).getByText('1.250 baris')).toBeInTheDocument()
    expect(within(dialog).getByText(/Admin akan memutuskan pengajuan ini/)).toBeInTheDocument()
    expect(within(dialog).getByText(/dihapus otomatis/)).toBeInTheDocument()

    const purpose = within(dialog).getByRole('textbox', { name: /^Tujuan/ })
    await user.type(purpose, 'Rapat')
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(within(dialog).getByText('Terlalu pendek (minimal 10 karakter)')).toBeInTheDocument()
    expect(requestRows).not.toHaveBeenCalled()

    await user.type(purpose, ' evaluasi wilayah')
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(requestRows).toHaveBeenCalledWith('CONTOH', '5', {
      filters: [{ field: '51', op: 'CONTAINS', values: ['bali'] }],
      purpose: 'Rapat evaluasi wilayah',
    })
    const sent = await screen.findByRole('dialog', { name: 'Pengajuan Terkirim' })
    expect(within(sent).getByText(/menunggu keputusan Admin/)).toBeInTheDocument()
    await user.click(within(sent).getByRole('link', { name: 'Buka Pengajuan Saya' }))
    expect(router.state.location.pathname).toBe('/pengajuan-saya')
  })

  it('is approved at once for an administrator, without NIK and names unless ticked', async () => {
    const requestRows = vi
      .fn<DataSource['requestRows']>()
      .mockResolvedValue(rowRequest({ status: 'BUILDING' }))
    const { user } = show(
      { getRows: () => Promise.resolve(live(false)), requestRows },
      { is_people: true, admin: true },
    )
    await user.click(await screen.findByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Pengajuan Admin langsung disetujui/)).toBeInTheDocument()
    expect(within(dialog).getByText('Semua baris, tanpa filter.')).toBeInTheDocument()
    const real = within(dialog).getByRole('checkbox', { name: 'Sertakan NIK dan Nama Asli' })
    expect(real).not.toBeChecked()
    expect(real).toHaveAccessibleDescription(
      'Tanpa centang ini, NIK dan nama tidak ikut dalam berkas. Pilihan ini tercatat bersama pengajuannya.',
    )
    // The tick says what stays out, so it is not said twice.
    expect(
      within(dialog).queryByText('NIK dan nama tidak ikut dalam berkas.'),
    ).not.toBeInTheDocument()
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Tujuan/ }),
      'Verifikasi data penerima',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(requestRows).toHaveBeenCalledWith('CONTOH', '5', {
      filters: [],
      purpose: 'Verifikasi data penerima',
      real_identity: false,
    })
    const sent = await screen.findByRole('dialog', { name: 'Pengajuan Terkirim' })
    expect(within(sent).getByText(/berkasnya sedang disiapkan/)).toBeInTheDocument()
    await user.click(within(sent).getByRole('button', { name: 'Selesai' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('lets an administrator include real NIK and names in their own file', async () => {
    const requestRows = vi
      .fn<DataSource['requestRows']>()
      .mockResolvedValue(rowRequest({ status: 'BUILDING', real_identity: true }))
    const { user } = show(
      { getRows: () => Promise.resolve(live(false)), requestRows },
      { is_people: true, admin: true },
    )
    await user.click(await screen.findByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Sertakan NIK dan Nama Asli' }))
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Tujuan/ }),
      'Verifikasi data penerima bantuan',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(requestRows).toHaveBeenCalledWith('CONTOH', '5', {
      filters: [],
      purpose: 'Verifikasi data penerima bantuan',
      real_identity: true,
    })
    // The next request starts without the tick again.
    const sent = await screen.findByRole('dialog', { name: 'Pengajuan Terkirim' })
    await user.click(within(sent).getByRole('button', { name: 'Selesai' }))
    await user.click(screen.getByRole('button', { name: 'Ajukan Unduhan' }))
    expect(
      within(screen.getByRole('dialog')).getByRole('checkbox', {
        name: 'Sertakan NIK dan Nama Asli',
      }),
    ).not.toBeChecked()
  })

  it('offers an administrator no tick on data that is not about people', async () => {
    const requestRows = vi
      .fn<DataSource['requestRows']>()
      .mockResolvedValue(rowRequest({ status: 'BUILDING' }))
    const { user } = show(
      { getRows: () => Promise.resolve(live(false)), requestRows },
      { admin: true },
    )
    await user.click(await screen.findByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(within(dialog).getByText('NIK dan nama tidak ikut dalam berkas.')).toBeInTheDocument()
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Tujuan/ }),
      'Salinan lowongan untuk pemeriksaan',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(requestRows).toHaveBeenCalledWith('CONTOH', '5', {
      filters: [],
      purpose: 'Salinan lowongan untuk pemeriksaan',
    })
  })

  it('offers an administrator no tick on people data that is only a copy', async () => {
    const requestRows = vi
      .fn<DataSource['requestRows']>()
      .mockResolvedValue(rowRequest({ status: 'BUILDING' }))
    const { user } = show(
      { getRows: () => Promise.resolve(copy()), requestRows },
      { is_people: true, admin: true },
    )
    await user.click(await screen.findByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog')
    // A copy never keeps NIK or names, so a tick would change nothing in the file.
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(within(dialog).getByText('NIK dan nama tidak ikut dalam berkas.')).toBeInTheDocument()
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Tujuan/ }),
      'Salinan data penerima untuk pemeriksaan',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(requestRows).toHaveBeenCalledWith('CONTOH', '5', {
      filters: [],
      purpose: 'Salinan data penerima untuk pemeriksaan',
    })
  })

  it('promises level 2 no NIK and names from people data that is only a copy', async () => {
    const { user } = show({ getRows: () => Promise.resolve(copy()) }, { is_people: true })
    await user.click(await screen.findByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('NIK dan nama tidak ikut dalam berkas.')).toBeInTheDocument()
    expect(within(dialog).queryByText(/kecuali Admin mengizinkannya/)).not.toBeInTheDocument()
  })

  it('tells level 2 that NIK and names need the approval of an administrator', async () => {
    const requestRows = vi.fn<DataSource['requestRows']>().mockResolvedValue(rowRequest())
    const { user } = show(
      { getRows: () => Promise.resolve(live(false)), requestRows },
      { is_people: true },
    )
    await user.click(await screen.findByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).getByText(
        'NIK dan nama tidak ikut, kecuali Admin mengizinkannya saat menyetujui.',
      ),
    ).toBeInTheDocument()
    // Only the administrator who approves it can tick that.
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Tujuan/ }),
      'Verifikasi data penerima',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(requestRows).toHaveBeenCalledWith('CONTOH', '5', {
      filters: [],
      purpose: 'Verifikasi data penerima',
    })
  })

  it('shows what went wrong and keeps what was typed', async () => {
    const refused = new ApiClientError(409, 'CONFLICT', 'Gone', null, [
      { field: 'data', message: 'LIVE_TABLE_GONE: pencaker_contoh' },
    ])
    const requestRows = vi.fn<DataSource['requestRows']>().mockRejectedValue(refused)
    const { user } = show({ getRows: () => Promise.resolve(rowsPage()), requestRows })
    await user.click(await screen.findByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog')
    const purpose = within(dialog).getByRole('textbox', { name: /^Tujuan/ })
    await user.type(purpose, 'Bahan rapat evaluasi')
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(
      await within(dialog).findByText(/Tabel pencaker_contoh tidak ada di database sumber/),
    ).toBeInTheDocument()
    expect(purpose).toHaveValue('Bahan rapat evaluasi')
  })

  it('cannot be asked for when no row matches', async () => {
    show({ getRows: () => Promise.resolve(rowsPage({ rows: [], total: 0 })) })
    expect(await screen.findByRole('button', { name: 'Ajukan Unduhan' })).toBeDisabled()
  })
})
