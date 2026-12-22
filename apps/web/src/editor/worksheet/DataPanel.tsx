import type {
  BundleField,
  ChartQuery,
  DatasetListItem,
  DatasetSchemaDto,
  QueryDim,
} from '@dashboard/shared'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { TriggerProps } from '../../components/ui/Popover'
import { useSpace } from '../../hooks/use-space'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { spacePath } from '../../lib/home'
import { Check, Entry, Group, NumberBox, Select } from '../controls'
import { moved } from '../moved'
import { FieldIcon, FieldPicker, type FieldGroup } from '../FieldPicker'
import { DimSettings, MeasureSettings } from './CardSettings'
import { followFigures } from './color-model'
import { FilterSettings } from './FilterCard'
import { newFilter, useFilterWords } from './filter-words'
import { MemberOrder } from './MemberOrder'
import {
  dimOf,
  fitQuery,
  isDateField,
  maySplit,
  measureOf,
  mostMeasures,
  NEEDS,
  replaceDim,
  replaceMeasure,
  replaceSeries,
  retype,
  withOrder,
  type WorksheetDraft,
} from './model'
import { TypeGrid } from './TypeGrid'
import { dimName, measureHow, measureName } from './words'
import { useFieldGroups } from './use-field-groups'

export type ChangeQuery = (next: (query: ChartQuery) => ChartQuery, step?: string) => void

/** 0, 1, 2, …: every figure where it is now. */
const places = (count: number) => Array.from({ length: count }, (_, at) => at)

const orderId = (query: ChartQuery) => {
  const { by = 'LABEL', dir = 'ASC' } = query.sort ?? {}
  return by === 'CUSTOM' ? 'CUSTOM' : (`${by}_${dir}` as const)
}

/** What the chart shows: data, kind of chart, categories, figures, filters, order. */
export function DataPanel({
  draft,
  datasets,
  schema,
  fields,
  onDataset,
  onDraft,
}: {
  draft: WorksheetDraft
  datasets: DatasetListItem[]
  schema: DatasetSchemaDto | undefined
  fields: ReadonlyMap<string, BundleField>
  onDataset: (id: string) => void
  onDraft: (next: (draft: WorksheetDraft) => WorksheetDraft, step?: string) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { code } = useSpace()
  const ready = datasets.filter((data) => data.status_code === 'READY')
  const onQuery: ChangeQuery = (next, step) =>
    onDraft((now) => ({ ...now, query: next(now.query) }), step)
  return (
    <>
      <Group title={t('editor.worksheet.data')}>
        {ready.length === 0 ? (
          <p className="text-sm text-ink-muted">
            {t('editor.worksheet.noData')}{' '}
            <Link to={`${spacePath(code)}/data/baru`} className="font-semibold text-brand-700">
              {t('editor.worksheet.addData')}
            </Link>
          </p>
        ) : (
          <Select
            label={t('editor.worksheet.dataset')}
            value={draft.dataset_id ?? ''}
            options={[
              ...(draft.dataset_id ? [] : [{ value: '', label: t('editor.choose') }]),
              ...ready.map((data) => ({
                value: data.id,
                label: inLocale(locale, data.name, data.name_en),
              })),
            ]}
            onValue={onDataset}
          />
        )}
      </Group>
      <Group title={t('editor.worksheet.type')}>
        <TypeGrid
          value={draft.chart_type}
          onValue={(type) =>
            onDraft((now) => {
              const query = retype(schema, now.chart_type, type, now.query)
              // Figures the new kind cannot show take their colours along.
              const kept = query.measures.map((_, i) => i)
              const style = followFigures(now.style, kept, now.query.measures.length)
              return { ...now, chart_type: type, query, style }
            })
          }
        />
      </Group>
      {schema && (
        <Shelves
          draft={draft}
          schema={schema}
          fields={fields}
          onQuery={onQuery}
          onDraft={onDraft}
          key={schema.id}
        />
      )}
    </>
  )
}

function Shelves({
  draft,
  schema,
  fields,
  onQuery,
  onDraft,
}: {
  draft: WorksheetDraft
  schema: DatasetSchemaDto
  fields: ReadonlyMap<string, BundleField>
  onQuery: ChangeQuery
  onDraft: (next: (draft: WorksheetDraft) => WorksheetDraft, step?: string) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const groups = useFieldGroups(schema)
  const filterWords = useFilterWords()
  /** The one entry whose settings are open. */
  const [open, setOpen] = useState<string | null>(null)
  const toggle = (id: string) => (now: boolean) => setOpen(now ? id : null)
  const { chart_type: type, query } = draft
  const needs = NEEDS[type]
  const firstField = query.dims[0] ? fields.get(query.dims[0].field) : undefined
  /** The figures change, and their colours go along: `from[i]` is where figure i was. */
  const onFigures = (
    next: (query: ChartQuery) => ChartQuery,
    from: (count: number) => (number | null)[],
  ) =>
    onDraft((now) => {
      const count = now.query.measures.length
      return {
        ...now,
        query: next(now.query),
        style: followFigures(now.style, from(count), count),
      }
    })

  const entryTitle = (field: BundleField | null, text: string): ReactNode => (
    <span className="flex items-start gap-2">
      <span className="mt-0.5">
        <FieldIcon field={field} />
      </span>
      <span className="min-w-0">{text}</span>
    </span>
  )
  /** The name of an entry opens the fields, and the one picked takes its place. */
  const swapWith =
    (
      label: string,
      choices: FieldGroup[],
      onPick: (field: BundleField | null) => void,
      rows = false,
    ) =>
    (trigger: (props: TriggerProps) => ReactNode) => (
      <FieldPicker
        label={`${t('editor.shelf.swap')}: ${label}`}
        groups={choices}
        countRows={rows}
        align="start"
        rootClass="min-w-0 flex-1"
        trigger={trigger}
        onPick={onPick}
      />
    )
  const dimEntry = (
    dim: QueryDim,
    id: string,
    onDim: (dim: QueryDim, step: string) => void,
    onSwap: (field: BundleField) => void,
    place: Pick<Parameters<typeof Entry>[0], 'onUp' | 'onDown' | 'onRemove'>,
  ) => {
    const field = fields.get(dim.field)
    const name = dimName(t, fields, dim, locale)
    return (
      <Entry
        key={id}
        title={entryTitle(field ?? null, name)}
        subtitle={dim.grain ? t(`editor.grainPer.${dim.grain}`) : undefined}
        name={name}
        open={open === id}
        onOpen={toggle(id)}
        swap={swapWith(name, groups.categories, (picked) => picked && onSwap(picked))}
        {...place}
      >
        {field ? <DimSettings dim={dim} field={field} onDim={onDim} /> : undefined}
      </Entry>
    )
  }

  const several = needs.dims[1] > 1
  return (
    <>
      {needs.dims[1] > 0 && (
        <Group
          title={t(
            type === 'TABLE'
              ? 'editor.shelf.columns'
              : type === 'KPI'
                ? 'editor.shelf.period'
                : type === 'HEATMAP'
                  ? 'editor.shelf.across'
                  : 'editor.shelf.category',
          )}
          hint={type === 'KPI' ? t('editor.shelf.periodHint') : undefined}
          action={
            query.dims.length < needs.dims[1] && (
              <FieldPicker
                label={t('editor.shelf.addCategory')}
                groups={groups.categories}
                onPick={(field) => {
                  if (!field) return
                  onQuery((now) => {
                    const next = { ...now, dims: [...now.dims, dimOf(field)] }
                    return now.dims.length === 0 ? withOrder(type, next, field) : next
                  })
                }}
              />
            )
          }
        >
          {query.dims.length > 0 && (
            <ul className="space-y-1.5">
              {query.dims.map((dim, i) =>
                dimEntry(
                  dim,
                  `dim-${i}`,
                  (next, step) =>
                    onQuery(
                      (now) => ({ ...now, dims: now.dims.map((d, at) => (at === i ? next : d)) }),
                      `dim-${i}-${step}`,
                    ),
                  (field) =>
                    onQuery((now) => {
                      const old = now.dims[i] ? fields.get(now.dims[i].field) : undefined
                      return replaceDim(type, now, i, field, old)
                    }),
                  {
                    ...(several && {
                      onUp:
                        i > 0
                          ? () => onQuery((now) => ({ ...now, dims: moved(now.dims, i, i - 1) }))
                          : null,
                      onDown:
                        i < query.dims.length - 1
                          ? () => onQuery((now) => ({ ...now, dims: moved(now.dims, i, i + 1) }))
                          : null,
                    }),
                    onRemove: () =>
                      onQuery((now) => ({ ...now, dims: now.dims.filter((_, at) => at !== i) })),
                  },
                ),
              )}
            </ul>
          )}
        </Group>
      )}

      {needs.series !== 'NO' && (
        <Group
          title={t(type === 'HEATMAP' ? 'editor.shelf.down' : 'editor.shelf.split')}
          hint={
            maySplit(type, query) || query.series
              ? type === 'HEATMAP'
                ? undefined
                : t('editor.shelf.splitHint')
              : t('editor.shelf.splitBlocked')
          }
          action={
            !query.series &&
            maySplit(type, query) && (
              <FieldPicker
                label={t('editor.shelf.addSplit')}
                groups={groups.categories}
                onPick={(field) => field && onQuery((now) => ({ ...now, series: dimOf(field) }))}
              />
            )
          }
        >
          {query.series && (
            <ul>
              {dimEntry(
                query.series,
                'series',
                (next, step) => onQuery((now) => ({ ...now, series: next }), `series-${step}`),
                (field) => onQuery((now) => replaceSeries(now, field)),
                {
                  onRemove: () =>
                    onQuery((now) => {
                      const { series: _series, series_sort: _sort, ...rest } = now
                      return rest
                    }),
                },
              )}
            </ul>
          )}
        </Group>
      )}

      <Group
        title={t('editor.shelf.figures')}
        hint={
          type === 'SCATTER'
            ? t('editor.shelf.scatterHint')
            : type === 'COMBO'
              ? t('editor.shelf.comboHint')
              : query.series && query.measures.length === 1 && needs.measures[1] > 1
                ? t('editor.shelf.oneFigure')
                : undefined
        }
        action={
          query.measures.length < mostMeasures(type, query) && (
            <FieldPicker
              label={t('editor.shelf.addFigure')}
              groups={groups.figures}
              countRows
              onPick={(field) =>
                onFigures(
                  (now) => {
                    const added = measureOf(field)
                    const mark =
                      type === 'COMBO' && now.measures.length > 0 ? { mark: 'LINE' as const } : {}
                    const next = { ...now, measures: [...now.measures, { ...added, ...mark }] }
                    return now.measures.length === 0 && now.dims.length > 0
                      ? withOrder(type, next, firstField)
                      : next
                  },
                  (count) => [...places(count), null],
                )
              }
            />
          )
        }
      >
        {query.measures.length > 0 && (
          <ul className="space-y-1.5">
            {query.measures.map((measure, i) => {
              const field = measure.field === null ? null : (fields.get(measure.field) ?? null)
              const name = measureName(t, fields, measure, locale)
              const count = query.measures.length
              return (
                <Entry
                  key={`measure-${i}`}
                  title={entryTitle(field, name)}
                  subtitle={measureHow(t, fields, measure)}
                  name={name}
                  open={open === `measure-${i}`}
                  onOpen={toggle(`measure-${i}`)}
                  swap={swapWith(
                    name,
                    groups.figures,
                    (picked) => onQuery((now) => replaceMeasure(now, i, picked)),
                    true,
                  )}
                  {...(needs.measures[1] > 1 &&
                    count > 1 && {
                      onUp:
                        i > 0
                          ? () =>
                              onFigures(
                                (now) => ({ ...now, measures: moved(now.measures, i, i - 1) }),
                                (all) => moved(places(all), i, i - 1),
                              )
                          : null,
                      onDown:
                        i < count - 1
                          ? () =>
                              onFigures(
                                (now) => ({ ...now, measures: moved(now.measures, i, i + 1) }),
                                (all) => moved(places(all), i, i + 1),
                              )
                          : null,
                    })}
                  onRemove={() =>
                    onFigures(
                      (now) =>
                        fitQuery(type, {
                          ...now,
                          measures: now.measures.filter((_, at) => at !== i),
                        }),
                      (all) => places(all).filter((at) => at !== i),
                    )
                  }
                >
                  <MeasureSettings
                    measure={measure}
                    field={field}
                    type={type}
                    split={Boolean(query.series)}
                    people={schema.is_people}
                    onMeasure={(next, step) =>
                      onQuery(
                        (now) => ({
                          ...now,
                          measures: now.measures.map((m, at) => (at === i ? next : m)),
                        }),
                        `measure-${i}-${step}`,
                      )
                    }
                  />
                </Entry>
              )
            })}
          </ul>
        )}
      </Group>

      <Group
        title={t('editor.shelf.filters')}
        hint={t('editor.shelf.filtersHint')}
        action={
          <FieldPicker
            label={t('editor.shelf.addFilter')}
            groups={groups.categories}
            onPick={(field) => {
              if (!field) return
              setOpen(`filter-${query.filters.length}`)
              onQuery((now) => ({ ...now, filters: [...now.filters, newFilter(field)] }))
            }}
          />
        }
      >
        {query.filters.length > 0 && (
          <ul className="space-y-1.5">
            {query.filters.map((filter, i) => {
              const field = fields.get(filter.field)
              const name = field
                ? inLocale(locale, field.label, field.label_en)
                : t('editor.lostField')
              return (
                <Entry
                  key={`filter-${i}`}
                  title={entryTitle(field ?? null, name)}
                  subtitle={filterWords(filter)}
                  name={name}
                  open={open === `filter-${i}`}
                  onOpen={toggle(`filter-${i}`)}
                  swap={swapWith(name, groups.categories, (picked) => {
                    if (!picked) return
                    // A new field has values of its own: its settings open at once.
                    setOpen(`filter-${i}`)
                    onQuery((now) => ({
                      ...now,
                      filters: now.filters.map((f, at) => (at === i ? newFilter(picked) : f)),
                    }))
                  })}
                  onRemove={() =>
                    onQuery((now) => ({
                      ...now,
                      filters: now.filters.filter((_, at) => at !== i),
                    }))
                  }
                >
                  {field ? (
                    <FilterSettings
                      datasetId={schema.id}
                      field={field}
                      filter={filter}
                      onFilter={(next) =>
                        onQuery(
                          (now) => ({
                            ...now,
                            filters: now.filters.map((f, at) => (at === i ? next : f)),
                          }),
                          `filter-${i}`,
                        )
                      }
                    />
                  ) : undefined}
                </Entry>
              )
            })}
          </ul>
        )}
      </Group>

      {query.dims.length > 0 && type !== 'KPI' && type !== 'MAP' && (
        <Group title={t('editor.shelf.order')}>
          <Select
            label={t('editor.order.title')}
            value={orderId(query)}
            options={(
              [
                ...(query.measures.length > 0 ? (['VALUE_DESC', 'VALUE_ASC'] as const) : []),
                'LABEL_ASC',
                'LABEL_DESC',
                'CUSTOM',
              ] as const
            ).map((value) => ({
              value,
              label:
                firstField && isDateField(firstField) && value.startsWith('LABEL')
                  ? t(`editor.order.time.${value as 'LABEL_ASC' | 'LABEL_DESC'}`)
                  : t(`editor.order.${value}`),
            }))}
            onValue={(value) =>
              onQuery((now) => {
                const measure = now.sort?.measure ?? 0
                if (value === 'CUSTOM') {
                  return {
                    ...now,
                    sort: { by: 'CUSTOM', dir: 'ASC', measure, order: now.sort?.order ?? [] },
                  }
                }
                const [by, dir] = value.split('_') as ['VALUE' | 'LABEL', 'ASC' | 'DESC']
                return { ...now, sort: { by, dir, measure } }
              })
            }
          />
          {query.sort?.by === 'VALUE' && query.measures.length > 1 && (
            <Select
              label={t('editor.order.measure')}
              value={String(query.sort.measure)}
              options={query.measures.map((measure, i) => ({
                value: String(i),
                label: measureName(t, fields, measure, locale),
              }))}
              onValue={(value) =>
                onQuery((now) => ({
                  ...now,
                  sort: {
                    by: 'VALUE',
                    dir: now.sort?.dir ?? 'DESC',
                    measure: Number(value),
                  },
                }))
              }
            />
          )}
          {query.sort?.by === 'CUSTOM' && firstField && (
            <MemberOrder
              datasetId={schema.id}
              field={firstField}
              // An automatic grain shows years once the selection spans them; months keep time order.
              grain={query.dims[0]?.grain === 'AUTO' ? 'YEAR' : query.dims[0]?.grain}
              order={query.sort.order ?? []}
              onOrder={(order) =>
                onQuery((now) => ({
                  ...now,
                  sort: { by: 'CUSTOM', dir: 'ASC', measure: 0, order },
                }))
              }
            />
          )}
          <NumberBox
            label={t('editor.limit.count')}
            hint={t('editor.limit.hint')}
            min={1}
            max={1000}
            step={1}
            value={query.limit?.count}
            onValue={(count) =>
              onQuery((now) => {
                const { limit, ...rest } = now
                if (count === undefined) return rest
                return {
                  ...rest,
                  limit: { from: limit?.from ?? 'TOP', other: limit?.other ?? false, count },
                }
              }, 'limit')
            }
          />
          {query.limit && (
            <Check
              label={t('editor.limit.other')}
              hint={t('editor.limit.otherHint')}
              checked={query.limit.other}
              onValue={(other) =>
                onQuery((now) => (now.limit ? { ...now, limit: { ...now.limit, other } } : now))
              }
            />
          )}
          {query.limit && (
            <Check
              label={t('editor.limit.seeAll')}
              hint={t('editor.limit.seeAllHint')}
              checked={draft.style.see_all !== false}
              onValue={(on) =>
                onDraft((now) => {
                  // Left out means on, so charts saved before the switch keep their button.
                  const { see_all: _seeAll, ...style } = now.style
                  return { ...now, style: on ? style : { ...style, see_all: false } }
                })
              }
            />
          )}
          <Check
            label={t('editor.limit.hideEmpty')}
            checked={query.hide_empty === true}
            onValue={(hide) =>
              onQuery((now) => {
                const { hide_empty: _hide, ...rest } = now
                return hide ? { ...rest, hide_empty: true } : rest
              })
            }
          />
        </Group>
      )}
    </>
  )
}
