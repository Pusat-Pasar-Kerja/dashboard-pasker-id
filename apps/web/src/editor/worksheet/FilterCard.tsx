import { DATE_GRAINS, type BundleField, type FilterOp, type QueryFilter } from '@dashboard/shared'
import { useTranslation } from 'react-i18next'
import { NumberBox, Select, TextBox } from '../controls'
import { isCompleteFilter, isDateField, isNumberField } from './model'
import { MemberList } from './MemberList'

const OPS: Record<'text' | 'date' | 'number', readonly FilterOp[]> = {
  text: ['IN', 'NOT_IN', 'CONTAINS', 'IS_NULL', 'NOT_NULL'],
  date: ['LAST', 'BETWEEN', 'IN', 'IS_NULL', 'NOT_NULL'],
  number: ['BETWEEN', 'GTE', 'LTE', 'IN', 'IS_NULL', 'NOT_NULL'],
}
const PERIODS = DATE_GRAINS.filter((grain) => grain !== 'MONTH_OF_YEAR' && grain !== 'DAY_OF_WEEK')

const kindOf = (field: BundleField) =>
  isDateField(field) ? 'date' : isNumberField(field) ? 'number' : 'text'

function switchTo(filter: QueryFilter, op: FilterOp): QueryFilter {
  const { field, grain } = filter
  if (op === 'LAST') return { field, op, grain: grain ?? 'MONTH', count: filter.count ?? 12 }
  if (op === 'IN' || op === 'NOT_IN') {
    const keep = filter.op === 'IN' || filter.op === 'NOT_IN' ? (filter.values ?? []) : []
    return { field, op, ...(grain && { grain }), values: keep }
  }
  if (op === 'CONTAINS') return { field, op, values: [''] }
  if (op === 'BETWEEN') return { field, op, from: filter.from, to: filter.to }
  if (op === 'GTE') return { field, op, from: filter.from }
  if (op === 'LTE') return { field, op, to: filter.to }
  return { field, op }
}

/** One fixed filter of a chart: readers cannot change it, they only see its effect. */
export function FilterSettings({
  datasetId,
  field,
  filter,
  onFilter,
}: {
  datasetId: string
  field: BundleField
  filter: QueryFilter
  onFilter: (filter: QueryFilter) => void
}) {
  const { t } = useTranslation()
  const kind = kindOf(field)
  const day = (value: QueryFilter['from']) => (typeof value === 'string' ? value : '')
  const number = (value: QueryFilter['from']) => (typeof value === 'number' ? value : undefined)
  const ends = (
    <div className="grid grid-cols-2 gap-2">
      {filter.op !== 'LTE' &&
        (kind === 'date' ? (
          <TextBox
            label={t('editor.filter.from')}
            type="date"
            value={day(filter.from)}
            onValue={(from) => onFilter({ ...filter, from: from || undefined })}
          />
        ) : (
          <NumberBox
            label={t('editor.filter.from')}
            value={number(filter.from)}
            onValue={(from) => onFilter({ ...filter, from })}
          />
        ))}
      {filter.op !== 'GTE' &&
        (kind === 'date' ? (
          <TextBox
            label={t('editor.filter.to')}
            type="date"
            value={day(filter.to)}
            onValue={(to) => onFilter({ ...filter, to: to || undefined })}
          />
        ) : (
          <NumberBox
            label={t('editor.filter.to')}
            value={number(filter.to)}
            onValue={(to) => onFilter({ ...filter, to })}
          />
        ))}
    </div>
  )
  return (
    <>
      <Select
        label={t('editor.filter.rule')}
        value={filter.op}
        options={OPS[kind].map((op) => ({ value: op, label: t(`editor.op.${op}`) }))}
        onValue={(op) => onFilter(switchTo(filter, op))}
      />
      {filter.op === 'LAST' && (
        <div className="grid grid-cols-2 gap-2">
          <NumberBox
            label={t('editor.filter.count')}
            min={1}
            max={400}
            step={1}
            value={filter.count}
            onValue={(count) => onFilter({ ...filter, count })}
          />
          <Select
            label={t('editor.filter.period')}
            value={filter.grain ?? 'MONTH'}
            options={PERIODS.map((grain) => ({ value: grain, label: t(`editor.grain.${grain}`) }))}
            onValue={(grain) => onFilter({ ...filter, grain })}
          />
        </div>
      )}
      {(filter.op === 'BETWEEN' || filter.op === 'GTE' || filter.op === 'LTE') && ends}
      {filter.op === 'CONTAINS' && (
        <TextBox
          label={t('editor.filter.text')}
          value={filter.values?.[0] ?? ''}
          maxLength={200}
          onValue={(text) => onFilter({ ...filter, values: [text] })}
        />
      )}
      {(filter.op === 'IN' || filter.op === 'NOT_IN') && (
        <>
          {kind === 'date' && (
            <Select
              label={t('editor.filter.period')}
              value={filter.grain ?? 'MONTH'}
              options={DATE_GRAINS.map((grain) => ({
                value: grain,
                label: t(`editor.grain.${grain}`),
              }))}
              onValue={(grain) => onFilter({ ...filter, grain, values: [] })}
            />
          )}
          <MemberList
            datasetId={datasetId}
            field={field}
            grain={kind === 'date' ? (filter.grain ?? 'MONTH') : undefined}
            values={filter.values ?? []}
            onValues={(values) =>
              onFilter({
                ...filter,
                ...(kind === 'date' && { grain: filter.grain ?? 'MONTH' }),
                values,
              })
            }
          />
        </>
      )}
      {!isCompleteFilter(filter) && (
        <p className="text-xs text-warning">{t('editor.filter.incomplete')}</p>
      )}
    </>
  )
}
