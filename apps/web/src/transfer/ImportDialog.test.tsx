import type { ContentFile, ContentListItem, ImportResult } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { datasetMatch, importPreview, listItem, person, showPage, space } from '../data/test-kit'
import type * as Download from '../lib/download'
import { saveFile } from '../lib/download'
import { DashboardListPage, WorksheetListPage } from '../pages/space/ContentListPage'
import { ApiClientError } from '../services/api-client'
import type { DataSource } from '../services/data-source'
import { readText } from './read-text'
import { contentFileName } from './save-content-file'

// The browser's own download is not part of the test page.
vi.mock('../lib/download', async (importOriginal) => ({
  ...(await importOriginal<typeof Download>()),
  saveFile: vi.fn(),
}))

/** The smallest file the check in the browser lets through to the server. */
const TEXT = JSON.stringify({
  format: 'dashboard-pasker-id',
  version: 1,
  kind: 'DASHBOARD',
  root: 'pasar-kerja-contoh',
  exported_at: null,
  datasets: {},
  worksheets: {},
  dashboards: {
    'pasar-kerja-contoh': {
      title: 'Pasar Kerja Contoh',
      pages: [{ key: 'utama', title: 'Utama', items: [] }],
    },
  },
  stories: {},
  pictures: {},
})
const jsonFile = (name = 'pasar-kerja.json', text = TEXT) =>
  new File([text], name, { type: 'application/json' })

const imported: ImportResult = {
  kind: 'DASHBOARD',
  id: '12',
  title: 'Pasar Kerja Contoh',
  counts: { worksheets: 2, dashboards: 1, stories: 0, pictures: 0 },
}

const card = (more: Partial<ContentListItem> = {}): ContentListItem => ({
  id: '12',
  kind: 'DASHBOARD',
  title: 'Pasar Kerja Contoh',
  title_en: null,
  description: null,
  chart_type: null,
  dataset_id: null,
  dataset_name: null,
  parts: 1,
  updated_at: '2026-12-21T03:00:00.000Z',
  updated_by: null,
  share: null,
  sketch: [],
  visibility_code: 'PRIVATE',
  current_version: 3,
  published_version: null,
  published_at: null,
  pending: null,
  rejected: null,
  ...more,
})

const show = (answers: Partial<DataSource>, role: 'EDITOR' | 'VIEWER' = 'EDITOR') => {
  const own = space({ role_code: role })
  return showPage(
    '/ruang/:code/dashboard',
    <DashboardListPage />,
    '/ruang/CONTOH/dashboard',
    {
      getCurrentUser: () => Promise.resolve(person(false, [own])),
      getWorkspace: () => Promise.resolve(own),
      listContent: () => Promise.resolve([]),
      listDatasets: () =>
        Promise.resolve([listItem(), listItem({ id: '6', name: 'Lowongan Lengkap' })]),
      ...answers,
    },
    { elsewhere: ['/ruang/:code/dashboard/:id'] },
  )
}

/** The list of charts, where a file can be downloaded but not put into a dashboard. */
const showCharts = () => {
  const own = space({ role_code: 'EDITOR' })
  return showPage(
    '/ruang/:code/grafik',
    <WorksheetListPage />,
    '/ruang/CONTOH/grafik',
    {
      getCurrentUser: () => Promise.resolve(person(false, [own])),
      getWorkspace: () => Promise.resolve(own),
      listContent: () =>
        Promise.resolve([card({ kind: 'WORKSHEET', title: 'Grafik Contoh', chart_type: 'BAR' })]),
      listDatasets: () => Promise.resolve([listItem()]),
    },
    { elsewhere: ['/ruang/:code/grafik/:id'] },
  )
}

const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Impor dari Berkas' }))
  return screen.getByRole('dialog', { name: 'Impor dari Berkas' })
}

describe('Impor dari Berkas', () => {
  it('reads the file, shows what it brings, and opens the new draft', async () => {
    const previewImport = vi.fn<DataSource['previewImport']>(() => Promise.resolve(importPreview()))
    const importContent = vi.fn<DataSource['importContent']>(() => Promise.resolve(imported))
    const { router, user } = show({ previewImport, importContent })
    const dialog = await openDialog(user)
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), jsonFile())

    expect(await within(dialog).findByText('Pasar Kerja Contoh')).toBeInTheDocument()
    expect(previewImport).toHaveBeenCalledWith('CONTOH', {
      file_name: 'pasar-kerja.json',
      text: TEXT,
      datasets: {},
    })
    expect(within(dialog).getByText('2 grafik, 1 dashboard')).toBeInTheDocument()
    expect(within(dialog).getByText('Ditemukan data dengan nama yang sama.')).toBeInTheDocument()
    expect(within(dialog).getByText('Cocok')).toBeInTheDocument()
    expect(
      within(dialog).getByText('Semua kolom yang dipakai sudah ada (2 kolom).'),
    ).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/Data di Ruang Kerja Ini/)).toHaveValue('5')
    expect(within(dialog).getByText(/Semuanya dibuat sebagai draf/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Impor' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ruang/CONTOH/dashboard/12'))
    expect(importContent).toHaveBeenCalledWith('CONTOH', {
      file_name: 'pasar-kerja.json',
      text: TEXT,
      datasets: {},
    })
    expect(
      await screen.findByText('“Pasar Kerja Contoh” sudah diimpor sebagai draf.'),
    ).toBeVisible()
  })

  it('names every missing column and goes ahead once other data is chosen', async () => {
    const missing = importPreview({
      datasets: [
        datasetMatch({
          fields: [
            { key: 'provinsi', label: 'Provinsi', label_en: null, formula: null, found: true },
            {
              key: 'rasio',
              label: 'Rasio Lowongan',
              label_en: null,
              formula: 'SUM([jumlah]) / COUNT()',
              found: false,
            },
          ],
        }),
      ],
      refusals: ['IMPORT_MISSING_FIELDS|Lowongan Contoh: Rasio Lowongan (rasio)'],
    })
    const chosen = importPreview({ datasets: [datasetMatch({ chosen: '6', match: 'CHOSEN' })] })
    const previewImport = vi.fn<DataSource['previewImport']>((_code, input) =>
      Promise.resolve(input.datasets?.['lowongan-contoh'] === '6' ? chosen : missing),
    )
    const importContent = vi.fn<DataSource['importContent']>(() => Promise.resolve(imported))
    const { user } = show({ previewImport, importContent })
    const dialog = await openDialog(user)
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), jsonFile())

    expect(await within(dialog).findByText('Kolom Kurang')).toBeInTheDocument()
    expect(within(dialog).getByText(/^1 kolom berikut belum ada/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Rasio Lowongan/)).toHaveTextContent('(rasio)')
    expect(
      within(dialog).getByText('Kolom hitungan, dengan rumus: SUM([jumlah]) / COUNT()'),
    ).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Impor' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Impor belum bisa dilakukan. Kolom yang belum ada di Lowongan Contoh: Rasio Lowongan (rasio). Tambahkan dulu, atau pilih data lain.',
    )
    expect(importContent).not.toHaveBeenCalled()

    await user.selectOptions(within(dialog).getByLabelText(/Data di Ruang Kerja Ini/), '6')
    expect(await within(dialog).findByText('Dipilih sendiri.')).toBeInTheDocument()
    expect(previewImport).toHaveBeenLastCalledWith('CONTOH', {
      file_name: 'pasar-kerja.json',
      text: TEXT,
      datasets: { 'lowongan-contoh': '6' },
    })
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Impor' }))
    await waitFor(() =>
      expect(importContent).toHaveBeenCalledWith('CONTOH', {
        file_name: 'pasar-kerja.json',
        text: TEXT,
        datasets: { 'lowongan-contoh': '6' },
      }),
    )
  })

  it('explains data it cannot match, titles that exist and pictures left out', async () => {
    const preview = importPreview({
      datasets: [
        datasetMatch({ ref: 'lowongan-baru', name: 'Lowongan Baru', chosen: null, match: null }),
        datasetMatch({ unlinked: ['wilayah-contoh'] }),
        datasetMatch({
          ref: 'wilayah-contoh',
          name: 'Wilayah Contoh',
          table: null,
          match: 'TABLE',
        }),
      ],
      same_title: [{ kind: 'DASHBOARD', title: 'Pasar Kerja Contoh' }],
      left_out: ['Peta Besar'],
      refusals: [
        'IMPORT_NO_DATASET|Lowongan Baru',
        'IMPORT_UNLINKED|Lowongan Contoh - Wilayah Contoh',
      ],
    })
    const { user } = show({ previewImport: () => Promise.resolve(preview) })
    const dialog = await openDialog(user)
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), jsonFile())

    expect(await within(dialog).findByText('Belum Dipilih')).toBeInTheDocument()
    expect(within(dialog).getByText(/Belum ada data dengan nama ini/)).toBeInTheDocument()
    expect(within(dialog).getByText('Belum Terhubung')).toBeInTheDocument()
    expect(
      within(dialog).getByText(/Data ini belum terhubung ke Wilayah Contoh/),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/Ditemukan data yang membaca tabel yang sama/)).toBeVisible()
    expect(within(dialog).getByText(/Judul berikut sudah ada/)).toHaveTextContent(
      '“Pasar Kerja Contoh”',
    )
    expect(within(dialog).getByText(/Gambar berikut tidak ikut/)).toHaveTextContent('Peta Besar')

    await user.click(within(dialog).getByRole('button', { name: 'Impor' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pilih data untuk Lowongan Baru.')
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Data berikut belum terhubung: Lowongan Contoh - Wilayah Contoh.',
    )
  })

  it('says where to add data when the workspace has none yet', async () => {
    const preview = importPreview({
      datasets: [datasetMatch({ chosen: null, match: null })],
      refusals: ['IMPORT_NO_DATASET|Lowongan Contoh'],
    })
    const { user } = show({
      listDatasets: () => Promise.resolve([]),
      previewImport: () => Promise.resolve(preview),
    })
    const dialog = await openDialog(user)
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), jsonFile())
    expect(
      await within(dialog).findByText(
        'Ruang kerja ini belum punya data. Tambahkan dulu lewat menu Data.',
      ),
    ).toBeVisible()
    expect(within(dialog).getByLabelText(/Data di Ruang Kerja Ini/)).toHaveValue('')
  })

  it('refuses a file that is not JSON or too large before sending it', async () => {
    const previewImport = vi.fn<DataSource['previewImport']>()
    show({ previewImport })
    // Dropping a file skips the filter of the file window.
    const user = userEvent.setup({ applyAccept: false })
    const dialog = await openDialog(user)
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), new File(['a'], 'data.csv'))
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Pilih berkas JSON (.json) yang diunduh dengan Unduh Berkas.',
    )

    const large = jsonFile('besar.json')
    Object.defineProperty(large, 'size', { value: 6 * 1024 * 1024 })
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), large)
    expect(within(dialog).getByRole('alert')).toHaveTextContent('lebih besar dari 5 MB')
    expect(previewImport).not.toHaveBeenCalled()
  })

  it('tells in plain words what the server could not read', async () => {
    const broken = new ApiClientError(422, 'VALIDATION_ERROR', 'The file cannot be read', null, [
      { field: 'file', message: 'IMPORT_BROKEN|grafik “Rasio Lowongan”' },
    ])
    const { user } = show({ previewImport: () => Promise.reject(broken) })
    const dialog = await openDialog(user)
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), jsonFile())
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Bagian ini tidak bisa dibaca: grafik “Rasio Lowongan”.',
    )
  })

  it('lists what is wrong in a file before sending it, and copies it for whoever repairs it', async () => {
    const previewImport = vi.fn<DataSource['previewImport']>()
    const { user } = show({ previewImport })
    const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    const dialog = await openDialog(user)
    const file = JSON.parse(TEXT) as Record<string, unknown>
    const broken = JSON.stringify({
      ...file,
      dashboards: {
        'pasar-kerja-contoh': {
          title: 'Pasar Kerja Contoh',
          pages: [
            {
              key: 'utama',
              title: 'Utama',
              items: [
                {
                  type: 'WORKSHEET',
                  worksheet_id: 'grafik-hilang',
                  file_id: null,
                  config: {},
                  layout: { lg: { x: 0, y: 0, w: 6, h: 9 } },
                },
              ],
            },
          ],
        },
      },
    })
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), jsonFile('rusak.json', broken))

    expect(await within(dialog).findByText('Berkas Ini Belum Bisa Diimpor')).toBeVisible()
    expect(within(dialog).getAllByText(/grafik-hilang/).length).toBeGreaterThan(0)
    expect(previewImport).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Salin Pesan Galat' }))
    const text = copy.mock.lastCall?.[0] ?? ''
    expect(text).toMatch(/^Berkas JSON ini ditolak/)
    expect(text).toMatch(/\n1\. .*grafik-hilang/)
    expect(text).toContain('02-format-berkas.md')
    expect(await screen.findByText('Pesan galat tersalin.')).toBeVisible()

    await user.click(within(dialog).getByRole('button', { name: 'Impor' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Berkas ini belum bisa diimpor. Perbaiki dulu bagian yang disebut di atas.',
    )
  })

  it('says in plain words that a file is not JSON at all', async () => {
    const previewImport = vi.fn<DataSource['previewImport']>()
    const { user } = show({ previewImport })
    const dialog = await openDialog(user)
    await user.upload(
      within(dialog).getByLabelText('Pilih Berkas'),
      jsonFile('setengah.json', '{"format": "dashboard-pasker-id",'),
    )
    expect(
      await within(dialog).findByText(
        'Isinya bukan JSON yang sah. Periksa tanda kutip, koma, dan kurung kurawal.',
      ),
    ).toBeVisible()
    expect(previewImport).not.toHaveBeenCalled()
  })

  it('copies what does not fit this workspace yet, with the data that is here', async () => {
    const preview = importPreview({
      datasets: [
        datasetMatch({ ref: 'lowongan-baru', name: 'Lowongan Baru', chosen: null, match: null }),
        datasetMatch({
          fields: [
            {
              key: 'rasio',
              label: 'Rasio Lowongan',
              label_en: null,
              formula: null,
              found: false,
            },
          ],
        }),
      ],
      refusals: [
        'IMPORT_NO_DATASET|Lowongan Baru',
        'IMPORT_MISSING_FIELDS|Lowongan Contoh: Rasio Lowongan (rasio)',
      ],
    })
    const { user } = show({ previewImport: () => Promise.resolve(preview) })
    const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    const dialog = await openDialog(user)
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), jsonFile())
    await user.click(await within(dialog).findByRole('button', { name: 'Salin Pesan Galat' }))
    const text = copy.mock.lastCall?.[0] ?? ''
    expect(text).toMatch(/^Berkas JSON ini terbaca/)
    expect(text).toContain(
      '1. Data “Lowongan Baru” tidak ada di ruang kerja ini. Pakai salah satu data berikut: “Lowongan Contoh”, “Lowongan Lengkap”.',
    )
    expect(text).toContain(
      '2. Data “Lowongan Contoh” tidak punya kolom berikut: Rasio Lowongan (rasio).',
    )
    expect(text).toContain('01-data-dan-kolom.md')
  })

  it('is not offered to readers', async () => {
    show({ listContent: () => Promise.resolve([card()]) }, 'VIEWER')
    expect(await screen.findByText('Pasar Kerja Contoh')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Impor dari Berkas' })).not.toBeInTheDocument()
  })
})

describe('Unduh Berkas', () => {
  it('saves the file of a dashboard under its title', async () => {
    const file: ContentFile = {
      format: 'dashboard-pasker-id',
      version: 1,
      kind: 'DASHBOARD',
      root: 'pasar-kerja-contoh',
      datasets: {},
      worksheets: {},
      dashboards: { 'pasar-kerja-contoh': { title: 'Pasar Kerja Contoh' } },
      stories: {},
      pictures: { 'peta-besar': { name: 'Peta Besar', kind: 'IMAGE', data: null } },
    }
    const exportContent = vi.fn<DataSource['exportContent']>(() => Promise.resolve(file))
    const { user } = show({ listContent: () => Promise.resolve([card()]), exportContent })
    await user.click(
      await screen.findByRole('button', { name: 'Tindakan untuk Pasar Kerja Contoh' }),
    )
    await user.click(screen.getByRole('button', { name: 'Unduh Berkas' }))

    expect(
      await screen.findByText('Berkasnya sudah diunduh. 1 gambar tidak ikut karena terlalu besar.'),
    ).toBeVisible()
    expect(exportContent).toHaveBeenCalledWith('CONTOH', 'DASHBOARD', '12')
    const [blob, name] = vi.mocked(saveFile).mock.lastCall ?? []
    expect(name).toBe('Pasar Kerja Contoh.json')
    expect(blob).toBeInstanceOf(Blob)
    expect(JSON.parse(await readText(blob ?? new Blob()))).toEqual(file)
  })

  it('makes a file name that every computer accepts', () => {
    expect(contentFileName('Lowongan: Jawa/Bali *2026*?')).toBe('Lowongan Jawa Bali 2026.json')
    expect(contentFileName('  ')).toBe('dashboard.json')
  })
})

describe('Perbarui dari Berkas', () => {
  const plan = () =>
    importPreview({
      update: {
        target: { id: '12', title: 'Pasar Kerja Contoh', version: 3 },
        charts: { same: 1, changed: 1, created: 2 },
        unused: ['Grafik Lama'],
        also_new: [{ kind: 'DASHBOARD', title: 'Dashboard Lain' }],
      },
    })
  const request = { file_name: 'pasar-kerja.json', text: TEXT, datasets: {} }

  const openUpdate = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(
      await screen.findByRole('button', { name: 'Tindakan untuk Pasar Kerja Contoh' }),
    )
    await user.click(screen.getByRole('button', { name: 'Perbarui dari Berkas' }))
    return screen.getByRole('dialog', { name: 'Perbarui dari Berkas: Pasar Kerja Contoh' })
  }

  it('puts the file into the dashboard as its newest draft and keeps its address', async () => {
    const previewUpdate = vi.fn<DataSource['previewUpdate']>(() => Promise.resolve(plan()))
    const updateFromFile = vi.fn<DataSource['updateFromFile']>(() => Promise.resolve(imported))
    const { router, user } = show({
      listContent: () => Promise.resolve([card()]),
      previewUpdate,
      updateFromFile,
    })
    const dialog = await openUpdate(user)
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), jsonFile())

    expect(await within(dialog).findByText('Yang Terjadi pada Dashboard Ini')).toBeVisible()
    expect(previewUpdate).toHaveBeenCalledWith('CONTOH', '12', request)
    for (const line of [
      '1 grafik sama dengan yang sudah ada dan tetap dipakai.',
      '1 grafik diperbarui di tempatnya, karena hanya dashboard ini yang memakainya.',
      '2 grafik dibuat baru.',
    ]) {
      expect(within(dialog).getByText(line)).toBeVisible()
    }
    expect(within(dialog).getByText(/tidak dipakai lagi di dashboard ini/)).toHaveTextContent(
      'Grafik Lama',
    )
    expect(within(dialog).getByText(/Juga dibuat sebagai draf baru/)).toHaveTextContent(
      'Dashboard Lain',
    )

    await user.click(within(dialog).getByRole('button', { name: 'Perbarui' }))
    await waitFor(() =>
      expect(updateFromFile).toHaveBeenCalledWith('CONTOH', '12', { ...request, base_version: 3 }),
    )
    expect(
      await screen.findByText('“Pasar Kerja Contoh” sudah diperbarui dari berkas.'),
    ).toBeVisible()
    await waitFor(() => expect(router.state.location.pathname).toBe('/ruang/CONTOH/dashboard/12'))
  })

  it('says who saved in between, and loads the summary again', async () => {
    const previewUpdate = vi.fn<DataSource['previewUpdate']>(() => Promise.resolve(plan()))
    const newer = new ApiClientError(
      409,
      'CONFLICT',
      'Somebody else saved a newer version.',
      null,
      [{ field: 'base_version', message: 'NEWER|Sari Contoh' }],
    )
    const { user } = show({
      listContent: () => Promise.resolve([card()]),
      previewUpdate,
      updateFromFile: () => Promise.reject(newer),
    })
    const dialog = await openUpdate(user)
    await user.upload(within(dialog).getByLabelText('Pilih Berkas'), jsonFile())
    await within(dialog).findByText('Yang Terjadi pada Dashboard Ini')
    await user.click(within(dialog).getByRole('button', { name: 'Perbarui' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Sari Contoh baru saja menyimpan dashboard ini',
    )
    await waitFor(() => expect(previewUpdate).toHaveBeenCalledTimes(2))
  })

  it('is offered on dashboards only', async () => {
    const { user } = showCharts()
    await user.click(await screen.findByRole('button', { name: 'Tindakan untuk Grafik Contoh' }))
    expect(screen.getByRole('button', { name: 'Unduh Berkas' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Perbarui dari Berkas' })).not.toBeInTheDocument()
  })
})
