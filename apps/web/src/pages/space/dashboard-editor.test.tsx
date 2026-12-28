import type { ContentDetail, DashboardBundle, DashboardSaveInput, Locale } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { dataset, field, person, rowsPage, space } from '../../data/test-kit'
import { ApiClientError } from '../../services/api-client'
import type { DataSource } from '../../services/data-source'
import { count, dashboard } from '../../test/board'
import { renderPages } from '../../test/render'
import { onALaptop } from '../../test/sized'
import { DashboardEditorPage } from './DashboardEditorPage'

onALaptop()
beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined
})

/** What the server keeps: the saved dashboard and its version. */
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
  visibility_code: 'PRIVATE',
  current_version: 3,
  published_version: null,
  published_at: null,
  pending: null,
  rejected: null,
  ...more,
})

const open = (
  at: string,
  source: Partial<DataSource> = {},
  role: 'EDITOR' | 'VIEWER' = 'EDITOR',
  locale: Locale = 'id',
) =>
  renderPages(
    [
      { path: '/ruang/:code/dashboard/baru', element: <DashboardEditorPage /> },
      { path: '/ruang/:code/dashboard/:id/ubah', element: <DashboardEditorPage /> },
    ],
    {
      at,
      locale,
      source: {
        getCurrentUser: () => Promise.resolve(person(false, [space({ role_code: role })])),
        getWorkspace: () => Promise.resolve(space({ role_code: role })),
        listContent: () => Promise.resolve([]),
        listDatasets: () => Promise.resolve([]),
        getContent: (() => Promise.resolve(detail())) as DataSource['getContent'],
        askMany: (_, items) =>
          Promise.resolve(
            count(dashboard(), {
              items: items.map((i) => i.key),
              state: { filters: {}, clicks: {} },
            }),
          ),
        ...source,
      },
    },
  )
const title = () => screen.findByRole('textbox', { name: 'Judul Dashboard' })
const save = () => screen.getByRole('button', { name: 'Simpan' })
/** The settings of the chosen table, beside the canvas that shows the table itself. */
const settings = () =>
  waitFor(() => {
    const panel = screen
      .getAllByRole('region', { name: 'Baris Rinci Lowongan Contoh' })
      .find((region) => within(region).queryByRole('switch', { name: 'Tampilkan ke Publik' }))
    if (!panel) throw new Error('No settings yet')
    return panel
  })
const sent = (mock: { mock: { lastCall?: unknown[] } }) =>
  mock.mock.lastCall?.at(-1) as DashboardSaveInput & { base_version?: number }

describe('a new dashboard', () => {
  it('needs a title, and goes on at its own address once it is saved', async () => {
    const createContent = vi.fn(() =>
      Promise.resolve(detail({ current_version: 1 })),
    ) as unknown as DataSource['createContent']
    const { address } = open('/ruang/CONTOH/dashboard/baru', { createContent })
    const user = userEvent.setup()
    const name = await title()
    expect(save()).toBeDisabled()
    await user.type(name, 'Lowongan 2026')
    await user.click(screen.getByRole('button', { name: 'Tombol' }))
    await user.click(save())

    await waitFor(() => expect(address()).toBe('/ruang/CONTOH/dashboard/12/ubah'))
    const input = sent(vi.mocked(createContent))
    expect(input.title).toBe('Lowongan 2026')
    expect(input.pages).toHaveLength(1)
    expect(input.pages[0]).toMatchObject({ key: 'halaman-1', title: 'Halaman 1' })
    expect(input.pages[0]?.items.map((i) => i.config)).toEqual([
      { key: 'tombol-1', title: 'Atur Ulang', title_en: 'Reset', action: 'RESET' },
    ])
    expect(input.base_version).toBeUndefined()
    // The work goes along to the new address, with the steps that can be undone.
    await waitFor(() => expect(save()).toBeDisabled())
    expect(await title()).toHaveValue('Lowongan 2026')
    await user.click(screen.getByRole('button', { name: 'Urungkan' }))
    expect(screen.queryByRole('group', { name: /^Tombol: Atur Ulang/ })).toBeNull()
    expect(save()).toBeEnabled()
  })
})

describe('a dashboard that exists', () => {
  it('is saved over the version it started from, also from the keyboard', async () => {
    const saveContent = vi.fn(() =>
      Promise.resolve(detail({ current_version: 4 })),
    ) as unknown as DataSource['saveContent']
    open('/ruang/CONTOH/dashboard/12/ubah', { saveContent })
    const user = userEvent.setup()
    const name = await title()
    expect(name).toHaveValue('Lowongan Contoh 2026')
    expect(save()).toBeDisabled()
    await user.type(name, ' Baru')
    await user.keyboard('{Control>}s{/Control}')
    expect(await screen.findByText('Tersimpan.')).toBeInTheDocument()
    expect(sent(vi.mocked(saveContent))).toMatchObject({
      title: 'Lowongan Contoh 2026 Baru',
      base_version: 3,
    })
    // Everything on it went along, and nothing else.
    expect(sent(vi.mocked(saveContent)).pages).toEqual(dashboard().pages)
  })

  it('undoes and repeats what was taken away', async () => {
    open('/ruang/CONTOH/dashboard/12/ubah')
    const user = userEvent.setup()
    const name = { name: /^Grafik: Lowongan per Provinsi/ }
    const card = await screen.findByRole('group', name)
    card.focus()
    await user.keyboard('{Delete}')
    await waitFor(() => expect(screen.queryByRole('group', name)).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Urungkan' }))
    expect(screen.getByRole('group', name)).toBeInTheDocument()
    expect(save()).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Ulangi' }))
    expect(screen.queryByRole('group', name)).toBeNull()
    expect(save()).toBeEnabled()
  })

  it('puts a new filter at the top, where the arrow keys move it at once', async () => {
    open('/ruang/CONTOH/dashboard/12/ubah')
    const user = userEvent.setup()
    await title()
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const dialog = await screen.findByRole('dialog', { name: 'Filter Berdasarkan Apa?' })
    await user.click(within(dialog).getByRole('button', { name: 'Provinsi' }))

    const card = await screen.findByRole('group', { name: /^Filter: .*, sedang dipilih$/ })
    await waitFor(() => expect(card).toHaveFocus())
    // It came in right below the filter that was already there, above the charts.
    expect(
      card.compareDocumentPosition(screen.getByRole('group', { name: /^Grafik: Jumlah/ })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    await user.keyboard('{ArrowUp}')
    expect(await screen.findByText(/baris 1, kolom 1, lebar 3, tinggi 2$/)).toBeInTheDocument()
    expect(card).toHaveFocus()
    // A copy goes beside it and takes the focus as well.
    await user.keyboard('{Control>}d{/Control}')
    await waitFor(() => expect(card).not.toHaveFocus())
    expect(document.activeElement).toHaveAccessibleName(/^Filter: .*, sedang dipilih$/)
    await user.keyboard('{ArrowDown}')
    expect(await screen.findByText(/: baris \d+, kolom 4, lebar 3, tinggi 2$/)).toBeInTheDocument()
  })

  it('sets the height in the panel, where a button fills all of its place', async () => {
    const saveContent = vi.fn(() =>
      Promise.resolve(detail({ current_version: 4 })),
    ) as unknown as DataSource['saveContent']
    open('/ruang/CONTOH/dashboard/12/ubah', { saveContent })
    const user = userEvent.setup()
    await title()
    await user.click(screen.getByRole('button', { name: 'Tombol' }))
    const card = await screen.findByRole('group', { name: /^Tombol: .*, sedang dipilih$/ })
    const height = await screen.findByRole('group', { name: 'Tinggi' })
    expect(height).toHaveTextContent('2 baris')
    const before = parseFloat(card.style.height)

    await user.click(within(height).getByRole('button', { name: 'Tambah Tinggi' }))
    expect(height).toHaveTextContent('3 baris')
    await waitFor(() => expect(parseFloat(card.style.height)).toBeGreaterThan(before))
    // The button takes its whole place, as a text box beside it does.
    const button = within(card).getByText('Atur Ulang').closest('button')
    expect(button).toHaveClass('h-full')
    expect(button).not.toHaveClass('my-auto')

    const lower = within(height).getByRole('button', { name: 'Kurangi Tinggi' })
    await user.click(lower)
    await user.click(lower)
    expect(height).toHaveTextContent('1 baris')
    expect(lower).toBeDisabled()

    // Nothing stands beside the new button, so there is no height to match.
    const same = screen.getByRole('button', { name: 'Samakan Tinggi' })
    expect(same).toBeDisabled()
    expect(same).toHaveAccessibleDescription('Tidak ada isi lain yang sebaris dengan ini.')

    await user.click(save())
    expect(await screen.findByText('Tersimpan.')).toBeInTheDocument()
    const saved = sent(vi.mocked(saveContent)).pages[0]?.items.find((i) => i.type === 'BUTTON')
    expect(saved?.layout.lg.h).toBe(1)
    expect(saved?.config).toMatchObject({ title: 'Atur Ulang', title_en: 'Reset' })
  })

  it('names a new button and text in each language, also when the editor works in English', async () => {
    const saveContent = vi.fn(() =>
      Promise.resolve(detail({ current_version: 4 })),
    ) as unknown as DataSource['saveContent']
    open('/ruang/CONTOH/dashboard/12/ubah', { saveContent }, 'EDITOR', 'en')
    const user = userEvent.setup()
    await screen.findByRole('textbox', { name: 'Dashboard Title' })
    await user.click(screen.getByRole('button', { name: 'Button' }))
    await screen.findByRole('group', { name: /^Button: .*, selected$/ })
    await user.click(screen.getByRole('button', { name: 'Back to the Dashboard Settings' }))
    await user.click(await screen.findByRole('button', { name: 'Text' }))
    await screen.findByRole('group', { name: /^Text: .*, selected$/ })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Saved.')
    const items = sent(vi.mocked(saveContent)).pages[0]?.items ?? []
    expect(items.find((i) => i.type === 'BUTTON')?.config).toMatchObject({
      title: 'Atur Ulang',
      title_en: 'Reset',
      action: 'RESET',
    })
    expect(items.find((i) => i.type === 'TEXT')?.config).toMatchObject({
      text: '# Judul Bagian\nTulis penjelasannya di sini.',
      text_en: expect.stringMatching(/^# /),
    })
  })

  it('never overwrites a colleague without asking', async () => {
    const newer = new ApiClientError(409, 'CONFLICT', 'Newer version', null, [
      { field: 'base_version', message: 'NEWER|Budi Contoh' },
    ])
    const saveContent = vi
      .fn()
      .mockRejectedValueOnce(newer)
      .mockResolvedValue(detail({ current_version: 5 })) as unknown as DataSource['saveContent']
    open('/ruang/CONTOH/dashboard/12/ubah', { saveContent })
    const user = userEvent.setup()
    await user.type(await title(), '!')
    await user.click(save())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Budi Contoh')
    expect(within(alert).getByRole('button', { name: 'Pakai Versi Terbaru' })).toBeInTheDocument()
    expect(await title()).toHaveValue('Lowongan Contoh 2026!')

    await user.click(within(alert).getByRole('button', { name: 'Simpan Versi Saya' }))
    expect(await screen.findByText('Tersimpan.')).toBeInTheDocument()
    expect(sent(vi.mocked(saveContent)).base_version).toBeUndefined()
  })

  it('takes the version of the colleague when asked to', async () => {
    const newer = new ApiClientError(409, 'CONFLICT', 'Newer version', null, [
      { field: 'base_version', message: 'NEWER|Budi Contoh' },
    ])
    const theirs = detail({ current_version: 4, bundle: dashboard({ title: 'Judul dari Budi' }) })
    const getContent = vi
      .fn()
      .mockResolvedValueOnce(detail())
      .mockResolvedValue(theirs) as unknown as DataSource['getContent']
    open('/ruang/CONTOH/dashboard/12/ubah', {
      getContent,
      saveContent: (() => Promise.reject(newer)) as unknown as DataSource['saveContent'],
    })
    const user = userEvent.setup()
    await user.type(await title(), '!')
    await user.click(save())
    await user.click(await screen.findByRole('button', { name: 'Pakai Versi Terbaru' }))
    await waitFor(async () => expect(await title()).toHaveValue('Judul dari Budi'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('adds a table of the rows behind the charts, never public for data about people', async () => {
    const saveContent = vi.fn(() =>
      Promise.resolve(detail({ current_version: 4 })),
    ) as unknown as DataSource['saveContent']
    const getRows = vi.fn<DataSource['getRows']>().mockResolvedValue(rowsPage())
    const fields = [
      field({ id: '11', label: 'Provinsi' }),
      field({ id: '12', label: 'Jumlah Orang' }),
    ]
    open('/ruang/CONTOH/dashboard/12/ubah', {
      saveContent,
      getRows,
      getDataset: () => Promise.resolve(dataset({ id: '1', is_people: true, fields })),
    })
    const user = userEvent.setup()
    await title()
    await user.click(screen.getByRole('button', { name: 'Tabel Baris Rinci' }))
    await screen.findByRole('group', {
      name: /^Tabel Baris Rinci: Baris Rinci Lowongan Contoh, sedang dipilih$/,
    })
    // The editor sees the rows of the chart's data, as the page would ask for them.
    await waitFor(() =>
      expect(getRows).toHaveBeenCalledWith('CONTOH', '1', {
        filters: [],
        sort: null,
        page: 1,
        page_size: 10,
        page_filters: [],
      }),
    )
    const panel = await settings()
    expect(await within(panel).findByText(/Baris data orang tidak pernah tampil/)).toBeVisible()
    expect(within(panel).getByRole('switch', { name: 'Tampilkan ke Publik' })).toBeDisabled()

    await user.click(within(panel).getByRole('checkbox', { name: 'Semua Kolom' }))
    const columns = within(panel).getByRole('group', { name: 'Kolom yang Ditampilkan' })
    await user.click(within(columns).getByRole('checkbox', { name: 'Jumlah Orang' }))
    // One column always stays.
    expect(within(columns).getByRole('checkbox', { name: 'Provinsi' })).toBeDisabled()
    await user.click(save())
    expect(await screen.findByText('Tersimpan.')).toBeInTheDocument()
    const table = sent(vi.mocked(saveContent)).pages[0]?.items.find((i) => i.type === 'ROWS')
    expect(table?.config).toMatchObject({ dataset: '1', columns: ['11'] })
    expect(table?.config.public_rows).toBeUndefined()
  })

  it('lets a table of open rows go public', async () => {
    const saveContent = vi.fn(() =>
      Promise.resolve(detail({ current_version: 4 })),
    ) as unknown as DataSource['saveContent']
    open('/ruang/CONTOH/dashboard/12/ubah', {
      saveContent,
      getRows: () => Promise.resolve(rowsPage()),
      getDataset: () =>
        Promise.resolve(
          dataset({ id: '1', classification_code: 'TERBUKA', row_access_code: 'MEMBERS' }),
        ),
    })
    const user = userEvent.setup()
    await title()
    await user.click(screen.getByRole('button', { name: 'Tabel Baris Rinci' }))
    const panel = await settings()
    const open_ = await within(panel).findByRole('switch', { name: 'Tampilkan ke Publik' })
    await waitFor(() => expect(open_).toBeEnabled())
    expect(within(panel).getByText(/Nomor HP dan email disamarkan/)).toBeInTheDocument()
    await user.click(open_)
    await user.click(save())
    expect(await screen.findByText('Tersimpan.')).toBeInTheDocument()
    const table = sent(vi.mocked(saveContent)).pages[0]?.items.find((i) => i.type === 'ROWS')
    expect(table?.config.public_rows).toBe(true)
  })

  it('sets the order, the link to the ad and what visitors see', async () => {
    const saveContent = vi.fn(() =>
      Promise.resolve(detail({ current_version: 4 })),
    ) as unknown as DataSource['saveContent']
    // The sample data with a column of web addresses.
    const bundle = dashboard()
    const data = bundle.datasets['1']
    const province = data?.fields['11']
    if (!data || !province) throw new Error('No sample data')
    data.fields['14'] = {
      ...province,
      id: '14',
      key: 'tautan',
      label: 'Tautan Iklan',
      label_en: null,
    }
    const fields = [
      field({ id: '11', label: 'Provinsi' }),
      field({ id: '12', label: 'Jumlah Orang', data_type: 'INTEGER' }),
      field({ id: '14', field_key: 'tautan', label: 'Tautan Iklan' }),
    ]
    open('/ruang/CONTOH/dashboard/12/ubah', {
      saveContent,
      getContent: (() => Promise.resolve(detail({ bundle }))) as DataSource['getContent'],
      getRows: () => Promise.resolve(rowsPage()),
      getDataset: () =>
        Promise.resolve(
          dataset({
            id: '1',
            classification_code: 'TERBUKA',
            row_access_code: 'MEMBERS',
            fields,
          }),
        ),
    })
    const user = userEvent.setup()
    await title()
    await user.click(screen.getByRole('button', { name: 'Tabel Baris Rinci' }))
    const panel = await settings()

    // A number starts with the smallest; the editor wants the largest first.
    await user.selectOptions(
      within(panel).getByRole('combobox', { name: 'Kolom Urutan' }),
      'Jumlah Orang',
    )
    expect(within(panel).getByRole('radio', { name: 'Terkecil Dulu' })).toBeChecked()
    await user.click(within(panel).getByRole('radio', { name: 'Terbesar Dulu' }))
    // Only text columns can hold a web address.
    const link = within(panel).getByRole('combobox', { name: 'Kolom Alamat Web' })
    expect(within(link).queryByRole('option', { name: 'Jumlah Orang' })).not.toBeInTheDocument()
    await user.selectOptions(link, 'Tautan Iklan')

    const open_ = await within(panel).findByRole('switch', { name: 'Tampilkan ke Publik' })
    await waitFor(() => expect(open_).toBeEnabled())
    await user.click(open_)
    const limit = within(panel).getByRole('combobox', { name: /^Baris untuk Pengunjung/ })
    expect(limit).toHaveDisplayValue('20 Baris')
    await user.selectOptions(limit, '50 Baris')
    await user.click(within(panel).getByRole('checkbox', { name: /^Semua Kolom Tabel/ }))
    const visitors = within(panel).getByRole('group', { name: 'Kolom untuk Pengunjung' })
    await user.click(within(visitors).getByRole('checkbox', { name: 'Jumlah Orang' }))
    await user.click(within(panel).getByRole('switch', { name: /^Cari di Tabel untuk Publik/ }))

    await user.click(save())
    expect(await screen.findByText('Tersimpan.')).toBeInTheDocument()
    const table = sent(vi.mocked(saveContent)).pages[0]?.items.find((i) => i.type === 'ROWS')
    expect(table?.config).toMatchObject({
      order: { field: '12', dir: 'DESC' },
      link_column: '14',
      public_rows: true,
      public_limit: 50,
      public_columns: ['11', '14'],
      public_search: false,
    })
  })

  it('does not open for a reader', async () => {
    open('/ruang/CONTOH/dashboard/12/ubah', {}, 'VIEWER')
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Judul Dashboard' })).not.toBeInTheDocument()
  })
})
