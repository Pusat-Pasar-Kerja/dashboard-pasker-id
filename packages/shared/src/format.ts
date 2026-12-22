import type { DateGrain, Locale } from './enums.js'

/**
 * Numbers, periods and times as people read them. The same functions run on the screens and
 * in the files the server writes, so a figure never looks different in two places.
 */
export const NUMBER_STYLES = ['NUMBER', 'COMPACT', 'PERCENT', 'CURRENCY'] as const
export type NumberStyle = (typeof NUMBER_STYLES)[number]

export interface NumberFormat {
  style?: NumberStyle
  /** Digits after the decimal point; left out = as many as the number needs (max 2). */
  decimals?: number
  prefix?: string
  suffix?: string
  /** On English pages and in English files ("12.3 million"); left out = the Indonesian one. */
  prefix_en?: string
  suffix_en?: string
}

/** What stands before and after a figure for this reader: English where it was written. */
export function affixesOf(
  format: NumberFormat,
  locale: Locale,
): { prefix: string; suffix: string } {
  const en = locale === 'en'
  return {
    prefix: (en && format.prefix_en) || format.prefix || '',
    suffix: (en && format.suffix_en) || format.suffix || '',
  }
}

const tag = (locale: Locale) => (locale === 'en' ? 'en-GB' : 'id-ID')
const cache = new Map<string, Intl.NumberFormat>()

function formatter(locale: Locale, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`
  let found = cache.get(key)
  if (!found) {
    found = new Intl.NumberFormat(tag(locale), options)
    cache.set(key, found)
  }
  return found
}

/** Shown where there is no figure: "no data" is never written as 0. */
export const NO_VALUE = '–'

export function formatNumber(
  value: number | null | undefined,
  format: NumberFormat = {},
  locale: Locale = 'id',
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NO_VALUE
  const style = format.style ?? 'NUMBER'
  const digits = format.decimals
  let text: string
  if (style === 'PERCENT') {
    text = formatter(locale, {
      style: 'percent',
      minimumFractionDigits: digits ?? 0,
      maximumFractionDigits: digits ?? 1,
    }).format(value)
  } else if (style === 'CURRENCY') {
    const number = formatter(locale, {
      minimumFractionDigits: digits ?? 0,
      maximumFractionDigits: digits ?? 0,
    }).format(Math.abs(value))
    text = `${value < 0 ? '-' : ''}Rp${number}`
  } else if (style === 'COMPACT') {
    text = formatter(locale, {
      notation: 'compact',
      minimumFractionDigits: 0,
      maximumFractionDigits: digits ?? (Math.abs(value) >= 1000 ? 1 : 0),
    })
      .format(value)
      .replace(/\u00a0/g, ' ')
  } else {
    text = formatter(locale, {
      minimumFractionDigits: digits ?? 0,
      maximumFractionDigits: digits ?? 2,
    }).format(value)
  }
  const { prefix, suffix } = affixesOf(format, locale)
  return `${prefix}${text}${suffix}`
}

/** Short form for axes and tight labels: 12 rb, 3,4 jt. */
export const formatShort = (value: number, locale: Locale = 'id', percent = false) =>
  percent
    ? formatNumber(value, { style: 'PERCENT', decimals: 0 }, locale)
    : formatNumber(value, { style: 'COMPACT' }, locale)

const monthNames = new Map<string, string[]>()

function names(locale: Locale, width: 'short' | 'long', kind: 'month' | 'weekday'): string[] {
  const key = `${locale}|${width}|${kind}`
  const known = monthNames.get(key)
  if (known) return known
  const format = new Intl.DateTimeFormat(tag(locale), { [kind]: width, timeZone: 'UTC' })
  const list =
    kind === 'month'
      ? Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2024, i, 15))))
      : // 1 January 2024 was a Monday.
        Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2024, 0, 1 + i))))
  monthNames.set(key, list)
  return list
}

export const monthName = (month: number, locale: Locale = 'id', width: 'short' | 'long' = 'long') =>
  names(locale, width, 'month')[month - 1] ?? String(month)

export const weekdayName = (day: number, locale: Locale = 'id', width: 'short' | 'long' = 'long') =>
  names(locale, width, 'weekday')[day - 1] ?? String(day)

/** "2026-12-19" -> "19 Des 2026". */
export function formatDay(day: string | null | undefined, locale: Locale = 'id', long = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? '')
  if (!match) return NO_VALUE
  return `${Number(match[3])} ${monthName(Number(match[2]), locale, long ? 'long' : 'short')} ${match[1]}`
}

/** A period key of the engine ("2026-03", "2026-Q1") as text. */
export function formatPeriod(key: string, grain: DateGrain, locale: Locale = 'id'): string {
  switch (grain) {
    case 'YEAR':
      return key
    case 'QUARTER': {
      const match = /^(\d{4})-Q([1-4])$/.exec(key)
      return match
        ? locale === 'en'
          ? `Q${match[2]} ${match[1]}`
          : `TW ${match[2]} ${match[1]}`
        : key
    }
    case 'MONTH': {
      const match = /^(\d{4})-(\d{2})$/.exec(key)
      return match ? `${monthName(Number(match[2]), locale, 'short')} ${match[1]}` : key
    }
    case 'WEEK':
    case 'DAY':
      return formatDay(key, locale)
    case 'MONTH_OF_YEAR':
      return monthName(Number(key), locale)
    case 'DAY_OF_WEEK':
      return weekdayName(Number(key), locale)
  }
}

/** Every period between two keys, both included, so a chart can show the gaps. */
export function periodsBetween(from: string, to: string, grain: DateGrain, max = 1000): string[] {
  const out: string[] = []
  if (grain === 'YEAR') {
    for (let y = Number(from); y <= Number(to) && out.length < max; y += 1) out.push(String(y))
    return out
  }
  if (grain === 'QUARTER' || grain === 'MONTH') {
    const size = grain === 'MONTH' ? 12 : 4
    const index = (key: string) => {
      const [y, p] = key.split('-')
      return Number(y) * size + Number((p ?? '1').replace('Q', '')) - 1
    }
    for (let i = index(from); i <= index(to) && out.length < max; i += 1) {
      const part = (i % size) + 1
      out.push(
        `${Math.floor(i / size)}-${grain === 'MONTH' ? String(part).padStart(2, '0') : `Q${part}`}`,
      )
    }
    return out
  }
  if (grain === 'DAY' || grain === 'WEEK') {
    const step = (grain === 'DAY' ? 1 : 7) * 86_400_000
    const end = Date.parse(`${to}T00:00:00Z`)
    for (let t = Date.parse(`${from}T00:00:00Z`); t <= end && out.length < max; t += step) {
      out.push(new Date(t).toISOString().slice(0, 10))
    }
  }
  return out
}

const WIB_OFFSET_MS = 7 * 3_600_000

/** Start of a WIB calendar day as a UTC instant. */
export const wibDayStart = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - WIB_OFFSET_MS)

/** Start of the WIB day after `day` (exclusive upper bound). */
export const wibDayEnd = (day: string) => new Date(wibDayStart(day).getTime() + 86_400_000)

/** The calendar day in WIB of an instant, "YYYY-MM-DD". */
export const wibDay = (instant: Date | number) =>
  new Date(Number(instant) + WIB_OFFSET_MS).toISOString().slice(0, 10)

/** "19 Des 2026, 14.30 WIB" */
export function formatWib(iso: string | null | undefined, locale: Locale = 'id', withTime = true) {
  const ms = iso ? Date.parse(iso) : NaN
  if (Number.isNaN(ms)) return NO_VALUE
  const local = new Date(ms + WIB_OFFSET_MS).toISOString()
  const day = formatDay(local.slice(0, 10), locale)
  if (!withTime) return day
  const time = local.slice(11, 16)
  return `${day}, ${locale === 'en' ? time : time.replace(':', '.')} WIB`
}
