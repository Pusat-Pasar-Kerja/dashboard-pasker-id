import type { CanvasItem, DashboardBundle, ItemConfig } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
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
      undefined,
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
    open({ kind: 'PUBLIC' }, { rows })
    // A public page knows the data only by its source, so the table keeps a plain title.
    const card = await table('Baris Rinci')
    expect(await within(card).findByText(/paling banyak 10\.000 baris pertama/)).toBeInTheDocument()
    expect(within(card).getByText(/Nomor HP dan email disamarkan\./)).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Ajukan Unduhan' })).not.toBeInTheDocument()
    expect(within(card).queryByText('Tingkat 1')).not.toBeInTheDocument()
  })

  it('shows an editor the columns chosen before the dashboard is saved', async () => {
    const { rows } = open(
      { kind: 'DRAFT', code: 'CONTOH' },
      { bundle: withRows({ columns: ['12'] }) },
    )
    const card = await table()
    expect(await within(card).findByText(/Pratinjau penyunting/)).toBeInTheDocument()
    expect(rows).toHaveBeenCalledWith(
      'baris',
      expect.anything(),
      { dataset_id: '1', filters: [] },
      expect.anything(),
      ['12'],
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
})
