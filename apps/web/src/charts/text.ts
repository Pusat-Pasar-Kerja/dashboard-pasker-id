import { formatNumber, formatShort, type Locale, type NumberFormat } from '@dashboard/shared'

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

/** The full figure where it fits, the short one ("1,2 jt") where it does not. */
export function fittingFigure(
  value: number,
  format: NumberFormat,
  locale: Locale,
  room: number,
  size: number,
  font: string,
): string {
  const full = formatNumber(value, format, locale)
  if (textWidth(full, size, font, 600) <= room) return full
  return isPercent(format)
    ? formatNumber(value, { ...format, decimals: 0 }, locale)
    : `${format.prefix ?? ''}${formatShort(value, locale)}${format.suffix ?? ''}`
}

/** Axis figures: short, in the unit of the measure. */
export function axisFigure(value: number, format: NumberFormat, locale: Locale): string {
  if (isPercent(format)) {
    const decimals = Math.abs(value) < 0.05 && value !== 0 ? 1 : 0
    return formatNumber(value, { style: 'PERCENT', decimals }, locale)
  }
  return Math.abs(value) < 10 && !Number.isInteger(value)
    ? formatNumber(value, { decimals: 1 }, locale)
    : formatShort(value, locale)
}
