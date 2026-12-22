import type { ChartList, ChartStyle, DashboardBundle, Locale } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SharePage } from '../pages/SharePage'
import { ApiClientError } from '../services/api-client'
import type { DataSource } from '../services/data-source'
import { count, dashboard, publicDashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'

/** "Lihat Semua" under a chart that names only its largest members. Made-up figures only. */

onALaptop()

/** The sample dashboard, its table now a bar chart of the two largest provinces. */
function withTop(style: ChartStyle = {}, count = 2): DashboardBundle {
  const bundle = dashboard()
  const sheet = bundle.worksheets['8']
  if (!sheet) throw new Error('The sample has no table.')
  return {
    ...bundle,
    worksheets: {
      ...bundle.worksheets,
      '8': {
        ...sheet,
        title: 'Provinsi Teratas',
        chart_type: 'BAR_HORIZONTAL',
        query: {
          ...sheet.query,
          sort: { by: 'VALUE', dir: 'DESC', measure: 0 },
          limit: { count, from: 'TOP', other: false },
        },
        style,
      },
    },
  }
}

const NAMES = Array.from({ length: 60 }, (_, i) => `Kabupaten ${String(i + 1).padStart(2, '0')}`)

/** Answers like the server: ranked, found by name, in pages of fifty. */
function listed(search: string, page: number): ChartList {
  const found = NAMES.map((name, i) => ({ d: [name], m: [6000 - i * 100], r: i + 1 })).filter(
    (row) => row.d[0]?.toLowerCase().includes(search.toLowerCase()),
  )
  const pages = Math.max(1, Math.ceil(found.length / 50))
  const at = Math.min(page, pages)
  return {
    dims: [{ field: '11', label: 'Provinsi', label_en: 'Province', type: 'TEXT', grain: null }],
    has_series: false,
    measures: [
      {
        label: 'Jumlah Orang',
        label_en: 'People',
        agg: 'SUM',
        field: '12',
        calc: null,
        format: {},
        additive: true,
      },
    ],
    rows: found.slice((at - 1) * 50, at * 50),
    totals: [183_000],
    total: found.length,
    members: NAMES.length,
    page: at,
    page_size: 50,
    masked: 0,
    source_rows: 60,
    stamp: { as_of: '2026-11-30', refreshed_at: null },
  }
}

function open(bundle = withTop(), locale: Locale = 'id') {
  const seeAllShare = vi
    .fn<DataSource['seeAllShare']>()
    .mockImplementation((_slug, body) => Promise.resolve(listed(body.search ?? '', body.page ?? 1)))
  const view = renderPages([{ path: '/lihat/:slug', element: <SharePage /> }], {
    at: '/lihat/lowongan-contoh',
    locale,
    source: {
      getShare: () => Promise.resolve(publicDashboard({ bundle })),
      askShare: (_slug, body) => Promise.resolve(count(bundle, body)),
      countUse: () => Promise.resolve(undefined),
      seeAllShare,
    },
  })
  return { ...view, seeAllShare, user: userEvent.setup() }
}

const rowsOf = (dialog: HTMLElement) =>
  within(within(dialog).getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    )

describe('the whole list behind a top chart', () => {
  it('opens under the chart, finds a name, turns pages and closes again', async () => {
    const { user, seeAllShare } = open()
    const button = await screen.findByRole('button', { name: 'Lihat Semua: Provinsi Teratas' })
    expect(button).toHaveTextContent('Lihat Semua')
    await user.click(button)
    const dialog = await screen.findByRole('dialog', { name: 'Lihat Semua: Provinsi Teratas' })
    const search = within(dialog).getByRole('searchbox', { name: 'Cari Provinsi' })
    expect(search).toHaveFocus()
    expect(
      await within(dialog).findByText('60 kategori, diurutkan seperti di grafik.'),
    ).toBeVisible()
    expect(
      within(within(dialog).getByRole('table'))
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Peringkat', 'Provinsi', 'Jumlah Orang'])
    expect(rowsOf(dialog)).toHaveLength(50)
    expect(rowsOf(dialog)[0]).toEqual(['1', 'Kabupaten 01', '6.000'])
    expect(seeAllShare).toHaveBeenLastCalledWith('lowongan-contoh', {
      item: 'tabel',
      state: { filters: {}, clicks: {} },
      search: '',
      page: 1,
      locale: 'id',
    })

    await user.click(within(dialog).getByRole('button', { name: 'Berikutnya' }))
    await waitFor(() => expect(rowsOf(dialog)).toHaveLength(10))
    expect(rowsOf(dialog)[0]).toEqual(['51', 'Kabupaten 51', '1.000'])
    expect(within(dialog).getByText('51-60 dari 60')).toBeVisible()

    // A search starts at the first page again, and says how many fit.
    await user.type(search, 'kabupaten 0')
    expect(await within(dialog).findByText('9 kategori cocok dengan pencarian.')).toBeVisible()
    await waitFor(() => expect(rowsOf(dialog)).toHaveLength(9))
    expect(seeAllShare).toHaveBeenLastCalledWith(
      'lowongan-contoh',
      expect.objectContaining({ search: 'kabupaten 0', page: 1 }),
    )
    await user.clear(search)
    await user.type(search, 'Papua')
    expect(
      await within(dialog).findByText('Tidak ada yang cocok dengan pencarian ini.'),
    ).toBeVisible()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(button).toHaveFocus()
  })

  it('speaks English on an English page, and closes with its button', async () => {
    const { user, seeAllShare } = open(withTop(), 'en')
    await user.click(await screen.findByRole('button', { name: 'See All: Provinsi Teratas' }))
    const dialog = await screen.findByRole('dialog', { name: 'See All: Provinsi Teratas' })
    expect(await within(dialog).findByText('60 categories, ranked as in the chart.')).toBeVisible()
    expect(within(dialog).getByRole('searchbox', { name: 'Search Province' })).toBeVisible()
    expect(
      within(within(dialog).getByRole('table'))
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Rank', 'Province', 'People'])
    expect(rowsOf(dialog)[0]).toEqual(['1', 'Kabupaten 01', '6,000'])
    expect(seeAllShare).toHaveBeenLastCalledWith(
      'lowongan-contoh',
      expect.objectContaining({ locale: 'en' }),
    )
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('is not offered when the maker took it away, or when nothing was left out', async () => {
    for (const bundle of [withTop({ see_all: false }), withTop({}, 3)]) {
      const view = open(bundle)
      expect(await screen.findByRole('img', { name: /Provinsi Teratas/ })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Lihat Semua/ })).toBeNull()
      view.unmount()
    }
  })

  it('is not offered where small groups are hidden, as the server offers none', async () => {
    const bundle = withTop()
    const hiding = { min: 10, rounded: true }
    renderPages([{ path: '/lihat/:slug', element: <SharePage /> }], {
      at: '/lihat/lowongan-contoh',
      source: {
        getShare: () => Promise.resolve(publicDashboard({ bundle })),
        askShare: (_slug, body) => {
          const answer = count(bundle, body)
          const results = Object.fromEntries(
            Object.entries(answer.results).map(([key, result]) => [
              key,
              'stamp' in result
                ? { ...result, stamp: { ...result.stamp, people: hiding } }
                : result,
            ]),
          )
          return Promise.resolve({ ...answer, results })
        },
        countUse: () => Promise.resolve(undefined),
      },
    })
    expect(await screen.findByRole('img', { name: /Provinsi Teratas/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Lihat Semua/ })).toBeNull()
  })

  it('says calmly that the list is gone when the data began hiding groups after opening', async () => {
    const { user, seeAllShare } = open()
    seeAllShare.mockRejectedValue(new ApiClientError(404, 'NOT_FOUND', 'No list.', null))
    await user.click(await screen.findByRole('button', { name: 'Lihat Semua: Provinsi Teratas' }))
    const dialog = await screen.findByRole('dialog', { name: 'Lihat Semua: Provinsi Teratas' })
    expect(
      await within(dialog).findByText(
        'Daftar lengkap tidak tersedia untuk grafik ini. Muat ulang halaman untuk melihat tampilan terbaru.',
      ),
    ).toBeVisible()
    // A retry would only be refused again.
    expect(within(dialog).queryByRole('button', { name: 'Coba Lagi' })).toBeNull()
    expect(within(dialog).queryByRole('alert')).toBeNull()
  })
})
