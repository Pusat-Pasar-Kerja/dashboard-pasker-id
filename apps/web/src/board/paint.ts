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
import { kpiFigure, sparkLines } from '../charts/kpi'
import { drawChart, innerSize } from '../charts/option'
import {
  forTheme,
  inkOn,
  paletteColors,
  rampAt,
  rampColors,
  type MemberColors,
} from '../charts/palette'
import {
  dimLabel,
  figure,
  provinceFigures,
  shapeOf,
  tableOf,
  type ChartWords,
  type Shape,
} from '../charts/shape'
import { axisFigure, clip, fittingFigure, provinceNameSize, textWidth } from '../charts/text'
import { chartTheme, type ChartTheme } from '../charts/theme'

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
  readonly theme: ChartTheme = PAPER.theme
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly tools: PaintTools,
    /** Pixels of the file per px of the drawing. */
    readonly scale: number,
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
  if (chart.result && chart.result.source_rows > 0 && chart.result.masked > 0) {
    notes.push(t('chart.masked', { count: chart.result.masked }))
  }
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

export function paintChart(paper: Paper, rect: Rect, chart: ChartPicture, framed = true) {
  const { tools, theme } = paper
  if (framed) paper.box(rect, { fill: theme.surface, stroke: PAPER.line })
  const frame = frameOf(tools, chart, rect.w)
  const left = rect.x + PAD
  let top = rect.y + PAD
  top = paper.lines(frame.title, left, top, {
    size: frame.kpi ? 13 : 14,
    weight: 700,
    color: frame.kpi ? theme.muted : PAPER.navy,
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
  const empty = result.source_rows === 0 || (result.rows.length === 0 && result.masked === 0)
  if (empty) return centred(paper, inner, tools.t('chart.empty'))
  const hidden = result.rows.every((row) => row.m.every((value) => value === null))
  if (hidden && type !== 'KPI') return centred(paper, inner, tools.t('chart.allMasked'))
  const palette = style.palette ?? tools.palette
  const main = style.color
    ? forTheme(style.color, false)
    : (paletteColors(palette, false)[0] as string)
  if (type === 'KPI') return paintFigure(paper, inner, chart, shape, result, main)
  if (type === 'TABLE') return paintTable(paper, inner, result, Boolean(style.table?.totals))
  if (type === 'MAP') return paintMap(paper, inner, shape, result, palette)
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
  const lines = wrap(text, rect.w - 20, 12, 600, 3)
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
  paper.text(text, rect.x, top + size, { size, weight: 800, color: PAPER.navy })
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

function paintTable(paper: Paper, rect: Rect, result: QueryResult, totals: boolean) {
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
  ctx.fillStyle = PAPER.soft
  ctx.fillRect(rect.x, rect.y, rect.w, TABLE_ROW)
  drawRow(header, rect.y, 700, PAPER.navy)
  let y = rect.y + TABLE_ROW
  for (const row of cells) {
    drawRow(row, y, 400, theme.ink)
    ctx.fillStyle = PAPER.line
    ctx.fillRect(rect.x, y + TABLE_ROW - 1, rect.w, 1)
    y += TABLE_ROW
  }
  if (total) {
    ctx.fillStyle = PAPER.soft
    ctx.fillRect(rect.x, y, rect.w, TABLE_ROW)
    drawRow(total, y, 700, PAPER.navy)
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
  const hatch = (box: Rect, radius: number) => {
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
  const none = t('chart.noValue')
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
