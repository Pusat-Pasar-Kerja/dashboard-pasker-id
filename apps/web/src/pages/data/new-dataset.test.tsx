import type { RefreshAnswer, SourceTable, SqlResult, UploadPreview } from '@dashboard/shared'
import { screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { dataset, person, showPage, snapshot, space } from '../../data/test-kit'
import type { DataSource } from '../../services/data-source'
import { NewDatasetPage } from './NewDatasetPage'

const created = (more: Partial<RefreshAnswer> = {}): RefreshAnswer => ({
  dataset_id: '5',
  snapshot: snapshot(),
  dropped: [],
  ...more,
})

const show = (answers: Partial<DataSource>, options: { admin?: boolean; state?: unknown } = {}) =>
  showPage(
    '/ruang/:code/data/baru',
    <NewDatasetPage />,
    '/ruang/CONTOH/data/baru',
    {
      getCurrentUser: () => Promise.resolve(person(options.admin ?? false)),
      getWorkspace: () => Promise.resolve(space()),
      ...answers,
    },
    { state: options.state, elsewhere: ['/ruang/:code/data/:id'] },
  )

const fillDetails = async (user: UserEvent) => {
  await user.type(await screen.findByLabelText(/^Sumber/), 'Sumber Contoh')
  await user.click(screen.getByRole('radio', { name: /Bukan tentang Orang/ }))
}

describe('a file', () => {
  const preview: UploadPreview = {
    upload_id: '11111111-1111-4111-8111-111111111111',
    filename: 'lowongan_2026.csv',
    sheets: [],
    sheet: null,
    header_row: 1,
    columns: [
      { key: 'provinsi', label: 'Provinsi', type: 'TEXT', samples: ['Bali', 'Riau'] },
      { key: 'kontak', label: 'Kontak', type: 'TEXT', samples: ['Loket 2'] },
      { key: 'jumlah', label: 'Jumlah', type: 'INTEGER', samples: ['12'] },
    ],
    row_count: 1200,
    skipped: { rows: 0, labels: [] },
    summaries: { rows: 0, labels: [] },
    times_counted: 1,
    personal: ['email'],
    doubtful: ['kontak'],
    looks_like_people: false,
  }

  it('is checked, named and stored, and says what stayed behind', async () => {
    const createDataset = vi.fn<DataSource['createDataset']>().mockResolvedValue(created())
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockResolvedValue({ dataset: dataset(), refresh: null })
    const { user } = show({
      uploadData: () => Promise.resolve(preview),
      createDataset,
      getDataset: () => Promise.resolve(dataset()),
      updateDataset,
    })
    await user.click(await screen.findByRole('radio', { name: /Berkas Excel atau CSV/ }))
    await user.upload(screen.getByLabelText(/Pilih Berkas/), new File(['a'], 'lowongan_2026.csv'))
    expect(await screen.findByText('1.200 baris, 4 kolom')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Periksa Kolom' }))

    // Personal columns are named, and a doubtful one waits for an answer.
    expect(await screen.findByText(/tidak disalin ke sini: email/)).toBeInTheDocument()
    expect(screen.queryByText('Baris yang Bukan Data Dilewati')).not.toBeInTheDocument()
    expect(screen.queryByText('Periksa Baris Ini')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lanjut ke Keterangan' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Masih ada kolom yang perlu Anda putuskan')
    await user.click(screen.getByRole('radio', { name: 'Bukan Data Pribadi' }))
    const name = screen.getByRole('textbox', { name: 'Nama untuk Kolom Jumlah' })
    await user.clear(name)
    await user.type(name, 'Jumlah Lowongan')
    await user.click(screen.getByRole('button', { name: 'Lanjut ke Keterangan' }))

    expect(await screen.findByLabelText(/^Nama Data/)).toHaveValue('Lowongan 2026')
    await user.click(screen.getByRole('button', { name: 'Simpan Data' }))
    // Where it comes from and whether it is about people is never guessed.
    expect(screen.getAllByText('Wajib diisi').length).toBeGreaterThanOrEqual(2)
    expect(createDataset).not.toHaveBeenCalled()
    await fillDetails(user)
    await user.click(screen.getByRole('button', { name: 'Simpan Data' }))

    expect(await screen.findByText('Datanya Siap Dipakai')).toBeInTheDocument()
    expect(createDataset).toHaveBeenCalledWith('CONTOH', {
      name: 'Lowongan 2026',
      source_label: 'Sumber Contoh',
      is_people: false,
      people_field_key: null,
      data_as_of: null,
      source: { kind: 'FILE', sheet: null, header_row: 1 },
      upload_id: preview.upload_id,
    })
    expect(updateDataset.mock.calls[0]?.[2].fields?.map((f) => f.label)).toEqual([
      'Provinsi',
      'Jumlah Lowongan',
    ])
    expect(screen.getByText('Tidak ikut disimpan: email.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Buat Grafik' })).toHaveAttribute(
      'href',
      '/ruang/CONTOH/worksheet/baru?data=5',
    )
  })

  it('names the rows that are no data, and those that may be none', async () => {
    const { user } = show({
      uploadData: () =>
        Promise.resolve({
          ...preview,
          skipped: { rows: 1204, labels: ['JUMLAH', '', 'Sumber: Contoh', '…'] },
          summaries: { rows: 1, labels: ['Jumlah Jawa'] },
        }),
    })
    await user.click(await screen.findByRole('radio', { name: /Berkas Excel atau CSV/ }))
    await user.upload(screen.getByLabelText(/Pilih Berkas/), new File(['a'], 'rekap.csv'))
    await user.click(await screen.findByRole('button', { name: 'Periksa Kolom' }))
    expect(
      await screen.findByText(/^1\.204 baris .* “JUMLAH”, baris terakhir, “Sumber: Contoh”, …\.$/),
    ).toBeInTheDocument()
    expect(screen.getByText(/^1 baris ikut disimpan, .* “Jumlah Jawa”\./)).toBeInTheDocument()
  })

  it('says so when its totals stand among the rows', async () => {
    const { user } = show({
      uploadData: () =>
        Promise.resolve({
          ...preview,
          summaries: { rows: 1, labels: ['Grand Total'] },
          times_counted: 2,
        }),
    })
    await user.click(await screen.findByRole('radio', { name: /Berkas Excel atau CSV/ }))
    await user.upload(screen.getByLabelText(/Pilih Berkas/), new File(['a'], 'pivot.csv'))
    await user.click(await screen.findByRole('button', { name: 'Periksa Kolom' }))
    expect(await screen.findByText('Angkanya Terhitung 2 Kali')).toBeInTheDocument()
    expect(screen.getByText(/semua baris menjadi 2 kali “Grand Total”\./)).toBeInTheDocument()
  })

  it('that cannot be read is refused before it is sent', async () => {
    const uploadData = vi.fn<DataSource['uploadData']>()
    show({ uploadData })
    // Dropping a file skips the filter of the file window.
    const user = userEvent.setup({ applyAccept: false })
    await user.click(await screen.findByRole('radio', { name: /Berkas Excel atau CSV/ }))
    await user.upload(screen.getByLabelText(/Pilih Berkas/), new File(['a'], 'lama.xls'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ini berkas Excel lama (.xls).')
    expect(uploadData).not.toHaveBeenCalled()
  })
})

describe('a table of a database', () => {
  const table: SourceTable = {
    name: 'lowongan',
    comment: 'Lowongan Contoh',
    rows: 5000,
    columns: [
      { name: 'provinsi', type: 'varchar(50)', comment: null },
      { name: 'email', type: 'varchar(50)', comment: null },
      { name: 'catatan', type: 'text', comment: null },
    ],
  }
  const look: SqlResult = {
    columns: [
      { name: 'provinsi', type: 'TEXT' },
      { name: 'email', type: 'TEXT', hidden: true },
      { name: 'catatan', type: 'TEXT' },
    ],
    rows: [['Bali', null, 'a']],
    row_count: 1,
    truncated: false,
    duration_ms: 2,
  }

  it('is taken without its personal and unwanted columns', async () => {
    const createDataset = vi
      .fn<DataSource['createDataset']>()
      .mockResolvedValue(created({ snapshot: snapshot({ status_code: 'FAILED' }) }))
    const deleteDataset = vi.fn<DataSource['deleteDataset']>().mockResolvedValue(undefined)
    const { user } = show({
      listConnections: () =>
        Promise.resolve([
          { id: '4', name: 'Database Contoh', database: 'contoh', allow_sql: true },
        ]),
      listSourceTables: () => Promise.resolve([table]),
      runSql: () => Promise.resolve(look),
      createDataset,
      deleteDataset,
    })
    await user.click(await screen.findByRole('radio', { name: /^Database/ }))
    await user.click(await screen.findByRole('radio', { name: /Lowongan Contoh/ }))
    await user.click(screen.getByRole('button', { name: 'Periksa Kolom' }))
    await user.click(await screen.findByRole('checkbox', { name: 'Ambil Kolom Ini: catatan' }))
    await user.click(screen.getByRole('button', { name: 'Lanjut ke Keterangan' }))
    await fillDetails(user)
    // Marking data as open is for administrators.
    expect(screen.getByRole('radio', { name: /^Terbuka/ })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Simpan Data' }))

    expect(await screen.findByText('Datanya Belum Bisa Dibaca')).toBeInTheDocument()
    expect(createDataset.mock.calls[0]?.[1].source).toEqual({
      kind: 'TABLE',
      table: 'lowongan',
      columns: ['provinsi'],
    })
    // Trying again removes the unusable one and keeps what was chosen.
    await user.click(screen.getByRole('button', { name: 'Betulkan Sumber' }))
    expect(await screen.findByRole('radio', { name: /Lowongan Contoh/ })).toBeChecked()
    expect(deleteDataset).toHaveBeenCalledWith('CONTOH', '5')
  })

  it('cannot be read with SQL unless the connection allows it', async () => {
    const { user } = show({
      listConnections: () =>
        Promise.resolve([
          { id: '4', name: 'Database Contoh', database: 'contoh', allow_sql: false },
        ]),
      listSourceTables: () => Promise.resolve([table]),
    })
    await user.click(await screen.findByRole('radio', { name: /^Database/ }))
    expect(await screen.findByRole('radio', { name: /Tulis SQL/ })).toBeDisabled()
  })
})

it('a statement from the SQL Lab starts the first step half done, and leaving asks first', async () => {
  const { user, router } = show(
    {
      listConnections: () =>
        Promise.resolve([
          { id: '4', name: 'Database Contoh', database: 'contoh', allow_sql: true },
        ]),
    },
    { state: { connection_id: '4', sql: 'SELECT provinsi FROM lowongan' } },
  )
  expect(await screen.findByRole('textbox', { name: /Pernyataan SQL/ })).toHaveValue(
    'SELECT provinsi FROM lowongan',
  )
  await user.click(screen.getByRole('link', { name: 'Ruang Contoh' }))
  const dialog = await screen.findByRole('alertdialog')
  await user.click(within(dialog).getByRole('button', { name: 'Batal' }))
  expect(router.state.location.pathname).toBe('/ruang/CONTOH/data/baru')
})
