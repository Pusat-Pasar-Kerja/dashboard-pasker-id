import type { DatasetFieldDto, Locale } from '@dashboard/shared'
import { isDate, isNumber, isTotal } from './fields'

/**
 * Ready-made formulas for a filter, so nobody has to start from an empty box: each one asks
 * for one column and is written out in the words of the page's language.
 */
export const TEMPLATES = [
  'ACTIVE_REFERENCE',
  'ACTIVE_TODAY',
  'RECENT',
  'NUMBER_GROUPS',
  'FILLED',
  'CONTAINS',
] as const
export type TemplateKey = (typeof TEMPLATES)[number]

/** The words a template puts into its formula, such as the values readers choose from. */
export const TEMPLATE_WORDS = {
  ACTIVE_REFERENCE: ['yes', 'no'],
  ACTIVE_TODAY: ['yes', 'no'],
  RECENT: ['week', 'month', 'older'],
  NUMBER_GROUPS: ['large', 'medium', 'small'],
  FILLED: ['filled', 'empty'],
  CONTAINS: ['yes', 'no', 'word'],
} as const satisfies Record<TemplateKey, readonly string[]>
export type TemplateWord<K extends TemplateKey> = (typeof TEMPLATE_WORDS)[K][number]

/** Where the text of each word lives in the locale files. */
export type TemplateWordKey = {
  [K in TemplateKey]: `editor.formulaFilter.template.${K}.${TemplateWord<K>}`
}[TemplateKey]
export const templateWordKey = (key: TemplateKey, word: string) =>
  `editor.formulaFilter.template.${key}.${word}` as TemplateWordKey

export type TemplateField = Pick<
  DatasetFieldDto,
  'field_key' | 'label' | 'label_en' | 'data_type' | 'formula'
>

type Kind = 'date' | 'number' | 'text'
const KIND: Record<TemplateKey, Kind> = {
  ACTIVE_REFERENCE: 'date',
  ACTIVE_TODAY: 'date',
  RECENT: 'date',
  NUMBER_GROUPS: 'number',
  FILLED: 'text',
  CONTAINS: 'text',
}

const ENDS = [/berakhir.*normal|normal.*berakhir/i, /berakhir|akhir|selesai|tutup|end|expir/i]
/** Columns a person would most likely mean, best first. */
const LIKELY: Partial<Record<TemplateKey, RegExp[]>> = {
  ACTIVE_REFERENCE: ENDS,
  ACTIVE_TODAY: ENDS,
  RECENT: [/posting|terbit|dibuat|mulai|buka|start|publish|created/i],
}

const fits = (kind: Kind, field: TemplateField) =>
  kind === 'date'
    ? isDate(field.data_type)
    : kind === 'number'
      ? isNumber(field.data_type)
      : field.data_type === 'TEXT'

/** The columns a template can use, the likeliest first; none means it does not fit the data. */
export function columnsFor(template: TemplateKey, fields: TemplateField[]): TemplateField[] {
  const usable = fields.filter((f) => fits(KIND[template], f) && !isTotal(f, fields))
  const hints = LIKELY[template] ?? []
  const rank = (field: TemplateField) => {
    const found = hints.findIndex((hint) => hint.test(field.field_key) || hint.test(field.label))
    return found === -1 ? hints.length : found
  }
  return usable
    .map((field, at) => ({ field, at, rank: rank(field) }))
    .sort((a, b) => a.rank - b.rank || a.at - b.at)
    .map(({ field }) => field)
}

/** The functions for days, in the page's language. */
const dayFunctions = (locale: Locale) =>
  locale === 'en'
    ? { today: 'TODAY()', reference: 'REFERENCE_DATE()' }
    : { today: 'HARI_INI()', reference: 'TANGGAL_ACUAN()' }

/** Quotes cannot be put inside a value, so they are left out of the words. */
const quoted = (word: string) => `'${word.replaceAll("'", '')}'`

/** One template written out for one column. */
export function templateFormula<K extends TemplateKey>(
  template: K,
  column: string,
  say: (word: TemplateWord<K>) => string,
  locale: Locale,
): string {
  const c = `[${column}]`
  const { today, reference } = dayFunctions(locale)
  const w = (word: string) => quoted(say(word as TemplateWord<K>))
  switch (template) {
    case 'ACTIVE_REFERENCE':
      return `IF(${c} >= ${reference}, ${w('yes')}, ${w('no')})`
    case 'ACTIVE_TODAY':
      return `IF(${c} >= ${today}, ${w('yes')}, ${w('no')})`
    case 'RECENT': {
      const age = `DAYS_BETWEEN(${c}, ${reference})`
      return `IF(${age} <= 7, ${w('week')}, IF(${age} <= 30, ${w('month')}, ${w('older')}))`
    }
    case 'NUMBER_GROUPS':
      return `IF(${c} >= 100, ${w('large')}, IF(${c} >= 10, ${w('medium')}, ${w('small')}))`
    case 'FILLED':
      return `IF(TRIM(COALESCE(${c}, '')) = '', ${w('empty')}, ${w('filled')})`
    default:
      return `IF(CONTAINS(${c}, ${w('word')}), ${w('yes')}, ${w('no')})`
  }
}
