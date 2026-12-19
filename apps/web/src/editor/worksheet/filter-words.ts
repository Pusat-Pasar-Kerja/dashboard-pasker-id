import type { BundleField, QueryFilter } from '@dashboard/shared'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../../i18n/use-locale'
import { isCompleteFilter, isDateField, isNumberField } from './model'

/** A start that can be used at once where that is possible. */
export function newFilter(field: BundleField): QueryFilter {
  if (isDateField(field)) return { field: field.id, op: 'LAST', grain: 'MONTH', count: 12 }
  if (isNumberField(field)) return { field: field.id, op: 'GTE' }
  return { field: field.id, op: 'IN', values: [] }
}

/** "12 Bulan Terakhir", "Adalah: 3 dipilih": the filter in a few words. */
export function useFilterWords() {
  const { t } = useTranslation()
  const locale = useLocale()
  return (filter: QueryFilter): string => {
    if (!isCompleteFilter(filter)) return t('editor.filter.unfinished')
    const op = t(`editor.op.${filter.op}`)
    switch (filter.op) {
      case 'LAST':
        return t('editor.filter.last', {
          number: filter.count,
          period: t(`editor.grain.${filter.grain ?? 'MONTH'}`),
        })
      case 'IN':
      case 'NOT_IN':
        return `${op}: ${t('board.filter.chosen', { count: filter.values?.length ?? 0 })}`
      case 'CONTAINS':
        return `${op}: ${filter.values?.[0] ?? ''}`
      case 'BETWEEN':
      case 'GTE':
      case 'LTE': {
        const show = (value: QueryFilter['from']) =>
          typeof value === 'number' ? value.toLocaleString(locale) : (value ?? '…')
        return filter.op === 'BETWEEN'
          ? `${show(filter.from)} – ${show(filter.to)}`
          : `${op}: ${show(filter.op === 'GTE' ? filter.from : filter.to)}`
      }
      default:
        return op
    }
  }
}
