import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ChartWords } from './shape'

/** The few words a chart adds to the data itself. */
export function useChartWords(): ChartWords {
  const { t } = useTranslation()
  return useMemo(
    () => ({
      none: t('chart.words.none'),
      other: t('chart.words.other'),
      hidden: t('chart.words.hidden'),
      yes: t('chart.words.yes'),
      no: t('chart.words.no'),
      rows: t('chart.words.rows'),
      total: t('chart.words.total'),
    }),
    [t],
  )
}
