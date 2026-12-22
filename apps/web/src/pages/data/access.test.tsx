import type {
  DatasetDetail,
  GrantDto,
  QueryResult,
  RuleDto,
  SourceTable,
  WorkspaceMemberDto,
} from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { dataset, person, showPage, space } from '../../data/test-kit'
import { ApiClientError } from '../../services/api-client'
import type { DataSource } from '../../services/data-source'
import { DatasetPage } from './DatasetPage'

const member: WorkspaceMemberDto = {
  user: {
    id: '8',
    display_name: 'Pembaca Contoh',
    email: 'pembaca@example.test',
    is_active: true,
    system_role: null,
  },
  role_code: 'VIEWER',
  joined_at: '2026-12-01T00:00:00.000Z',
}
const grant: GrantDto = {
  id: '30',
  user: { id: '8', display_name: 'Pembaca Contoh', email: 'pembaca@example.test' },
  purpose: 'Bahan rapat wilayah',
  expires_at: '2027-01-10T16:59:59.000Z',
  expired: false,
  granted_by: null,
  granted_at: '2026-12-19T00:00:00.000Z',
  level: 'MASKED',
}
const provinces: QueryResult['rows'] = [
  { d: ['Riau'], m: [5] },
  { d: ['Bali'], m: [9] },
] as QueryResult['rows']

const show = (tab: string, answers: Partial<DataSource>) =>
  showPage(
    '/ruang/:code/data/:id',
    <DatasetPage />,
    `/ruang/CONTOH/data/5?tab=${tab}`,
    {
      getCurrentUser: () => Promise.resolve(person(true)),
      getWorkspace: () => Promise.resolve(space()),
      listMembers: () => Promise.resolve([member]),
      listAdminUsers: () => Promise.resolve([]),
      ...answers,
    },
    { elsewhere: ['/ruang/:code/data'] },
  )

describe('permission for the rows of one person', () => {
  const people = dataset({ is_people: true, row_access_code: 'GRANTED', mask_order: ['provinsi'] })

  it('needs a written purpose and ends by itself', async () => {
    let list: GrantDto[] = []
    const addGrant = vi
      .fn<DataSource['addGrant']>()
      .mockImplementation(() => Promise.resolve((list = [grant])))
    const { user } = show('baris', {
      getDataset: () => Promise.resolve(people),
      listGrants: () => Promise.resolve(list),
      addGrant,
    })
    const pick = await screen.findByRole('combobox', { name: /^Orang/ })
    await screen.findByRole('option', { name: /Pembaca Contoh/ })
    await user.selectOptions(pick, '8')
    await user.type(screen.getByRole('textbox', { name: /^Tujuan/ }), 'Rapat')
    await user.click(screen.getByRole('button', { name: 'Beri Izin' }))
    expect(screen.getByText('Terlalu pendek (minimal 10 karakter)')).toBeInTheDocument()
    expect(addGrant).not.toHaveBeenCalled()

    await user.type(screen.getByRole('textbox', { name: /^Tujuan/ }), ' wilayah Januari')
    await user.click(screen.getByRole('button', { name: 'Beri Izin' }))
    expect(await screen.findByText('Bahan rapat wilayah')).toBeInTheDocument()
    const sent = addGrant.mock.calls[0]?.[2]
    expect(sent).toMatchObject({ user_id: '8', purpose: 'Rapat wilayah Januari' })
    expect(sent?.expires_at).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('is not lost half-written', async () => {
    const { user, router } = show('baris', {
      getDataset: () => Promise.resolve(people),
      listGrants: () => Promise.resolve([]),
    })
    await user.type(await screen.findByRole('textbox', { name: /^Tujuan/ }), 'Bahan rapat')
    // Changing the access itself hides the form for a while, nothing more.
    await user.click(screen.getByRole('button', { name: 'Ubah: Izin Baris Rinci' }))
    expect(screen.queryByRole('textbox', { name: /^Tujuan/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.getByRole('textbox', { name: /^Tujuan/ })).toHaveValue('Bahan rapat')

    await user.click(screen.getByRole('tab', { name: 'Pembaruan' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(router.state.location.search).toBe('?tab=baris')
    await user.click(within(dialog).getByRole('button', { name: 'Tinggalkan' }))
    await waitFor(() => expect(router.state.location.search).toBe('?tab=pembaruan'))
  })
})

describe('what one person sees', () => {
  const rule: RuleDto = {
    id: '40',
    user: { id: '8', display_name: 'Pembaca Contoh' },
    field: { id: '51', label: 'Provinsi' },
    operator_code: 'IN',
    values: ['Bali'],
  }

  it('is chosen from what the data contains', async () => {
    let list: RuleDto[] = []
    const saveRule = vi
      .fn<DataSource['saveRule']>()
      .mockImplementation(() => Promise.resolve((list = [rule])))
    const { user } = show('akses', {
      getDataset: () => Promise.resolve(dataset()),
      listRules: () => Promise.resolve(list),
      ask: () => Promise.resolve({ rows: provinces } as QueryResult),
      saveRule,
    })
    await screen.findByRole('option', { name: /Pembaca Contoh/ })
    await user.selectOptions(screen.getByRole('combobox', { name: /^Orang/ }), '8')
    await user.selectOptions(screen.getByRole('combobox', { name: /^Kolom/ }), '51')
    const values = await screen.findByRole('group', { name: /^Isi Kolom/ })
    expect(within(values).getAllByRole('checkbox')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Simpan Aturan' }))
    expect(screen.getByText('Pilih sedikitnya satu isi kolom.')).toBeInTheDocument()

    await user.click(within(values).getByRole('checkbox', { name: 'Bali' }))
    await user.click(screen.getByRole('button', { name: 'Simpan Aturan' }))
    expect(await screen.findByText('hanya melihat Provinsi: Bali')).toBeInTheDocument()
    expect(saveRule).toHaveBeenCalledWith('CONTOH', '5', {
      user_id: '8',
      field_id: '51',
      operator_code: 'IN',
      values: ['Bali'],
    })
  })

  it('asks before leaving only when something was changed', async () => {
    const { user, router } = show('akses', {
      getDataset: () => Promise.resolve(dataset()),
      listRules: () => Promise.resolve([rule]),
      listSnapshots: () => Promise.resolve([]),
      ask: () => Promise.resolve({ rows: provinces } as QueryResult),
    })
    await user.click(await screen.findByRole('button', { name: 'Ubah Aturan Pembaca Contoh' }))
    const values = await screen.findByRole('group', { name: /^Isi Kolom/ })
    expect(within(values).getByRole('checkbox', { name: 'Bali' })).toBeChecked()
    await user.click(screen.getByRole('tab', { name: 'Pembaruan' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(router.state.location.search).toBe('?tab=pembaruan')
  })
})

describe('the level of a permission', () => {
  const people = dataset({ is_people: true, row_access_code: 'GRANTED', mask_order: ['provinsi'] })

  it('is chosen for data about people, and every permission shows it', async () => {
    let list: GrantDto[] = [grant]
    const addGrant = vi
      .fn<DataSource['addGrant']>()
      .mockImplementation((_code, _id, input) =>
        Promise.resolve(
          (list = [
            { ...grant, id: '31', level: input.level ?? 'MASKED', purpose: input.purpose },
            ...list,
          ]),
        ),
      )
    const { user } = show('baris', {
      getDataset: () => Promise.resolve(people),
      listGrants: () => Promise.resolve(list),
      addGrant,
    })
    expect(await screen.findByText('Tingkat 1')).toBeInTheDocument()
    const level = screen.getByRole('group', { name: 'Tingkat Izin' })
    expect(
      within(level).getByRole('radio', { name: /^Tingkat 1: Lihat Baris Rinci/ }),
    ).toBeChecked()
    expect(within(level).getByText(/kurang dari 10 orang dikosongkan/)).toBeInTheDocument()
    await user.click(within(level).getByRole('radio', { name: /^Tingkat 2: Buka Data Orang/ }))

    await screen.findByRole('option', { name: /Pembaca Contoh/ })
    await user.selectOptions(screen.getByRole('combobox', { name: /^Orang/ }), '8')
    await user.type(screen.getByRole('textbox', { name: /^Tujuan/ }), 'Verifikasi data penerima')
    await user.click(screen.getByRole('button', { name: 'Beri Izin' }))
    expect(await screen.findByText('Tingkat 2')).toBeInTheDocument()
    expect(addGrant.mock.calls[0]?.[2]).toMatchObject({ user_id: '8', level: 'FULL' })
  })

  it('is not asked for data without people', async () => {
    show('baris', {
      getDataset: () => Promise.resolve(dataset({ row_access_code: 'GRANTED' })),
      listGrants: () => Promise.resolve([grant]),
    })
    expect(await screen.findByText('Bahan rapat wilayah')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Tingkat Izin' })).not.toBeInTheDocument()
    expect(screen.queryByText('Tingkat 1')).not.toBeInTheDocument()
  })
})

describe('rows read straight from the source', () => {
  const tables: SourceTable[] = [
    {
      name: 'lowongan',
      comment: null,
      rows: 125000,
      columns: ['no_baris', 'nik_pelamar', 'nama_pelamar', 'provinsi', 'kode-lama'].map((name) => ({
        name,
        type: 'varchar',
        comment: null,
      })),
    },
    { name: 'arsip', comment: null, rows: null, columns: [] },
  ]
  const saved = (live: DatasetDetail['live_rows']) => ({
    dataset: dataset({ live_rows: live }),
    refresh: null,
  })

  it('are turned on by an administrator with a key and the columns that name people', async () => {
    let current = dataset()
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockImplementation((_code, _id, change) => {
        const answer = saved((change as { live_rows: DatasetDetail['live_rows'] }).live_rows)
        current = answer.dataset
        return Promise.resolve(answer)
      })
    const { user } = show('baris', {
      getDataset: () => Promise.resolve(current),
      listSourceTables: () => Promise.resolve(tables),
      listSnapshots: () => Promise.resolve([]),
      getRows: () => Promise.reject(new Error('not opened here')),
      updateDataset,
    })
    expect(await screen.findByText('Salinan data terakhir.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ubah: Baris Langsung dari Sumber' }))
    await user.click(
      await screen.findByRole('switch', { name: 'Baca Baris Langsung dari Tabel Sumber' }),
    )
    // The table of the copy comes first, and its row numbers are the usual key.
    expect(screen.getByRole('combobox', { name: /^Tabel Sumber/ })).toHaveValue('lowongan')
    expect(screen.getByRole('option', { name: 'lowongan (125.000 baris)' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /^Kolom Kunci/ })).toHaveValue('no_baris')
    expect(screen.getByText(/namanya memuat tanda selain huruf.*kode-lama/)).toBeInTheDocument()
    const identity = screen.getByRole('group', { name: /^Kolom NIK dan Nama/ })
    expect(within(identity).queryByRole('checkbox', { name: 'kode-lama' })).not.toBeInTheDocument()
    await user.click(within(identity).getByRole('checkbox', { name: 'nik_pelamar' }))
    await user.click(within(identity).getByRole('checkbox', { name: 'nama_pelamar' }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(updateDataset).toHaveBeenCalledWith('CONTOH', '5', {
      live_rows: { table: 'lowongan', key: 'no_baris', identity: ['nik_pelamar', 'nama_pelamar'] },
    })
    expect(
      await screen.findByText('Dibaca langsung dari tabel lowongan, halaman demi halaman.'),
    ).toBeInTheDocument()
    expect(screen.getByText('nik_pelamar, nama_pelamar')).toBeInTheDocument()
  })

  it('show why the server refused, and can be turned off again', async () => {
    const live = { table: 'lowongan', key: 'no_baris', identity: [] }
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockRejectedValueOnce(
        new ApiClientError(422, 'VALIDATION_ERROR', 'Invalid', null, [
          { field: 'live_rows', message: 'LIVE_KEY_GONE: no_baris' },
        ]),
      )
      .mockResolvedValueOnce(saved(null))
    const { user } = show('baris', {
      getDataset: () => Promise.resolve(dataset({ live_rows: live })),
      listSourceTables: () => Promise.resolve(tables),
      listSnapshots: () => Promise.resolve([]),
      getRows: () => Promise.reject(new Error('not opened here')),
      updateDataset,
    })
    expect(await screen.findByText('Dikenali sendiri dari nama kolomnya.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ubah: Baris Langsung dari Sumber' }))
    await user.click(await screen.findByRole('checkbox', { name: 'nik_pelamar' }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(
      await screen.findByText(/Kolom kunci no_baris tidak ada di tabel sumber/),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('switch', { name: 'Baca Baris Langsung dari Tabel Sumber' }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(updateDataset).toHaveBeenLastCalledWith('CONTOH', '5', { live_rows: null })
    await waitFor(() =>
      expect(
        screen.queryByRole('switch', { name: 'Baca Baris Langsung dari Tabel Sumber' }),
      ).not.toBeInTheDocument(),
    )
  })

  it('are not offered for data from a file', async () => {
    show('baris', {
      getDataset: () =>
        Promise.resolve(
          dataset({
            source_kind: 'FILE',
            connection: null,
            source: { kind: 'FILE' },
            source_file_name: 'contoh.csv',
          }),
        ),
      getRows: () => Promise.reject(new Error('not opened here')),
    })
    expect(await screen.findByRole('heading', { name: 'Izin Baris Rinci' })).toBeInTheDocument()
    expect(screen.queryByText('Baris Langsung dari Sumber')).not.toBeInTheDocument()
  })

  it('are blanked by columns of their own table, never its key, NIK or names', async () => {
    const live = { table: 'lowongan', key: 'no_baris', identity: ['nik_pelamar', 'nama_pelamar'] }
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockResolvedValue({ dataset: dataset({ live_rows: live }), refresh: null })
    const { user } = show('baris', {
      getDataset: () =>
        Promise.resolve(
          dataset({ live_rows: live, is_people: true, row_access_code: 'GRANTED', mask_order: [] }),
        ),
      listSourceTables: () => Promise.resolve(tables),
      listSnapshots: () => Promise.resolve([]),
      listGrants: () => Promise.resolve([]),
      getRows: () => Promise.reject(new Error('not opened here')),
      updateDataset,
    })
    await user.click(await screen.findByRole('button', { name: 'Ubah: Izin Baris Rinci' }))
    const pick = await screen.findByRole('combobox', { name: 'Kolom yang Boleh Dikosongkan' })
    const offered = within(pick)
      .getAllByRole('option')
      .map((option) => option.getAttribute('value'))
      .filter(Boolean)
    // "kode-lama" is keyed the way the server keys it.
    expect(offered).toEqual(['provinsi', 'kode_lama'])
    await user.selectOptions(pick, 'provinsi')
    await user.click(screen.getByRole('button', { name: 'Tambah' }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(updateDataset).toHaveBeenCalledWith('CONTOH', '5', { mask_order: ['provinsi'] })
  })
})
