import type { ChartStyle } from '@dashboard/shared'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { KPI_ICONS } from '../../charts/icons'
import { paletteColors } from '../../charts/palette'
import { useChartTheme } from '../../charts/theme'
import { Segments } from '../../components/ui/Segments'
import { Check, Group, Select } from '../controls'
import { ColorPicker } from './Colors'
import type { SetStyle } from './StylePanel'

/** A key figure: which figure, how it moved, and its picture. */
export function KpiStyle({
  style,
  set,
  hasPeriod,
}: {
  style: ChartStyle
  set: SetStyle
  /** Changes over time need a date. */
  hasPeriod: boolean
}) {
  const { t } = useTranslation()
  const theme = useChartTheme()
  const name = useId()
  const kpi = style.kpi ?? {}
  const change = (next: Partial<NonNullable<ChartStyle['kpi']>>) =>
    set({
      kpi: Object.fromEntries(
        Object.entries({ ...kpi, ...next }).filter(([, value]) => value !== undefined),
      ),
    })
  return (
    <>
      <Group
        title={t('editor.kpi.title')}
        hint={hasPeriod ? undefined : t('editor.kpi.needPeriod')}
      >
        {hasPeriod && (
          <Segments
            label={t('editor.kpi.value')}
            value={kpi.value ?? 'TOTAL'}
            options={(['TOTAL', 'LAST'] as const).map((value) => ({
              value,
              label: t(`editor.kpi.${value}`),
            }))}
            onValue={(value) => change({ value })}
          />
        )}
        <Check
          label={t('editor.kpi.compare')}
          disabled={!hasPeriod}
          checked={kpi.compare === true}
          onValue={(on) => change({ compare: on || undefined })}
        />
        <Check
          label={t('editor.kpi.spark')}
          disabled={!hasPeriod}
          checked={kpi.spark === true}
          onValue={(on) => change({ spark: on || undefined })}
        />
        {kpi.compare && (
          <Select
            label={t('editor.kpi.good')}
            value={kpi.good ?? 'NONE'}
            options={(['UP', 'DOWN', 'NONE'] as const).map((good) => ({
              value: good,
              label: t(`editor.kpi.goodIs.${good}`),
            }))}
            onValue={(good) => change({ good })}
          />
        )}
      </Group>
      <Group title={t('editor.kpi.icon')}>
        <fieldset className="min-w-0">
          <legend className="sr-only">{t('editor.kpi.icon')}</legend>
          <div className="flex flex-wrap gap-1">
            {[undefined, ...Object.keys(KPI_ICONS)].map((icon, i) => {
              const Icon = icon ? KPI_ICONS[icon] : undefined
              return (
                <label
                  key={icon ?? 'none'}
                  className="relative inline-flex h-10 min-w-10 cursor-pointer pointer-coarse:h-11 pointer-coarse:min-w-11 items-center justify-center rounded-lg border border-line px-2 text-xs text-ink-muted hover:bg-brand-50 has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:text-brand-800 has-focus-visible:outline-2 has-focus-visible:outline-brand-500"
                >
                  <input
                    type="radio"
                    name={name}
                    aria-label={
                      icon ? t('editor.kpi.iconNumber', { number: i }) : t('editor.kpi.noIcon')
                    }
                    checked={kpi.icon === icon}
                    onChange={() => change({ icon })}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                  {Icon ? <Icon aria-hidden="true" className="size-5" /> : t('editor.kpi.noIcon')}
                </label>
              )
            })}
          </div>
        </fieldset>
      </Group>
      {/* A colour can come with an imported dashboard, so it must be changeable here too. */}
      <Group title={t('editor.kpi.color')} hint={t('editor.kpi.colorHint')}>
        <ColorPicker
          label={t('editor.kpi.color')}
          selfNamed
          value={style.color ?? null}
          fallback={theme.ink}
          palette={paletteColors(style.palette ?? 'PASKER', false)}
          onValue={(color) => set({ color: color ?? undefined }, 'color')}
        />
      </Group>
    </>
  )
}
