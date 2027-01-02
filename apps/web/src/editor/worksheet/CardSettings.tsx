import {
  CALCULATIONS,
  DIM_GRAINS,
  type BundleField,
  type Calculation,
  type ChartType,
  type NumberStyle,
  type QueryDim,
  type QueryMeasure,
} from '@dashboard/shared'
import { useTranslation } from 'react-i18next'
import { aggregationsFor } from '../../data/fields'
import { Segments } from '../../components/ui/Segments'
import { NumberBox, Select, TextBox } from '../controls'
import { isTotalField } from '../fields'
import { isDateField } from './model'

/** Takes empty texts and settings out, so "nothing chosen" is really nothing. */
function tidy<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined && v !== ''),
  ) as T
}

/** How one category is grouped and called. */
export function DimSettings({
  dim,
  field,
  onDim,
}: {
  dim: QueryDim
  field: BundleField
  onDim: (dim: QueryDim, step: string) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      {isDateField(field) && (
        <Select
          label={t('editor.grainTitle')}
          hint={dim.grain === 'AUTO' ? t('editor.grainAutoHint') : undefined}
          value={dim.grain ?? 'DAY'}
          options={DIM_GRAINS.map((grain) => ({
            value: grain,
            label: t(`editor.grain.${grain}`),
          }))}
          onValue={(grain) => onDim({ ...dim, grain }, 'grain')}
        />
      )}
      <Names
        label={dim.label}
        labelEn={dim.label_en}
        placeholder={field.label}
        onNames={(names) => onDim(tidy({ ...dim, ...names }), 'name')}
      />
    </>
  )
}

function Names({
  label,
  labelEn,
  placeholder,
  onNames,
}: {
  label: string | undefined
  labelEn: string | undefined
  placeholder: string
  onNames: (names: { label?: string; label_en?: string }) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <TextBox
        label={t('editor.ownName')}
        maxLength={120}
        placeholder={placeholder}
        value={label ?? ''}
        onValue={(text) => onNames({ label: text })}
      />
      {label && (
        <TextBox
          label={t('editor.ownNameEn')}
          maxLength={120}
          value={labelEn ?? ''}
          onValue={(text) => onNames({ label_en: text })}
        />
      )}
    </>
  )
}

type StyleChoice = NumberStyle | 'AUTO'

/** How one figure is worked out, written, and (bars with lines) drawn. */
export function MeasureSettings({
  measure,
  field,
  type,
  split,
  people,
  onMeasure,
}: {
  measure: QueryMeasure
  field: BundleField | null
  type: ChartType
  /** There are colours, so shares inside one category make sense. */
  split: boolean
  /** The data is about people, so figures of one person are not on offer. */
  people: boolean
  onMeasure: (measure: QueryMeasure, step: string) => void
}) {
  const { t } = useTranslation()
  const { format = {} } = measure
  const setFormat = (next: typeof format, step: string) => {
    const clean = tidy(next)
    const { format: _old, ...rest } = measure
    onMeasure(Object.keys(clean).length > 0 ? { ...rest, format: clean } : rest, step)
  }
  return (
    <>
      {field && !isTotalField(field) && (
        <Select
          label={t('editor.aggTitle')}
          value={measure.agg}
          options={aggregationsFor(field.type, { people, now: measure.agg }).flatMap((agg) =>
            agg === 'NONE' ? [] : [{ value: agg, label: t(`editor.agg.${agg}`) }],
          )}
          onValue={(agg) => onMeasure({ ...measure, agg }, 'agg')}
        />
      )}
      <Select<Calculation | 'NONE'>
        label={t('editor.calcTitle')}
        value={measure.calc ?? 'NONE'}
        options={[
          { value: 'NONE', label: t('editor.calc.NONE') },
          ...CALCULATIONS.filter((calc) => split || calc !== 'PERCENT_OF_GROUP').map((calc) => ({
            value: calc,
            label: t(`editor.calc.${calc}`),
          })),
        ]}
        onValue={(calc) =>
          onMeasure(tidy({ ...measure, calc: calc === 'NONE' ? undefined : calc }), 'calc')
        }
      />
      {type === 'COMBO' && (
        <>
          <Segments
            label={t('editor.mark.title')}
            value={measure.mark ?? 'BAR'}
            options={(['BAR', 'LINE', 'AREA'] as const).map((mark) => ({
              value: mark,
              label: t(`editor.mark.${mark}`),
            }))}
            onValue={(mark) => onMeasure({ ...measure, mark }, 'mark')}
          />
          <Segments
            label={t('editor.axis.title')}
            value={measure.axis ?? 'LEFT'}
            options={(['LEFT', 'RIGHT'] as const).map((axis) => ({
              value: axis,
              label: t(`editor.axis.${axis}`),
            }))}
            onValue={(axis) => onMeasure({ ...measure, axis }, 'axis')}
          />
        </>
      )}
      <Names
        label={measure.label}
        labelEn={measure.label_en}
        placeholder={field?.label ?? t('editor.rows')}
        onNames={(names) => onMeasure(tidy({ ...measure, ...names }), 'name')}
      />
      <div className="grid grid-cols-2 gap-2">
        <Select<StyleChoice>
          label={t('editor.format.title')}
          value={format.style ?? 'AUTO'}
          options={(['AUTO', 'NUMBER', 'COMPACT', 'PERCENT', 'CURRENCY'] as const).map((style) => ({
            value: style,
            label: t(`editor.format.${style}`),
          }))}
          onValue={(style) =>
            setFormat({ ...format, style: style === 'AUTO' ? undefined : style }, 'format')
          }
        />
        <NumberBox
          label={t('editor.format.decimals')}
          min={0}
          max={6}
          step={1}
          value={format.decimals}
          onValue={(decimals) => setFormat({ ...format, decimals }, 'decimals')}
        />
        <TextBox
          label={t('editor.format.prefix')}
          maxLength={12}
          value={format.prefix ?? ''}
          onValue={(prefix) => setFormat({ ...format, prefix }, 'prefix')}
        />
        <TextBox
          label={t('editor.format.suffix')}
          maxLength={12}
          value={format.suffix ?? ''}
          onValue={(suffix) => setFormat({ ...format, suffix }, 'suffix')}
        />
        {/* The English words show once there is something to translate, or one is kept. */}
        {(format.prefix || format.prefix_en) && (
          <TextBox
            label={t('editor.format.prefixEn')}
            maxLength={12}
            value={format.prefix_en ?? ''}
            onValue={(prefix_en) => setFormat({ ...format, prefix_en }, 'prefix_en')}
            className="col-start-1"
          />
        )}
        {(format.suffix || format.suffix_en) && (
          <TextBox
            label={t('editor.format.suffixEn')}
            maxLength={12}
            value={format.suffix_en ?? ''}
            onValue={(suffix_en) => setFormat({ ...format, suffix_en }, 'suffix_en')}
            className="col-start-2"
          />
        )}
      </div>
      {(format.prefix || format.suffix || format.prefix_en || format.suffix_en) && (
        <p className="text-xs leading-snug text-ink-muted">{t('editor.format.affixEnHint')}</p>
      )}
    </>
  )
}
