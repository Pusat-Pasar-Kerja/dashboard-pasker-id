import type { BundleWorksheet, CanvasItem, CanvasPage, ChartType } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import type { ChartPicture } from './paint'
import {
  cardRows,
  deckPlan,
  headingLines,
  MOST_CARDS,
  tableCut,
  tableWidths,
  twoLineWidth,
  type PlannedPage,
} from './slide-plan'

const worksheet = (id: string, type: ChartType): BundleWorksheet => ({
  id,
  dataset_id: '1',
  title: `Grafik ${id}`,
  title_en: null,
  subtitle: null,
  subtitle_en: null,
  note: null,
  note_en: null,
  chart_type: type,
  query: { dims: [], measures: [{ field: null, agg: 'COUNT' }], filters: [] },
  style: {},
})

const item = (type: CanvasItem['type'], key: string, y: number, x = 0): CanvasItem => ({
  type,
  worksheet_id: type === 'WORKSHEET' ? key : null,
  file_id: null,
  config: { key },
  layout: { lg: { x, y, w: 4, h: 4 } },
})

/** A page whose charts all have figures; `kinds` gives each chart's type by its key. */
function page(key: string, items: CanvasItem[], kinds: Record<string, ChartType>): PlannedPage {
  const answers = new Map<string, ChartPicture>()
  for (const [id, type] of Object.entries(kinds)) {
    answers.set(id, { title: null, subtitle: null, worksheet: worksheet(id, type), result: null })
  }
  const canvas: CanvasPage = { key, title: key, title_en: null, items }
  return { page: canvas, answers }
}

const kinds = (plan: ReturnType<typeof deckPlan>) =>
  plan.map((slide) =>
    slide.kind === 'COVER'
      ? 'COVER'
      : slide.kind === 'KPI'
        ? `KPI ${slide.cards.map((card) => card.item.config.key).join('+')}`
        : `CHART ${slide.entry.item.config.key}`,
  )

describe('the slides of a dashboard', () => {
  it('has a cover, the key figures of each page together, then one chart per slide', () => {
    const first = page(
      'ringkasan',
      [
        item('FILTER', 'provinsi', 0),
        item('TEXT', 'pembuka', 2),
        item('WORKSHEET', 'b', 4, 4),
        item('WORKSHEET', 'a', 4, 0),
        item('WORKSHEET', 'grafik', 8),
        item('WORKSHEET', 'c', 12),
        item('IMAGE', 'gambar', 16),
        item('BUTTON', 'tombol', 18),
        item('WORKSHEET', 'peta', 20),
      ],
      { a: 'KPI', b: 'KPI', c: 'KPI', grafik: 'BAR', peta: 'MAP' },
    )
    const second = page('rincian', [item('WORKSHEET', 'd', 0), item('WORKSHEET', 'tabel', 4)], {
      d: 'KPI',
      tabel: 'TABLE',
    })
    expect(kinds(deckPlan([first, second], true))).toEqual([
      'COVER',
      // Read row by row, left to right; the cards stand where the first of them stands.
      'KPI a+b+c',
      'CHART grafik',
      'CHART peta',
      'KPI d',
      'CHART tabel',
    ])
  })

  it('leaves the cover out for one chart, and anything without figures', () => {
    const only = page('ringkasan', [item('WORKSHEET', 'grafik', 0), item('WORKSHEET', 'x', 4)], {
      grafik: 'LINE',
    })
    expect(kinds(deckPlan([only], false))).toEqual(['CHART grafik'])
  })

  it('splits many key figures over slides of nearly the same size', () => {
    const count = MOST_CARDS + 2
    const keys = Array.from({ length: count }, (_, i) => `k${i + 1}`)
    const many = page(
      'ringkasan',
      keys.map((key, i) => item('WORKSHEET', key, i)),
      Object.fromEntries(keys.map((key) => [key, 'KPI' as const])),
    )
    const slides = deckPlan([many], false)
    expect(
      slides.map((slide) =>
        slide.kind === 'KPI' ? [slide.cards.length, slide.part, slide.parts] : null,
      ),
    ).toEqual([
      [5, 1, 2],
      [5, 2, 2],
    ])
  })

  it('lays out cards in at most two rows, the longer one on top', () => {
    expect(cardRows(1)).toEqual([1])
    expect(cardRows(3)).toEqual([3])
    expect(cardRows(4)).toEqual([2, 2])
    expect(cardRows(5)).toEqual([3, 2])
    expect(cardRows(8)).toEqual([4, 4])
  })

  it('cuts a table that is too long for one slide', () => {
    expect(tableCut(12, 14.6)).toEqual({ shown: 12, cut: false })
    expect(tableCut(40, 14.6)).toEqual({ shown: 14, cut: true })
    expect(tableCut(40, 0.2)).toEqual({ shown: 1, cut: true })
  })

  it('never cuts a figure of a table to make room for names and headings', () => {
    const sum = (widths: number[]) => widths.reduce((a, b) => a + b, 0)
    // Two name columns and three figure columns that want more than 8 inches.
    const need = [1, 1, 0.6, 0.9, 1.1]
    const want = [3, 2.5, 1.5, 2.4, 1.6]
    const widths = tableWidths(need, want, 8)
    expect(sum(widths)).toBeCloseTo(8)
    widths.forEach((width, i) => expect(width).toBeGreaterThanOrEqual(need[i] ?? 0))
    // The longest wishes give the most.
    expect(want[0]! - widths[0]!).toBeGreaterThan(want[4]! - widths[4]!)
    // Where everything fits, every column grows alike.
    expect(tableWidths([1, 1], [2, 3], 10)).toEqual([4, 6])
    // More figures than room: they give alike, rather than one of them losing its digits.
    expect(tableWidths([2, 2], [3, 3], 3)).toEqual([1.5, 1.5])
  })

  it('breaks a long heading between words instead of cutting it', () => {
    // One unit per character keeps the sums easy to follow.
    const measure = (part: string) => part.length
    expect(twoLineWidth('Kebutuhan Tenaga Kerja', measure)).toBe(12)
    expect(twoLineWidth('Lowongan', measure)).toBe(8)
    expect(headingLines('Kebutuhan Tenaga Kerja', 12, measure)).toEqual([
      'Kebutuhan',
      'Tenaga Kerja',
    ])
    expect(headingLines('Pelamar', 12, measure)).toEqual(['Pelamar'])
    // Beyond two lines, the rest stays on the second line, to be cut there.
    expect(headingLines('Gaji Minimum Bulanan Rata-rata', 8, measure)).toEqual([
      'Gaji',
      'Minimum Bulanan Rata-rata',
    ])
  })
})
