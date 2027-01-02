import type { CanvasItem, Locale, PublicShareDto, StoryBundle } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import JSZip from 'jszip'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveFile } from '../lib/download'
import { SharePage } from '../pages/SharePage'
import { count, dashboard, publicDashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'

/**
 * "Sesuai Filter" or "Asli" above the downloads (owner, 2 January 2027), on a dashboard and a
 * story that are public already. Made-up vacancies: Bali 10, Banten 7, Riau 7.
 */

vi.mock(import('../lib/download'), async (load) => ({ ...(await load()), saveFile: vi.fn() }))
onALaptop()
afterEach(() => vi.mocked(saveFile).mockClear())

function open({
  locale = 'id',
  exclude,
  ...share
}: Partial<PublicShareDto> & { locale?: Locale; exclude?: string[] } = {}) {
  const bundle = dashboard()
  const filter = bundle.pages[0]?.items[0] as CanvasItem
  filter.config = { ...filter.config, ...(exclude && { exclude }) }
  const countUse = vi.fn().mockResolvedValue(undefined)
  const view = renderPages([{ path: '/lihat/:slug', element: <SharePage /> }], {
    at: '/lihat/lowongan-contoh',
    locale,
    source: {
      getShare: () =>
        Promise.resolve(publicDashboard({ bundle, toolbar: ['RESET', 'DOWNLOAD'], ...share })),
      askShare: (_slug, body) => Promise.resolve(count(bundle, body)),
      countUse,
    },
  })
  return { ...view, countUse, user: userEvent.setup() }
}

const read = <T,>(blob: Blob, as: 'readAsArrayBuffer' | 'readAsText') =>
  new Promise<T>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as T)
    reader.onerror = () => reject(new Error('The file cannot be read'))
    reader[as](blob)
  })

/** The file handed to the browser last: its name without the day, and everything written in it. */
async function saved(times: number) {
  await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(times))
  const [blob, name] = vi.mocked(saveFile).mock.calls[times - 1] ?? []
  if (!blob || !name) throw new Error('Nothing was saved')
  expect(name).toMatch(/ \d{4}-\d{2}-\d{2}\.(xlsx|csv)$/)
  const title = name.replace(/ \d{4}-\d{2}-\d{2}(\.\w+)$/, '$1')
  if (name.endsWith('.csv')) return { title, text: await read<string>(blob, 'readAsText') }
  const zip = await JSZip.loadAsync(new Uint8Array(await read(blob, 'readAsArrayBuffer')))
  const parts = await Promise.all(
    Object.keys(zip.files)
      .filter((part) => part.startsWith('xl/worksheets/'))
      .map((part) => zip.file(part)?.async('string')),
  )
  return { title, text: parts.join('\n') }
}

type User = ReturnType<typeof userEvent.setup>
async function choose(user: User, province: string) {
  await user.click(await screen.findByRole('button', { name: /^Provinsi: / }))
  await user.click(await screen.findByRole('option', { name: province }))
  await user.keyboard('{Escape}')
}
const menu = (name: string) => screen.findByRole('group', { name })

describe('the download menu', () => {
  it('has nothing to choose while nothing was chosen', async () => {
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Unduh' }))
    expect(within(await menu('Unduh')).getAllByRole('button')).toHaveLength(4)
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('saves what is on the screen first, and the original on request', async () => {
    const { user, countUse, address } = open()
    await choose(user, 'Riau')
    await user.click(screen.getByRole('button', { name: 'Unduh' }))
    const first = within(await menu('Unduh'))
    expect(first.getByRole('radio', { name: 'Sesuai Filter' })).toBeChecked()
    expect(first.getByText('Riau')).toBeVisible()
    await user.click(first.getByRole('button', { name: 'Data Semua Grafik (Excel)' }))
    const filtered = await saved(1)
    expect(filtered.title).toBe('Lowongan Contoh 2026 (Riau).xlsx')
    expect(filtered.text).toContain('Provinsi: Riau')
    expect(filtered.text).not.toContain('Bali')

    await user.click(screen.getByRole('button', { name: 'Unduh' }))
    await user.click(within(await menu('Unduh')).getByRole('radio', { name: 'Asli' }))
    expect(within(await menu('Unduh')).getByText('Seperti pertama dibuka')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Data Semua Grafik (Excel)' }))
    const original = await saved(2)
    expect(original.title).toBe('Lowongan Contoh 2026.xlsx')
    for (const province of ['Bali', 'Banten', 'Riau']) expect(original.text).toContain(province)
    expect(original.text).not.toContain('Provinsi: Riau')

    // The page keeps the choice, both files count, and the menu starts with the screen again.
    expect(address()).toBe('/lihat/lowongan-contoh?f_provinsi=Riau')
    await waitFor(() => expect(countUse).toHaveBeenCalledTimes(3))
    expect(countUse.mock.calls.filter(([, what]) => what === 'DOWNLOAD')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Unduh' }))
    expect(screen.getByRole('radio', { name: 'Sesuai Filter' })).toBeChecked()
  })

  it('is walked with the arrow keys: sideways for the choice, down to the files', async () => {
    const { user } = open()
    await choose(user, 'Riau')
    await user.click(screen.getByRole('button', { name: 'Unduh' }))
    await user.tab()
    expect(screen.getByRole('radio', { name: 'Sesuai Filter' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Asli' })).toBeChecked()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'Gambar (PNG)' })).toHaveFocus()
    expect(screen.getByRole('radio', { name: 'Asli' })).toBeChecked()
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('radio', { name: 'Asli' })).toHaveFocus()
  })

  it('speaks English too', async () => {
    const { user } = open({ locale: 'en' })
    await user.click(await screen.findByRole('button', { name: /^Province: / }))
    await user.click(await screen.findByRole('option', { name: 'Riau' }))
    await user.click(screen.getByRole('button', { name: 'Download' }))
    const choice = within(await menu('Download'))
    expect(choice.getByRole('radio', { name: 'As Filtered' })).toBeChecked()
    await user.click(choice.getByRole('radio', { name: 'Original' }))
    expect(choice.getByText('As first opened')).toBeVisible()
  })
})

describe('the menu of one chart', () => {
  const chart = (title: string) => `Menu Grafik ${title}`

  it('offers the same choice for its own figures', async () => {
    const { user } = open()
    await choose(user, 'Riau')
    const name = chart('Lowongan per Provinsi')
    await user.click(await screen.findByRole('button', { name }))
    await user.click(within(await menu(name)).getByRole('button', { name: 'Unduh Data (CSV)' }))
    const filtered = await saved(1)
    expect(filtered.title).toBe('Lowongan per Provinsi (Riau).csv')
    expect(filtered.text).toContain('Riau')
    expect(filtered.text).not.toContain('Bali')

    await user.click(screen.getByRole('button', { name }))
    await user.click(within(await menu(name)).getByRole('radio', { name: 'Asli' }))
    await user.click(screen.getByRole('button', { name: 'Unduh Data (CSV)' }))
    const original = await saved(2)
    expect(original.title).toBe('Lowongan per Provinsi.csv')
    for (const province of ['Bali', 'Banten', 'Riau']) expect(original.text).toContain(province)
  })

  it('has one file when the chosen filter leaves the chart alone', async () => {
    const { user } = open({ exclude: ['tabel'] })
    await choose(user, 'Riau')
    const name = chart('Lowongan per Provinsi')
    await user.click(await screen.findByRole('button', { name }))
    expect(within(await menu(name)).queryByRole('radio')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Unduh Data (Excel)' }))
    const only = await saved(1)
    expect(only.title).toBe('Lowongan per Provinsi.xlsx')
    expect(only.text).toContain('Bali')
    expect(only.text).not.toContain('Provinsi: Riau')

    const other = chart('Jumlah Orang yang Dicari')
    await user.click(screen.getByRole('button', { name: other }))
    expect(within(await menu(other)).getAllByRole('radio')).toHaveLength(2)
  })
})

describe('a data story', () => {
  const story: StoryBundle = {
    kind: 'STORY',
    title: 'Cerita Contoh',
    title_en: null,
    description: null,
    description_en: null,
    theme: {},
    slides: [
      {
        key: 'bali',
        title: 'Lowongan di Bali',
        title_en: null,
        narrative: null,
        narrative_en: null,
        worksheet_id: null,
        dashboard_id: '5',
        state: { filters: { provinsi: { values: ['Bali'] } }, clicks: {} },
      },
    ],
    dashboards: { '5': dashboard() },
    worksheets: {},
  }

  it('calls the choices its author prepared the original, and goes back to them', async () => {
    // The list of parts scrolls to the present one, which jsdom cannot do.
    Element.prototype.scrollIntoView = vi.fn()
    const { user } = open({ kind: 'STORY', bundle: story })
    await user.click(await screen.findByRole('button', { name: 'Unduh' }))
    expect(within(await menu('Unduh')).queryByRole('radio')).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Atur Ulang' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Provinsi: Bali' }))
    await user.click(await screen.findByRole('option', { name: 'Riau' }))
    await user.click(screen.getByRole('button', { name: 'Unduh' }))
    await user.click(within(await menu('Unduh')).getByRole('radio', { name: 'Asli' }))
    expect(screen.getByText('Seperti pertama dibuka · Bali')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Data Semua Grafik (Excel)' }))
    const original = await saved(1)
    expect(original.title).toBe('Lowongan Contoh 2026.xlsx')
    expect(original.text).toContain('Provinsi: Bali')
    expect(original.text).not.toContain('Riau')

    await user.click(screen.getByRole('button', { name: 'Atur Ulang' }))
    expect(await screen.findByRole('button', { name: 'Provinsi: Bali' })).toBeVisible()
  })
})
