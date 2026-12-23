import {
  formatNumber,
  PROVINCE_COLUMNS,
  PROVINCE_ROWS,
  PROVINCES,
  type BundleWorksheet,
  type Locale,
  type PaletteName,
  type QueryResult,
} from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { echarts } from '../charts/echarts'
import {
  drawsRegions,
  mapLevelOf,
  mapShapesNow,
  regencyShapesNow,
  type MapShapes,
  type RegencyShapes,
} from '../charts/geo'
import { kpiFigure, kpiInk, sparkLines } from '../charts/kpi'
import { classColors, classLegend, figureValues, mapLook, mapScale } from '../charts/map-colors'
import { registerRegencies, registerShapes } from '../charts/map-echarts'
import { drawChart, innerSize } from '../charts/option'
import { inkOn, mainColor, rampAt, rampColors, themed, type MemberColors } from '../charts/palette'
import { isRegencyLayer, mapBox, regionMapOption, regionsOf } from '../charts/region-map'
import { missingFigure, noFigures, noRows, withheldNotes } from '../charts/remarks'
import {
  dimLabel,
  figure,
  provinceFigures,
  regionFigures,
  shapeOf,
  tableOf,
  type ChartWords,
  type Shape,
} from '../charts/shape'
import { axisFigure, clip, fittingFigure, provinceNameSize, textWidth } from '../charts/text'
import { chartTheme, type ChartTheme } from '../charts/theme'
import { onTint, tintColors } from '../charts/tint'
import { boardSteps } from './board-look'

/**
 * Draws dashboards on a canvas for PNG and PDF files. Always in the light colours, because
 * these files are printed and pasted into documents.
 */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface PaintTools {
  locale: Locale
  words: ChartWords
  t: TFunction
  palette: PaletteName
  colors: MemberColors
  fieldName: (id: string) => string
}

export interface ChartPicture {
  title: string | null
  subtitle: string | null
  worksheet: BundleWorksheet
  result: QueryResult | null
  /** Shown in place of figures that could not be read. */
  problem?: string | null
}

export const PAPER = {
  theme: chartTheme(null, { size: 12, motion: false }),
  canvas: '#f2f7ff',
  line: '#dde6f1',
  navy: '#15406a',
  brand: '#17569a',
  teal: '#10a493',
  soft: '#eef5fc',
} as const

const PAD = 14
const TABLE_ROW = 24
const TABLE_ROWS = 25
/** A ranking of hundreds of names stays within this height in a file. */
const TALLEST = 1200

export class Paper {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly tools: PaintTools,
    /** Pixels of the file per px of the drawing. */
    readonly scale: number,
    /** The colours drawn with; a tinted card has its own ground (charts/tint.ts). */
    readonly theme: ChartTheme = PAPER.theme,
  ) {}

  font(size: number, weight = 400) {
    this.ctx.font = `${weight} ${size}px ${this.theme.font}`
  }

  text(
    text: string,
    x: number,
    y: number,
    options: {
      size?: number
      weight?: number
      color?: string
      align?: CanvasTextAlign
      room?: number
    } = {},
  ) {
    const { size = 12, weight = 400, color = this.theme.ink, align = 'left', room } = options
    this.font(size, weight)
    this.ctx.fillStyle = color
    this.ctx.textAlign = align
    this.ctx.textBaseline = 'alphabetic'
    this.ctx.fillText(
      room === undefined ? text : clip(text, room, size, this.theme.font, weight),
      x,
      y,
    )
  }

  /** Writes wrapped lines from a top edge and returns the new top edge. */
  lines(
    lines: string[],
    x: number,
    top: number,
    options: {
      size: number
      weight?: number
      color?: string
      align?: CanvasTextAlign
      leading?: number
    },
  ) {
    const height = options.size * (options.leading ?? 1.4)
    lines.forEach((line, i) => this.text(line, x, top + i * height + options.size * 1.05, options))
    return top + lines.length * height
  }

  box(
    rect: Rect,
    options: { fill?: string | CanvasGradient; stroke?: string; radius?: number } = {},
  ) {
    const { ctx } = this
    ctx.beginPath()
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, options.radius ?? 12)
    if (options.fill) {
      ctx.fillStyle = options.fill
      ctx.fill()
    }
    if (options.stroke) {
      ctx.strokeStyle = options.stroke
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
}

/** Breaks a text into lines of at most `room` px; very long words are cut. */
export function wrap(
  text: string,
  room: number,
  size: number,
  weight = 400,
  most = Infinity,
): string[] {
  const font = PAPER.theme.font
  const fits = (line: string) => textWidth(line, size, font, weight) <= room
  const out: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      const longer = line ? `${line} ${word}` : word
      if (fits(longer)) {
        line = longer
        continue
      }
      if (line) out.push(line)
      while (!fits(word) && word.length > 1) {
        let end = word.length - 1
        while (end > 1 && !fits(word.slice(0, end))) end -= 1
        out.push(word.slice(0, end))
        word = word.slice(end)
      }
      line = word
    }
    out.push(line)
  }
  if (out.length <= most) return out
  const kept = out.slice(0, most)
  kept[most - 1] = clip(`${kept[most - 1]} …`, room, size, font, weight)
  return kept
}

// ---------------------------------------------------------------------------- one chart

const isTimed = (type: BundleWorksheet['chart_type']) =>
  type === 'LINE' || type === 'AREA' || type === 'COMBO' || type === 'BAR'

function shapeFor(tools: PaintTools, chart: ChartPicture): Shape | null {
  return chart.result
    ? shapeOf(chart.result, tools.locale, tools.words, {
        fillTime: isTimed(chart.worksheet.chart_type),
      })
    : null
}

/** Height of the title, the subtitle and the remarks around a chart. */
function frameOf(tools: PaintTools, chart: ChartPicture, width: number) {
  const kpi = chart.worksheet.chart_type === 'KPI'
  const room = width - 2 * PAD
  const title = chart.title ? wrap(chart.title, room, kpi ? 13 : 14, 700, 3) : []
  const subtitle = chart.subtitle && !kpi ? wrap(chart.subtitle, room, 12, 400, 2) : []
  const { t, locale } = tools
  const notes: string[] = []
  const own =
    locale === 'en' && chart.worksheet.note_en ? chart.worksheet.note_en : chart.worksheet.note
  if (own && !kpi) notes.push(own)
  if (chart.result) notes.push(...withheldNotes(chart.result, t))
  const note = notes.length > 0 ? wrap(notes.join(' '), room, 11, 400, 3) : []
  const top =
    title.length * (kpi ? 13 : 14) * 1.3 + subtitle.length * 12 * 1.4 + (title.length ? 8 : 0)
  return { kpi, title, subtitle, note, top, bottom: note.length ? note.length * 15 + 6 : 0 }
}

/** How tall the card of a chart wants to be in a file, where nothing can scroll. */
export function chartHeight(tools: PaintTools, chart: ChartPicture, width: number): number {
  const shape = shapeFor(tools, chart)
  if (!shape || !chart.result) return 0
  const frame = frameOf(tools, chart, width)
  const { chart_type: type, style } = chart.worksheet
  const around = frame.top + frame.bottom + 2 * PAD
  if (type === 'BAR_HORIZONTAL' || type === 'HEATMAP') {
    const inner = innerSize({ type, shape, style, theme: PAPER.theme }, width - 2 * PAD, 0)
    return Math.min(TALLEST, around + inner.height)
  }
  if (type === 'TABLE') {
    const rows = Math.min(TABLE_ROWS, chart.result.rows.length)
    const extra = (chart.result.rows.length > rows ? 1 : 0) + (style.table?.totals ? 1 : 0)
    return around + (rows + extra + 1) * TABLE_ROW
  }
  return 0
}

/** How a card is drawn on paper: plain, or tinted with one colour ("Warna Kartu"). */
export interface CardPaint {
  fill: string
  edge: string
  /** Titles and key figures. */
  title: string
  /** Light accents inside the card: the head and total of a table. */
  soft: string
  theme: ChartTheme
}

/** The card on paper as on the light screen: the same mixes as .card-tinted in styles.css. */
/** A card on paper; an untinted one takes the titles and soft fills of its palette, as on screen. */
export function cardPaint(tint: string | null, palette: PaletteName = 'PASKER'): CardPaint {
  if (!tint) {
    const steps = boardSteps(palette, false)?.fill
    return {
      fill: PAPER.theme.surface,
      edge: PAPER.line,
      title: steps?.[800] ?? PAPER.navy,
      soft: steps?.[50] ?? PAPER.soft,
      theme: PAPER.theme,
    }
  }
  const look = tintColors(tint, false)
  return { ...look, theme: onTint(PAPER.theme, tint) }
}

export function paintChart(
  sheet: Paper,
  rect: Rect,
  chart: ChartPicture,
  framed = true,
  tint: string | null = null,
) {
  const card = cardPaint(framed ? tint : null, sheet.tools.palette)
  // Everything inside the card is drawn on its ground: rims of labels, borders of slices.
  const paper = new Paper(sheet.ctx, sheet.tools, sheet.scale, card.theme)
  const { tools, theme } = paper
  if (framed) paper.box(rect, { fill: card.fill, stroke: card.edge })
  const frame = frameOf(tools, chart, rect.w)
  const left = rect.x + PAD
  let top = rect.y + PAD
  top = paper.lines(frame.title, left, top, {
    size: frame.kpi ? 13 : 14,
    weight: 700,
    color: frame.kpi ? theme.muted : card.title,
    leading: 1.3,
  })
  top = paper.lines(frame.subtitle, left, top, { size: 12, color: theme.muted })
  if (frame.title.length) top += 8
  const inner: Rect = {
    x: left,
    y: top,
    w: rect.w - 2 * PAD,
    h: rect.y + rect.h - PAD - frame.bottom - top,
  }
  if (frame.note.length) {
    paper.lines(frame.note, left, inner.y + inner.h + 6, {
      size: 11,
      color: theme.muted,
      leading: 15 / 11,
    })
  }
  if (inner.w < 20 || inner.h < 12) return
  const shape = shapeFor(tools, chart)
  const { result } = chart
  if (!result || !shape) {
    return centred(paper, inner, chart.problem ?? tools.t('chart.empty'))
  }
  const { chart_type: type, style } = chart.worksheet
  const nothing =
    noRows(result, tools.t) ??
    (type === 'KPI' || (type === 'TABLE' && result.rows.length > 0)
      ? null
      : noFigures(result, tools.t))
  if (nothing) return centred(paper, inner, `${nothing.title}. ${nothing.body}`)
  const palette = style.palette ?? tools.palette
  const main = themed(mainColor(style, palette), theme)
  if (type === 'KPI') return paintFigure(paper, inner, chart, shape, result, main, card)
  if (type === 'TABLE') {
    return paintTable(paper, inner, result, Boolean(style.table?.totals), card)
  }
  if (type === 'MAP') {
    const names = shape.members.map((member) => member.key)
    if (mapLevelOf(style, names) === 'REGENCY') {
      // Regencies have no squares to fall back on: without their borders the file says so.
      const regencies = regencyShapesNow()
      return regencies
        ? paintRegions(paper, inner, shape, result, palette, regencies)
        : centred(paper, inner, tools.t('chart.map.failed'))
    }
    // Borders that are not loaded yet leave the squares, which need no file.
    const shapes = drawsRegions(type, style, names) ? mapShapesNow() : null
    return shapes
      ? paintRegions(paper, inner, shape, result, palette, shapes)
      : paintMap(paper, inner, shape, result, palette)
  }
  const drawing = drawChart({
    type,
    result,
    shape,
    style,
    marks: chart.worksheet.query.measures,
    palette,
    theme,
    locale: tools.locale,
    words: tools.words,
    width: inner.w,
    height: inner.h,
    colors: tools.colors,
    fieldName: tools.fieldName,
    selected: null,
    still: true,
  })
  if (!drawing) return
  const holder = document.createElement('canvas')
  const instance = echarts.init(holder, undefined, {
    renderer: 'canvas',
    width: inner.w,
    height: inner.h,
    devicePixelRatio: paper.scale,
  })
  try {
    instance.setOption(drawing.option)
    const picture = instance.renderToCanvas({ pixelRatio: paper.scale })
    paper.ctx.drawImage(picture, inner.x, inner.y, inner.w, inner.h)
  } finally {
    instance.dispose()
  }
}

function centred(paper: Paper, rect: Rect, text: string) {
  const most = Math.max(1, Math.min(6, Math.floor(rect.h / 16)))
  const lines = wrap(text, rect.w - 20, 12, 600, most)
  paper.lines(lines, rect.x + rect.w / 2, rect.y + rect.h / 2 - lines.length * 8, {
    size: 12,
    weight: 600,
    color: paper.theme.muted,
    align: 'center',
  })
}

function paintFigure(
  paper: Paper,
  rect: Rect,
  chart: ChartPicture,
  shape: Shape,
  result: QueryResult,
  color: string,
  card: CardPaint,
) {
  const { tools, theme, ctx } = paper
  const { locale, t, words } = tools
  const found = kpiFigure(result, shape, chart.worksheet.style)
  const text = formatNumber(found.value, found.format, locale)
  const widest = textWidth(text, 34, theme.font, 800)
  const size = Math.max(18, Math.min(34, (34 * rect.w) / Math.max(1, widest), rect.h * 0.55))
  const small: string[] = []
  if (found.change !== null) {
    const change = formatNumber(found.change, { style: 'PERCENT', decimals: 1 }, locale)
    const arrow = found.change > 0 ? '▲' : found.change < 0 ? '▼' : '='
    small.push(`${arrow} ${change} ${t('chart.kpi.against', { period: found.before ?? '' })}`)
  } else if (found.period) {
    small.push(t('chart.kpi.period', { period: found.period }))
  }
  for (const [i, measure] of result.measures.slice(1, 4).entries()) {
    small.push(
      `${dimLabel(measure, locale) || words.rows}: ${formatNumber(
        result.totals[i + 1],
        measure.format,
        locale,
      )}`,
    )
  }
  const spark = Math.min(34, rect.h - size * 1.3 - small.length * 16 - 8)
  const lines = spark >= 14 ? sparkLines(found.trend, rect.w - 8, spark - 8) : []
  const used = size * 1.2 + small.length * 16 + (lines.length ? spark : 0)
  const top = rect.y + Math.max(0, (rect.h - used) / 2)
  // The figure in the chart's own colour when it reads well enough, as on the screen.
  const ink = kpiInk(chart.worksheet.style, theme, size)
  paper.text(text, rect.x, top + size, { size, weight: 800, color: ink?.value ?? card.title })
  small.forEach((line, i) =>
    paper.text(line, rect.x, top + size * 1.2 + 13 + i * 16, {
      size: 11,
      color: theme.muted,
      room: rect.w,
    }),
  )
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const base = top + size * 1.2 + small.length * 16 + 4
  for (const line of lines) {
    ctx.beginPath()
    line.forEach((p, i) => ctx[i === 0 ? 'moveTo' : 'lineTo'](rect.x + 4 + p.x, base + p.y))
    ctx.stroke()
  }
}

function paintTable(
  paper: Paper,
  rect: Rect,
  result: QueryResult,
  totals: boolean,
  card: CardPaint,
) {
  const { tools, theme, ctx } = paper
  const { locale, words, t } = tools
  const { header, rows } = tableOf(result, locale, words)
  const texts = result.dims.length
  const room = Math.floor(rect.h / TABLE_ROW) - 1 - (totals ? 1 : 0)
  const shown = rows.length <= room ? rows : rows.slice(0, Math.max(0, room - 1))
  const cells = shown.map((row) => [
    ...row.members,
    ...row.values.map((value, i) => figure(value, result.measures[i]?.format ?? {}, locale)),
  ])
  const total = totals
    ? [
        ...result.dims.map((_, i) => (i === 0 ? words.total : '')),
        ...result.totals.map((value, i) => figure(value, result.measures[i]?.format ?? {}, locale)),
      ]
    : null
  const wanted = header.map((name, i) =>
    Math.min(
      320,
      Math.max(
        textWidth(name, 12, theme.font, 700),
        ...[...cells, ...(total ? [total] : [])].map((row) =>
          textWidth(row[i] ?? '', 12, theme.font, 500),
        ),
      ) + 20,
    ),
  )
  const sum = wanted.reduce((a, b) => a + b, 0)
  const widths = wanted.map((w) => (w * rect.w) / sum)
  const drawRow = (row: string[], y: number, weight: number, color: string) => {
    let x = rect.x
    row.forEach((cell, i) => {
      const w = widths[i] ?? 0
      const right = i >= texts
      paper.text(cell, right ? x + w - 8 : x + 8, y + 16, {
        size: 12,
        weight,
        color,
        align: right ? 'right' : 'left',
        room: w - 12,
      })
      x += w
    })
  }
  ctx.fillStyle = card.soft
  ctx.fillRect(rect.x, rect.y, rect.w, TABLE_ROW)
  drawRow(header, rect.y, 700, card.title)
  let y = rect.y + TABLE_ROW
  for (const row of cells) {
    drawRow(row, y, 400, theme.ink)
    ctx.fillStyle = PAPER.line
    ctx.fillRect(rect.x, y + TABLE_ROW - 1, rect.w, 1)
    y += TABLE_ROW
  }
  if (total) {
    ctx.fillStyle = card.soft
    ctx.fillRect(rect.x, y, rect.w, TABLE_ROW)
    drawRow(total, y, 700, card.title)
    y += TABLE_ROW
  }
  if (shown.length < rows.length) {
    paper.text(
      t('board.download.moreRows', { count: rows.length - shown.length }),
      rect.x + 8,
      y + 16,
      {
        size: 11,
        color: theme.muted,
      },
    )
  }
}

function paintMap(
  paper: Paper,
  rect: Rect,
  shape: Shape,
  result: QueryResult,
  palette: PaletteName,
) {
  const { tools, theme, ctx } = paper
  const { locale, t } = tools
  const { figures } = provinceFigures(shape)
  const format = result.measures[0]?.format ?? {}
  const values = [...figures.values()].flatMap((f) => (f.value === null ? [] : [f.value]))
  const low = values.length ? Math.min(...values) : 0
  const high = values.length ? Math.max(...values) : 0
  const ramp = rampColors(palette, false, theme.surface)
  const gap = 2
  const tile = Math.max(
    14,
    Math.min(
      76,
      Math.floor((rect.w + gap) / PROVINCE_COLUMNS) - gap,
      Math.floor((rect.h - 26 + gap) / PROVINCE_ROWS) - gap,
    ),
  )
  const step = tile + gap
  const left = rect.x + (rect.w - (PROVINCE_COLUMNS * step - gap)) / 2
  const top = rect.y + Math.max(0, (rect.h - 26 - (PROVINCE_ROWS * step - gap)) / 2)
  const hatch = (box: Rect, radius: number) => paintHatch(paper, box, radius)
  const size = provinceNameSize(tile, theme.font)
  for (const province of PROVINCES) {
    const value = figures.get(province.code)?.value ?? null
    const box = { x: left + province.col * step, y: top + province.row * step, w: tile, h: tile }
    const color =
      value === null ? null : rampAt(ramp, high > low ? (value - low) / (high - low) : 0.7)
    if (color) paper.box(box, { fill: color, radius: 6 })
    else hatch(box, 6)
    if (size < 7) continue
    const ink = color ? inkOn(color) : theme.muted
    const withValue = value !== null && tile >= 44
    paper.text(
      province.short,
      box.x + tile / 2,
      box.y + tile / 2 + (withValue ? -1 : size * 0.35),
      {
        size,
        weight: 600,
        color: ink,
        align: 'center',
      },
    )
    if (withValue) {
      const small = tile * 0.22
      paper.text(
        fittingFigure(value, format, locale, tile - 6, small, theme.font),
        box.x + tile / 2,
        box.y + tile / 2 + small * 1.2,
        { size: small, color: ink, align: 'center' },
      )
    }
  }
  // What the colours mean, under the map.
  const y = rect.y + rect.h - 8
  const none = missingFigure(result, t)
  const legendScale = { step: (high - low) / 10 || 1, high }
  const first = axisFigure(low, format, locale, legendScale)
  const last = axisFigure(high, format, locale, legendScale)
  const width =
    textWidth(first, 11, theme.font) +
    textWidth(last, 11, theme.font) +
    textWidth(none, 11, theme.font) +
    160
  let x = rect.x + (rect.w - width) / 2
  if (values.length) {
    paper.text(first, x, y, { size: 11, color: theme.muted })
    x += textWidth(first, 11, theme.font) + 6
    const fill = ctx.createLinearGradient(x, 0, x + 96, 0)
    ramp.forEach((color, i) => fill.addColorStop(i / Math.max(1, ramp.length - 1), color))
    paper.box({ x, y: y - 9, w: 96, h: 10 }, { fill, radius: 5 })
    x += 102
    paper.text(last, x, y, { size: 11, color: theme.muted })
    x += textWidth(last, 11, theme.font) + 18
  }
  hatch({ x, y: y - 10, w: 12, h: 12 }, 3)
  paper.text(none, x + 18, y, { size: 11, color: theme.muted })
}

/** "Tidak ada data" is not zero: stripes, as on the screen. */
function paintHatch(paper: Paper, box: Rect, radius: number) {
  const { ctx } = paper
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(box.x, box.y, box.w, box.h, radius)
  ctx.clip()
  ctx.strokeStyle = PAPER.line
  ctx.lineWidth = 2
  for (let d = -box.h; d < box.w; d += 6) {
    ctx.beginPath()
    ctx.moveTo(box.x + d, box.y + box.h)
    ctx.lineTo(box.x + d + box.h, box.y)
    ctx.stroke()
  }
  ctx.restore()
  paper.box(box, { stroke: '#c3d0df', radius })
}

const KEY_SIZE = 11
const KEY_LINE = 16

/** The classes of the map, as many to a line as fit, each line in the middle. */
function keyLines(items: { color: string | null; label: string }[], room: number) {
  const width = (label: string) => 18 + textWidth(label, KEY_SIZE, PAPER.theme.font)
  const lines: { items: typeof items; width: number }[] = []
  for (const item of items) {
    const line = lines.at(-1)
    const wide = width(item.label)
    if (line && line.width + 16 + wide <= room) {
      line.items.push(item)
      line.width += 16 + wide
    } else {
      lines.push({ items: [item], width: wide })
    }
  }
  return lines
}

/** The real map in a file: the borders, what the colours mean, and where the borders are from. */
function paintRegions(
  paper: Paper,
  rect: Rect,
  shape: Shape,
  result: QueryResult,
  palette: PaletteName,
  shapes: MapShapes | RegencyShapes,
) {
  const { tools, theme, ctx } = paper
  const { locale, t, words } = tools
  const none = missingFigure(result, t)
  const values = figureValues(regionFigures(shape, regionsOf(shapes).codeOf).figures)
  const scale = mapScale(values, classColors(palette, theme))
  const key = keyLines(
    [
      ...classLegend(scale, values, result.measures[0]?.format ?? {}, locale),
      { color: null, label: none },
    ],
    rect.w,
  )
  // The same credit as under the map on screen, the neighbouring countries included once drawn.
  const borders = isRegencyLayer(shapes) ? t('chart.map.regencySource') : t('chart.map.source')
  const credit = shapes.neighbours.length ? `${borders} ${t('chart.map.neighbourSource')}` : borders
  const source = wrap(credit, rect.w, 10, 400, 4)
  const under = 8 + key.length * KEY_LINE + 4 + source.length * 13
  const box = mapBox(rect.w, rect.h - under)
  if (box.width < 40) return
  const area = {
    x: rect.x + (rect.w - box.width) / 2,
    y: rect.y + Math.max(0, (rect.h - box.height - under) / 2),
    w: box.width,
    h: box.height,
  }
  paper.box(area, { fill: mapLook(theme).sea, radius: 12 })
  const drawing = regionMapOption({
    result,
    shape,
    palette,
    theme,
    locale,
    words,
    none,
    shapes,
    mapName: isRegencyLayer(shapes) ? registerRegencies(shapes) : registerShapes(shapes),
    width: box.width,
    height: box.height,
    selected: null,
    view: { zoom: 1 },
    still: true,
  })
  const holder = document.createElement('canvas')
  const instance = echarts.init(holder, undefined, {
    renderer: 'canvas',
    width: box.width,
    height: box.height,
    devicePixelRatio: paper.scale,
  })
  try {
    instance.setOption(drawing.option)
    const picture = instance.renderToCanvas({ pixelRatio: paper.scale })
    // The neighbours reach the edges; the rounded corners of the sea cut them off.
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(area.x, area.y, area.w, area.h, 12)
    ctx.clip()
    ctx.drawImage(picture, area.x, area.y, area.w, area.h)
    ctx.restore()
  } finally {
    instance.dispose()
  }
  let y = area.y + area.h + 8
  for (const line of key) {
    let x = rect.x + (rect.w - line.width) / 2
    for (const item of line.items) {
      const swatch = { x, y: y + 2, w: 12, h: 12 }
      if (item.color) paper.box(swatch, { fill: item.color, radius: 3 })
      else paintHatch(paper, swatch, 3)
      paper.text(item.label, x + 18, y + 12, { size: KEY_SIZE, color: theme.muted })
      x += 18 + textWidth(item.label, KEY_SIZE, theme.font) + 16
    }
    y += KEY_LINE
  }
  paper.lines(source, rect.x + rect.w / 2, y + 4, {
    size: 10,
    color: theme.muted,
    align: 'center',
    leading: 1.3,
  })
}

// ---------------------------------------------------------------------------- the sheet

/** Phones refuse canvases above about 16 million pixels, so long pages get a lower scale. */
const MOST_PIXELS = 16_000_000
const LONGEST_SIDE = 16_000

export function paperSize(width: number, height: number) {
  const scale = Math.min(
    2,
    Math.sqrt(MOST_PIXELS / (width * height)),
    LONGEST_SIDE / Math.max(width, height),
  )
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('NO_CANVAS')
  ctx.scale(scale, scale)
  return { canvas, ctx, scale }
}

export const canvasBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('NO_PICTURE'))),
      type,
      quality,
    ),
  )
