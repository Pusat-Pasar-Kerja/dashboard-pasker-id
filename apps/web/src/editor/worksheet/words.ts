import type { BundleField, ChartQuery, Locale, QueryDim, QueryMeasure } from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { inLocale } from '../../i18n/use-locale'
import { isTotalField } from '../fields'

type Fields = ReadonlyMap<string, BundleField>

export const fieldName = (fields: Fields, id: string, locale: Locale): string | null => {
  const field = fields.get(id)
  return field ? inLocale(locale, field.label, field.label_en) : null
}

/** "Bulan Tayang": the name a category goes by in this chart. */
export function dimName(t: TFunction, fields: Fields, dim: QueryDim, locale: Locale): string {
  if (dim.label) return inLocale(locale, dim.label, dim.label_en)
  return fieldName(fields, dim.field, locale) ?? t('editor.lostField')
}

export function measureName(
  t: TFunction,
  fields: Fields,
  measure: QueryMeasure,
  locale: Locale,
): string {
  if (measure.label) return inLocale(locale, measure.label, measure.label_en)
  if (measure.field === null) return t('editor.rows')
  return fieldName(fields, measure.field, locale) ?? t('editor.lostField')
}

/** "Jumlah", "Rata-rata · Persen dari total": how the figure is worked out. */
export function measureHow(t: TFunction, fields: Fields, measure: QueryMeasure): string {
  const field = measure.field === null ? null : fields.get(measure.field)
  const parts = [
    measure.field === null
      ? t('editor.agg.COUNT')
      : field && isTotalField(field)
        ? t('editor.worksheet.ownFormula')
        : t(`editor.agg.${measure.agg}`),
  ]
  if (measure.calc) parts.push(t(`editor.calc.${measure.calc}`))
  return parts.join(' · ')
}

/** "Jumlah Lowongan per Provinsi": a name for a chart nobody named yet. */
export function suggestedTitle(
  t: TFunction,
  fields: Fields,
  query: ChartQuery,
  locale: Locale,
): string {
  const figures = query.measures
    .slice(0, 2)
    .map((measure) => measureName(t, fields, measure, locale))
    .join(t('editor.worksheet.and'))
  const by = [...query.dims, ...(query.series ? [query.series] : [])]
    .map((dim) => dimName(t, fields, dim, locale))
    .join(t('editor.worksheet.and'))
  if (!figures) return by
  return by ? t('editor.worksheet.titleBy', { figures, by }) : figures
}
