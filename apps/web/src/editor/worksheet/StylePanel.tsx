import {
  MAP_LEVELS,
  MAP_SHAPES,
  type BundleField,
  type ChartStyle,
  type ChartType,
  type QueryResult,
} from '@dashboard/shared'
import { useTranslation } from 'react-i18next'
import { drawsRegions, mapLevelOf, mapNames as namesOf, mapShapeOf } from '../../charts/geo'
import { figureLabelsByDefault, labelsPerFigure, showsLabels } from '../../charts/shape'
import { useLocale } from '../../i18n/use-locale'
import { Segments } from '../../components/ui/Segments'
import { Check, Group, NumberBox, Select, TextBox } from '../controls'
import { PaletteField } from '../PaletteField'
import { withFigureLabels } from './color-model'
import { Colors } from './Colors'
import { KpiStyle } from './KpiStyle'
import type { WorksheetDraft } from './model'
import { measureName } from './words'

const AXES: readonly ChartType[] = ['BAR', 'BAR_HORIZONTAL', 'LINE', 'AREA', 'COMBO', 'SCATTER']
const FILLED: readonly ChartType[] = ['BAR', 'BAR_HORIZONTAL', 'AREA']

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
  // The names of a map tell provinces from regencies while its level is left open.
  const mapNames = type === 'MAP' && result ? namesOf(result) : null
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
      {type === 'MAP' && (
        <Group title={t('editor.style.shape')}>
          <div className="space-y-1">
            <Segments
              label={t('editor.style.mapLevel')}
              value={style.map_level ?? 'AUTO'}
              options={(['AUTO', ...MAP_LEVELS] as const).map((level) => ({
                value: level,
                label: t(`editor.style.mapLevels.${level}`),
              }))}
              // Left out, the names in the data decide, as for charts saved before the choice.
              onValue={(level) => set({ map_level: level === 'AUTO' ? undefined : level })}
            />
            {!style.map_level && mapNames && (
              <p className="text-xs leading-snug text-ink-muted">
                {t('editor.style.mapLevelRead', {
                  level: t(`editor.style.mapLevels.${mapLevelOf(style, mapNames)}`),
                })}
              </p>
            )}
          </div>
          <div className="space-y-1">
            <Segments
              label={t('editor.style.mapShape')}
              value={mapShapeOf(style)}
              options={MAP_SHAPES.map((shape) => ({
                value: shape,
                label: t(`editor.style.mapShapes.${shape}`),
              }))}
              onValue={(shape) => set({ map_shape: shape })}
            />
            {/* The squares stand for the 38 provinces; regencies always get their borders. */}
            {mapShapeOf(style) === 'TILES' && mapLevelOf(style, mapNames) === 'REGENCY' && (
              <p className="text-xs leading-snug text-ink-muted">
                {t('editor.style.mapTilesProvinces')}
              </p>
            )}
          </div>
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
      {/* The real map writes no names or figures on itself: its table and tooltip do. */}
      {type !== 'KPI' && type !== 'TABLE' && !drawsRegions(type, style, mapNames) && (
        <Group title={t('editor.style.labels')}>
          <Check
            label={t('editor.style.showLabels')}
            hint={t('editor.style.showLabelsHint')}
            checked={showsLabels(type, style)}
            onValue={(on) => set({ labels: on === showsLabels(type, {}) ? undefined : on })}
          />
          {labelsPerFigure(type, query) && <FigureLabels draft={draft} fields={fields} set={set} />}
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
          <Colors draft={draft} result={result} fields={fields} set={set} />
        </Group>
      )}
    </>
  )
}

/** Bars with a line, several bars or lines: each figure written on the chart, or not. */
function FigureLabels({
  draft,
  fields,
  set,
}: {
  draft: WorksheetDraft
  fields: ReadonlyMap<string, BundleField>
  set: SetStyle
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { chart_type: type, style, query } = draft
  const count = query.measures.length
  const byDefault = (at: number) => figureLabelsByDefault(type, style, query.measures, count, at)
  const title = t('editor.style.figureLabels')
  return (
    <section aria-label={title} className="min-w-0 space-y-1.5">
      <div>
        <p className="text-xs font-semibold">{title}</p>
        <p className="text-xs leading-snug text-ink-muted">{t('editor.style.figureLabelsHint')}</p>
      </div>
      {query.measures.map((measure, at) => (
        <Check
          key={at}
          label={measureName(t, fields, measure, locale)}
          checked={style.measure_labels?.[at] ?? byDefault(at)}
          onValue={(on) =>
            set({
              measure_labels: withFigureLabels(style, at, count, on, byDefault(at)).measure_labels,
            })
          }
        />
      ))}
    </section>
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
