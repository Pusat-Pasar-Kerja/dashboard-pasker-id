import type { ContentListItem, RowsPage } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  dataset,
  field,
  listItem,
  person,
  showPage,
  snapshot,
  space,
  total,
} from '../../data/test-kit'
import type { DataSource } from '../../services/data-source'
import { DatasetPage } from './DatasetPage'
import { DatasetsPage } from './DatasetsPage'

const signedIn = (admin = false, role: 'EDITOR' | 'VIEWER' = 'EDITOR'): Partial<DataSource> => ({
  getCurrentUser: () => Promise.resolve(person(admin)),
  getWorkspace: () => Promise.resolve(space({ role_code: role })),
})

describe('the list of data', () => {
  const show = (answers: Partial<DataSource>, at = '/ruang/CONTOH/data') =>
    showPage('/ruang/:code/data', <DatasetsPage />, at, answers)

  it('keeps its filters in the address', async () => {
    const { user, router } = show({
      ...signedIn(),
      listDatasets: () =>
        Promise.resolve([
          listItem(),
          listItem({ id: '6', name: 'Pelamar Contoh', attention: 'FAILED', is_people: true }),
        ]),
    })
    const table = await screen.findByRole('table', { name: 'Daftar data di ruang kerja ini' })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    await user.selectOptions(screen.getByLabelText('Keadaan'), 'FAILED')
    expect(router.state.location.search).toBe('?keadaan=FAILED')
    expect(within(table).queryByText('Lowongan Contoh')).not.toBeInTheDocument()
    const row = within(table).getByRole('row', { name: /Pelamar Contoh/ })
    expect(row).toHaveTextContent('Data Orang')
    expect(row).toHaveTextContent('Gagal Diperbarui')
  })

  it('invites an editor to bring the first data, and a reader to ask', async () => {
    show({ ...signedIn(), listDatasets: () => Promise.resolve([]) })
    expect(await screen.findByText('Belum Ada Data')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Siapkan Data' })).toHaveLength(2)
  })

  it('offers a reader nothing to change', async () => {
    show({ ...signedIn(false, 'VIEWER'), listDatasets: () => Promise.resolve([]) })
    expect(await screen.findByText('Belum Ada untuk Anda')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Siapkan Data' })).not.toBeInTheDocument()
  })
})

describe('one dataset', () => {
  const show = (answers: Partial<DataSource>, tab = '') =>
    showPage(
      '/ruang/:code/data/:id',
      <DatasetPage />,
      `/ruang/CONTOH/data/5${tab && `?tab=${tab}`}`,
      answers,
      { elsewhere: ['/ruang/:code/data'] },
    )

  it('shows an editor what it is, without the tabs of an administrator', async () => {
    show({ ...signedIn(), getDataset: () => Promise.resolve(dataset()) })
    expect(await screen.findByRole('heading', { name: 'Lowongan Contoh' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Ringkasan',
      'Kolom2',
      'Pembaruan',
      'Hubungan0',
    ])
  })

  it('lets a person decide about figures that were put aside', async () => {
    const old = snapshot({ id: '89', row_count: 1000 })
    const held = snapshot({
      id: '90',
      status_code: 'HELD',
      is_current: false,
      row_count: 400,
      row_change_percent: -60,
      lost_cells: [],
    })
    let list = [held, old]
    const decideSnapshot = vi.fn<DataSource['decideSnapshot']>(() =>
      Promise.resolve((list = [{ ...held, status_code: 'READY', is_current: true }, old])),
    )
    const { user } = show(
      {
        ...signedIn(),
        getDataset: () => Promise.resolve(dataset({ attention: 'HELD', latest: held })),
        listSnapshots: () => Promise.resolve(list),
        decideSnapshot,
      },
      'pembaruan',
    )
    expect(
      await screen.findByText(/Barisnya berkurang 60%, dari 1.000 menjadi 400/),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pakai Data Ini' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Pakai data ini?' })
    await user.click(within(dialog).getByRole('button', { name: 'Pakai Data Ini' }))
    expect(decideSnapshot).toHaveBeenCalledWith('CONTOH', '5', '90', 'use')
    expect(
      await screen.findByText('Semua grafiknya sekarang memakai data ini.'),
    ).toBeInTheDocument()
  })

  it('holds figures back when a column that was complete starts losing cells', async () => {
    const day = field({ id: '53', field_key: 'tanggal', label: 'Tanggal', data_type: 'DATE' })
    const old = snapshot({
      id: '89',
      lost_cells: [{ field_key: 'jumlah', label: 'Jumlah', cells: 2, examples: ['-'] }],
    })
    const held = snapshot({
      id: '90',
      status_code: 'HELD',
      is_current: false,
      row_count: 1190,
      row_change_percent: -1,
      lost_cells: [
        {
          field_key: 'jumlah',
          label: 'Jumlah',
          cells: 1250,
          examples: ['dua belas', 'n/a', `panjang ${'x'.repeat(60)}`, 'tidak tampil'],
        },
        { field_key: 'tanggal', label: 'Tanggal', cells: 1, examples: [] },
      ],
    })
    show(
      {
        ...signedIn(),
        getDataset: () =>
          Promise.resolve(
            dataset({ attention: 'HELD', latest: held, fields: [field(), total(), day] }),
          ),
        listSnapshots: () => Promise.resolve([held, old]),
      },
      'pembaruan',
    )
    // Jumlah lost cells before as well: only Tanggal is new.
    expect(
      await screen.findByText(
        'Kolom berikut sebelumnya terbaca utuh, tetapi kini ada sel yang tidak terbaca: Tanggal. Rinciannya ada di Riwayat Pembaruan.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Barisnya berkurang/)).not.toBeInTheDocument()
    expect(
      screen.getByText(
        'Sampai Anda memilih Pakai Data Ini atau Buang, semua grafik tetap memakai data yang lama.',
      ),
    ).toBeInTheDocument()

    // Every copy says what it could not read, with at most three short examples.
    expect(
      screen.getByText(
        `1.250 sel di kolom Jumlah tidak terbaca sebagai angka. Misalnya “dua belas”, “n/a”, “panjang ${'x'.repeat(32)}”.`,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('1 sel di kolom Tanggal tidak terbaca sebagai tanggal.')).toBeVisible()
    expect(
      screen.getByText('2 sel di kolom Jumlah tidak terbaca sebagai angka. Misalnya “-”.'),
    ).toBeVisible()
    expect(screen.queryByText(/tidak tampil/)).not.toBeInTheDocument()
  })

  it('renames a column on top of what a colleague added meanwhile', async () => {
    const before = dataset()
    const meanwhile = dataset({
      fields: [...before.fields, field({ id: '60', field_key: 'baru', label: 'Kolom Rekan' })],
    })
    const getDataset = vi
      .fn<DataSource['getDataset']>()
      .mockResolvedValue(meanwhile)
      .mockResolvedValueOnce(before)
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockResolvedValue({ dataset: meanwhile, refresh: null })
    const { user } = show({ ...signedIn(), getDataset, updateDataset }, 'kolom')
    await user.click(await screen.findByRole('button', { name: 'Ubah: Provinsi' }))
    const name = screen.getByRole('textbox', { name: /^Nama Kolom(?! \()/ })
    await user.clear(name)
    await user.type(name, 'Nama Provinsi')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalled())
    expect(updateDataset.mock.calls[0]?.[2].fields?.map((f) => f.label)).toEqual([
      'Nama Provinsi',
      'Jumlah',
      'Kolom Rekan',
    ])
  })

  it('adds a calculated column only with a formula that works', async () => {
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockResolvedValue({ dataset: dataset(), refresh: null })
    const { user } = show(
      { ...signedIn(), getDataset: () => Promise.resolve(dataset()), updateDataset },
      'kolom',
    )
    await user.click(await screen.findByRole('button', { name: 'Tambah Kolom Hitungan' }))
    await user.type(screen.getByRole('textbox', { name: /^Nama Kolom(?! \()/ }), 'Rata-Rata')
    const formula = screen.getByRole('textbox', { name: /^Rumus/ })
    await user.type(formula, 'AVG([[jumla])')
    await user.click(screen.getByRole('button', { name: 'Tambahkan Kolom' }))
    expect(updateDataset).not.toHaveBeenCalled()
    await user.clear(formula)
    await user.type(formula, 'AVG([[jumlah])')
    expect(screen.getByText(/Rumusnya benar. Hasilnya angka./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tambahkan Kolom' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalled())
    expect(updateDataset.mock.calls[0]?.[2].fields?.[2]).toMatchObject({
      field_key: 'rata_rata',
      formula: 'AVG([jumlah])',
      field_role: 'MEASURE',
      default_aggregation: 'NONE',
    })
  })

  it('cannot be deleted while a chart uses it, and says which one', async () => {
    const name = { title_en: null, dataset_name: 'Lowongan Contoh' }
    const charts = [
      { ...name, id: '9', title: 'Grafik Contoh', dataset_id: '5' },
      // Other data may carry the same name.
      { ...name, id: '10', title: 'Grafik Data Lain', dataset_id: '6' },
    ]
    const { user } = show({
      ...signedIn(),
      getDataset: () => Promise.resolve(dataset({ worksheet_count: 1 })),
      listContent: () => Promise.resolve(charts as ContentListItem[]),
    })
    await user.click(await screen.findByRole('button', { name: 'Hapus Data Ini' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Hapus Lowongan Contoh?' })
    expect(await within(dialog).findByText('Grafik Contoh')).toBeInTheDocument()
    expect(within(dialog).queryByText('Grafik Data Lain')).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Hapus Data Ini' })).toBeDisabled()
  })

  it('moves to the trash when nothing uses it', async () => {
    const deleteDataset = vi.fn<DataSource['deleteDataset']>().mockResolvedValue(undefined)
    const { user, router } = show({
      ...signedIn(),
      getDataset: () => Promise.resolve(dataset({ worksheet_count: 0 })),
      deleteDataset,
    })
    await user.click(await screen.findByRole('button', { name: 'Hapus Data Ini' }))
    const dialog = screen.getByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Hapus Data Ini' }))
    expect(deleteDataset).toHaveBeenCalledWith('CONTOH', '5')
    await waitFor(() => expect(router.state.location.pathname).toBe('/ruang/CONTOH/data'))
    expect(await screen.findByText('Lowongan Contoh dipindahkan ke Tempat Sampah.')).toBeVisible()
  })

  it('does not let an editor weaken the protection of data about people', async () => {
    const { user } = show({
      ...signedIn(),
      getDataset: () => Promise.resolve(dataset({ is_people: true })),
    })
    await user.click(await screen.findByRole('button', { name: 'Ubah: Perlindungan Data' }))
    expect(screen.getByRole('radio', { name: /^Terbuka/ })).toBeDisabled()
    expect(screen.getByRole('radio', { name: /Bukan tentang Orang/ })).toBeDisabled()
  })
})

describe('the rows behind the charts', () => {
  const page: RowsPage = {
    columns: [
      { id: '51', label: 'Provinsi', label_en: null, type: 'TEXT', format: {} },
      { id: '52', label: 'Umur', label_en: null, type: 'INTEGER', format: {} },
    ],
    rows: [
      ['Bali', 25],
      [null, 31],
    ],
    total: 2,
    page: 1,
    page_size: 50,
    withheld: 3,
    masked: true,
    stamp: { as_of: '2026-12-01', refreshed_at: '2026-12-02T01:00:00.000Z' },
    level: 'MASKED',
    hidden_identity: [],
    revealed: false,
    sortable: true,
    ignored: [],
    people: true,
  }

  it('open for a reader with a permission, masked and filtered by the server', async () => {
    const getRows = vi.fn<DataSource['getRows']>().mockResolvedValue(page)
    const { user } = showPage('/ruang/:code/data/:id', <DatasetPage />, '/ruang/CONTOH/data/5', {
      ...signedIn(false, 'VIEWER'),
      listDatasets: () => Promise.resolve([listItem({ is_people: true })]),
      getRows,
    })
    const table = await screen.findByRole('table', { name: 'Baris rinci Lowongan Contoh' })
    expect(within(table).getByRole('row', { name: '– 31' })).toBeInTheDocument()
    expect(screen.getByText(/3 orang tidak ditampilkan/)).toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: /^Isi/ }), 'bali')
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await waitFor(() =>
      expect(getRows).toHaveBeenLastCalledWith('CONTOH', '5', {
        filters: [{ field: '51', op: 'CONTAINS', values: ['bali'] }],
        sort: null,
        page: 1,
        page_size: 50,
      }),
    )
    expect(
      await screen.findByRole('button', { name: /Provinsi berisi “bali”/ }),
    ).toBeInTheDocument()
    await user.click(within(table).getByRole('button', { name: 'Umur' }))
    await waitFor(() =>
      expect(getRows.mock.lastCall?.[2].sort).toEqual({ field: '52', dir: 'ASC' }),
    )
  })
})
