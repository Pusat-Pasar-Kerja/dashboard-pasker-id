import {
  buildXlsx,
  CANVAS,
  canvasRows,
  chartQueryFor,
  GAP,
  ROW_HEIGHT,
  XLSX_MIME,
  type CanvasItem,
  type CanvasPage,
  type DashboardTheme,
  type Locale,
  type TabularSheet,
} from '@dashboard/shared'
import type { QueryClient } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { mapsReadyFor } from '../charts/geo'
import type { ChartWords } from '../charts/shape'
import {
  MARK_DOT,
  MARK_PATH,
  MARK_STROKE_WIDTH,
  MARK_VIEWBOX,
} from '../components/brand/mark-geometry'
import { inLocale } from '../i18n/use-locale'
import { saveFile } from '../lib/download'
import { BANNERS } from './banner'
import { figuresQuery, type Board } from './board-context'
import { boardSteps, fillLook, groundOf } from './board-look'
import { cardTint } from './card-look'
import { choicesInWords, filterInWords, namesForFile } from './choices'
import { downloadedAt, fileName, sheetOf, sourcesInWords } from './files'
import { LOGOS, PLATE, plateSize } from './logos'
import {
  canvasBlob,
  cardPaint,
  chartHeight,
  paintChart,
  PAPER,
  Paper,
  paperSize,
  wrap,
  type ChartPicture,
  type PaintTools,
  type Rect,
} from './paint'
import { buildPdf, type PdfPage } from './pdf'
import { boxStyle, canvasHeight, dropEmptyRows, growToFit, type PlacedItem } from './place'
import { blocksOf, plainText } from './rich-text'
import { fillDates } from './rich-text'
import { hasFigures } from './source'
import { fillFigures, textFiguresNow } from './text-figures'

const WIDTH = 1440
const EDGE = 28

interface Job {
  how: 'png' | 'pdf' | 'xlsx'
  board: Board
  queryClient: QueryClient
  locale: Locale
  words: ChartWords
  t: TFunction
}

/** Figures of every chart on a page, from what is on screen already or freshly asked. */
export async function answersFor(
  job: Pick<Job, 'board' | 'queryClient' | 'locale' | 't'>,
  page: CanvasPage,
): Promise<Map<string, ChartPicture>> {
  const { board, queryClient, locale, t } = job
  const out = new Map<string, ChartPicture>()
  await Promise.all(
    page.items.map(async (item) => {
      const key = item.config.key
      const bound = chartQueryFor(board.bundle, key, board.state)
      if (!bound) return
      const { worksheet } = bound
      const chart: ChartPicture = {
        title:
          item.config.show_title === false
            ? null
            : item.config.title
              ? inLocale(locale, item.config.title, item.config.title_en)
              : inLocale(locale, worksheet.title, worksheet.title_en),
        subtitle: worksheet.subtitle
          ? inLocale(locale, worksheet.subtitle, worksheet.subtitle_en)
          : null,
        worksheet,
        result: null,
      }
      try {
        const answer = await queryClient.fetchQuery(
          figuresQuery(board.source, key, board.state, bound),
        )
        if (hasFigures(answer)) chart.result = answer
        else chart.problem = t(`board.problem.${answer.error}`)
      } catch {
        chart.problem = t('states.errorTitle')
      }
      out.set(key, chart)
    }),
  )
  return out
}

/** The dashboard as a picture, a document, or a workbook with the figures of every chart. */
export async function saveBoard(job: Job): Promise<void> {
  const { how, board, locale } = job
  const { bundle } = board
  const title = inLocale(locale, bundle.title, bundle.title_en)
  // A picture holds the page on the screen; a document and a workbook hold them all.
  const chosen = namesForFile(job, how === 'png' ? [board.page] : bundle.pages)
  if (how === 'xlsx') {
    return saveFile(await workbook(job, title), fileName(title, 'xlsx', chosen))
  }
  await document.fonts?.ready
  if (how === 'png') {
    const canvas = await paintPage(job, board.page)
    return saveFile(await canvasBlob(canvas, 'image/png'), fileName(title, 'png', chosen))
  }
  const pages: PdfPage[] = []
  for (const page of bundle.pages) {
    const canvas = await paintPage(job, page)
    const blob = await canvasBlob(canvas, 'image/jpeg', 0.92)
    pages.push({
      jpeg: new Uint8Array(await blob.arrayBuffer()),
      width: canvas.width,
      height: canvas.height,
    })
    // Give the memory of a large picture back before the next one is drawn.
    canvas.width = 0
  }
  const bytes = buildPdf(pages, { title, locale })
  saveFile(new Blob([bytes], { type: 'application/pdf' }), fileName(title, 'pdf', chosen))
}

async function workbook(job: Job, title: string): Promise<Blob> {
  const { board, locale, words, t } = job
  const sheets: TabularSheet[] = []
  for (const page of board.bundle.pages) {
    const answers = await answersFor(job, page)
    for (const item of page.items) {
      const chart = answers.get(item.config.key)
      if (!chart?.result) continue
      const name = chart.title ?? inLocale(locale, chart.worksheet.title, chart.worksheet.title_en)
      sheets.push({ name, ...sheetOf(chart.result, locale, words) })
    }
  }
  const about = [
    ...choicesInWords(job, board.bundle.pages),
    ...sourcesInWords(board, locale, t),
    downloadedAt(locale, t),
  ]
  sheets.push({
    name: t('board.download.about'),
    header: [title],
    rows: about.map((line) => [line]),
  })
  return new Blob([buildXlsx(sheets)], { type: XLSX_MIME })
}

// ---------------------------------------------------------------------------- one page

/** Text boxes keep their marks as bold lines and bullets. */
function textLines(text: string, room: number) {
  return blocksOf(text).flatMap((block, i) => {
    const gap = i === 0 ? 0 : 8
    if (block.kind === 'list') {
      return block.items.flatMap((item, at) =>
        wrap(plainText(item), room - 16, 14).map((line, part) => ({
          text: line,
          size: 14,
          weight: 400,
          indent: 16,
          bullet: part === 0,
          gap: at === 0 && part === 0 ? gap : 0,
        })),
      )
    }
    const size = block.kind === 'heading' ? 18 : block.kind === 'small-heading' ? 16 : 14
    const weight = block.kind === 'paragraph' ? 400 : 700
    return wrap(plainText(block.text), room, size, weight).map((line, part) => ({
      text: line,
      size,
      weight,
      indent: 0,
      bullet: false,
      gap: part === 0 ? gap : 0,
    }))
  })
}

/**
 * A button cannot be pressed on paper, and detail rows never leave the site in a file (owner,
 * 22 December 2026). What stands below them moves up.
 */
const isPrinted = (item: CanvasItem) => item.type !== 'BUTTON' && item.type !== 'ROWS'

async function pictureOf(board: Board, item: CanvasItem): Promise<HTMLImageElement | null> {
  if (!item.file_id) return null
  const image = new Image()
  image.src = board.source.fileUrl(item.file_id)
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

async function paintPage(job: Job, page: CanvasPage): Promise<HTMLCanvasElement> {
  const { board, locale, words, t } = job
  const { bundle } = board
  const tools: PaintTools = {
    locale,
    words,
    t,
    palette: board.palette,
    colors: board.colors,
    fieldName: board.fieldName,
  }
  const answers = await answersFor(job, page)
  // With its answer, a map whose names are regencies waits for the regency borders.
  await mapsReadyFor(
    [...answers.values()].map((chart) => ({ ...chart.worksheet, result: chart.result })),
  )
  const items = page.items.filter(isPrinted)
  // Texts with their dates and figures filled in, as the page shows them.
  const texts = new Map(
    await Promise.all(
      items
        .filter((item) => item.type === 'TEXT')
        .map(
          async (item) =>
            [
              item.config.key,
              fillFigures(textOf(item, board, locale), await textFiguresNow(job, item)),
            ] as const,
        ),
    ),
  )
  const textFor = (item: CanvasItem) => texts.get(item.config.key) ?? ''
  const pictures = new Map(
    await Promise.all(
      items
        .filter((item) => item.type === 'IMAGE')
        .map(async (item) => [item.config.key, await pictureOf(board, item)] as const),
    ),
  )

  // The logos come along when the banner on screen shows them.
  const withLogos = bundle.theme.logos === true && (bundle.theme.header ?? 'BANNER') === 'BANNER'
  const logos = withLogos ? await logoPictures() : null
  const plate = logos ? plateSize() : null
  const shift = plate ? plate.width + 22 : 0

  const inner = WIDTH - 2 * EDGE
  const column = (inner - GAP * (CANVAS.lg.columns - 1)) / CANVAS.lg.columns
  const start: PlacedItem[] = items.map((item) => ({ item, box: item.layout.lg }))
  const needs: Record<string, number> = {}
  for (const { item, box } of start) {
    const { width } = boxStyle(box, column, ROW_HEIGHT)
    const chart = answers.get(item.config.key)
    if (chart) needs[item.config.key] = chartHeight(tools, chart, width)
    if (item.type === 'TEXT') needs[item.config.key] = textHeight(textFor(item), width, item)
  }
  const placed = dropEmptyRows(growToFit(start, needs, ROW_HEIGHT))
  const body = canvasHeight(canvasRows(placed.map((p) => p.box)), ROW_HEIGHT)

  const title = inLocale(locale, bundle.title, bundle.title_en)
  const pageName = bundle.pages.length > 1 ? inLocale(locale, page.title, page.title_en) : null
  const room = inner - 260 - shift
  const heading = wrap(pageName ? `${title}: ${pageName}` : title, room, 26, 800, 3)
  const about = bundle.description
    ? wrap(inLocale(locale, bundle.description, bundle.description_en), room, 14, 400, 3)
    : []
  const choices = choicesInWords(job, [page])
  const chosen = choices.length
    ? wrap(t('board.download.picked', { list: choices.join('; ') }), room, 13, 600, 3)
    : []
  const band = Math.max(
    22 + heading.length * 34 + about.length * 20 + chosen.length * 19 + 22,
    plate ? plate.height + 44 : 0,
  )
  const foot = [...sourcesInWords(board, locale, t), downloadedAt(locale, t)].flatMap((line) =>
    wrap(line, inner, 12),
  )
  const total = EDGE + band + 14 + body + 18 + foot.length * 18 + EDGE - 8

  const { canvas, ctx, scale } = paperSize(WIDTH, total)
  const paper = new Paper(ctx, tools, scale)
  // The ground of the dashboard as a light screen shows it: its palette's, its own, or white.
  ctx.fillStyle = groundOf(bundle.theme, false)
  ctx.fillRect(0, 0, WIDTH, total)

  // The banner in the colours of the palette, as on screen (board/banner.ts).
  const banner = BANNERS[board.palette]
  const fill = ctx.createLinearGradient(EDGE, 0, WIDTH - EDGE, 0)
  fill.addColorStop(0, banner.from)
  fill.addColorStop(0.5, banner.middle)
  fill.addColorStop(1, banner.to)
  paper.box({ x: EDGE, y: EDGE, w: inner, h: band }, { fill, radius: 16 })
  if (logos && plate) paintPlate(paper, logos, EDGE + 26, EDGE + (band - plate.height) / 2)
  let top = EDGE + 22
  const left = EDGE + 26 + shift
  top = paper.lines(heading, left, top, {
    size: 26,
    weight: 800,
    color: '#ffffff',
    leading: 34 / 26,
  })
  top = paper.lines(about, left, top, { size: 14, color: '#e8f1fb', leading: 20 / 14 })
  paper.lines(chosen, left, top, { size: 13, weight: 600, color: '#ffffff', leading: 19 / 13 })
  paintBrand(paper, WIDTH - EDGE - 26, EDGE + band / 2)

  for (const { item, box } of placed) {
    const place = boxStyle(box, column, ROW_HEIGHT)
    const rect: Rect = {
      x: EDGE + place.left,
      y: EDGE + band + 14 + place.top,
      w: place.width,
      h: place.height,
    }
    const chart = answers.get(item.config.key)
    const tint = cardTint(item, bundle.theme)
    if (chart) paintChart(paper, rect, chart, item.config.frame !== false, tint)
    else if (item.type === 'FILTER') paintFilter(paper, rect, item, board, tint)
    else if (item.type === 'TEXT') paintText(paper, rect, item, textFor(item), tint, bundle.theme)
    else if (item.type === 'IMAGE') paintImage(paper, rect, item, pictures.get(item.config.key))
  }
  paper.lines(foot, EDGE, EDGE + band + 14 + body + 18, {
    size: 12,
    color: PAPER.theme.muted,
    leading: 18 / 12,
  })
  return canvas
}

const textOf = (item: CanvasItem, board: Board, locale: Locale) =>
  fillDates(inLocale(locale, item.config.text ?? '', item.config.text_en), board.stamps, locale)

const padOf = (item: CanvasItem) => ((item.config.tone ?? 'PLAIN') === 'PLAIN' ? 4 : 16)

const textHeight = (text: string, width: number, item: CanvasItem) =>
  textLines(text, width - 2 * padOf(item)).reduce(
    (sum, line) => sum + line.size * 1.5 + line.gap,
    2 * padOf(item),
  )

function paintText(
  paper: Paper,
  rect: Rect,
  item: CanvasItem,
  text: string,
  tint: string | null,
  theme: DashboardTheme,
) {
  const { tone = 'PLAIN', align = 'LEFT' } = item.config
  const pad = padOf(item)
  const palette = theme.palette ?? 'PASKER'
  // Only a soft text is a card, so only a soft text can be tinted (card-look.ts).
  const card = cardPaint(tint, palette)
  if (tone === 'SOFT') {
    paper.box(
      rect,
      tint ? { fill: card.fill, stroke: card.edge } : { fill: card.soft, stroke: PAPER.line },
    )
  }
  // A solid text in its own colour or the palette's, with letters that read on it.
  const solid =
    tone === 'BRAND'
      ? item.config.color
        ? fillLook(item.config.color, false, groundOf(theme, false))
        : { fill: boardSteps(palette, false)?.fill[700] ?? PAPER.brand, ink: '#ffffff' }
      : null
  if (solid) paper.box(rect, { fill: solid.fill })
  const lines = textLines(text, rect.w - 2 * pad)
  let y = rect.y + Math.max(pad, (rect.h - textHeight(text, rect.w, item)) / 2 + pad)
  const x =
    align === 'CENTER'
      ? rect.x + rect.w / 2
      : align === 'RIGHT'
        ? rect.x + rect.w - pad
        : rect.x + pad
  for (const line of lines) {
    y += line.gap
    const color = solid ? solid.ink : line.weight > 400 ? card.title : PAPER.theme.ink
    const list = line.indent > 0
    if (line.bullet) paper.text('•', rect.x + pad + 3, y + line.size * 1.05, { size: 14, color })
    paper.text(line.text, list ? rect.x + pad + line.indent : x, y + line.size * 1.05, {
      size: line.size,
      weight: line.weight,
      color,
      align: list ? 'left' : align === 'CENTER' ? 'center' : align === 'RIGHT' ? 'right' : 'left',
    })
    y += line.size * 1.5
  }
}

/** On paper a filter is a fact: its name and what was chosen. */
function paintFilter(
  paper: Paper,
  rect: Rect,
  item: CanvasItem,
  board: Board,
  tint: string | null,
) {
  const { locale, t } = paper.tools
  const target = item.config.targets?.[0]
  const field = target && board.bundle.datasets[target.dataset]?.fields[target.field]
  if (!field) return
  const title = item.config.title
    ? inLocale(locale, item.config.title, item.config.title_en)
    : inLocale(locale, field.label, field.label_en)
  const value = filterInWords({ ...paper.tools, board }, item)?.value ?? t('board.filter.all')
  const card = cardPaint(tint, board.palette)
  paper.box(rect, { fill: card.fill, stroke: card.edge })
  const middle = rect.y + rect.h / 2
  paper.text(title, rect.x + 14, middle - 5, {
    size: 11,
    weight: 600,
    color: PAPER.theme.muted,
    room: rect.w - 28,
  })
  paper.text(value, rect.x + 14, middle + 14, {
    size: 14,
    weight: 700,
    color: card.title,
    room: rect.w - 28,
  })
}

function paintImage(
  paper: Paper,
  rect: Rect,
  item: CanvasItem,
  image: HTMLImageElement | null | undefined,
) {
  if (!image || !image.naturalWidth) return
  const { ctx } = paper
  const pick = item.config.fit === 'COVER' ? Math.max : Math.min
  const scale = pick(rect.w / image.naturalWidth, rect.h / image.naturalHeight)
  const w = image.naturalWidth * scale
  const h = image.naturalHeight * scale
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 12)
  ctx.clip()
  ctx.drawImage(image, rect.x + (rect.w - w) / 2, rect.y + (rect.h - h) / 2, w, h)
  ctx.restore()
}

/** "DashBoard oleh PASKER ID", right-aligned, so a loose page still says where it is from. */
function paintBrand(paper: Paper, right: number, middle: number) {
  const { ctx } = paper
  const size = 27
  paper.font(size, 800)
  const first = ctx.measureText('Dash').width
  paper.font(size, 300)
  const second = ctx.measureText('Board').width
  const left = right - first - second
  paper.text('Dash', left, middle + 5, { size, weight: 800, color: '#ffffff' })
  paper.text('Board', left + first, middle + 5, { size, weight: 300, color: '#ffffff' })
  paper.text('oleh PASKER ID', right, middle + 18, {
    size: 9.5,
    weight: 600,
    color: '#d5e5f6',
    align: 'right',
  })
  const [x = 0, y = 0, w = 24] = MARK_VIEWBOX.split(' ').map(Number)
  const scale = 38 / w
  ctx.save()
  ctx.translate(left - 46, middle - 19)
  ctx.scale(scale, scale)
  ctx.translate(-x, -y)
  ctx.lineWidth = MARK_STROKE_WIDTH
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#ffffff'
  ctx.stroke(new Path2D(MARK_PATH))
  ctx.fillStyle = '#4fd1c1'
  ctx.beginPath()
  ctx.arc(MARK_DOT.cx, MARK_DOT.cy, MARK_DOT.r, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export interface LogoPictures {
  kemnaker: HTMLImageElement
  pasker: HTMLImageElement
}

/** The logos for the head of a file; when they cannot be read the file goes without them. */
export async function logoPictures(): Promise<LogoPictures | null> {
  const load = async (src: string) => {
    const image = new Image()
    image.src = src
    await image.decode()
    return image
  }
  try {
    const [kemnaker, pasker] = await Promise.all([load(LOGOS.kemnaker.src), load(LOGOS.pasker.src)])
    return { kemnaker, pasker }
  } catch {
    return null
  }
}

/** The logos on their white plate, as on screen (LogoPlate.tsx), never stretched. */
export function paintPlate(paper: Paper, logos: LogoPictures, x: number, y: number) {
  const { ctx } = paper
  const { width, height } = plateSize()
  paper.box({ x, y, w: width, h: height }, { fill: '#ffffff', radius: PLATE.radius })
  // Each picture keeps its own proportions: the width follows from the height.
  const draw = (image: HTMLImageElement, left: number, tall: number) => {
    const wide = (tall * image.naturalWidth) / Math.max(1, image.naturalHeight)
    ctx.drawImage(image, left, y + (height - tall) / 2, wide, tall)
    return wide
  }
  let left = x + PLATE.padX
  left += draw(logos.kemnaker, left, LOGOS.kemnaker.height) + PLATE.gap
  ctx.fillStyle = '#d3dae4'
  ctx.fillRect(left, y + (height - 36) / 2, PLATE.rule, 36)
  left += PLATE.rule + PLATE.gap
  draw(logos.pasker, left, LOGOS.pasker.height)
}
