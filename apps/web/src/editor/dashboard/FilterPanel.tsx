import {
  DATE_GRAINS,
  type CanvasItem,
  type DashboardBundle,
  type DateGrain,
  type FilterControl,
} from '@dashboard/shared'
import { Calculator, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { firstLine } from '../../board/rich-text'
import { Button } from '../../components/ui/Button'
import { useSpace } from '../../hooks/use-space'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { Check, Group, Select, TextBox } from '../controls'
import { isTotalField } from '../fields'
import { MemberList } from '../worksheet/MemberList'
import { FormulaFilterDialog, type MadeFilterField } from './FormulaFilterDialog'
import type { SetConfig } from './ItemPanel'
import { controlsFor, needsGrain, usedDatasets, withParts, type Parts } from './model'

type Target = NonNullable<CanvasItem['config']['targets']>[number]

/** A filter for readers: what it filters, how it is chosen, and which charts listen. */
export function FilterPanel({
  bundle,
  item,
  pageKey,
  parts,
  set,
  onParts,
}: {
  bundle: DashboardBundle
  item: CanvasItem
  pageKey: string
  parts: Parts
  set: SetConfig
  onParts: (next: (parts: Parts) => Parts) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { code, canEdit } = useSpace()
  /** "Buat Filter dengan Rumus" for a new column, or for the formula of this one. */
  const [making, setMaking] = useState<'NEW' | 'EDIT' | null>(null)
  const { config } = item
  const targets = config.targets ?? []
  const main = targets[0]
  const field = main && bundle.datasets[main.dataset]?.fields[main.field]
  if (!main || !field) {
    return (
      <Group title={t('editor.item.kind.FILTER')}>
        <p className="text-sm text-danger">{t('editor.lostField')}</p>
      </Group>
    )
  }
  const control = config.control ?? 'SELECT'
  const grained = needsGrain(field, control)
  const oneByOne = control === 'SLIDER' || control === 'DATE_RANGE'
  const withGrain = (grain: DateGrain | undefined): Target[] =>
    targets.map(({ dataset, field: id }) => ({ dataset, field: id, ...(grain && { grain }) }))
  const setControl = (next: FilterControl) =>
    set({
      control: next,
      targets: withGrain(needsGrain(field, next) ? (main.grain ?? 'YEAR') : undefined),
      // Days and whole periods cannot be exchanged.
      default: undefined,
    })
  const setDefault = (values: (string | null)[]) =>
    set({ default: values.length > 0 ? { values } : undefined }, 'default')
  const fitted = (made: MadeFilterField['field']) => {
    const controls = controlsFor(made)
    return controls.includes(control) ? control : (controls[0] ?? 'SELECT')
  }
  const adopt = (made: MadeFilterField, edited: boolean) => {
    setMaking(null)
    onParts((now) => {
      const dataset = now.datasets[made.datasetId]
      return dataset
        ? withParts(now, {
            worksheets: {},
            datasets: { [made.datasetId]: { ...dataset, fields: made.fields } },
          })
        : now
    })
    const next = fitted(made.field)
    // A changed formula keeps its place; a new column takes over the whole filter.
    if (edited && next === control) return
    set({
      control: next,
      targets: edited
        ? withGrain(needsGrain(made.field, next) ? (main.grain ?? 'YEAR') : undefined)
        : [
            {
              dataset: made.datasetId,
              field: made.field.id,
              ...(needsGrain(made.field, next) && { grain: main.grain ?? 'YEAR' }),
            },
          ],
      default: undefined,
    })
  }
  const name = inLocale(locale, field.label, field.label_en)
  const datasetName = (() => {
    const dataset = bundle.datasets[main.dataset]
    return dataset ? inLocale(locale, dataset.name, dataset.name_en) : ''
  })()

  const others = usedDatasets(bundle, parts).filter((dataset) => dataset.id !== main.dataset)
  const setTarget = (dataset: string, id: string) =>
    set({
      targets: [
        ...targets.filter((target) => target.dataset !== dataset),
        ...(id ? [{ dataset, field: id, ...(main.grain && { grain: main.grain }) }] : []),
      ],
    })
  // Charts, and texts with figures of charts: a filter reaches both the same way.
  const charts = bundle.pages
    .filter((page) => page.key === pageKey || config.all_pages)
    .flatMap((page) => page.items)
    .filter(
      (other) =>
        other.type === 'WORKSHEET' ||
        (other.type === 'TEXT' && (other.config.figures?.length ?? 0) > 0),
    )
  const withTexts = charts.some((other) => other.type === 'TEXT')
  // The choice changes nothing until a column counts from TANGGAL_ACUAN().
  const counted = Object.values(bundle.datasets).some((dataset) =>
    Object.values(dataset.fields).some((f) =>
      /\b(TANGGAL_ACUAN|REFERENCE_DATE)\s*\(/i.test(f.formula_text ?? ''),
    ),
  )
  return (
    <>
      <Group title={t('editor.filterItem.how')} hint={name}>
        <Select
          label={t('editor.filterItem.control')}
          value={control}
          options={controlsFor(field).map((value) => ({
            value,
            label: t(`editor.filterItem.controls.${value}`),
          }))}
          onValue={setControl}
        />
        {grained && (
          <Select
            label={t('editor.filter.period')}
            value={main.grain ?? 'YEAR'}
            options={DATE_GRAINS.map((grain) => ({
              value: grain,
              label: t(`editor.grain.${grain}`),
            }))}
            onValue={(grain) => set({ targets: withGrain(grain), default: undefined })}
          />
        )}
        {!oneByOne && (
          <Check
            label={t('editor.filterItem.multiple')}
            checked={config.multiple !== false}
            onValue={(on) => set({ multiple: on ? undefined : false })}
          />
        )}
        {control !== 'DATE_RANGE' && (
          <Check
            label={t('editor.filterItem.cascade')}
            hint={t('editor.filterItem.cascadeHint')}
            checked={config.cascade === true}
            onValue={(on) => set({ cascade: on || undefined })}
          />
        )}
        <Check
          label={t('editor.filterItem.reference')}
          hint={t(
            counted ? 'editor.filterItem.referenceHint' : 'editor.filterItem.referenceUnused',
          )}
          checked={config.reference_choice === true}
          onValue={(on) => set({ reference_choice: on || undefined })}
        />
      </Group>
      <Group title={t('editor.formulaFilter.group')}>
        {field.formula_text ? (
          <div className="space-y-1">
            <p className="text-xs text-ink-muted">
              {t('editor.formulaFilter.isFormula', { name })}
            </p>
            <code className="block rounded-lg bg-canvas px-2.5 py-2 font-mono text-xs break-all">
              {field.formula_text}
            </code>
          </div>
        ) : (
          <p className="text-xs text-ink-muted">{t('editor.formulaFilter.fromData', { name })}</p>
        )}
        {canEdit && (
          <>
            <div className="flex flex-wrap gap-2">
              {field.formula_text && (
                <Button variant="secondary" icon={Pencil} onClick={() => setMaking('EDIT')}>
                  {t('editor.formulaFilter.edit')}
                </Button>
              )}
              <Button variant="secondary" icon={Calculator} onClick={() => setMaking('NEW')}>
                {t('editor.formulaFilter.open')}
              </Button>
            </div>
            <p className="text-xs text-ink-muted">
              {t('editor.formulaFilter.openHint')}
              {targets.length > 1 &&
                ` ${t('editor.formulaFilter.onlyHere', { name: datasetName })}`}
            </p>
          </>
        )}
        {making && bundle.datasets[main.dataset] && (
          <FormulaFilterDialog
            code={code}
            datasets={[bundle.datasets[main.dataset]!]}
            editing={
              making === 'EDIT' ? { datasetId: main.dataset, fieldId: main.field } : undefined
            }
            onClose={() => setMaking(null)}
            onSaved={(made) => adopt(made, making === 'EDIT')}
          />
        )}
      </Group>
      <Group title={t('editor.filterItem.name')}>
        <TextBox
          label={t('editor.item.ownTitle')}
          placeholder={field.label}
          maxLength={200}
          value={config.title ?? ''}
          onValue={(title) => set({ title }, 'title')}
        />
        {config.title && (
          <TextBox
            label={t('editor.item.ownTitleEn')}
            maxLength={200}
            value={config.title_en ?? ''}
            onValue={(title_en) => set({ title_en }, 'title_en')}
          />
        )}
      </Group>
      <Group title={t('editor.filterItem.start')} hint={t('editor.filterItem.startHint')}>
        {control === 'DATE_RANGE' ? (
          <div className="grid grid-cols-2 gap-2">
            {(['from', 'to'] as const).map((end) => (
              <TextBox
                key={end}
                label={t(`editor.filter.${end}`)}
                type="date"
                value={config.default?.[end] ?? ''}
                onValue={(day) => {
                  const next = { ...config.default, [end]: day || null }
                  set({ default: next.from || next.to ? next : undefined }, `default-${end}`)
                }}
              />
            ))}
          </div>
        ) : (
          <MemberList
            datasetId={main.dataset}
            field={field}
            grain={main.grain}
            values={config.default?.values ?? []}
            onValues={(values) =>
              setDefault(
                config.multiple === false || control === 'SLIDER' ? values.slice(-1) : values,
              )
            }
          />
        )}
      </Group>
      <Group title={t('editor.filterItem.reach')}>
        {bundle.pages.length > 1 && (
          <Check
            label={t('editor.filterItem.allPages')}
            checked={config.all_pages === true}
            onValue={(on) => set({ all_pages: on || undefined })}
          />
        )}
        {others.map((dataset) => {
          const same = Object.values(dataset.fields).filter(
            (f) => f.type === field.type && !isTotalField(f),
          )
          return (
            <Select
              key={dataset.id}
              label={t('editor.filterItem.inData', {
                name: inLocale(locale, dataset.name, dataset.name_en),
              })}
              value={targets.find((target) => target.dataset === dataset.id)?.field ?? ''}
              options={[
                { value: '', label: t('editor.filterItem.notFiltered') },
                ...same.map((f) => ({
                  value: f.id,
                  label: inLocale(locale, f.label, f.label_en),
                })),
              ]}
              onValue={(id) => setTarget(dataset.id, id)}
            />
          )
        })}
        {charts.length > 0 && (
          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-1 text-xs font-semibold">
              {t(withTexts ? 'editor.filterItem.chartsAndTexts' : 'editor.filterItem.charts')}
            </legend>
            {charts.map((chart) => {
              const worksheets = (
                chart.type === 'TEXT'
                  ? (chart.config.figures ?? []).map((figure) => figure.worksheet_id)
                  : [chart.worksheet_id]
              ).flatMap((id) => (id && bundle.worksheets[id] ? [bundle.worksheets[id]] : []))
              const [worksheet] = worksheets
              if (!worksheet) return null
              const { key } = chart.config
              const reached = targets.some((target) =>
                worksheets.some((w) => w.dataset_id === target.dataset),
              )
              const excluded = config.exclude?.includes(key) ?? false
              const words = firstLine(
                inLocale(locale, chart.config.text ?? '', chart.config.text_en),
              )
              return (
                <Check
                  key={key}
                  label={
                    chart.type === 'TEXT'
                      ? words
                        ? t('editor.filterItem.text', {
                            name: words.length > 60 ? `${words.slice(0, 59)}…` : words,
                          })
                        : t('editor.item.kind.TEXT')
                      : inLocale(
                          locale,
                          chart.config.title ?? worksheet.title,
                          chart.config.title ? chart.config.title_en : worksheet.title_en,
                        )
                  }
                  hint={reached ? undefined : t('editor.item.otherData')}
                  disabled={!reached}
                  checked={reached && !excluded}
                  onValue={(on) => {
                    const list = config.exclude ?? []
                    const exclude = on ? list.filter((k) => k !== key) : [...list, key]
                    set({ exclude: exclude.length > 0 ? exclude : undefined })
                  }}
                />
              )
            })}
          </fieldset>
        )}
      </Group>
    </>
  )
}
