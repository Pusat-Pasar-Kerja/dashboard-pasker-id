import {
  affixesOf,
  formatNumber,
  PROVINCES,
  type Locale,
  type NumberFormat,
} from '@dashboard/shared'

let context: CanvasRenderingContext2D | null | undefined

/** Width of a line of text in px; a fair guess where nothing can be measured (tests). */
export function textWidth(text: string, size: number, font: string, weight = 400): number {
  if (context === undefined) {
    try {
      context = document.createElement('canvas').getContext('2d')
    } catch {
      context = null
    }
  }
  if (!context) return text.length * size * 0.56
  context.font = `${weight} ${size}px ${font}`
  return context.measureText(text).width
}

/** One line of text, cut with an ellipsis where it would run out of its room. */
export function clip(text: string, room: number, size: number, font: string, weight = 400): string {
  if (textWidth(text, size, font, weight) <= room) return text
  let end = text.length
  while (end > 1 && textWidth(`${text.slice(0, end)}…`, size, font, weight) > room) end -= 1
  return `${text.slice(0, end).trimEnd()}…`
}

/**
 * The same text over several lines, broken at spaces. What does not fit in the last line it
 * may use ends with an ellipsis.
 */
export function wrap(text: string, room: number, most: number, size: number, font: string) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word
    if (line && textWidth(longer, size, font) > room) {
      lines.push(line)
      line = word
    } else line = longer
  }
  lines.push(line)
  return lines
    .slice(0, most)
    .map((part, i) => clip(i === most - 1 ? lines.slice(i).join(' ') : part, room, size, font))
}

export const isPercent = (format: NumberFormat) => format.style === 'PERCENT'

/** The short spelling of a figure: "1,2 jt", "Rp3,5 jt", "12%". */
export function shortFigure(
  value: number,
  format: NumberFormat,
  locale: Locale,
  decimals?: number,
): string {
  if (isPercent(format)) return formatNumber(value, { ...format, decimals: 0 }, locale)
  const sign = value < 0 ? '-' : ''
  const unit = format.style === 'CURRENCY' ? 'Rp' : ''
  const text = formatNumber(Math.abs(value), { style: 'COMPACT', decimals }, locale)
  const { prefix, suffix } = affixesOf(format, locale)
  return `${prefix}${sign}${unit}${text}${suffix}`
}

/**
 * The full figure where it fits, the short one ("1,2 jt") where it does not, and a rounder one
 * ("1 jt") where that does not fit either; never a zero for a figure that is not zero.
 */
export function fittingFigure(
  value: number,
  format: NumberFormat,
  locale: Locale,
  room: number,
  size: number,
  font: string,
): string {
  const fits = (text: string) => textWidth(text, size, font, 600) <= room
  const full = formatNumber(value, format, locale)
  if (fits(full)) return full
  // "0 jt" for 0,45 jt says something untrue. Words that carry digits do not count.
  const bare = { ...format, prefix: '', suffix: '', prefix_en: '', suffix_en: '' }
  const shown = (decimals?: number) =>
    value === 0 || /[1-9]/.test(shortFigure(value, bare, locale, decimals))
  if (!shown()) return full
  const short = shortFigure(value, format, locale)
  return fits(short) || !shown(0) ? short : shortFigure(value, format, locale, 0)
}

/** The longest spelling that fits for every bar, so all of them read the same; or none. */
export function figuresThatFit(
  values: (number | null)[],
  format: NumberFormat,
  locale: Locale,
  room: number,
  size: number,
  font: string,
): string[] | null {
  const spellings = [
    (value: number, as: NumberFormat) => formatNumber(value, as, locale),
    (value: number, as: NumberFormat) => shortFigure(value, as, locale),
    (value: number, as: NumberFormat) => shortFigure(value, as, locale, 0),
  ]
  // A shorter spelling may round, but never turn a figure into zero that was not zero in full:
  // "0 million" for 0.45 million says something untrue. Words around a figure may hold digits.
  const bare = { ...format, prefix: '', suffix: '', prefix_en: '', suffix_en: '' }
  const shown = (text: string) => /[1-9]/.test(text)
  const full = values.map((value) => value !== null && shown(formatNumber(value, bare, locale)))
  for (const spell of spellings) {
    const texts = values.map((value) => (value === null ? '' : spell(value, format)))
    const keeps = values.every(
      (value, i) => value === null || !full[i] || shown(spell(value, bare)),
    )
    if (keeps && texts.every((text) => textWidth(text, size, font, 600) <= room)) return texts
  }
  return null
}

/** Moves places (from small to large) that are closer than `gap` apart, as little as possible. */
export function spread(places: number[], gap: number): number[] {
  const groups: { sum: number; count: number }[] = []
  places.forEach((place, i) => {
    let group = { sum: place - i * gap, count: 1 }
    for (;;) {
      const before = groups.at(-1)
      if (!before || before.sum / before.count <= group.sum / group.count) break
      groups.pop()
      group = { sum: before.sum + group.sum, count: before.count + group.count }
    }
    groups.push(group)
  })
  return groups
    .flatMap((group) => Array.from({ length: group.count }, () => group.sum / group.count))
    .map((start, i) => start + i * gap)
}

/** The distance between two lines of an axis, rounded the way ECharts does it. */
export function axisStep(span: number, lines: number): number {
  const raw = span / Math.max(1, lines)
  if (!(raw > 0) || !Number.isFinite(raw)) return 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const part = raw / power
  return (part < 1.5 ? 1 : part < 2.5 ? 2 : part < 4 ? 3 : part < 7 ? 5 : 10) * power
}

/**
 * Figures along an axis or a colour scale: short, in the unit of the measure, and all with
 * the same number of decimals, as many as the distance between them needs.
 */
export function axisFigure(
  value: number,
  format: NumberFormat,
  locale: Locale,
  axis: { step: number; high: number },
): string {
  const step = isPercent(format) ? axis.step * 100 : axis.step
  const decimals = Math.max(0, Math.min(2, Math.ceil(-Math.log10(step) - 1e-9)))
  if (isPercent(format)) return formatNumber(value, { style: 'PERCENT', decimals }, locale)
  // The foot of an axis reads plainly: "0", not "Rp0M" or "0 million".
  if (value === 0) return '0'
  return axis.high < 10_000
    ? formatNumber(
        value,
        { ...format, style: format.style === 'CURRENCY' ? 'CURRENCY' : 'NUMBER', decimals },
        locale,
      )
    : shortFigure(value, format, locale)
}

/** Short names of provinces are all written at one size: the one at which the longest fits. */
export function provinceNameSize(tile: number, font: string): number {
  const widest = Math.max(...PROVINCES.map((p) => textWidth(p.short, 12, font, 600)))
  return Math.min(12, (12 * (tile - 4)) / widest)
}
