import { formatDay, type QueryFilter } from '@dashboard/shared'
import { useTranslation } from 'react-i18next'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { isDate } from '../fields'
import { numberText, type RowColumn } from './cell'

/** "Provinsi berisi “jawa”" */
export function useFilterText() {
  const { t } = useTranslation()
  const locale = useLocale()
  return (filter: QueryFilter, columns: RowColumn[]): string => {
    const column = columns.find((c) => c.id === filter.field)
    const name = column ? inLocale(locale, column.label, column.label_en) : ''
    const show = (value: string | number | undefined) =>
      value === undefined || !column
        ? ''
        : isDate(column.type)
          ? formatDay(String(value), locale)
          : numberText(Number(value), column, locale)
    const value = String(filter.values?.[0] ?? '')
    switch (filter.op) {
      case 'CONTAINS':
        return t('data.rowFilter.text.contains', { name, value })
      case 'IN':
        return column?.type === 'BOOLEAN'
          ? t('data.rowFilter.text.is', {
              name,
              value: value === 'true' ? t('chart.words.yes') : t('chart.words.no'),
            })
          : // A filter on a dashboard can hold several choices: all of them are named.
            t('data.rowFilter.text.is', { name, value: (filter.values ?? []).join(', ') })
      case 'IS_NULL':
        return t('data.rowFilter.text.empty', { name })
      case 'NOT_NULL':
        return t('data.rowFilter.text.filled', { name })
      default:
        return filter.from === undefined
          ? t('data.rowFilter.text.until', { name, to: show(filter.to) })
          : filter.to === undefined
            ? t('data.rowFilter.text.since', { name, from: show(filter.from) })
            : t('data.rowFilter.text.between', {
                name,
                from: show(filter.from),
                to: show(filter.to),
              })
    }
  }
}
