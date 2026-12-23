import {
  figureKey,
  figureQueryFor,
  formatNumber,
  monthName,
  type BundleDataset,
  type BundleWorksheet,
  type CanvasItem,
  type ChartStyle,
  type Locale,
  type QueryResult,
  type TextFigure,
  type TextFigureShow,
} from '@dashboard/shared'
import type { QueryClient } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { kpiFigure } from '../charts/kpi'
import { missingFigure } from '../charts/remarks'
import { isTime, shapeOf, type ChartWords } from '../charts/shape'
import { figuresQuery, type Board } from './board-context'
import { hasFigures, type ItemAnswer } from './source'

/**
 * Figures inside a sentence. The text keeps a mark, `{angka-1}`; the page writes the figure of
 * the chart there, under the same filters and with the same masking as the chart itself.
 */
export const figureMark = (id: number) => `{angka-${id}}`

/** Splits a text at its marks; the marks stay in the list, at odd places. */
export const FIGURE_SPLIT = /(\{angka-[1-9][0-9]?\})/
const ONE_MARK = /^\{angka-([1-9][0-9]?)\}$/
const EVERY_MARK = /\{angka-([1-9][0-9]?)\}/g

/** The figure a mark stands for, or null when the part is ordinary text. */
export function markOf(part: string): number | null {
  const found = ONE_MARK.exec(part)
  return found ? Number(found[1]) : null
}

/** Ids of the marks in a text, in order, each once. */
export const marksIn = (text: string): number[] => [
  ...new Set([...text.matchAll(EVERY_MARK)].map((found) => Number(found[1]))),
]

/** Writes every figure at its mark; a mark without a figure stays as it was typed. */
export function fillFigures(text: string, figures: ReadonlyMap<number, string>): string {
  if (figures.size === 0) return text
  return text.replace(EVERY_MARK, (mark, id: string) => figures.get(Number(id)) ?? mark)
}

/** The next free number: numbers never move, so a removed figure leaves no gap to fill. */
export const nextFigureId = (figures: readonly TextFigure[]): number =>
  Math.max(0, ...figures.map((figure) => figure.id)) + 1

/** Takes a figure and its marks out of both languages. */
export function withoutFigure(
  config: Pick<CanvasItem['config'], 'text' | 'text_en' | 'figures'>,
  id: number,
): Pick<CanvasItem['config'], 'text' | 'text_en' | 'figures'> {
  const mark = figureMark(id)
  // With one space beside it, so the words around it keep a single space between them.
  const strip = (text: string | undefined) =>
    text?.replaceAll(` ${mark}`, '').replaceAll(`${mark} `, '').replaceAll(mark, '')
  const figures = (config.figures ?? []).filter((figure) => figure.id !== id)
  return {
    text: strip(config.text),
    text_en: strip(config.text_en),
    figures: figures.length > 0 ? figures : undefined,
  }
}

const SERIES_GRAINS = new Set(['AUTO', 'YEAR', 'QUARTER', 'MONTH', 'WEEK', 'DAY'])

/**
 * Why a chart cannot give this kind of figure, or null when it can. A change needs one row of
 * periods; the highest needs one list of names. Neither works on a chart split in two.
 */
export function figureProblem(
  show: TextFigureShow,
  worksheet: Pick<BundleWorksheet, 'query'>,
  dataset: Pick<BundleDataset, 'fields'> | undefined,
): 'TIME' | 'NAMES' | null {
  if (show === 'VALUE') return null
  const { dims, series } = worksheet.query
  const first = dims[0]
  const single = dims.length === 1 && !series && first
  if (show !== 'CHANGE') return single ? null : 'NAMES'
  if (!single) return 'TIME'
  const type = dataset?.fields[first.field]?.type
  const timed = first.grain ? SERIES_GRAINS.has(first.grain) : type === 'DATE'
  return timed ? null : 'TIME'
}

/** Below this a change reads as 0.0%: "tetap" says it better. */
const FLAT = 0.0005

/**
 * What a figure says, from the answer of its chart; null when that answer has no such figure.
 * "Tanpa Keterangan" and "Lainnya" are not names: the highest is always a real member.
 */
export function readFigure(
  show: TextFigureShow,
  result: QueryResult,
  style: ChartStyle,
  locale: Locale,
  words: ChartWords,
  t: TFunction,
): string | null {
  if (result.source_rows === 0 || result.measures.length === 0) return null
  const shape = shapeOf(result, locale, words)
  if (show === 'VALUE') {
    // The figure of a key figure card, or the total of the whole selection.
    const found = kpiFigure(result, shape, style)
    return found.value === null ? null : formatNumber(found.value, found.format, locale)
  }
  const series = shape.series[0]
  if (!series || shape.seriesDim || result.dims.length !== 1) return null
  const points = shape.members.flatMap((member, at) => {
    const value = series.values[at] ?? null
    return member.other || member.key === null || value === null
      ? []
      : [{ key: member.key, label: member.label, value }]
  })
  if (show === 'CHANGE') {
    if (!isTime(shape.dim)) return null
    // Newest first, whatever order the chart sorts its bars in.
    const [last, before] = points.sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0))
    if (!last || !before || before.value === 0) return null
    const change = (last.value - before.value) / Math.abs(before.value)
    if (Math.abs(change) < FLAT) return t('board.figure.same')
    const amount = formatNumber(Math.abs(change), { style: 'PERCENT', decimals: 1 }, locale)
    return t(change > 0 ? 'board.figure.up' : 'board.figure.down', { amount })
  }
  const top = points.reduce<(typeof points)[number] | null>(
    (best, point) => (!best || point.value > best.value ? point : best),
    null,
  )
  if (!top) return null
  return show === 'TOP_NAME'
    ? sentenceName(top.key, top.label, shape.dim, locale)
    : formatNumber(top.value, series.format, locale)
}

/** A month reads in full inside a sentence ("Maret 2026"); a chart's axis keeps it short. */
function sentenceName(
  key: string,
  label: string,
  dim: { grain: string | null } | null,
  locale: Locale,
): string {
  const month = dim?.grain === 'MONTH' ? /^(\d{4})-(\d{2})$/.exec(key) : null
  return month ? `${monthName(Number(month[2]), locale)} ${month[1]}` : label
}

export interface FigureAnswer {
  data?: ItemAnswer | undefined
  isError: boolean
}

/** What a figure says now: while it is asked, when it cannot be shown, and when it can. */
export function figureWords(
  figure: TextFigure,
  worksheet: BundleWorksheet | undefined,
  answer: FigureAnswer,
  locale: Locale,
  words: ChartWords,
  t: TFunction,
): string {
  if (!worksheet || answer.isError) return t('board.figure.unavailable')
  const { data } = answer
  if (!data) return t('board.figure.loading')
  if (!hasFigures(data)) {
    return data.error === 'NO_DATA_YET' ? t('chart.noValue') : t('board.figure.unavailable')
  }
  return readFigure(figure.show, data, worksheet.style, locale, words, t) ?? missingFigure(data, t)
}

/**
 * The figures of a text for a download: from what the page has asked already, or freshly. A
 * star in a name would start a mark in the writing style, so it becomes a look-alike.
 */
export async function textFiguresNow(
  job: { board: Board; queryClient: QueryClient; locale: Locale; words: ChartWords; t: TFunction },
  item: CanvasItem,
): Promise<Map<number, string>> {
  const { board, queryClient, locale, words, t } = job
  const pairs = await Promise.all(
    (item.config.figures ?? []).map(async (figure): Promise<[number, string]> => {
      const key = figureKey(item.config.key, figure.id)
      const bound = figureQueryFor(board.bundle, key, board.state)
      let answer: FigureAnswer = { isError: true }
      if (bound) {
        try {
          const data = await queryClient.fetchQuery(
            figuresQuery(board.source, key, board.state, bound),
          )
          answer = { data, isError: false }
        } catch {
          answer = { isError: true }
        }
      }
      const text = figureWords(figure, bound?.worksheet, answer, locale, words, t)
      return [figure.id, text.replaceAll('*', '\u2217')]
    }),
  )
  return new Map(pairs)
}
