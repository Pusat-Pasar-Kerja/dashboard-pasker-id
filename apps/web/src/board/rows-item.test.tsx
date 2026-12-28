import type { CanvasItem, DashboardBundle, ItemConfig } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { person, rowRequest, rowsPage } from '../data/test-kit'
import { ApiClientError } from '../services/api-client'
import type { DataSource } from '../services/data-source'
import { count, dashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'
import { BundleView } from './BundleView'
import type { BoardSource } from './source'

/** The table of detail rows at the bottom of a dashboard. Made-up rows only. */

onALaptop()

const BALI = [{ field: '11', op: 'IN' as const, values: ['Bali'] }]

/** The sample dashboard with a table of its rows under the charts. */
function withRows(config: Partial<ItemConfig> = {}): DashboardBundle {
  const bundle = dashboard()
  const table: CanvasItem = {
    type: 'ROWS',
    worksheet_id: null,
    file_id: null,
    config: { key: 'baris', dataset: '1', ...config },
    layout: { lg: { x: 0, y: 18, w: 12, h: 14 } },
  }
  return {
    ...bundle,
    pages: bundle.pages.map((page, i) =>
      i === 0 ? { ...page, items: [...page.items, table] } : page,
    ),
  }
}

function open(
  place: BoardSource['place'],
  {
    at = '/',
    bundle = withRows(),
    rows = vi
      .fn<BoardSource['rows']>()
      .mockImplementation((_key, _state, bound) =>
        Promise.resolve(rowsPage({ page_filters: bound.filters })),
      ),
    source = {},
  }: {
    at?: string
    bundle?: DashboardBundle
    rows?: ReturnType<typeof vi.fn<BoardSource['rows']>>
    source?: Partial<DataSource>
  } = {},
) {
  const board: BoardSource = {
    id: `uji:${place.kind}`,
    place,
    ask: (key, state) =>
      Promise.resolve(count(bundle, { items: [key], state }).results[key] ?? { error: 'BROKEN' }),
    rows,
    fileUrl: (id) => `/berkas/${id}`,
  }
  const element = (
    <BundleView
      bundle={bundle}
      stamps={{}}
      sourceFor={() => board}
      toolbar={[]}
      downloads={false}
    />
  )
  const view = renderPages([{ path: '/', element }], { at, source })
  return { ...view, rows, user: userEvent.setup() }
}

const table = (name = 'Baris Rinci Lowongan Contoh') => screen.findByRole('region', { name })

describe('a table of detail rows on a dashboard', () => {
  it('follows the choices of the page and asks for a file with them', async () => {
    const requestRows = vi.fn<DataSource['requestRows']>().mockResolvedValue(rowRequest())
    const { rows, user } = open(
      { kind: 'WORKSPACE', code: 'CONTOH' },
      { at: '/?f_provinsi=Bali', source: { requestRows } },
    )
    const card = await table()
    expect(within(card).getByRole('heading', { name: 'Baris Rinci Lowongan Contoh' })).toBeVisible()
    expect(
      await within(card).findByText('Mengikuti pilihan di halaman ini: Provinsi: Bali.'),
    ).toBeInTheDocument()
    expect(within(card).getByText('2 baris · Data per 1 Des 2026')).toBeInTheDocument()
    expect(rows).toHaveBeenCalledWith(
      'baris',
      expect.objectContaining({ filters: { provinsi: { values: ['Bali'] } } }),
      { dataset_id: '1', filters: BALI },
      { filters: [], sort: null, page: 1, page_size: 10 },
      {},
    )

    await user.click(within(card).getByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog', { name: 'Ajukan Unduhan Lowongan Contoh' })
    expect(within(dialog).getByText('Provinsi: Bali')).toBeInTheDocument()
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Tujuan/ }),
      'Rapat evaluasi wilayah',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(requestRows).toHaveBeenCalledWith('CONTOH', '1', {
      filters: BALI,
      purpose: 'Rapat evaluasi wilayah',
      origin: 'Lowongan Contoh 2026',
    })
  })

  /** An administrator asks for a file of people data on the dashboard; the table shows no NIK. */
  async function askAsAdmin(hasIdentity: boolean) {
    const requestRows = vi
      .fn<DataSource['requestRows']>()
      .mockResolvedValue(rowRequest({ status: 'BUILDING', real_identity: hasIdentity }))
    const rows = vi.fn<BoardSource['rows']>().mockImplementation((_key, _state, bound) =>
      Promise.resolve(
        rowsPage({
          people: true,
          level: 'FULL',
          has_identity: hasIdentity,
          page_filters: bound.filters,
        }),
      ),
    )
    const { user } = open(
      { kind: 'WORKSPACE', code: 'CONTOH' },
      {
        at: '/?f_provinsi=Bali',
        rows,
        source: { requestRows, getCurrentUser: () => Promise.resolve(person(true)) },
      },
    )
    const card = await table()
    await user.click(await within(card).findByRole('button', { name: 'Ajukan Unduhan' }))
    const dialog = screen.getByRole('dialog', { name: 'Ajukan Unduhan Lowongan Contoh' })
    return { user, dialog, requestRows }
  }

  it('lets an administrator include real NIK and names the source table holds', async () => {
    // The server tells it, also when the table on the dashboard leaves those columns out.
    const { user, dialog, requestRows } = await askAsAdmin(true)
    const real = within(dialog).getByRole('checkbox', { name: 'Sertakan NIK dan Nama Asli' })
    expect(real).not.toBeChecked()
    await user.click(real)
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Tujuan/ }),
      'Verifikasi data penerima',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(requestRows).toHaveBeenCalledWith('CONTOH', '1', {
      filters: BALI,
      purpose: 'Verifikasi data penerima',
      origin: 'Lowongan Contoh 2026',
      real_identity: true,
    })
  })

  it('offers an administrator no tick where the rows come from a copy of the data', async () => {
    const { user, dialog, requestRows } = await askAsAdmin(false)
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(within(dialog).getByText('NIK dan nama tidak ikut dalam berkas.')).toBeInTheDocument()
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Tujuan/ }),
      'Verifikasi data penerima',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Ajukan' }))
    expect(requestRows).toHaveBeenCalledWith('CONTOH', '1', {
      filters: BALI,
      purpose: 'Verifikasi data penerima',
      origin: 'Lowongan Contoh 2026',
    })
  })

  it('tells readers of data about people at which level they see it', async () => {
    const rows = vi
      .fn<BoardSource['rows']>()
      .mockResolvedValue(rowsPage({ people: true, masked: true, withheld: 3 }))
    open({ kind: 'WORKSPACE', code: 'CONTOH' }, { rows })
    const card = await table()
    expect(await within(card).findByText('Tingkat 1')).toBeInTheDocument()
    expect(within(card).getByText(/Setiap pembukaan tercatat/)).toBeInTheDocument()
    expect(within(card).getByText('Sebagian Isi Disamarkan')).toBeInTheDocument()
    expect(within(card).getByText(/3 orang tidak ditampilkan/)).toBeInTheDocument()
  })

  it('shows visitors only so deep, and without a file', async () => {
    const rows = vi
      .fn<BoardSource['rows']>()
      .mockResolvedValue(rowsPage({ total: 25_000, page_size: 10 }))
    open({ kind: 'PUBLIC', slug: 'lowongan-rinci' }, { rows })
    // A public page knows the data only by its source, so the table keeps a plain title.
    const card = await table('Baris Rinci')
    expect(
      await within(card).findByText(/menampilkan 10\.000 baris pertama dari 25\.000 baris/),
    ).toBeInTheDocument()
    expect(within(card).getByText(/Nomor HP dan email disamarkan\./)).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Ajukan Unduhan' })).not.toBeInTheDocument()
    expect(within(card).queryByText('Tingkat 1')).not.toBeInTheDocument()
  })

  it('shows an editor the columns chosen before the dashboard is saved', async () => {
    const newest = { field: '12', dir: 'DESC' as const }
    const { rows } = open(
      { kind: 'DRAFT', code: 'CONTOH' },
      { bundle: withRows({ columns: ['12'], order: newest, link_column: '12' }) },
    )
    const card = await table()
    expect(await within(card).findByText(/Pratinjau penyunting/)).toBeInTheDocument()
    expect(rows).toHaveBeenCalledWith(
      'baris',
      expect.anything(),
      { dataset_id: '1', filters: [] },
      expect.anything(),
      { columns: ['12'], order: newest, link_column: '12' },
    )
    expect(within(card).queryByRole('button', { name: 'Ajukan Unduhan' })).not.toBeInTheDocument()
  })

  it('says what went wrong and tries again', async () => {
    const rows = vi
      .fn<BoardSource['rows']>()
      .mockRejectedValueOnce(new ApiClientError(500, 'INTERNAL_ERROR', 'Broken.', null))
      .mockResolvedValue(rowsPage())
    const { user } = open({ kind: 'WORKSPACE', code: 'CONTOH' }, { rows })
    const card = await table()
    const alert = await within(card).findByRole('alert')
    await user.click(within(alert).getByRole('button', { name: 'Coba Lagi' }))
    await waitFor(() => expect(rows).toHaveBeenCalledTimes(2))
    expect(await within(card).findByRole('table')).toBeInTheDocument()
  })

  it('is not there for a reader who may not open its rows', async () => {
    const rows = vi
      .fn<BoardSource['rows']>()
      .mockRejectedValue(new ApiClientError(403, 'FORBIDDEN', 'No permission.', null))
    open({ kind: 'WORKSPACE', code: 'CONTOH' }, { rows })
    await waitFor(() => expect(rows).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Baris Rinci Lowongan Contoh' })).toBeNull(),
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the pages under the pointer when the last page is shorter', async () => {
    // Made-up rows: sixteen in pages of ten, and three once ordered by province.
    const page = (at: number, count: number, total = 16) =>
      rowsPage({
        total,
        page: at,
        page_size: 10,
        rows: Array.from({ length: count }, (_, i) => [`Wilayah ${at}-${i + 1}`, i]),
      })
    const rows = vi
      .fn<BoardSource['rows']>()
      .mockImplementation((_key, _state, _bound, ask) =>
        Promise.resolve(ask.sort ? page(1, 3, 3) : ask.page === 2 ? page(2, 6) : page(1, 10)),
      )
    // jsdom lays nothing out: forty pixels a row stand in for the browser.
    const drawn = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        const height = this.querySelectorAll('tbody tr').length * 40
        return DOMRect.fromRect({ x: 0, y: 0, width: 0, height })
      })
    onTestFinished(() => drawn.mockRestore())
    const { user } = open({ kind: 'WORKSPACE', code: 'CONTOH' }, { rows })
    const card = await table()
    const held = () => within(card).getByRole('table').closest<HTMLElement>('[style*="min-height"]')
    await within(card).findByText('Wilayah 1-1')
    expect(held()).toHaveStyle({ minHeight: '400px' })
    await user.click(within(card).getByRole('button', { name: 'Berikutnya' }))
    await within(card).findByText('Wilayah 2-1')
    // Six rows keep the room of ten.
    expect(held()).toHaveStyle({ minHeight: '400px' })
    // Another order fits the rows again.
    await user.click(within(card).getByRole('button', { name: /Provinsi/ }))
    await within(card).findByText('Wilayah 1-3')
    await waitFor(() => expect(held()).toHaveStyle({ minHeight: '120px' }))
  })
})

describe('a table of detail rows on a public page', () => {
  const visitor = { kind: 'PUBLIC' as const, slug: 'lowongan-rinci' }

  it('reads as far as the editor chose, and invites members to sign in for the rest', async () => {
    const rows = vi
      .fn<BoardSource['rows']>()
      .mockResolvedValue(rowsPage({ total: 120, page_size: 10, reach: 20 }))
    open(visitor, { rows })
    const card = await table('Baris Rinci')
    expect(
      await within(card).findByText(/menampilkan 20 baris pertama dari 120 baris/),
    ).toBeInTheDocument()
    // Two pages of ten, not twelve.
    expect(within(card).getByText('Halaman 1 dari 2')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Masuk untuk Melihat Semua' })).toHaveAttribute(
      'href',
      '/lihat/lowongan-rinci/semua',
    )
  })

  it('says nothing more when every row is already shown', async () => {
    const rows = vi
      .fn<BoardSource['rows']>()
      .mockResolvedValue(rowsPage({ total: 15, page_size: 10, reach: 20 }))
    open(visitor, { rows })
    const card = await table('Baris Rinci')
    expect(await within(card).findByText('Nomor HP dan email disamarkan.')).toBeInTheDocument()
    expect(within(card).queryByText(/baris pertama dari/)).not.toBeInTheDocument()
    expect(within(card).queryByRole('link', { name: /Masuk/ })).not.toBeInTheDocument()
  })

  it('offers no search when the editor switched it off for visitors', async () => {
    // The server answers that such a table cannot be sorted either.
    const rows = vi.fn<BoardSource['rows']>().mockResolvedValue(rowsPage({ sortable: false }))
    open(visitor, { bundle: withRows({ public_search: false }), rows })
    const card = await table('Baris Rinci')
    expect(await within(card).findByText('Nomor HP dan email disamarkan.')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Cari di Tabel' })).not.toBeInTheDocument()
    // Not because of a source table, so nothing is said about one.
    expect(within(card).queryByText(/dibaca langsung dari tabel sumber/)).not.toBeInTheDocument()
  })

  it('opens the advertisement itself in a new tab', async () => {
    const page = rowsPage({ total: 1, page_size: 10 })
    const rows = vi.fn<BoardSource['rows']>().mockResolvedValue({
      ...page,
      columns: [
        ...page.columns,
        { id: '19', label: 'Tautan Iklan', label_en: null, type: 'TEXT', format: {} },
      ],
      rows: page.rows.slice(0, 1).map((row) => [...row, 'https://contoh.test/iklan/7']),
      link: '19',
    })
    open(visitor, { rows })
    const card = await table('Baris Rinci')
    const ad = await within(card).findByRole('link', { name: /Lihat Iklan/ })
    expect(ad).toHaveAttribute('href', 'https://contoh.test/iklan/7')
    expect(ad).toHaveAttribute('target', '_blank')
    expect(ad).toHaveAttribute('rel', 'noopener noreferrer nofollow')
    expect(ad).toHaveAccessibleName('Lihat Iklan (membuka tab baru)')
  })
})
