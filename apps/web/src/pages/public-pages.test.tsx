import { defaultSiteSettings, type GalleryItem } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiClientError } from '../services/api-client'
import type { DataSource } from '../services/data-source'
import { count, dashboard, publicDashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'
import { GalleryPage } from './GalleryPage'
import { SharePage } from './SharePage'

onALaptop()

const shown = (slug: string, more: Partial<GalleryItem>): GalleryItem => ({
  slug,
  short_code: 'K7QM',
  kind: 'DASHBOARD',
  title: slug,
  title_en: null,
  description: null,
  description_en: null,
  sources: ['Sumber Contoh'],
  stamp: { as_of: '2026-11-30', refreshed_at: null },
  published_at: '2026-12-01T00:00:00.000Z',
  views: 0,
  palette: null,
  sketch: [],
  ...more,
})

describe('the gallery', () => {
  const items = [
    shown('satu', { title: 'Lowongan Hijau', views: 4, published_at: '2026-12-03T00:00:00.000Z' }),
    shown('dua', {
      title: 'Pencari Kerja',
      title_en: 'Job Seekers',
      views: 90,
      sources: ['Karirhub'],
    }),
    shown('tiga', { title: 'Angkatan Kerja', kind: 'STORY', views: 12 }),
  ]
  const open = (at = '/', source: Partial<DataSource> = {}) =>
    renderPages([{ path: '/', element: <GalleryPage /> }], {
      at,
      source: { getGallery: () => Promise.resolve(items), ...source },
    })
  const titles = () =>
    screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/lihat/'))
      .map((link) => link.getAttribute('href'))

  it('shows the newest first and can be put in another order', async () => {
    const { address } = open()
    expect(await screen.findByText('3 tayangan')).toBeInTheDocument()
    expect(titles()[0]).toBe('/lihat/satu')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Urutkan' }), 'popular')
    expect(titles()).toEqual(['/lihat/dua', '/lihat/tiga', '/lihat/satu'])
    expect(address()).toBe('/?urut=popular')
  })

  it('finds every word, in both languages and in the sources', async () => {
    open('/?cari=seekers+karirhub')
    expect(await screen.findByText('1 tayangan')).toBeInTheDocument()
    expect(titles()).toEqual(['/lihat/dua'])
  })

  it('says so when nothing is shown, and when an administrator closed it', async () => {
    open('/', { getGallery: () => Promise.resolve([]) })
    expect(await screen.findByText('Belum Ada Dashboard yang Tayang')).toBeInTheDocument()
  })

  it('is closed by one switch', async () => {
    open('/', {
      getPublicSettings: () =>
        Promise.resolve({ ...defaultSiteSettings(), 'public.enabled': false }),
      getGallery: () => Promise.resolve([]),
    })
    expect(await screen.findByText('Galeri Sedang Ditutup')).toBeInTheDocument()
  })
})

describe('a dashboard everyone may see', () => {
  const open = (at = '/lihat/lowongan-contoh', source: Partial<DataSource> = {}) => {
    const askShare = vi
      .fn<DataSource['askShare']>()
      .mockImplementation((_, body) => Promise.resolve(count(dashboard(), body)))
    const countUse = vi.fn<DataSource['countUse']>().mockResolvedValue(undefined)
    const view = renderPages([{ path: '/lihat/:slug', element: <SharePage /> }], {
      at,
      source: { getShare: () => Promise.resolve(publicDashboard()), askShare, countUse, ...source },
    })
    return { ...view, askShare, countUse, user: userEvent.setup() }
  }
  const table = () => screen.findByRole('table', { name: 'Lowongan per Provinsi' })
  const provinces = async () =>
    within(await table())
      .getAllByRole('button', { name: /Bali|Banten|Riau/ })
      .map((button) => button.textContent)

  it('asks for everything on the page at once and counts one view', async () => {
    const { askShare, countUse } = open()
    expect(await provinces()).toEqual(['Bali', 'Banten', 'Riau'])
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Lowongan Contoh 2026')
    expect(screen.getAllByText(/Sumber Contoh/)[0]).toBeInTheDocument()
    expect(askShare).toHaveBeenCalledTimes(1)
    expect(askShare.mock.calls[0]?.[1].items.sort()).toEqual(['jumlah', 'provinsi', 'tabel'])
    expect(countUse).toHaveBeenCalledExactlyOnceWith('lowongan-contoh', 'VIEW', '')
  })

  it('is filtered for every chart, keeps the choice in the address, and undoes it', async () => {
    const { user, address } = open()
    await table()
    expect(screen.getAllByText('24').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Provinsi: Semua' }))
    await user.click(await screen.findByRole('option', { name: 'Riau' }))
    await waitFor(async () => expect(await provinces()).toEqual(['Riau']))
    expect(screen.queryByText('24')).not.toBeInTheDocument()
    expect(address()).toBe('/lihat/lowongan-contoh?f_provinsi=Riau')

    await user.click(screen.getByRole('button', { name: 'Urungkan' }))
    await waitFor(async () => expect(await provinces()).toHaveLength(3))
    expect(address()).toBe('/lihat/lowongan-contoh')
    await user.click(screen.getByRole('button', { name: 'Ulangi' }))
    await waitFor(() => expect(address()).toContain('f_provinsi=Riau'))
    await user.click(screen.getByRole('button', { name: 'Atur Ulang' }))
    await waitFor(() => expect(address()).toBe('/lihat/lowongan-contoh'))
  })

  it('lets a click in one chart filter the others, not itself, and shows it at the top', async () => {
    const { user, address } = open()
    await user.click(within(await table()).getByRole('button', { name: 'Banten' }))
    const chip = await screen.findByRole('button', { name: 'Lepas Pilihan Provinsi: Banten' })
    await waitFor(() => expect(screen.queryByText('24', { selector: 'p' })).toBeNull())
    expect(await provinces()).toHaveLength(3)
    // The filter of the same column at the top shows the click, so the two never disagree.
    expect(address()).toBe(
      `/lihat/lowongan-contoh?${new URLSearchParams({ f_provinsi: 'Banten', k_tabel: '11:Banten' })}`,
    )
    expect(screen.getByRole('button', { name: 'Provinsi: Banten' })).toBeInTheDocument()
    await user.click(chip)
    await waitFor(() => expect(address()).toBe('/lihat/lowongan-contoh'))
  })

  it('opens as its sender saw it, on the page they were on', async () => {
    const { user, askShare } = open('/lihat/lowongan-contoh?hal=rincian&f_provinsi=Bali')
    expect(await screen.findByRole('button', { name: 'Rincian' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    // The filter of the first page is meant for all of them, so it stays in reach here.
    expect(await screen.findByRole('button', { name: 'Provinsi: Bali' })).toBeInTheDocument()
    await waitFor(() => expect(askShare).toHaveBeenCalled())
    expect(askShare.mock.calls[0]?.[1].state?.filters).toEqual({ provinsi: { values: ['Bali'] } })
    await user.click(screen.getByRole('button', { name: 'Ringkasan' }))
    expect(await provinces()).toEqual(['Bali'])
  })

  it('offers no download where downloads are off', async () => {
    const { user } = open()
    await table()
    expect(screen.queryByRole('button', { name: 'Unduh' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Menu Grafik Lowongan per Provinsi' }))
    expect(await screen.findByText('Perbesar')).toBeInTheDocument()
    expect(screen.queryByText('Unduh Data (CSV)')).not.toBeInTheDocument()
  })

  it('says nothing more than that it is not shown when it was switched off', async () => {
    const gone = new ApiClientError(404, 'NOT_FOUND', 'Not found', null)
    const { countUse } = open(undefined, { getShare: () => Promise.reject(gone) })
    expect(
      await screen.findByRole('heading', { name: 'Dashboard Tidak Ditayangkan' }),
    ).toBeInTheDocument()
    expect(countUse).not.toHaveBeenCalled()
  })
})
