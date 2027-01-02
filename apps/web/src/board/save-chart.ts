import {
  buildXlsx,
  XLSX_MIME,
  type CanvasItem,
  type Locale,
  type QueryResult,
} from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { mapsReadyFor } from '../charts/geo'
import { innerSize } from '../charts/option'
import { shapeOf, type ChartWords } from '../charts/shape'
import { saveFile } from '../lib/download'
import type { Board } from './board-context'
import { choicesInWords, namesForFile } from './choices'
import { csvBlob, downloadedAt, fileName, sheetOf, sourcesInWords } from './files'
import {
  canvasBlob,
  chartHeight,
  paintChart,
  PAPER,
  Paper,
  paperSize,
  wrap,
  type ChartPicture,
} from './paint'

/** One chart as a picture for a document, or its figures for a spreadsheet. */
export async function saveChart(job: {
  how: 'png' | 'csv' | 'xlsx'
  item: CanvasItem
  chart: ChartPicture & { title: string; result: QueryResult }
  board: Board
  locale: Locale
  words: ChartWords
  t: TFunction
}): Promise<void> {
  const { how, item, chart, board, locale, words, t } = job
  const { title, worksheet, result } = chart
  const chosen = namesForFile(job, [board.page], item.config.key)
  if (how === 'csv') {
    return saveFile(csvBlob(result, locale, words), fileName(title, 'csv', chosen))
  }
  const about = [
    ...choicesInWords(job, [board.page], item.config.key),
    ...sourcesInWords(board, locale, t, [worksheet]),
    downloadedAt(locale, t),
  ]
  if (how === 'xlsx') {
    const bytes = buildXlsx([
      { name: title, ...sheetOf(result, locale, words) },
      { name: t('board.download.about'), header: [title], rows: about.map((line) => [line]) },
    ])
    return saveFile(new Blob([bytes], { type: XLSX_MIME }), fileName(title, 'xlsx', chosen))
  }

  await document.fonts?.ready
  await mapsReadyFor([{ ...worksheet, result }])
  const type = worksheet.chart_type
  const tools = {
    locale,
    words,
    t,
    palette: board.palette,
    colors: board.colors,
    fieldName: board.fieldName,
  }
  const shape = shapeOf(result, locale, words, { fillTime: true })
  const small = type === 'KPI'
  const wide = small
    ? 480
    : Math.min(
        2400,
        innerSize({ type, shape, style: worksheet.style, theme: PAPER.theme }, 960, 0).width + 28,
      )
  const width = Math.max(small ? 480 : 988, wide)
  const height = Math.max(small ? 190 : 560, chartHeight(tools, chart, width))
  const lines = about.flatMap((line) => wrap(line, width - 28, 11))
  const full = height + lines.length * 16 + 14
  const { canvas, ctx, scale } = paperSize(width, full)
  const paper = new Paper(ctx, tools, scale)
  ctx.fillStyle = PAPER.theme.surface
  ctx.fillRect(0, 0, width, full)
  paintChart(paper, { x: 0, y: 0, w: width, h: height }, chart, false)
  paper.lines(lines, 14, height, { size: 11, color: PAPER.theme.muted, leading: 16 / 11 })
  saveFile(await canvasBlob(canvas, 'image/png'), fileName(title, 'png', chosen))
}
