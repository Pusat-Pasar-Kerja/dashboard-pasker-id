import type { CanvasItem, CanvasPage } from '@dashboard/shared'
import type { ChartPicture } from './paint'

/**
 * Which slides a dashboard becomes (owner, 23 December 2026: "Sampul + 1 Grafik per Slide"):
 * a cover, then per page one slide of key figures as cards and one slide per chart, in the
 * order a reader meets them. Texts, filters, pictures and buttons get no slides; the choices
 * of the filters are written on the cover and in the notes.
 */

export interface PlannedChart {
  item: CanvasItem
  chart: ChartPicture
}

export type PlannedSlide =
  | { kind: 'COVER' }
  | { kind: 'KPI'; page: CanvasPage; cards: PlannedChart[]; part: number; parts: number }
  | { kind: 'CHART'; page: CanvasPage; entry: PlannedChart }

export interface PlannedPage {
  page: CanvasPage
  /** The charts of the page with their figures, by the key of their place on the page. */
  answers: ReadonlyMap<string, ChartPicture>
}

/** At most this many key figures share a slide. */
export const MOST_CARDS = 8

/** Charts in the order a reader meets them: row by row, from left to right. */
export const inReadingOrder = (items: readonly CanvasItem[]) =>
  [...items].sort((a, b) => a.layout.lg.y - b.layout.lg.y || a.layout.lg.x - b.layout.lg.x)

/** Groups of nearly the same size, none larger than `most`. */
export function evenParts<T>(list: readonly T[], most: number): T[][] {
  if (list.length === 0) return []
  const count = Math.ceil(list.length / most)
  const size = Math.ceil(list.length / count)
  return Array.from({ length: count }, (_, i) => list.slice(i * size, (i + 1) * size)).filter(
    (part) => part.length > 0,
  )
}

export function deckPlan(pages: readonly PlannedPage[], withCover: boolean): PlannedSlide[] {
  const slides: PlannedSlide[] = withCover ? [{ kind: 'COVER' }] : []
  for (const { page, answers } of pages) {
    const charts = inReadingOrder(page.items).flatMap((item): PlannedChart[] => {
      const chart = item.type === 'WORKSHEET' ? answers.get(item.config.key) : undefined
      return chart ? [{ item, chart }] : []
    })
    const isKpi = (entry: PlannedChart) => entry.chart.worksheet.chart_type === 'KPI'
    const groups = evenParts(charts.filter(isKpi), MOST_CARDS)
    let cardsPlaced = false
    for (const entry of charts) {
      if (!isKpi(entry)) {
        slides.push({ kind: 'CHART', page, entry })
        continue
      }
      // The cards come where the first of them stands on the page.
      if (cardsPlaced) continue
      cardsPlaced = true
      groups.forEach((cards, i) =>
        slides.push({ kind: 'KPI', page, cards, part: i + 1, parts: groups.length }),
      )
    }
  }
  return slides
}

/** Cards per row: one row up to three, then two rows, the longer one on top. */
export function cardRows(count: number): number[] {
  if (count <= 0) return []
  if (count <= 3) return [count]
  const top = Math.ceil(count / 2)
  return [top, count - top]
}

/** The rows of a table that fit on a slide, and whether the rest is left for the workbook. */
export function tableCut(rows: number, room: number): { shown: number; cut: boolean } {
  const most = Math.max(1, Math.floor(room))
  return rows <= most ? { shown: rows, cut: false } : { shown: most, cut: true }
}

/**
 * Widths of the columns of a table slide. `need` is the least a column can do with (all of every
 * figure), `want` what shows all of its text on one line. Where not everything fits, each column
 * keeps its need and gets a share of the rest by how much more it wants: a figure is never cut.
 */
export function tableWidths(need: number[], want: number[], room: number): number[] {
  const least = need.map((w) => Math.max(0, w))
  const wanted = want.map((w, i) => Math.max(w, least[i] ?? 0))
  const all = wanted.reduce((a, b) => a + b, 0)
  if (all <= room) return wanted.map((w) => (w * room) / Math.max(0.01, all))
  const floor = least.reduce((a, b) => a + b, 0)
  // More figures than the slide is wide: they all give a little, alike.
  if (floor >= room) return least.map((w) => (w * room) / Math.max(0.01, floor))
  const share = (room - floor) / (all - floor)
  return wanted.map((w, i) => (least[i] ?? 0) + (w - (least[i] ?? 0)) * share)
}

/** The narrowest a heading can be on two lines at most, broken between words. */
export function twoLineWidth(text: string, measure: (part: string) => number): number {
  const words = text.split(' ')
  let best = measure(text)
  for (let at = 1; at < words.length; at += 1) {
    const top = measure(words.slice(0, at).join(' '))
    best = Math.min(best, Math.max(top, measure(words.slice(at).join(' '))))
  }
  return best
}

/** A heading broken between words into the fewest lines that fit; past `most`, one long line. */
export function headingLines(
  text: string,
  room: number,
  measure: (part: string) => number,
  most = 2,
): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word
    if (line && measure(longer) > room) {
      lines.push(line)
      line = word
    } else line = longer
  }
  lines.push(line)
  return lines.length <= most
    ? lines
    : [...lines.slice(0, most - 1), lines.slice(most - 1).join(' ')]
}
