import { CHART_TYPES, type ChartType } from '@dashboard/shared'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { TYPE_ICONS } from './type-icons'

/** The kinds of charts, with one line on what the chosen one is good for. */
export function TypeGrid({
  value,
  onValue,
}: {
  value: ChartType
  onValue: (type: ChartType) => void
}) {
  const { t } = useTranslation()
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{t('editor.worksheet.type')}</legend>
      <div className="grid grid-cols-4 gap-1.5">
        {CHART_TYPES.map((type) => {
          const Icon = TYPE_ICONS[type]
          return (
            <label
              key={type}
              title={t(`chart.typeHint.${type}`)}
              className="relative flex min-h-18 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-line px-1 py-2 text-center text-[0.6875rem] leading-tight font-medium text-ink-muted hover:border-brand-300 hover:bg-brand-50 has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:font-bold has-checked:text-brand-800 has-focus-visible:outline-2 has-focus-visible:outline-brand-500"
            >
              <input
                type="radio"
                name={name}
                value={type}
                checked={type === value}
                onChange={() => onValue(type)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <Icon aria-hidden="true" className="size-5" />
              {t(`chart.types.${type}`)}
            </label>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-ink-muted">{t(`chart.typeHint.${value}`)}</p>
    </fieldset>
  )
}
