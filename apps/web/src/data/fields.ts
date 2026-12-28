import {
  parseFormula,
  SCALAR_FUNCTIONS,
  AGGREGATE_FUNCTIONS,
  type Aggregation,
  type DatasetFieldDto,
  type FieldInput,
  type FieldRole,
  type FieldType,
  type FormulaResult,
  type FunctionName,
  type Locale,
  type ValueType,
} from '@dashboard/shared'

/**
 * A field as it is sent back. The server expects the whole list every time: a calculated field
 * that is left out is deleted.
 */
export const toInput = (field: DatasetFieldDto): FieldInput => ({
  id: field.id,
  field_key: field.field_key,
  label: field.label,
  label_en: field.label_en,
  description: field.description,
  description_en: field.description_en,
  description_public: field.description_public,
  field_role: field.field_role,
  data_type: field.data_type,
  default_aggregation: field.default_aggregation,
  formula: field.formula,
  format: field.format,
  is_hidden: field.is_hidden,
})

export const isNumber = (type: FieldType) => type === 'INTEGER' || type === 'DECIMAL'
export const isDate = (type: FieldType) => type === 'DATE' || type === 'DATETIME'

/** Kinds of value inside a formula. */
export const valueType = (type: FieldType): ValueType =>
  isNumber(type) ? 'number' : isDate(type) ? 'date' : type === 'BOOLEAN' ? 'bool' : 'text'

/** The stored type of a calculated field. */
export const typeFromFormula = (type: ValueType, whole = false): FieldType =>
  type === 'number'
    ? whole
      ? 'INTEGER'
      : 'DECIMAL'
    : type === 'date'
      ? 'DATE'
      : type === 'bool'
        ? 'BOOLEAN'
        : 'TEXT'

export type FormulaSource = Pick<DatasetFieldDto, 'field_key' | 'data_type' | 'formula'>

/**
 * Read a formula the way the server will: [names] are field keys, calculated fields may use
 * each other, and a field that already adds up rows cannot be used again.
 */
export function checkFormula(
  text: string,
  fields: FormulaSource[],
  self: string | null = null,
): FormulaResult {
  const byKey = new Map(fields.map((field) => [field.field_key, field]))
  const read = (formula: string, trail: (string | null)[]): FormulaResult =>
    parseFormula(formula, (key) => {
      const field = byKey.get(key)
      if (!field || trail.includes(key)) return null
      if (!field.formula) return { id: key, type: valueType(field.data_type) }
      const inner = read(field.formula, [...trail, key])
      return inner.ok && !inner.aggregate ? { id: key, type: inner.type } : null
    })
  return read(text, [self])
}

/** Does this calculated field already add up rows? Then no other formula can use it. */
export function isTotal(field: FormulaSource, fields: FormulaSource[]): boolean {
  if (!field.formula) return false
  const read = checkFormula(field.formula, fields, field.field_key)
  return read.ok && read.aggregate
}

/** What each function looks like, ready to be put into the text. */
const PATTERNS: Record<FunctionName, string> = {
  SUM: 'SUM([kolom])',
  AVG: 'AVG([kolom])',
  MEDIAN: 'MEDIAN([kolom])',
  WEIGHTED_MEDIAN: 'WEIGHTED_MEDIAN([kolom], [bobot])',
  MIN: 'MIN([kolom])',
  MAX: 'MAX([kolom])',
  COUNT: 'COUNT()',
  COUNT_DISTINCT: 'COUNT_DISTINCT([kolom])',
  IF: "IF([kolom] > 0, 'Ya', 'Tidak')",
  COALESCE: 'COALESCE([kolom], 0)',
  ROUND: 'ROUND([kolom], 1)',
  ABS: 'ABS([kolom])',
  CONCAT: "CONCAT([kolom], ' ', [kolom])",
  UPPER: 'UPPER([kolom])',
  LOWER: 'LOWER([kolom])',
  TRIM: 'TRIM([kolom])',
  LEFT: 'LEFT([kolom], 3)',
  LENGTH: 'LENGTH([kolom])',
  CONTAINS: "CONTAINS([kolom], 'teks')",
  YEAR: 'YEAR([tanggal])',
  MONTH: 'MONTH([tanggal])',
  DAYS_BETWEEN: 'DAYS_BETWEEN([mulai], [selesai])',
  TODAY: 'HARI_INI()',
  REFERENCE_DATE: 'TANGGAL_ACUAN()',
}
const IN_ENGLISH: Record<string, string> = {
  '[kolom]': '[column]',
  '[bobot]': '[weight]',
  '[tanggal]': '[date]',
  '[mulai]': '[start]',
  '[selesai]': '[end]',
  "'Ya'": "'Yes'",
  "'Tidak'": "'No'",
  "'teks'": "'text'",
  'HARI_INI()': 'TODAY()',
  'TANGGAL_ACUAN()': 'REFERENCE_DATE()',
}

export const functionPattern = (fn: FunctionName, locale: Locale): string =>
  locale === 'en'
    ? Object.entries(IN_ENGLISH).reduce((text, [id, en]) => text.replaceAll(id, en), PATTERNS[fn])
    : PATTERNS[fn]

export const FUNCTIONS: FunctionName[] = [...AGGREGATE_FUNCTIONS, ...SCALAR_FUNCTIONS]

/** A sensible start when a field changes its role. */
export const defaultAggregation = (role: FieldRole, type: FieldType): Aggregation | 'NONE' =>
  role === 'MEASURE' && isNumber(type) ? 'SUM' : 'NONE'

/**
 * Only what makes sense: text can be counted, not added up. About people there is no smallest
 * or largest value: it belongs to one person. `now` stays on offer, so a list never shows
 * something else than what is in use.
 */
export function aggregationsFor<T extends Aggregation | 'NONE'>(
  type: FieldType,
  { people = false, now }: { people?: boolean; now?: T } = {},
): (Aggregation | 'NONE')[] {
  const extremes: Aggregation[] = people ? [] : ['MIN', 'MAX']
  const all: (Aggregation | 'NONE')[] = isNumber(type)
    ? ['NONE', 'SUM', 'AVG', 'MEDIAN', ...extremes, 'COUNT', 'COUNT_DISTINCT']
    : ['NONE', 'COUNT', 'COUNT_DISTINCT']
  return now === undefined || all.includes(now) ? all : [...all, now]
}

/**
 * Put text where the cursor is. The field keeps its own undo history and the cursor ends up
 * behind the new text, or (`fillIn`) around the first [part] that still has to be chosen.
 */
export function insertText(
  element: HTMLTextAreaElement | null,
  text: string,
  onChange: (value: string) => void,
  fillIn = false,
): void {
  if (!element) return
  const start = element.selectionStart
  element.setRangeText(text, start, element.selectionEnd, 'end')
  const part = fillIn ? /\[[^\]]+\]/.exec(text) : null
  if (part) element.setSelectionRange(start + part.index, start + part.index + part[0].length)
  onChange(element.value)
  element.focus()
}

/** The differences between two sets of settings; unchanged ones are never sent. */
export function differences<T extends object>(before: T, after: T): Partial<T> {
  const out: Partial<T> = {}
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null)) {
      out[key] = after[key]
    }
  }
  return out
}

export const isEmpty = (value: object) => Object.keys(value).length === 0

/** Empty text means "nothing", which the server stores as null. */
export const orNull = (text: string): string | null => text.trim() || null
