import {
  buildXlsx,
  formatNumber,
  type CanvasItem,
  type ChartType,
  type Locale,
  type QueryResult,
} from '@dashboard/shared'
import type { QueryClient } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import JSZip from 'jszip'
import PptxGenJS from 'pptxgenjs'
import { mapsReadyFor } from '../charts/geo'
import { kpiFigure, kpiInk, sparkLines } from '../charts/kpi'
import { mainColor, themed } from '../charts/palette'
import { noFigures, noRows, withheldNotes } from '../charts/remarks'
import { dimLabel, shapeOf, tableOf, type ChartWords } from '../charts/shape'
import { clip, textWidth, wrap } from '../charts/text'
import { inLocale } from '../i18n/use-locale'
import { saveFile } from '../lib/download'
import { BANNERS } from './banner'
import type { Board } from './board-context'
import { boardSteps, groundOf } from './board-look'
import { choicesInWords, namesForFile } from './choices'
import { downloadedAt, fileName, sourcesInWords } from './files'
import { plateSize } from './logos'
import { cardPaint, paintChart, PAPER, Paper, type ChartPicture, type PaintTools } from './paint'
import { answersFor, logoPictures, paintPlate } from './save-board'
import {
  isNative,
  LABEL_SIZE,
  mostCategories,
  partsOf,
  SLIDE_FONT,
  slideChart,
  type CartesianSpec,
  type DonutSpec,
  type Mark,
  type SlideChart,
  type ValueAxis,
} from './slide-chart'
import {
  cardRows,
  deckPlan,
  headingLines,
  tableCut,
  tableWidths,
  twoLineWidth,
  type PlannedChart,
  type PlannedPage,
} from './slide-plan'
import { chartSheet, finishChart, kindsOf } from './slide-xml'

/**
 * The dashboard as a PowerPoint deck (owner, 23 December 2026): a wide cover with the title,
 * the filters, "Data per" and the logos, then one chart per slide in the dashboard's colours.
 * Bars, lines, areas and rings stay charts the owner can change in PowerPoint; maps and the
 * other kinds come as sharp pictures; tables as tables. Every slide says where its figures
 * come from, and its notes say the rest.
 */

export const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'

/** Wide slides, in inches. */
const W = 13.333
const H = 7.5
const EDGE = 0.55
const PAD = 0.25
const GAP = 0.25
/** Type sizes in points: every title alike, body text, and nothing smaller than 14. */
const TITLE = 28
const BODY = 16
const SMALL = LABEL_SIZE
/** Segoe UI's line, as PowerPoint spaces single lines. */
const LEADING = 1.33
/** Drawing pixels per inch of a picture: its 12 px text comes out at about 15 pt. */
const PX = 56
const PICTURE_SCALE = 4
const PLATE_SCALE = 5
const PLATE_HEIGHT = 0.5
const COVER_PLATE_HEIGHT = 0.8
const BANNER_NAME = 'Banner'
/** pptxgenjs draws a shape along points of its own, though its types do not list it. */
const FREE_SHAPE = 'custGeom' as string as PptxGenJS.SHAPE_NAME
/** As the other files of the site name their maker (pdf.ts). */
const AUTHOR = 'DashBoard oleh Pasker ID'

const SUCCESS = { ink: '#17734a', soft: '#e0f4ea' }
const DANGER = { ink: '#b42318', soft: '#fde8e5' }
const NEUTRAL = '#edf2f8'
const ON_BANNER = '#e8f1fb'

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** The edges of a table cell: top, right, bottom, left. */
type Edges = [
  PptxGenJS.BorderProps,
  PptxGenJS.BorderProps,
  PptxGenJS.BorderProps,
  PptxGenJS.BorderProps,
]

/** What a deck is made of: the board's colours and words, and its pages with their figures. */
export interface DeckInput {
  board: Pick<Board, 'bundle' | 'state' | 'stamps' | 'palette' | 'colors' | 'fieldName'>
  pages: PlannedPage[]
  locale: Locale
  words: ChartWords
  t: TFunction
  /** The cover of the dashboard; left out in the deck of one chart. */
  cover: boolean
}

/** What only a browser draws: pictures of charts PowerPoint has not, and the logos. */
export interface DeckPictures {
  /** A PNG ("image/png;base64,...") of a chart filling `width` x `height` inches, or null. */
  chart(chart: ChartPicture, width: number, height: number): Promise<string | null>
  plate(): Promise<string | null>
}

interface Look {
  ground: string
  title: string
  kicker: string
  soft: string
  ink: string
  muted: string
  grid: string
  axis: string
  line: string
}

interface Deck {
  pptx: PptxGenJS
  input: DeckInput
  look: Look
  lang: string
  plate: string | null
  pictures: DeckPictures
  /** Every chart added, in order, to be finished by hand. */
  charts: SlideChart[]
  /** Several pages: each slide names its page. */
  paged: boolean
  /** Slides made so far, for the time the whole talk takes. */
  slides: number
}

const inch = (points: number) => points / 72
const lineHeight = (size: number) => inch(size * LEADING)
const hex = (color: string) => color.replace('#', '').slice(0, 6).toUpperCase()

const isTimed = (type: ChartType) =>
  type === 'LINE' || type === 'AREA' || type === 'COMBO' || type === 'BAR'

/**
 * The lines a text takes in a box this wide, measured a little narrow so that PowerPoint
 * never needs a line more; beyond `most` lines the rest is cut with an ellipsis.
 */
function linesOf(text: string, width: number, size: number, bold = false, most = 3) {
  const room = width * 72 * (bold ? 0.9 : 0.95)
  const lines = text
    .split('\n')
    .map((part) => part.trim())
    .filter(Boolean)
    .flatMap((part) => wrap(part, room, 99, size, SLIDE_FONT))
  if (lines.length <= most) return { lines, text: text.trim() }
  const kept = [
    ...lines.slice(0, most - 1),
    clip(lines.slice(most - 1).join(' '), room, size, SLIDE_FONT),
  ]
  return { lines: kept, text: kept.join(' ') }
}

interface TextLook {
  size: number
  color: string
  bold?: boolean
  align?: 'left' | 'center' | 'right'
  valign?: 'top' | 'middle' | 'bottom'
  name?: string
}

function addText(
  deck: Deck,
  slide: PptxGenJS.Slide,
  text: string | PptxGenJS.TextProps[],
  box: Box,
  look: TextLook,
) {
  slide.addText(text, {
    ...box,
    fontFace: SLIDE_FONT,
    fontSize: look.size,
    color: hex(look.color),
    bold: look.bold ?? false,
    align: look.align ?? 'left',
    valign: look.valign ?? 'top',
    margin: 0,
    fit: 'none',
    lang: deck.lang,
    ...(look.name && { objectName: look.name }),
  })
}

/** A white card without a line, as the charts sit on the dashboard. */
const addCard = (slide: PptxGenJS.Slide, box: Box, name?: string) =>
  slide.addShape('roundRect', {
    ...box,
    fill: { color: 'FFFFFF' },
    line: { type: 'none' },
    rectRadius: 0.14,
    ...(name && { objectName: name }),
  })

function plateBox(height: number): Box {
  const size = plateSize()
  const w = (height * size.width) / size.height
  return { x: W - EDGE - w, y: 0.42, w, h: height }
}

/** The logos' names, as the plate on screen gives them to screen readers. */
const logosText = (t: TFunction) => `${t('board.logos.kemnaker')} · ${t('board.logos.pasker')}`

const notesOf = (lines: (string | null | undefined)[]) =>
  lines.filter((line): line is string => Boolean(line && line.trim())).join('\n')

/** How long a presenter needs, as the owner set it: half a minute for the cover, a minute a slide. */
const COVER_SECONDS = 30
const SLIDE_SECONDS = 60

/** A new slide, counted so the cover can say how long the whole talk takes. */
function newSlide(deck: Deck): PptxGenJS.Slide {
  deck.slides += 1
  return deck.pptx.addSlide()
}

/** The last line of the notes of a slide after the cover. */
const slideTime = (t: TFunction) => t('board.slides.minutes', { count: SLIDE_SECONDS / 60 })

// ------------------------------------------------------------------------------- the frame

interface Layout {
  kicker: string | null
  title: { text: string; lines: number }
  subtitle: { text: string; lines: number } | null
  sources: string[]
  notes: { text: string; lines: number } | null
  card: Box
  /** Where the chart goes, inside the card. */
  frame: Box
  head: number
  foot: number
}

/** Title above, sources below, a card between them: measured before anything is drawn. */
function layoutOf(parts: {
  kicker: string | null
  title: string
  subtitle: string | null
  sources: string[]
  notes: string[]
}): Layout {
  const plate = plateBox(PLATE_HEIGHT)
  const room = W - 2 * EDGE - plate.w - 0.35
  let y = plate.y
  if (parts.kicker) y += lineHeight(BODY) + 0.02
  const title = linesOf(parts.title, room, TITLE, true, 3)
  y += title.lines.length * lineHeight(TITLE)
  const subtitle = parts.subtitle ? linesOf(parts.subtitle, room, BODY, false, 2) : null
  if (subtitle) y += 0.04 + subtitle.lines.length * lineHeight(BODY)
  const head = Math.max(y, plate.y + plate.h)

  const footRoom = W - 2 * EDGE - 1
  const count = parts.sources.reduce(
    (sum, line) => sum + linesOf(line, footRoom, SMALL, false, 3).lines.length,
    0,
  )
  const foot = H - 0.36 - count * lineHeight(SMALL)

  const card = { x: EDGE, y: head + 0.22, w: W - 2 * EDGE, h: foot - 0.16 - (head + 0.22) }
  const noteText = parts.notes.filter(Boolean).join(' ')
  const notes = noteText ? linesOf(noteText, card.w - 2 * PAD, SMALL, false, 3) : null
  const noteHeight = notes ? notes.lines.length * lineHeight(SMALL) + 0.12 : 0
  return {
    kicker: parts.kicker,
    title: { text: title.text, lines: title.lines.length },
    subtitle: subtitle ? { text: subtitle.text, lines: subtitle.lines.length } : null,
    sources: parts.sources,
    notes: notes && { text: notes.text, lines: notes.lines.length },
    card,
    frame: {
      x: card.x + PAD,
      y: card.y + PAD,
      w: card.w - 2 * PAD,
      h: card.h - 2 * PAD - noteHeight,
    },
    head,
    foot,
  }
}

function drawLayout(deck: Deck, slide: PptxGenJS.Slide, layout: Layout, withCard = true) {
  const { look, input } = deck
  slide.background = { color: hex(look.ground) }
  const plate = plateBox(PLATE_HEIGHT)
  if (deck.plate) {
    slide.addImage({ data: deck.plate, ...plate, altText: logosText(input.t) })
  }
  const room = W - 2 * EDGE - plate.w - 0.35
  let y = plate.y
  if (layout.kicker) {
    addText(
      deck,
      slide,
      layout.kicker,
      { x: EDGE, y, w: room, h: lineHeight(BODY) },
      {
        size: BODY,
        color: look.kicker,
        bold: true,
      },
    )
    y += lineHeight(BODY) + 0.02
  }
  const titleHeight = layout.title.lines * lineHeight(TITLE)
  addText(
    deck,
    slide,
    layout.title.text,
    { x: EDGE, y, w: room, h: titleHeight },
    {
      size: TITLE,
      color: look.title,
      bold: true,
      name: 'Judul',
    },
  )
  y += titleHeight
  if (layout.subtitle) {
    const h = layout.subtitle.lines * lineHeight(BODY)
    addText(
      deck,
      slide,
      layout.subtitle.text,
      { x: EDGE, y: y + 0.04, w: room, h },
      {
        size: BODY,
        color: look.muted,
      },
    )
  }
  const footRoom = W - 2 * EDGE - 1
  const bottom = H - 0.36
  if (layout.sources.length > 0) {
    addText(
      deck,
      slide,
      layout.sources.join('\n'),
      { x: EDGE, y: layout.foot, w: footRoom, h: bottom - layout.foot },
      { size: SMALL, color: look.muted, valign: 'bottom', name: 'Sumber' },
    )
  }
  slide.slideNumber = {
    x: W - EDGE - 0.9,
    y: bottom - lineHeight(SMALL),
    w: 0.9,
    h: lineHeight(SMALL),
    fontFace: SLIDE_FONT,
    fontSize: SMALL,
    color: hex(look.muted),
    align: 'right',
    margin: 0,
  }
  if (!withCard) return
  addCard(slide, layout.card)
  if (layout.notes) {
    const h = layout.notes.lines * lineHeight(SMALL)
    addText(
      deck,
      slide,
      layout.notes.text,
      { x: layout.frame.x, y: layout.card.y + layout.card.h - PAD - h, w: layout.frame.w, h },
      { size: SMALL, color: look.muted },
    )
  }
}

/** A short message in the middle of a card where a chart has nothing to show. */
function addMessage(deck: Deck, slide: PptxGenJS.Slide, box: Box, text: string) {
  addText(deck, slide, text, box, {
    size: BODY,
    color: deck.look.muted,
    align: 'center',
    valign: 'middle',
  })
}

// ------------------------------------------------------------------------------- the cover

function addCover(deck: Deck) {
  const { input, look } = deck
  const { board, locale, t } = input
  const { bundle } = board
  const slide = newSlide(deck)
  slide.background = { color: hex(look.ground) }
  const title = inLocale(locale, bundle.title, bundle.title_en)
  const about = bundle.description
    ? inLocale(locale, bundle.description, bundle.description_en)
    : null
  const choices = choicesInWords(
    input,
    input.pages.map(({ page }) => page),
  )
  const picked = choices.length ? t('board.download.picked', { list: choices.join('; ') }) : null
  const sources = sourcesInWords(board, locale, t)
  const stamp = downloadedAt(locale, t)

  const plate = plateBox(COVER_PLATE_HEIGHT)
  const inner = 0.45
  const banner = { x: EDGE, y: 0, w: W - 2 * EDGE, h: 0 }
  const left = banner.x + inner + (deck.plate ? plate.w + 0.45 : 0)
  const room = banner.x + banner.w - inner - left
  const heading = linesOf(title, room, TITLE, true, 3)
  const description = about ? linesOf(about, room, 18, false, 4) : null
  const textHeight =
    heading.lines.length * lineHeight(TITLE) +
    (description ? 0.12 + description.lines.length * lineHeight(18) : 0)
  banner.h = Math.max(textHeight, deck.plate ? plate.h : 0) + 2 * 0.55

  const cardRoom = banner.w - 2 * 0.35
  const facts = [
    ...(picked ? [{ text: picked, size: BODY, color: look.ink, bold: true }] : []),
    ...sources.map((text) => ({ text, size: BODY, color: look.ink, bold: false })),
    { text: stamp, size: SMALL, color: look.muted, bold: false },
  ].map((fact) => ({ ...fact, ...linesOf(fact.text, cardRoom, fact.size, fact.bold, 4) }))
  const factsHeight = facts.reduce(
    (sum, fact) => sum + fact.lines.length * lineHeight(fact.size) + 0.06,
    0,
  )
  const card = { x: EDGE, y: 0, w: banner.w, h: factsHeight + 2 * 0.3 }
  // Banner and card together in the middle of the slide.
  const block = banner.h + 0.25 + card.h
  banner.y = Math.max(EDGE, (H - block) / 2)
  card.y = banner.y + banner.h + 0.25

  slide.addShape('roundRect', {
    ...banner,
    fill: { color: hex(BANNERS[board.palette].middle) },
    line: { type: 'none' },
    rectRadius: 0.22,
    objectName: BANNER_NAME,
  })
  if (deck.plate) {
    slide.addImage({
      data: deck.plate,
      x: banner.x + inner,
      y: banner.y + (banner.h - plate.h) / 2,
      w: plate.w,
      h: plate.h,
      altText: logosText(t),
    })
  }
  let y = banner.y + (banner.h - textHeight) / 2
  const headingHeight = heading.lines.length * lineHeight(TITLE)
  addText(
    deck,
    slide,
    heading.text,
    { x: left, y, w: room, h: headingHeight },
    {
      size: TITLE,
      color: '#ffffff',
      bold: true,
      name: 'Judul',
    },
  )
  y += headingHeight + 0.12
  if (description) {
    const h = description.lines.length * lineHeight(18)
    addText(
      deck,
      slide,
      description.text,
      { x: left, y, w: room, h },
      { size: 18, color: ON_BANNER },
    )
  }

  addCard(slide, card)
  let top = card.y + 0.3
  for (const fact of facts) {
    const h = fact.lines.length * lineHeight(fact.size)
    addText(deck, slide, fact.text, { x: card.x + 0.35, y: top, w: cardRoom, h }, fact)
    top += h + 0.06
  }
  // Written once every slide is made, with the time the whole talk takes.
  return { slide, lines: [title, about, picked, ...sources, stamp] }
}

// ----------------------------------------------------------------------------- key figures

const kpiTone = (change: number, good: 'UP' | 'DOWN' | 'NONE') =>
  good === 'NONE' || change === 0
    ? { ink: PAPER.theme.muted, soft: NEUTRAL }
    : change > 0 === (good === 'UP')
      ? SUCCESS
      : DANGER

const titleOf = (chart: ChartPicture, locale: Locale) =>
  chart.title ?? inLocale(locale, chart.worksheet.title, chart.worksheet.title_en)

/** Why a chart shows nothing, in the words of the dashboard; null when it shows something. */
function nothingIn(chart: ChartPicture, t: TFunction): string | null {
  const { result, worksheet } = chart
  if (!result) return chart.problem ?? t('chart.empty')
  const type = worksheet.chart_type
  const nothing =
    noRows(result, t) ??
    (type === 'KPI' || (type === 'TABLE' && result.rows.length > 0) ? null : noFigures(result, t))
  return nothing ? `${nothing.title}. ${nothing.body}` : null
}

/** The size of a figure on a card: as large as the card allows, within these bounds. */
const FIGURE = { most: 54, least: 24 }
/** A card is never wider than this, so that a lone figure does not stretch over the slide. */
const CARD_WIDTH = 4.4
const PILL_HEIGHT = 0.32
const SPARK_HEIGHT = 0.6

interface KpiPiece {
  text: string
  kind: 'PERIOD' | 'CHANGE' | 'AGAINST'
  x: number
  row: number
  w: number
}

/** A key figure, measured for a card of this width before anything is drawn. */
interface KpiCard {
  title: { text: string; lines: number }
  nothing: string | null
  figure: string
  size: number
  color: string
  tone: { ink: string; soft: string }
  pieces: KpiPiece[]
  rows: number
  others: { label: string; value: string }[]
  trend: (number | null)[]
  stroke: string
  notes: string
}

function kpiCardOf(deck: Deck, entry: PlannedChart, width: number): KpiCard {
  const { input, look } = deck
  const { locale, t, words } = input
  const { chart } = entry
  const room = width - 2 * PAD
  const title = linesOf(titleOf(chart, locale), room, BODY, true, 2)
  const nothing = nothingIn(chart, t)
  const empty: KpiCard = {
    title: { text: title.text, lines: title.lines.length },
    nothing,
    figure: '',
    size: FIGURE.least,
    color: look.title,
    tone: { ink: look.muted, soft: NEUTRAL },
    pieces: [],
    rows: 0,
    others: [],
    trend: [],
    stroke: look.title,
    notes: `${title.text}: ${nothing ?? ''}`,
  }
  const { result } = chart
  if (nothing || !result) return empty
  const { style } = chart.worksheet
  const found = kpiFigure(result, shapeOf(result, locale, words, { fillTime: false }), style)
  const figure = formatNumber(found.value, found.format, locale)
  const widest = inch(textWidth(figure, FIGURE.most, SLIDE_FONT, 700))
  const size = Math.round(
    Math.max(
      FIGURE.least,
      Math.min(FIGURE.most, (FIGURE.most * room * 0.94) / Math.max(0.01, widest)),
    ),
  )

  // As under the figure on screen: the period, the change in its coloured pill, and what it
  // is compared with. A piece that does not fit beside the others starts a new row.
  const texts: Pick<KpiPiece, 'text' | 'kind'>[] = []
  if (found.period) texts.push({ text: found.period, kind: 'PERIOD' })
  if (found.change !== null) {
    const sign = found.change > 0 ? '+' : ''
    const arrow = found.change > 0 ? '▲' : found.change < 0 ? '▼' : '='
    const percent = formatNumber(found.change, { style: 'PERCENT', decimals: 1 }, locale)
    texts.push({ text: `${arrow} ${sign}${percent}`, kind: 'CHANGE' })
    if (found.before) {
      texts.push({ text: t('chart.kpi.against', { period: found.before }), kind: 'AGAINST' })
    }
  }
  const pieces: KpiPiece[] = []
  let x = 0
  let row = 0
  for (const piece of texts) {
    const bold = piece.kind !== 'AGAINST'
    const w = Math.min(
      room,
      inch(textWidth(piece.text, SMALL, SLIDE_FONT, bold ? 700 : 400)) * 1.08 +
        (piece.kind === 'CHANGE' ? 0.26 : 0.02),
    )
    if (x > 0 && x + w > room) {
      x = 0
      row += 1
    }
    pieces.push({ ...piece, x, row, w })
    x += w + 0.12
  }
  const others = result.measures.slice(1, 4).map((measure, i) => ({
    label: dimLabel(measure, locale) || words.rows,
    value: formatNumber(result.totals[i + 1], measure.format, locale),
  }))
  return {
    ...empty,
    figure,
    size,
    // The figure in the chart's own colour where it reads well enough, as on screen.
    color: kpiInk(style, PAPER.theme, size)?.value ?? look.title,
    tone: kpiTone(found.change ?? 0, style.kpi?.good ?? 'NONE'),
    pieces,
    rows: pieces.length ? row + 1 : 0,
    others,
    trend: found.trend,
    stroke: themed(mainColor(style, style.palette ?? input.board.palette), PAPER.theme),
    notes: [
      `${title.text}: ${figure}`,
      pieces.map((piece) => piece.text).join(' '),
      ...others.map((other) => `${other.label}: ${other.value}`),
    ]
      .filter(Boolean)
      .join(' · '),
  }
}

/** The height a card needs for all it shows. */
function kpiHeight(card: KpiCard): number {
  const title = card.title.lines * lineHeight(BODY)
  if (card.nothing !== null) return 2 * PAD + title + 0.1 + 2 * lineHeight(SMALL)
  return (
    2 * PAD +
    title +
    0.06 +
    lineHeight(card.size) +
    (card.rows ? 0.06 + card.rows * (PILL_HEIGHT + 0.06) : 0) +
    card.others.length * (lineHeight(SMALL) + 0.02) +
    (card.trend.length > 0 ? 0.12 + SPARK_HEIGHT : 0)
  )
}

/** One key figure as its card on the dashboard shows it. */
function drawKpiCard(deck: Deck, slide: PptxGenJS.Slide, box: Box, card: KpiCard) {
  const { look } = deck
  addCard(slide, box)
  const inner = { x: box.x + PAD, y: box.y + PAD, w: box.w - 2 * PAD, h: box.h - 2 * PAD }
  const titleHeight = card.title.lines * lineHeight(BODY)
  addText(
    deck,
    slide,
    card.title.text,
    { ...inner, h: titleHeight },
    {
      size: BODY,
      color: look.muted,
      bold: true,
    },
  )
  if (card.nothing !== null) {
    const rest = { ...inner, y: inner.y + titleHeight, h: inner.h - titleHeight }
    addText(deck, slide, card.nothing, rest, { size: SMALL, color: look.muted, valign: 'middle' })
    return
  }
  let y = inner.y + titleHeight + 0.06
  addText(
    deck,
    slide,
    card.figure,
    { x: inner.x, y, w: inner.w, h: lineHeight(card.size) },
    {
      size: card.size,
      color: card.color,
      bold: true,
      name: 'Angka',
    },
  )
  y += lineHeight(card.size)
  if (card.rows) {
    y += 0.06
    for (const piece of card.pieces) {
      const at = {
        x: inner.x + piece.x,
        y: y + piece.row * (PILL_HEIGHT + 0.06),
        w: piece.w,
        h: PILL_HEIGHT,
      }
      if (piece.kind === 'CHANGE') {
        slide.addShape('roundRect', {
          ...at,
          fill: { color: hex(card.tone.soft) },
          line: { type: 'none' },
          rectRadius: PILL_HEIGHT / 2,
        })
      }
      addText(deck, slide, piece.text, at, {
        size: SMALL,
        color: piece.kind === 'CHANGE' ? card.tone.ink : look.muted,
        bold: piece.kind !== 'AGAINST',
        align: piece.kind === 'CHANGE' ? 'center' : 'left',
        valign: 'middle',
      })
    }
    y += card.rows * (PILL_HEIGHT + 0.06)
  }
  for (const other of card.others) {
    addText(
      deck,
      slide,
      [
        { text: `${other.label}: `, options: { color: hex(look.muted) } },
        { text: other.value, options: { color: hex(look.ink), bold: true } },
      ],
      { x: inner.x, y, w: inner.w, h: lineHeight(SMALL) },
      { size: SMALL, color: look.muted },
    )
    y += lineHeight(SMALL) + 0.02
  }
  if (card.trend.length === 0) return
  // The small line of the periods, in the chart's own colour, along the foot of the card.
  const spark = { x: inner.x, y: inner.y + inner.h - SPARK_HEIGHT, w: inner.w, h: SPARK_HEIGHT }
  const stretches = sparkLines(card.trend, spark.w * 72 - 8, spark.h * 72 - 8)
  const points = stretches.flatMap((stretch) =>
    stretch.map((p, i) => ({
      x: inch(p.x + 4),
      y: inch(p.y + 4),
      ...(i === 0 && { moveTo: true }),
    })),
  )
  if (points.length > 1) {
    slide.addShape(FREE_SHAPE, {
      ...spark,
      points,
      line: { color: hex(card.stroke), width: 2 },
      fill: { type: 'none' },
    })
  }
  const end = points.at(-1)
  if (end) {
    const r = 0.05
    slide.addShape('ellipse', {
      x: spark.x + end.x - r,
      y: spark.y + end.y - r,
      w: 2 * r,
      h: 2 * r,
      fill: { color: hex(card.stroke) },
      line: { color: 'FFFFFF', width: 1.5 },
    })
  }
}

function addKpiSlide(
  deck: Deck,
  page: PlannedPage['page'],
  cards: PlannedChart[],
  part: number,
  parts: number,
) {
  const { input } = deck
  const { locale, t } = input
  const slide = newSlide(deck)
  const name = t('board.slides.kpi')
  const layout = layoutOf({
    kicker: deck.paged ? inLocale(locale, page.title, page.title_en) : null,
    title: parts > 1 ? t('board.slides.part', { title: name, part, count: parts }) : name,
    subtitle: null,
    sources: sourcesInWords(
      input.board,
      locale,
      t,
      cards.map((card) => card.chart.worksheet),
    ),
    notes: [],
  })
  drawLayout(deck, slide, layout, false)
  const top = layout.head + 0.25
  const area = { x: EDGE, y: top, w: W - 2 * EDGE, h: layout.foot - 0.2 - top }
  const rows = cardRows(cards.length)
  const most = Math.max(...rows)
  const cardW = Math.min(CARD_WIDTH, (area.w - (most - 1) * GAP) / most)
  const measured = cards.map((entry) => kpiCardOf(deck, entry, cardW))
  // Cards side by side stand level, as on the dashboard: all as tall as the tallest.
  const cardH = Math.min(
    (area.h - (rows.length - 1) * GAP) / rows.length,
    Math.max(1.7, ...measured.map(kpiHeight)),
  )
  let y = area.y + (area.h - (rows.length * cardH + (rows.length - 1) * GAP)) / 2
  let next = 0
  for (const count of rows) {
    const used = count * cardW + (count - 1) * GAP
    let x = area.x + (area.w - used) / 2
    for (const card of measured.slice(next, next + count)) {
      drawKpiCard(deck, slide, { x, y, w: cardW, h: cardH }, card)
      x += cardW + GAP
    }
    next += count
    y += cardH + GAP
  }
  const withheld = cards.flatMap((card) =>
    card.chart.result
      ? withheldNotes(card.chart.result, t).map((note) => `${titleOf(card.chart, locale)}: ${note}`)
      : [],
  )
  const choices = choicesInWords(input, [page])
  slide.addNotes(
    notesOf([
      ...measured.map((card) => card.notes),
      ...withheld,
      choices.length ? t('board.download.picked', { list: choices.join('; ') }) : null,
      ...layout.sources,
      slideTime(t),
    ]),
  )
}

// ---------------------------------------------------------------------------------- charts

const chartName = (mark: Mark): PptxGenJS.CHART_NAME =>
  mark === 'BAR' ? 'bar' : mark === 'AREA' ? 'area' : 'line'

function axisOptions(deck: Deck, axis: ValueAxis, horizontal: boolean): PptxGenJS.IChartOpts {
  const { look } = deck
  return {
    valAxisMinVal: axis.min,
    valAxisMaxVal: axis.max,
    valAxisMajorUnit: axis.step,
    valAxisLabelFormatCode: axis.code,
    valAxisHidden: !axis.shown,
    valAxisLabelColor: hex(look.muted),
    valAxisLabelFontFace: SLIDE_FONT,
    valAxisLabelFontSize: SMALL,
    valAxisLineShow: false,
    valAxisMajorTickMark: 'none',
    valGridLine: axis.grid ? { color: hex(look.grid), size: 0.75 } : { style: 'none' },
    ...(horizontal && { valAxisLabelPos: 'nextTo' }),
    ...(axis.title && {
      showValAxisTitle: true,
      valAxisTitle: axis.title,
      valAxisTitleColor: hex(look.muted),
      valAxisTitleFontFace: SLIDE_FONT,
      valAxisTitleFontSize: SMALL,
    }),
  }
}

function addCartesian(
  deck: Deck,
  slide: PptxGenJS.Slide,
  spec: CartesianSpec,
  box: Box,
  alt: string,
) {
  const { look, lang } = deck
  const kinds = kindsOf(spec)
  const data = (kind: (typeof kinds)[number]) =>
    kind.series.map(({ series }) => ({
      name: series.name,
      labels: spec.categories,
      // The figures are written again by hand (slide-xml.ts), where empty stays empty.
      values: series.values.map((value) => value ?? 0),
    }))
  const category: PptxGenJS.IChartOpts = {
    catAxisLabelColor: hex(look.ink),
    catAxisLabelFontFace: SLIDE_FONT,
    catAxisLabelFontSize: SMALL,
    catAxisLineShow: true,
    catAxisLineColor: hex(look.axis),
    catAxisLineSize: 1,
    catAxisMajorTickMark: 'none',
    catAxisLabelPos: 'low',
    catGridLine: { style: 'none' },
  }
  const twoSides = spec.second !== null
  const options: PptxGenJS.IChartOpts = {
    ...box,
    altText: alt,
    barDir: spec.horizontal ? 'bar' : 'col',
    showLegend: spec.legend !== null,
    legendPos: spec.legend === 'BOTTOM' ? 'b' : 't',
    legendFontFace: SLIDE_FONT,
    legendFontSize: BODY,
    legendColor: hex(look.ink),
    displayBlanksAs: 'gap',
    showValue: false,
    lang,
    ...category,
    ...(twoSides && spec.second
      ? {
          valAxes: [
            axisOptions(deck, spec.axis, spec.horizontal),
            axisOptions(deck, spec.second, spec.horizontal),
          ],
          catAxes: [category, { ...category, catAxisHidden: true }],
        }
      : axisOptions(deck, spec.axis, spec.horizontal)),
  }
  const only = kinds[0]
  if (kinds.length === 1 && only && !only.right) {
    slide.addChart(chartName(only.mark), data(only), options)
  } else {
    // pptxgenjs reads the options of a chart of several kinds from its second argument.
    const several: PptxGenJS.IChartMulti[] = kinds.map((kind) => ({
      type: chartName(kind.mark),
      data: data(kind),
      options: kind.right ? { secondaryValAxis: true, secondaryCatAxis: true } : {},
    }))
    slide.addChart(several, options as unknown as unknown[])
  }
  deck.charts.push(spec)
}

function addDonut(deck: Deck, slide: PptxGenJS.Slide, spec: DonutSpec, box: Box, alt: string) {
  const { look, input } = deck
  const { locale, words } = input
  const side = spec.list ? Math.min(box.h, box.w * 0.42) : Math.min(box.h, box.w)
  const ring = {
    x: spec.list ? box.x : box.x + (box.w - side) / 2,
    y: box.y + (box.h - side) / 2,
    w: side,
    h: side,
  }
  slide.addChart(
    spec.pie ? 'pie' : 'doughnut',
    [
      {
        name: spec.name,
        labels: spec.slices.map((s) => s.label),
        values: spec.slices.map((s) => s.value),
      },
    ],
    {
      ...ring,
      altText: alt,
      holeSize: 66,
      showLegend: false,
      showValue: false,
      showPercent: false,
      layout: { x: 0.02, y: 0.02, w: 0.96, h: 0.96 },
      lang: deck.lang,
    },
  )
  deck.charts.push(spec)
  if (spec.total) {
    // The whole in the middle of the ring, as on screen.
    const hole = side * 0.96 * 0.66
    const size = Math.max(
      16,
      Math.min(
        28,
        (28 * hole * 0.8) / Math.max(0.01, inch(textWidth(spec.total, 28, SLIDE_FONT, 700))),
      ),
    )
    const height = lineHeight(size) + lineHeight(SMALL)
    addText(
      deck,
      slide,
      [
        {
          text: spec.total,
          options: {
            fontSize: Math.round(size),
            bold: true,
            color: hex(look.ink),
            breakLine: true,
          },
        },
        { text: words.total, options: { fontSize: SMALL, color: hex(look.muted) } },
      ],
      { x: ring.x + (side - hole) / 2, y: ring.y + (side - height) / 2, w: hole, h: height },
      { size: SMALL, color: look.muted, align: 'center', valign: 'middle' },
    )
  }
  if (!spec.list || spec.slices.length === 0) return
  // The list beside the ring: name, figure and share, as the list beside it on screen.
  const left = ring.x + side + 0.45
  const width = box.x + box.w - left
  const rowHeight = Math.min(0.46, box.h / spec.slices.length)
  const valueWidth = Math.min(
    2.2,
    Math.max(
      ...spec.slices.map((s) =>
        inch(textWidth(formatNumber(s.value, spec.format, locale), BODY, SLIDE_FONT)),
      ),
    ) + 0.3,
  )
  const shareWidth = 1.05
  const nameWidth = Math.max(1, width - valueWidth - shareWidth)
  const rows: PptxGenJS.TableRow[] = spec.slices.map((slice) => {
    const name = clip(slice.label, (nameWidth - 0.45) * 72 * 0.95, BODY, SLIDE_FONT)
    const edge: Edges = [
      { type: 'none' },
      { type: 'none' },
      { pt: 0.75, color: hex(look.line) },
      { type: 'none' },
    ]
    return [
      {
        text: [
          { text: '■  ', options: { color: hex(slice.color) } },
          { text: name, options: { color: hex(look.ink) } },
        ],
        options: { border: edge },
      },
      {
        text: formatNumber(slice.value, spec.format, locale),
        options: { align: 'right', color: hex(look.ink), border: edge },
      },
      {
        text: formatNumber(slice.share, { style: 'PERCENT' }, locale),
        options: { align: 'right', bold: true, color: hex(look.ink), border: edge },
      },
    ]
  })
  const tableHeight = rowHeight * rows.length
  slide.addTable(rows, {
    x: left,
    y: box.y + (box.h - tableHeight) / 2,
    w: width,
    colW: [nameWidth, valueWidth, shareWidth],
    rowH: rowHeight,
    fontFace: SLIDE_FONT,
    fontSize: BODY,
    valign: 'middle',
    margin: [0.04, 0.08, 0.04, 0.08],
  })
}

function addTable(
  deck: Deck,
  slide: PptxGenJS.Slide,
  chart: ChartPicture,
  result: QueryResult,
  box: Box,
): string | null {
  const { input, look } = deck
  const { locale, t, words } = input
  const { header, rows } = tableOf(result, locale, words)
  const texts = result.dims.length
  const totals = Boolean(chart.worksheet.style.table?.totals)
  const rowHeight = 0.34
  const formatOf = (i: number) => result.measures[i]?.format ?? {}
  const total = totals
    ? [
        ...result.dims.map((_, i) => (i === 0 ? words.total : '')),
        ...result.totals.map((value, i) => formatNumber(value, formatOf(i), locale)),
      ]
    : null
  // The rows that fit under a heading of so many inches, and the note under a cut table.
  const fitting = (head: number) => {
    const fixed = head + (totals ? rowHeight : 0)
    const { cut } = tableCut(rows.length, (box.h - fixed) / rowHeight)
    return tableCut(rows.length, (box.h - fixed - (cut ? lineHeight(SMALL) + 0.1 : 0)) / rowHeight)
  }
  const figuresOf = (shown: number) =>
    rows
      .slice(0, shown)
      .map((row) => [
        ...row.members,
        ...row.values.map((value, i) => formatNumber(value, formatOf(i), locale)),
      ])
  const wide = (text: string, weight: number) => inch(textWidth(text, SMALL, SLIDE_FONT, weight))
  // A cell keeps 0.1 inch on either side, and a little over for how PowerPoint sets the font.
  const roomIn = (width: number) => (width - 0.2) * 0.95
  // A hair over, so a word measured to fit exactly is not cut for a rounding.
  const widthFor = (text: number) => text / 0.95 + 0.22
  const first = figuresOf(fitting(rowHeight).shown)
  // Figures and names as wide as they are; a heading may take two lines.
  const content = (i: number) =>
    Math.max(
      twoLineWidth(header[i] ?? '', (part) => wide(part, 700)),
      ...first.map((row) => wide(row[i] ?? '', 400)),
      total ? wide(total[i] ?? '', 700) : 0,
    )
  // A figure column needs all of its figures; the rest of the room goes to the names.
  const widths = tableWidths(
    header.map((_, i) => widthFor(i >= texts ? content(i) : Math.min(1, content(i)))),
    header.map((_, i) => (i >= texts ? widthFor(content(i)) : Math.min(4, widthFor(content(i))))),
    box.w,
  )
  // A heading that does not fit its column goes on to a second line rather than lose words.
  const heads = header.map((text, i) => {
    const room = roomIn(widths[i] ?? 1)
    return headingLines(text, room, (part) => wide(part, 700)).map((part) =>
      clip(part, room * 72, SMALL, SLIDE_FONT, 700),
    )
  })
  const headHeight = heads.some((lines) => lines.length > 1)
    ? rowHeight + lineHeight(SMALL)
    : rowHeight
  const { shown, cut } = fitting(headHeight)
  const body = first.slice(0, shown)
  const line: PptxGenJS.BorderProps = { pt: 0.75, color: hex(look.line) }
  const none: PptxGenJS.BorderProps = { type: 'none' }
  const options = (i: number, kind: 'head' | 'body' | 'total'): PptxGenJS.TableCellProps => ({
    align: i >= texts ? 'right' : 'left',
    bold: kind !== 'body',
    color: hex(kind === 'body' ? look.ink : look.title),
    ...(kind !== 'body' && { fill: { color: hex(look.soft) } }),
    border: [none, none, kind === 'body' ? line : none, none],
  })
  const cell = (text: string, i: number, kind: 'body' | 'total'): PptxGenJS.TableCell => ({
    // A figure has its room already (tableWidths); only names may be cut.
    text:
      i >= texts
        ? text
        : clip(text, roomIn(widths[i] ?? 1) * 72, SMALL, SLIDE_FONT, kind === 'body' ? 400 : 700),
    options: options(i, kind),
  })
  const table: PptxGenJS.TableRow[] = [
    heads.map((lines, i) => ({
      text: lines.map((part, n) => ({ text: part, options: { breakLine: n < lines.length - 1 } })),
      options: options(i, 'head'),
    })),
    ...body.map((row) => row.map((text, i) => cell(text, i, 'body'))),
    ...(total ? [total.map((text, i) => cell(text, i, 'total'))] : []),
  ]
  slide.addTable(table, {
    x: box.x,
    y: box.y,
    w: box.w,
    colW: widths,
    rowH: [headHeight, ...table.slice(1).map(() => rowHeight)],
    fontFace: SLIDE_FONT,
    fontSize: SMALL,
    valign: 'middle',
    margin: [0.04, 0.1, 0.04, 0.1],
  })
  if (!cut) return null
  // The same words as the PNG and PDF files use for a table that does not fit.
  const note = t('board.download.moreRows', { count: rows.length - shown })
  const below = box.y + headHeight + rowHeight * (table.length - 1) + 0.1
  addText(
    deck,
    slide,
    note,
    { x: box.x, y: below, w: box.w, h: lineHeight(SMALL) },
    { size: SMALL, color: look.muted },
  )
  return note
}

/** For a picture: the notes go beside it on the slide, not inside it. */
const quiet = (chart: ChartPicture, result: QueryResult): ChartPicture => ({
  title: null,
  subtitle: null,
  worksheet: { ...chart.worksheet, note: null, note_en: null },
  result: { ...result, masked: 0, rows: result.rows.map(({ x: _x, ...row }) => row) },
})

async function addChartSlides(deck: Deck, page: PlannedPage['page'], entry: PlannedChart) {
  const { input } = deck
  const { board, locale, t, words } = input
  const { chart } = entry
  const { worksheet, result } = chart
  const type = worksheet.chart_type
  const title = titleOf(chart, locale)
  const own = (locale === 'en' && worksheet.note_en) || worksheet.note || null
  const withheld = result ? withheldNotes(result, t) : []
  const choices = choicesInWords(input, [page], entry.item.config.key)
  const picked = choices.length ? t('board.download.picked', { list: choices.join('; ') }) : null
  const kicker = deck.paged ? inLocale(locale, page.title, page.title_en) : null
  const sources = sourcesInWords(board, locale, t, [worksheet])
  const parts = (notes: string[], name = title) => ({
    kicker,
    title: name,
    subtitle: chart.subtitle,
    sources,
    notes,
  })
  const speak = (slide: PptxGenJS.Slide, more: (string | null)[]) =>
    slide.addNotes(
      notesOf([chart.subtitle, own, ...withheld, ...more, picked, ...sources, slideTime(t)]),
    )

  const nothing = nothingIn(chart, t)
  if (nothing || !result) {
    const slide = newSlide(deck)
    const layout = layoutOf(parts([own ?? '', ...withheld]))
    drawLayout(deck, slide, layout)
    addMessage(deck, slide, layout.frame, nothing ?? '')
    speak(slide, [nothing])
    return
  }

  if (type === 'TABLE') {
    const slide = newSlide(deck)
    const layout = layoutOf(parts([own ?? '', ...withheld]))
    drawLayout(deck, slide, layout)
    const cut = addTable(deck, slide, chart, result, layout.frame)
    speak(slide, [cut])
    return
  }

  if (!isNative(type)) {
    const slide = newSlide(deck)
    const layout = layoutOf(parts([own ?? '', ...withheld]))
    drawLayout(deck, slide, layout)
    const { frame } = layout
    const picture = await deck.pictures.chart(quiet(chart, result), frame.w, frame.h)
    if (picture) slide.addImage({ data: picture, ...frame, altText: title })
    else addMessage(deck, slide, frame, t('states.errorTitle'))
    speak(slide, [])
    return
  }

  const { style } = worksheet
  const shape = shapeOf(result, locale, words, { fillTime: isTimed(type) })
  const first = layoutOf(
    parts([own ?? '', ...withheld], t('board.slides.part', { title, part: 9, count: 9 })),
  )
  const spec = slideChart({
    type,
    result,
    shape,
    style,
    marks: worksheet.query.measures,
    palette: style.palette ?? board.palette,
    theme: PAPER.theme,
    locale,
    words,
    colors: board.colors,
    fieldName: board.fieldName,
    width: first.frame.w * 72,
    height: first.frame.h * 72,
    referenceName: t('board.slides.reference'),
  })
  if (!spec) return
  const reference =
    spec.kind === 'CARTESIAN' && spec.reference
      ? spec.reference.name
        ? t('board.slides.referenceNamed', spec.reference)
        : t('board.slides.referenceValue', spec.reference)
      : null
  const cards = [own ?? '', ...withheld, reference ?? '']
  const pieces =
    spec.kind === 'CARTESIAN'
      ? partsOf(spec, mostCategories(spec, first.frame.w * 72, first.frame.h * 72))
      : [spec]
  pieces.forEach((piece, i) => {
    const slide = newSlide(deck)
    const name =
      pieces.length > 1
        ? t('board.slides.part', { title, part: i + 1, count: pieces.length })
        : title
    const layout = layoutOf(parts(cards, name))
    drawLayout(deck, slide, layout)
    if (piece.kind === 'DONUT') addDonut(deck, slide, piece, layout.frame, title)
    else addCartesian(deck, slide, piece, layout.frame, name)
    speak(slide, [reference, ...(piece.kind === 'DONUT' ? donutNotes(piece, locale) : [])])
  })
}

/** Every part of a ring with its figure and share, for the speaker. */
const donutNotes = (spec: DonutSpec, locale: Locale) =>
  spec.slices.map(
    (slice) =>
      `${slice.label}: ${formatNumber(slice.value, spec.format, locale)} (${formatNumber(slice.share, { style: 'PERCENT' }, locale)})`,
  )

// ------------------------------------------------------------------------------- the deck

function lookOf(board: DeckInput['board']): Look {
  const card = cardPaint(null, board.palette)
  const theme = PAPER.theme
  return {
    ground: groundOf(board.bundle.theme, false),
    title: card.title,
    kicker: boardSteps(board.palette, false)?.fill[700] ?? PAPER.brand,
    soft: card.soft,
    ink: theme.ink,
    muted: theme.muted,
    grid: theme.grid,
    axis: theme.axis,
    line: PAPER.line,
  }
}

/** The deck as the bytes of a .pptx file. */
export async function buildDeck(input: DeckInput, pictures: DeckPictures): Promise<Uint8Array> {
  const { board, locale } = input
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.theme = { headFontFace: SLIDE_FONT, bodyFontFace: SLIDE_FONT }
  const title = inLocale(locale, board.bundle.title, board.bundle.title_en)
  pptx.title = title
  pptx.subject = board.bundle.description
    ? inLocale(locale, board.bundle.description, board.bundle.description_en)
    : title
  pptx.author = AUTHOR
  pptx.company = 'Pasker ID'
  const deck: Deck = {
    pptx,
    input,
    look: lookOf(board),
    lang: locale === 'en' ? 'en-GB' : 'id-ID',
    plate: await pictures.plate(),
    pictures,
    charts: [],
    paged: board.bundle.pages.length > 1,
    slides: 0,
  }
  let cover: ReturnType<typeof addCover> | null = null
  for (const slide of deckPlan(input.pages, input.cover)) {
    if (slide.kind === 'COVER') cover = addCover(deck)
    else if (slide.kind === 'KPI')
      addKpiSlide(deck, slide.page, slide.cards, slide.part, slide.parts)
    else await addChartSlides(deck, slide.page, slide.entry)
  }
  if (cover) {
    const { t } = input
    const seconds = COVER_SECONDS + (deck.slides - 1) * SLIDE_SECONDS
    cover.slide.addNotes(
      notesOf([
        ...cover.lines,
        deck.slides > 1
          ? t('board.slides.total', { count: Math.ceil(seconds / 60), slides: deck.slides })
          : null,
        t('board.slides.seconds', { count: COVER_SECONDS }),
      ]),
    )
  }
  const written = await pptx.write({ outputType: 'arraybuffer' })
  return finishDeck(written, deck)
}

const numberIn = (name: string) => Number(/(\d+)\.xml$/.exec(name)?.[1] ?? 0)

/** Every chart gets its own series and workbook; the cover its banner; the notes their language. */
async function finishDeck(
  written: Awaited<ReturnType<PptxGenJS['write']>>,
  deck: Deck,
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(written)
  const parts = Object.keys(zip.files)
  const charts = parts
    .filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name))
    .sort((a, b) => numberIn(a) - numberIn(b))
  if (charts.length !== deck.charts.length) throw new Error('CHART_COUNT')
  for (const [i, name] of charts.entries()) {
    const spec = deck.charts[i] as SlideChart
    const xml = await zip.file(name)?.async('string')
    const links = await zip
      .file(name.replace('charts/', 'charts/_rels/') + '.rels')
      ?.async('string')
    const book = links && /Target="\.\.\/embeddings\/([^"]+\.xlsx)"/.exec(links)?.[1]
    if (!xml || !book) throw new Error('CHART_PART')
    zip.file(name, finishChart(xml, spec, { lang: deck.lang, ink: deck.look.ink }))
    zip.file(`ppt/embeddings/${book}`, buildXlsx([chartSheet(spec)]))
  }
  const cover = deck.input.cover ? await zip.file('ppt/slides/slide1.xml')?.async('string') : null
  if (cover) {
    const banner = BANNERS[deck.input.board.palette]
    const gradient =
      `<a:gradFill rotWithShape="1"><a:gsLst>` +
      `<a:gs pos="0"><a:srgbClr val="${hex(banner.from)}"/></a:gs>` +
      `<a:gs pos="50000"><a:srgbClr val="${hex(banner.middle)}"/></a:gs>` +
      `<a:gs pos="100000"><a:srgbClr val="${hex(banner.to)}"/></a:gs>` +
      `</a:gsLst><a:lin ang="0" scaled="1"/></a:gradFill>`
    zip.file(
      'ppt/slides/slide1.xml',
      cover.replace(
        new RegExp(
          `(name="${BANNER_NAME}"[\\s\\S]*?<p:spPr>[\\s\\S]*?)<a:solidFill>[\\s\\S]*?</a:solidFill>`,
        ),
        `$1${gradient}`,
      ),
    )
  }
  if (deck.lang !== 'en-US') {
    for (const name of parts.filter((part) =>
      /^ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(part),
    )) {
      const xml = await zip.file(name)?.async('string')
      if (xml) zip.file(name, xml.replaceAll('lang="en-US"', `lang="${deck.lang}"`))
    }
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: PPTX_MIME })
}

// ---------------------------------------------------------------------------- in a browser

/** Pictures drawn as the PNG and PDF files draw them, at a scale that stays sharp. */
export function browserPictures(tools: PaintTools): DeckPictures {
  return {
    async chart(chart, width, height) {
      // With its answer, a map whose names are regencies waits for the regency borders.
      await Promise.all([
        document.fonts?.ready,
        mapsReadyFor([{ ...chart.worksheet, result: chart.result }]),
      ])
      const w = Math.round(width * PX)
      const h = Math.round(height * PX)
      const canvas = document.createElement('canvas')
      canvas.width = w * PICTURE_SCALE
      canvas.height = h * PICTURE_SCALE
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.scale(PICTURE_SCALE, PICTURE_SCALE)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, w, h)
      paintChart(new Paper(ctx, tools, PICTURE_SCALE), { x: 0, y: 0, w, h }, chart, false)
      const url = canvas.toDataURL('image/png')
      // Give the memory of a large picture back before the next one is drawn.
      canvas.width = 0
      return url.replace(/^data:/, '')
    },
    async plate() {
      const logos = await logoPictures()
      if (!logos) return null
      const { width, height } = plateSize()
      const canvas = document.createElement('canvas')
      canvas.width = width * PLATE_SCALE
      canvas.height = height * PLATE_SCALE
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.scale(PLATE_SCALE, PLATE_SCALE)
      paintPlate(new Paper(ctx, tools, PLATE_SCALE), logos, 0, 0)
      return canvas.toDataURL('image/png').replace(/^data:/, '')
    },
  }
}

export interface SlidesJob {
  board: Board
  queryClient: QueryClient
  locale: Locale
  words: ChartWords
  t: TFunction
}

const toolsOf = (job: Pick<SlidesJob, 'board' | 'locale' | 'words' | 't'>): PaintTools => ({
  locale: job.locale,
  words: job.words,
  t: job.t,
  palette: job.board.palette,
  colors: job.board.colors,
  fieldName: job.board.fieldName,
})

/** The whole dashboard: a cover, the key figures of each page, then one chart per slide. */
export async function saveSlides(job: SlidesJob): Promise<void> {
  const { board, locale } = job
  const pages: PlannedPage[] = []
  for (const page of board.bundle.pages) pages.push({ page, answers: await answersFor(job, page) })
  await document.fonts?.ready
  const bytes = await buildDeck(
    { board, pages, locale, words: job.words, t: job.t, cover: true },
    browserPictures(toolsOf(job)),
  )
  const title = inLocale(locale, board.bundle.title, board.bundle.title_en)
  saveFile(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type: PPTX_MIME }),
    fileName(title, 'pptx', namesForFile(job, board.bundle.pages)),
  )
}

/** One chart as a deck of its own, from the chart's menu: its slide, without a cover. */
export async function saveChartSlides(job: {
  item: CanvasItem
  chart: ChartPicture
  board: Board
  locale: Locale
  words: ChartWords
  t: TFunction
}): Promise<void> {
  const { item, chart, board, locale } = job
  const page = { ...board.page, items: [item] }
  const bytes = await buildDeck(
    {
      board,
      pages: [{ page, answers: new Map([[item.config.key, chart]]) }],
      locale,
      words: job.words,
      t: job.t,
      cover: false,
    },
    browserPictures(toolsOf(job)),
  )
  saveFile(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type: PPTX_MIME }),
    fileName(titleOf(chart, locale), 'pptx', namesForFile(job, [page], item.config.key)),
  )
}
