import type { TabularSheet } from '@dashboard/shared'
import {
  LABEL_SIZE,
  SLIDE_FONT,
  type CartesianSpec,
  type DonutSpec,
  type Mark,
  type SlideChart,
  type SlideSeries,
} from './slide-chart'

/**
 * The chart parts of a deck, finished by hand. PowerPoint charts are written by pptxgenjs,
 * which knows the parts and links of a file well, but writes an empty figure as a point with
 * no value, takes colours from a list of its own, and writes figures in Arial. So its axes,
 * legend and frame stay, and the series, the workbook behind them and the type face are
 * written here: an empty figure stays a gap, never 0 ("Tidak Ada Data" is not zero).
 */

export const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const rgb = (color: string) => color.replace('#', '').slice(0, 6).toUpperCase()

const fill = (color: string, alpha?: number) =>
  `<a:solidFill><a:srgbClr val="${rgb(color)}">${
    alpha === undefined ? '' : `<a:alpha val="${Math.round(alpha * 100_000)}"/>`
  }</a:srgbClr></a:solidFill>`

const noLine = '<a:ln><a:noFill/></a:ln>'
const WHITE = '#ffffff'

/** Excel's name of a column: 1 = A, 27 = AA. */
export function columnName(n: number): string {
  let name = ''
  for (let left = n; left > 0; left = Math.floor((left - 1) / 26)) {
    name = String.fromCharCode(65 + ((left - 1) % 26)) + name
  }
  return name
}

/** Text in the slide face, at this size and colour. */
const textProps = (size: number, color: string, bold: boolean, lang: string) =>
  `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${Math.round(size * 100)}" b="${
    bold ? 1 : 0
  }">${fill(color)}<a:latin typeface="${SLIDE_FONT}"/><a:cs typeface="${SLIDE_FONT}"/></a:defRPr></a:pPr><a:endParaRPr lang="${lang}"/></a:p></c:txPr>`

/**
 * A label's own text. A label that only shows its value is written with the number format and
 * the separators of the computer that opens the deck; this text stays as the dashboard wrote it.
 */
const labelText = (text: string, size: number, color: string, lang: string) => {
  const look = `sz="${Math.round(size * 100)}" b="1"`
  const face = `<a:latin typeface="${SLIDE_FONT}"/><a:cs typeface="${SLIDE_FONT}"/>`
  return (
    `<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr ${look}>${fill(color)}${face}</a:defRPr></a:pPr>` +
    `<a:r><a:rPr lang="${lang}" ${look}>${fill(color)}${face}</a:rPr><a:t>${escapeXml(text)}</a:t></a:r></a:p></c:rich></c:tx>`
  )
}

// ------------------------------------------------------------------------------- the series

export interface PlacedSeries {
  series: SlideSeries
  /** Place in the drawing order: the series' number in the chart. */
  at: number
  /** Column of its figures in the workbook (B, C, ...). */
  column: string
}

export interface ChartKind {
  mark: Mark
  right: boolean
  series: PlacedSeries[]
}

const ORDER: { mark: Mark; right: boolean }[] = [
  { mark: 'BAR', right: false },
  { mark: 'BAR', right: true },
  { mark: 'AREA', right: false },
  { mark: 'AREA', right: true },
  { mark: 'LINE', right: false },
  { mark: 'LINE', right: true },
]

/** Columns of the workbook: one per series in the chart's order; a twin shares its area's. */
export function columnsOf(series: SlideSeries[]): string[] {
  const out: string[] = []
  let next = 2
  series.forEach((s, i) => {
    out.push(s.twin ? (out[i - 1] ?? columnName(next - 1)) : columnName(next++))
  })
  return out
}

/** The series grouped as PowerPoint draws them: bars below areas below lines. */
export function kindsOf(spec: CartesianSpec): ChartKind[] {
  const columns = columnsOf(spec.series)
  const kinds: ChartKind[] = []
  let at = 0
  for (const { mark, right } of ORDER) {
    const series = spec.series.flatMap((s, i) =>
      s.mark === mark && s.right === right ? [{ s, column: columns[i] as string }] : [],
    )
    if (series.length === 0) continue
    kinds.push({
      mark,
      right,
      series: series.map(({ s, column }) => ({ series: s, at: at++, column })),
    })
  }
  return kinds
}

/** The figures behind a chart, as the workbook PowerPoint opens to change them. */
export function chartSheet(spec: SlideChart): TabularSheet {
  if (spec.kind === 'DONUT') {
    return {
      name: 'Sheet1',
      header: ['', spec.name],
      rows: spec.slices.map((slice) => [slice.label, slice.value]),
    }
  }
  const owners = spec.series.filter((s) => !s.twin)
  return {
    name: 'Sheet1',
    header: ['', ...owners.map((s) => s.name)],
    rows: spec.categories.map((name, at) => [name, ...owners.map((s) => s.values[at] ?? null)]),
  }
}

const nameRef = (column: string, name: string) =>
  `<c:tx><c:strRef><c:f>Sheet1!$${column}$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${escapeXml(
    name,
  )}</c:v></c:pt></c:strCache></c:strRef></c:tx>`

const namesRef = (names: string[]) =>
  `<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$${names.length + 1}</c:f><c:strCache><c:ptCount val="${
    names.length
  }"/>${names
    .map((name, i) => `<c:pt idx="${i}"><c:v>${escapeXml(name)}</c:v></c:pt>`)
    .join('')}</c:strCache></c:strRef></c:cat>`

/** Figures of one column; an empty figure has no point at all, so it stays a gap. */
const valuesRef = (column: string, values: (number | null)[]) =>
  `<c:val><c:numRef><c:f>Sheet1!$${column}$2:$${column}$${values.length + 1}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${
    values.length
  }"/>${values
    .map((value, i) =>
      value === null || !Number.isFinite(value)
        ? ''
        : `<c:pt idx="${i}"><c:v>${value}</c:v></c:pt>`,
    )
    .join('')}</c:numCache></c:numRef></c:val>`

/** The figures beside the marks, on the points the screen writes them on. */
function labelsXml(s: SlideSeries, mark: Mark, lang: string): string {
  const { labels } = s
  if (labels.at === 'NONE') return '<c:dLbls><c:delete val="1"/></c:dLbls>'
  const last = s.values.findLastIndex((value) => value !== null)
  const wanted = s.values.flatMap((value, i) =>
    value === null
      ? []
      : labels.at === 'LAST'
        ? i === last
          ? [i]
          : []
        : labels.skip.includes(i)
          ? []
          : [i],
  )
  const looks =
    `<c:numFmt formatCode="${escapeXml(labels.code)}" sourceLinked="0"/>` +
    `<c:spPr><a:noFill/>${noLine}</c:spPr>${textProps(LABEL_SIZE, labels.color, true, lang)}`
  const written = (i: number) => {
    const figure = labels.spell(s.values[i] ?? 0)
    return labelText(labels.named ? `${s.name}: ${figure}` : figure, LABEL_SIZE, labels.color, lang)
  }
  // Areas take no place of their figures in PowerPoint.
  const placeAt = (i: number) => {
    const place = mark === 'AREA' ? null : (labels.places?.[i] ?? labels.place)
    return place ? `<c:dLblPos val="${place}"/>` : ''
  }
  const flags = (show: boolean) =>
    `<c:showLegendKey val="0"/><c:showVal val="${show ? 1 : 0}"/><c:showCatName val="0"/>` +
    `<c:showSerName val="${show && labels.named ? 1 : 0}"/><c:showPercent val="0"/>` +
    `<c:showBubbleSize val="0"/>${labels.named ? '<c:separator>: </c:separator>' : ''}`
  const points = wanted
    .map(
      (i) => `<c:dLbl><c:idx val="${i}"/>${written(i)}${looks}${placeAt(i)}${flags(true)}</c:dLbl>`,
    )
    .join('')
  return `<c:dLbls>${points}${looks}${flags(false)}<c:showLeaderLines val="0"/></c:dLbls>`
}

function seriesXml(spec: CartesianSpec, placed: PlacedSeries, lang: string): string {
  const { series: s, at, column } = placed
  const head = `<c:idx val="${at}"/><c:order val="${at}"/>${nameRef(column, s.name)}`
  const tail = `${namesRef(spec.categories)}${valuesRef(column, s.values)}`
  const labels = labelsXml(s, s.mark, lang)
  if (s.mark === 'BAR') {
    // Parts of a stack are parted by a thin line in the colour of the card, as on screen.
    const edge = spec.stack === 'NONE' ? noLine : `<a:ln w="9525">${fill(WHITE)}</a:ln>`
    const points = (s.points ?? [])
      .map((color, i) =>
        color && color !== s.color
          ? `<c:dPt><c:idx val="${i}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${fill(
              color,
            )}${edge}</c:spPr></c:dPt>`
          : '',
      )
      .join('')
    return `<c:ser>${head}<c:spPr>${fill(s.color)}${edge}</c:spPr><c:invertIfNegative val="0"/>${points}${labels}${tail}</c:ser>`
  }
  if (s.mark === 'AREA') {
    const look = `<c:spPr>${fill(s.color, spec.stack === 'NONE' ? 0.12 : 0.45)}${noLine}</c:spPr>`
    return `<c:ser>${head}${look}${labels}${tail}</c:ser>`
  }
  const width = s.reference ? 19_050 : 28_575
  const dash = s.reference ? 'dash' : 'solid'
  const line = `<c:spPr><a:ln w="${width}" cap="rnd">${fill(s.color)}<a:prstDash val="${dash}"/><a:round/></a:ln></c:spPr>`
  const marker =
    s.dots && !s.reference
      ? `<c:marker><c:symbol val="circle"/><c:size val="7"/><c:spPr>${fill(s.color)}<a:ln w="19050">${fill(
          WHITE,
        )}</a:ln></c:spPr></c:marker>`
      : '<c:marker><c:symbol val="none"/></c:marker>'
  const smooth = spec.smooth && !s.reference ? 1 : 0
  return `<c:ser>${head}${line}${marker}${labels}${tail}<c:smooth val="${smooth}"/></c:ser>`
}

const groupingOf = (stack: CartesianSpec['stack'], bars: boolean) =>
  stack === 'STACK'
    ? 'stacked'
    : stack === 'PERCENT'
      ? 'percentStacked'
      : bars
        ? 'clustered'
        : 'standard'

function cartesianXml(spec: CartesianSpec, ids: AxisIds, lang: string): string {
  return kindsOf(spec)
    .map((kind) => {
      const side = kind.right ? 1 : 0
      const axes = `<c:axId val="${ids.cat[side] ?? ''}"/><c:axId val="${ids.val[side] ?? ''}"/>`
      const series = kind.series.map((placed) => seriesXml(spec, placed, lang)).join('')
      if (kind.mark === 'BAR') {
        const overlap = spec.stack === 'NONE' ? -12 : 100
        return (
          `<c:barChart><c:barDir val="${spec.horizontal ? 'bar' : 'col'}"/>` +
          `<c:grouping val="${groupingOf(spec.stack, true)}"/><c:varyColors val="0"/>${series}` +
          `<c:gapWidth val="${spec.gap}"/><c:overlap val="${overlap}"/>${axes}</c:barChart>`
        )
      }
      // A reference line alone is never stacked on top of anything.
      const stack = kind.series.some((placed) => !placed.series.reference) ? spec.stack : 'NONE'
      const grouping = `<c:grouping val="${groupingOf(stack, false)}"/><c:varyColors val="0"/>`
      return kind.mark === 'AREA'
        ? `<c:areaChart>${grouping}${series}${axes}</c:areaChart>`
        : `<c:lineChart>${grouping}${series}<c:marker val="1"/>${axes}</c:lineChart>`
    })
    .join('')
}

function donutXml(spec: DonutSpec): string {
  const tag = spec.pie ? 'pieChart' : 'doughnutChart'
  const edge = `<a:ln w="19050">${fill(WHITE)}</a:ln>`
  const points = spec.slices
    .map(
      (slice, i) =>
        `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${fill(slice.color)}${edge}</c:spPr></c:dPt>`,
    )
    .join('')
  const series =
    `<c:ser><c:idx val="0"/><c:order val="0"/>${nameRef('B', spec.name)}` +
    `<c:spPr>${fill(spec.slices[0]?.color ?? WHITE)}${edge}</c:spPr>${points}` +
    `<c:dLbls><c:delete val="1"/></c:dLbls>${namesRef(spec.slices.map((s) => s.label))}` +
    `${valuesRef(
      'B',
      spec.slices.map((s) => s.value),
    )}</c:ser>`
  // The ring of the screen: its hole is two thirds of it.
  const hole = spec.pie ? '' : '<c:holeSize val="66"/>'
  return `<c:${tag}><c:varyColors val="1"/>${series}<c:firstSliceAng val="0"/>${hole}</c:${tag}>`
}

// ------------------------------------------------------------------------------- the chart

interface AxisIds {
  cat: string[]
  val: string[]
}

const idsOf = (xml: string, tag: 'catAx' | 'valAx') =>
  [...xml.matchAll(new RegExp(`<c:${tag}>\\s*<c:axId val="(\\d+)"\\s*/>`, 'g'))].map(
    (found) => found[1] as string,
  )

/** Changes the first `<c:tag>` block only. */
function editFirst(xml: string, tag: string, edit: (block: string) => string): string {
  const start = xml.indexOf(`<c:${tag}>`)
  const end = xml.indexOf(`</c:${tag}>`, start)
  if (start < 0 || end < 0) return xml
  return xml.slice(0, start) + edit(xml.slice(start, end)) + xml.slice(end)
}

const GROUPS = /<c:(?:bar|line|area|doughnut|pie)Chart>/
const GROUP_ENDS = /<\/c:(?:bar|line|area|doughnut|pie)Chart>/g

/** Counts the series written by hand, so a deck never goes out with figures out of place. */
export const seriesCount = (spec: SlideChart) => (spec.kind === 'DONUT' ? 1 : spec.series.length)

/**
 * The chart part as PowerPoint should read it: the series and figures written here, the
 * categories top to bottom beside horizontal bars, every text in the slide face.
 */
export function finishChart(
  xml: string,
  spec: SlideChart,
  options: { lang: string; ink: string },
): string {
  const start = xml.search(GROUPS)
  const end = [...xml.matchAll(GROUP_ENDS)].at(-1)
  if (start < 0 || !end) throw new Error('CHART_PART')
  const ids = { cat: idsOf(xml, 'catAx'), val: idsOf(xml, 'valAx') }
  const groups = spec.kind === 'DONUT' ? donutXml(spec) : cartesianXml(spec, ids, options.lang)
  let out = xml.slice(0, start) + groups + xml.slice(end.index + end[0].length)
  const written = out.match(/<c:ser>/g)?.length ?? 0
  if (written !== seriesCount(spec)) throw new Error('CHART_SERIES')

  if (spec.kind === 'CARTESIAN') {
    const bars = spec.series.some((s) => s.mark === 'BAR')
    const areas = spec.series.some((s) => s.mark === 'AREA')
    // Bars stand between the marks of the axis; areas reach its ends, as on screen.
    out = out.replace(
      /<c:crossBetween val="[^"]*"\s*\/>/g,
      `<c:crossBetween val="${!bars && areas ? 'midCat' : 'between'}"/>`,
    )
    if (spec.horizontal) {
      // The first category on top, and the figures along the bottom.
      out = editFirst(out, 'catAx', (block) =>
        block.replace(/<c:orientation val="minMax"\s*\/>/, '<c:orientation val="maxMin"/>'),
      )
      out = editFirst(out, 'valAx', (block) =>
        block.replace(/<c:crosses val="autoZero"\s*\/>/, '<c:crosses val="max"/>'),
      )
    }
    const hidden = kindsOf(spec)
      .flatMap((kind) => kind.series)
      .filter((placed) => !placed.series.listed)
      .map(
        (placed) => `<c:legendEntry><c:idx val="${placed.at}"/><c:delete val="1"/></c:legendEntry>`,
      )
      .join('')
    if (hidden) out = out.replace(/(<c:legendPos val="[a-z]+"\s*\/>)/, `$1${hidden}`)
  }
  return out.replace(
    '<c:externalData',
    `${textProps(LABEL_SIZE, options.ink, false, options.lang)}<c:externalData`,
  )
}
