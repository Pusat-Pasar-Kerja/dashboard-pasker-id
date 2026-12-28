import type {
  Aggregation,
  DatasetDetail,
  DatasetFieldDto,
  FieldInput,
  FieldRole,
  FieldType,
  FormulaResult,
  NumberFormat,
  NumberStyle,
} from '@dashboard/shared'
import { freeKey } from '../columns'
import {
  aggregationsFor,
  checkFormula,
  defaultAggregation,
  isNumber,
  orNull,
  toInput,
  typeFromFormula,
} from '../fields'

/** A column while it is being changed; number settings stay text until they are sent. */
export interface FieldForm {
  label: string
  label_en: string
  description: string
  description_en: string
  /** The description shows behind the (i) of public pages too. */
  description_public: boolean
  field_role: FieldRole
  data_type: FieldType
  default_aggregation: Aggregation | 'NONE'
  /** null = a column of the source. */
  formula: string | null
  is_hidden: boolean
  style: NumberStyle
  /** Empty = as many digits as the number needs. */
  decimals: string
  prefix: string
  suffix: string
  /** On English pages; empty = the Indonesian one. */
  prefix_en: string
  suffix_en: string
}

export const NEW_FIELD: FieldForm = {
  label: '',
  label_en: '',
  description: '',
  description_en: '',
  description_public: false,
  field_role: 'MEASURE',
  data_type: 'DECIMAL',
  default_aggregation: 'NONE',
  formula: '',
  is_hidden: false,
  style: 'NUMBER',
  decimals: '',
  prefix: '',
  suffix: '',
  prefix_en: '',
  suffix_en: '',
}

export const formOf = (field: DatasetFieldDto): FieldForm => ({
  label: field.label,
  label_en: field.label_en ?? '',
  description: field.description ?? '',
  description_en: field.description_en ?? '',
  description_public: field.description_public,
  field_role: field.field_role,
  data_type: field.data_type,
  default_aggregation: field.default_aggregation,
  formula: field.formula,
  is_hidden: field.is_hidden,
  style: field.format.style ?? 'NUMBER',
  decimals: field.format.decimals === undefined ? '' : String(field.format.decimals),
  prefix: field.format.prefix ?? '',
  suffix: field.format.suffix ?? '',
  prefix_en: field.format.prefix_en ?? '',
  suffix_en: field.format.suffix_en ?? '',
})

export const formatOf = (form: FieldForm): NumberFormat => ({
  ...(form.style !== 'NUMBER' && { style: form.style }),
  ...(form.decimals !== '' && { decimals: Number(form.decimals) }),
  ...(form.prefix && { prefix: form.prefix }),
  ...(form.suffix && { suffix: form.suffix }),
  ...(form.prefix_en && { prefix_en: form.prefix_en }),
  ...(form.suffix_en && { suffix_en: form.suffix_en }),
})

/**
 * Another role or type brings a summary that fits: text cannot be added up, and a category
 * has none.
 */
export function withRole(form: FieldForm, change: Partial<FieldForm>): FieldForm {
  const next = { ...form, ...change }
  const fits =
    next.field_role === form.field_role &&
    aggregationsFor(next.data_type).includes(next.default_aggregation)
  return fits
    ? next
    : { ...next, default_aggregation: defaultAggregation(next.field_role, next.data_type) }
}

/** The form with what its formula says about type and role. */
export function settled(form: FieldForm, checked: FormulaResult | null): FieldForm {
  if (!checked?.ok) return form
  const data_type = typeFromFormula(checked.type, form.data_type === 'INTEGER')
  return checked.aggregate
    ? { ...form, data_type, field_role: 'MEASURE', default_aggregation: 'NONE' }
    : data_type === form.data_type
      ? form
      : withRole(form, { data_type })
}

const inputOf = (form: FieldForm) => ({
  label: form.label.trim(),
  label_en: orNull(form.label_en),
  description: orNull(form.description),
  description_en: orNull(form.description_en),
  // Nothing to show without a description, so the switch goes off with it.
  description_public: form.description_public && form.description.trim() !== '',
  field_role: form.field_role,
  data_type: form.data_type,
  default_aggregation: form.field_role === 'MEASURE' ? form.default_aggregation : ('NONE' as const),
  formula: form.formula === null ? null : form.formula.trim(),
  format: isNumber(form.data_type) ? formatOf(form) : {},
  is_hidden: form.is_hidden,
})

/** The newest list of fields with this one changed, or added at the end. */
export function withField(newest: DatasetDetail, id: string | null, form: FieldForm): FieldInput[] {
  const changed = inputOf(form)
  if (id === null) {
    const keys = newest.fields.map((field) => field.field_key)
    return [...newest.fields.map(toInput), { field_key: freeKey(form.label, keys), ...changed }]
  }
  return newest.fields.map((field) =>
    field.id === id ? { ...toInput(field), ...changed } : toInput(field),
  )
}

/** Calculated fields that would break without this one. */
export const usedInFormulas = (field: DatasetFieldDto, fields: DatasetFieldDto[]) =>
  fields.filter((other) => {
    if (!other.formula || other.id === field.id) return false
    const read = checkFormula(other.formula, fields, other.field_key)
    return read.ok && read.fields.includes(field.field_key)
  })
