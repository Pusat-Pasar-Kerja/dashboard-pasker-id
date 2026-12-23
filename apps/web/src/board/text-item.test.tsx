import type { CanvasItem, DashboardBundle, ItemsQueryInput, Locale } from '@dashboard/shared'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SharePage } from '../pages/SharePage'
import { count, dashboard, publicDashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'

/** Figures of charts inside a sentence, on a public page. Made-up figures only. */

onALaptop()

const text = (config: Partial<CanvasItem['config']>): CanvasItem => ({
  type: 'TEXT',
  worksheet_id: null,
  file_id: null,
  config: {
    key: 'ringkas',
    text: 'Ada **{angka-1}** orang dicari, terbanyak di {angka-2}. {angka-9} tetap tertulis.',
    text_en: '{angka-1} people are wanted, most of them in {angka-2}.',
    figures: [
      { id: 1, worksheet_id: '7', show: 'VALUE' },
      { id: 2, worksheet_id: '8', show: 'TOP_NAME' },
    ],
    ...config,
  },
  layout: { lg: { x: 0, y: 18, w: 12, h: 3 } },
})

/** The sample dashboard with a text on its first page, its filter set to `chosen`. */
function withText(
  config: Partial<CanvasItem['config']> = {},
  chosen?: string,
  exclude?: string[],
): DashboardBundle {
  const bundle = dashboard()
  const [first, ...rest] = bundle.pages
  if (!first) throw new Error('The sample has no page.')
  const items = first.items.map((item) =>
    chosen && item.config.key === 'provinsi'
      ? { ...item, config: { ...item.config, default: { values: [chosen] }, exclude } }
      : item,
  )
  return { ...bundle, pages: [{ ...first, items: [...items, text(config)] }, ...rest] }
}

function open(bundle: DashboardBundle, locale: Locale = 'id') {
  const askShare = vi
    .fn()
    .mockImplementation((_slug: string, body: ItemsQueryInput) =>
      Promise.resolve(count(bundle, body)),
    )
  renderPages([{ path: '/lihat/:slug', element: <SharePage /> }], {
    at: '/lihat/lowongan-contoh',
    locale,
    source: {
      getShare: () => Promise.resolve(publicDashboard({ bundle })),
      askShare,
      countUse: () => Promise.resolve(undefined),
    },
  })
  return askShare
}

/** The paragraph of the text, as a reader sees it. */
const sentence = async (start: RegExp) =>
  (await screen.findByText(start, { selector: 'p' })).textContent

describe('figures in a text', () => {
  it('are filled in from the charts, in bold where the text asks for it', async () => {
    const askShare = open(withText())
    await screen.findByText('24', { selector: '[data-figure="1"]' })
    expect(await sentence(/^Ada/)).toBe(
      'Ada 24 orang dicari, terbanyak di Bali. {angka-9} tetap tertulis.',
    )
    expect(
      screen.getByText('24', { selector: '[data-figure="1"]' }).closest('strong'),
    ).not.toBeNull()
    // Both figures ask what the charts of the page ask already: nothing is asked twice.
    const asked = askShare.mock.calls.flatMap(([, body]) => (body as ItemsQueryInput).items)
    expect(asked.filter((key) => key.startsWith('ringkas'))).toEqual([])
  })

  it('follow the filters of the page, like the charts', async () => {
    open(withText({}, 'Riau'))
    await screen.findByText('7', { selector: '[data-figure="1"]' })
    expect(await sentence(/^Ada/)).toBe(
      'Ada 7 orang dicari, terbanyak di Riau. {angka-9} tetap tertulis.',
    )
  })

  it('leave out a filter that leaves the text out, and are then asked by their own key', async () => {
    const askShare = open(withText({}, 'Riau', ['ringkas']))
    await screen.findByText('24', { selector: '[data-figure="1"]' })
    expect(await sentence(/^Ada/)).toBe(
      'Ada 24 orang dicari, terbanyak di Bali. {angka-9} tetap tertulis.',
    )
    const asked = askShare.mock.calls.flatMap(([, body]) => (body as ItemsQueryInput).items)
    expect(asked).toEqual(expect.arrayContaining(['jumlah', 'ringkas~1', 'ringkas~2']))
    expect(asked).not.toContain('ringkas~9')
  })

  it('are written in the language of the reader', async () => {
    open(withText(), 'en')
    await screen.findByText('24', { selector: '[data-figure="1"]' })
    expect(await sentence(/people are wanted/)).toBe('24 people are wanted, most of them in Bali.')
  })

  it('say so when their chart is gone', async () => {
    open(withText({ figures: [{ id: 1, worksheet_id: '99', show: 'VALUE' }] }))
    await screen.findByText('Tidak Tersedia', { selector: '[data-figure="1"]' })
  })
})
