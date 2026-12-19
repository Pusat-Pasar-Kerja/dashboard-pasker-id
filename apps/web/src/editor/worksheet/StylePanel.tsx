import type { BundleField, ChartStyle, ChartType, QueryResult } from '@dashboard/shared'
import { useTranslation } from 'react-i18next'
import { showsLabels } from '../../charts/shape'
import { Check, Group, NumberBox, Segments, Select, TextBox } from '../controls'
import { PaletteField } from '../PaletteField'
import { Colors } from './Colors'
import { KpiStyle } from './KpiStyle'
import type { WorksheetDraft } from './model'

const AXES: readonly ChartType[] = ['BAR', 'BAR_HORIZONTAL', 'LINE', 'AREA', 'COMBO', 'SCATTER']
const FILLED: readonly ChartType[] = ['BAR', 'BAR_HORIZONTAL', 'AREA']
const COLOURED: readonly ChartType[] = [...AXES, 'DONUT', 'TREEMAP']

export type SetStyle = (next: Partial<ChartStyle>, step?: string) => void

/** How the chart looks. Only settings this kind of chart knows are offered. */
export function StylePanel({
  draft,
  result,
  fields,
  onStyle,
}: {
  draft: WorksheetDraft
  result: QueryResult | null
  fields: ReadonlyMap<string, BundleField>
  onStyle: (next: (style: ChartStyle) => ChartStyle, step?: string) => void
}) {
  const { t } = useTranslation()
  const { chart_type: type, style, query } = draft
  const set: SetStyle = (next, step) =>
    onStyle(
      (now) =>
        Object.fromEntries(
          Object.entries({ ...now, ...next }).filter(
            ([, value]) => value !== undefined && value !== '',
          ),
        ) as ChartStyle,
      step,
    )
  const several = Boolean(query.series) || query.measures.length > 1
  const hasPeriod = Boolean(query.dims[0] && fields.get(query.dims[0].field))
  return (
    <>
      {type === 'KPI' && <KpiStyle style={style} set={set} hasPeriod={hasPeriod} />}
      {type === 'TABLE' && <TableStyle style={style} set={set} />}
      {type === 'DONUT' && (
        <Group title={t('editor.style.shape')}>
          <Segments
            label={t('editor.style.round')}
            value={style.donut?.pie ? 'PIE' : 'DONUT'}
            options={[
              { value: 'DONUT', label: t('editor.style.donut') },
              { value: 'PIE', label: t('editor.style.pie') },
            ]}
            onValue={(value) => set({ donut: { ...style.donut, pie: value === 'PIE' } })}
          />
          {!style.donut?.pie && (
            <Check
              label={t('editor.style.center')}
              checked={style.donut?.center !== 'NONE'}
              onValue={(on) => set({ donut: { ...style.donut, center: on ? 'TOTAL' : 'NONE' } })}
            />
          )}
        </Group>
      )}
      {FILLED.includes(type) && several && (
        <Group title={t('editor.style.stackTitle')}>
          <Segments
            label={t('editor.style.stackHow')}
            value={style.stack ?? 'NONE'}
            options={(['NONE', 'STACK', 'PERCENT'] as const).map((stack) => ({
              value: stack,
              label: t(`editor.style.stack.${stack}`),
            }))}
            onValue={(stack) => set({ stack })}
          />
        </Group>
      )}
      {type !== 'KPI' && type !== 'TABLE' && (
        <Group title={t('editor.style.labels')}>
          <Check
            label={t('editor.style.showLabels')}
            hint={t('editor.style.showLabelsHint')}
            checked={showsLabels(type, style)}
            onValue={(on) => set({ labels: on === showsLabels(type, {}) ? undefined : on })}
          />
          {(several || type === 'DONUT') && (
            <Select
              label={t('editor.style.legendTitle')}
              value={style.legend ?? 'AUTO'}
              options={(['AUTO', 'TOP', 'BOTTOM', 'NONE'] as const).map((legend) => ({
                value: legend,
                label: t(`editor.style.legend.${legend}`),
              }))}
              onValue={(legend) => set({ legend: legend === 'AUTO' ? undefined : legend })}
            />
          )}
          {(type === 'LINE' || type === 'AREA' || type === 'COMBO') && (
            <Check
              label={t('editor.style.smooth')}
              checked={style.smooth === true}
              onValue={(on) => set({ smooth: on || undefined })}
            />
          )}
        </Group>
      )}
      {AXES.includes(type) && (
        <Group title={t('editor.style.axis')}>
          {(type === 'LINE' || type === 'AREA' || type === 'SCATTER' || type === 'COMBO') && (
            <Check
              label={t('editor.style.zero')}
              hint={t('editor.style.zeroHint')}
              checked={type === 'SCATTER' ? style.zero === true : style.zero !== false}
              onValue={(on) =>
                set({ zero: type === 'SCATTER' ? on || undefined : on ? undefined : false })
              }
            />
          )}
          {type !== 'SCATTER' && (
            <>
              <Check
                label={t('editor.style.grid')}
                checked={style.grid !== false}
                onValue={(on) => set({ grid: on ? undefined : false })}
              />
              <TextBox
                label={t('editor.style.axisTitle')}
                maxLength={60}
                value={style.axis_title ?? ''}
                onValue={(axis_title) => set({ axis_title }, 'axis_title')}
              />
              {style.axis_title && (
                <TextBox
                  label={t('editor.style.axisTitleEn')}
                  maxLength={60}
                  value={style.axis_title_en ?? ''}
                  onValue={(axis_title_en) => set({ axis_title_en }, 'axis_title_en')}
                />
              )}
              <Reference style={style} set={set} />
            </>
          )}
        </Group>
      )}
      {type !== 'KPI' && (
        <Group title={t('editor.style.colors')}>
          <PaletteField
            label={t('editor.palette.title')}
            value={style.palette}
            inherit={t('editor.palette.inherit')}
            onValue={(palette) => set({ palette })}
          />
          {COLOURED.includes(type) && (
            <Colors draft={draft} result={result} several={several} set={set} />
          )}
        </Group>
      )}
    </>
  )
}

/** A target or average drawn across the chart. */
function Reference({ style, set }: { style: ChartStyle; set: SetStyle }) {
  const { t } = useTranslation()
  const line = style.reference
  return (
    <div className="space-y-2">
      <NumberBox
        label={t('editor.style.reference')}
        hint={t('editor.style.referenceHint')}
        value={line?.value}
        onValue={(value) =>
          set({ reference: value === undefined ? undefined : { ...line, value } }, 'reference')
        }
      />
      {line && (
        <div className="grid grid-cols-2 gap-2">
          <TextBox
            label={t('editor.style.referenceName')}
            maxLength={60}
            value={line.label ?? ''}
            onValue={(label) =>
              set({ reference: { ...line, label: label || undefined } }, 'reference-name')
            }
          />
          <TextBox
            label={t('editor.style.referenceNameEn')}
            maxLength={60}
            value={line.label_en ?? ''}
            onValue={(label_en) =>
              set({ reference: { ...line, label_en: label_en || undefined } }, 'reference-name-en')
            }
          />
        </div>
      )}
    </div>
  )
}

function TableStyle({ style, set }: { style: ChartStyle; set: SetStyle }) {
  const { t } = useTranslation()
  const table = style.table ?? {}
  return (
    <Group title={t('editor.table.title')}>
      <Check
        label={t('editor.table.totals')}
        checked={table.totals !== false}
        onValue={(on) => set({ table: { ...table, totals: on } })}
      />
      <Check
        label={t('editor.table.bars')}
        hint={t('editor.table.barsHint')}
        checked={table.bars === true}
        onValue={(on) => set({ table: { ...table, bars: on } })}
      />
      <NumberBox
        label={t('editor.table.pageSize')}
        min={5}
        max={100}
        step={1}
        value={table.page_size ?? 50}
        onValue={(page_size) => set({ table: { ...table, page_size } }, 'page_size')}
      />
    </Group>
  )
}
