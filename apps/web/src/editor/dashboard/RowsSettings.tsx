import {
  filtersFor,
  PUBLIC_ROW_LIMITS,
  publicLimitOf,
  publicSearchOf,
  type BundleField,
  type CanvasItem,
  type DashboardBundle,
  type ItemConfig,
  type RowOrder,
} from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Switch } from '../../components/a11y/Switch'
import { isDate, isNumber } from '../../data/fields'
import { useDataset } from '../../hooks/queries'
import { useSpace } from '../../hooks/use-space'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'
import { Segments } from '../../components/ui/Segments'
import { Check, Group, Select, TextBox } from '../controls'
import { FollowsFilters } from './FollowsFilters'
import type { Change, SetConfig } from './ItemPanel'
import { usedDatasets, type Parts } from './model'

/** The most columns one table may name; the server holds the same limit. */
const MOST_COLUMNS = 60
/** Columns ticked when the editor starts choosing them one by one. */
const FIRST_CHOICE = 6

/** The words for the two ways round, as readers know them for this kind of column. */
function directions(t: TFunction, field: BundleField | undefined) {
  const kind = !field
    ? 'text'
    : isDate(field.type)
      ? 'date'
      : isNumber(field.type)
        ? 'number'
        : 'text'
  return [
    { value: 'ASC' as const, label: t(`editor.rowsItem.dir.${kind}.ASC`) },
    { value: 'DESC' as const, label: t(`editor.rowsItem.dir.${kind}.DESC`) },
  ]
}

/** Newest first for dates, as for job ads; the smallest or A first for anything else. */
const firstWay = (field: BundleField | undefined): RowOrder['dir'] =>
  field && isDate(field.type) ? 'DESC' : 'ASC'

/** Settings of a table of detail rows: its data, its columns, and whether visitors see it. */
export function RowsSettings({
  bundle,
  item,
  pageKey,
  parts,
  set,
  onDraft,
}: {
  bundle: DashboardBundle
  item: CanvasItem
  pageKey: string
  parts: Parts
  set: SetConfig
  onDraft: Change
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { code } = useSpace()
  const { config } = item
  const datasetId = config.dataset ?? ''
  const detail = useDataset(code, datasetId).data
  const own = parts.datasets[datasetId]
  const name = own ? inLocale(locale, own.name, own.name_en) : (detail?.name ?? '')

  // The data of the charts on this dashboard, so that the table follows the same filters.
  const options = usedDatasets(bundle, parts).map((d) => ({
    value: d.id,
    label: inLocale(locale, d.name, d.name_en),
  }))
  if (datasetId && !options.some((o) => o.value === datasetId)) {
    options.unshift({ value: datasetId, label: name || datasetId })
  }

  // The columns the table can show, in the order of the data: never hidden ones nor figures
  // of a whole group, and no calculated ones in data about people.
  const people = detail?.is_people ?? false
  const shown: BundleField[] = (detail?.fields ?? []).flatMap((f) => {
    const field = own?.fields[f.id]
    return field && !field.formula?.aggregate && !(people && field.formula) ? [field] : []
  })
  const every = config.columns === undefined
  const chosen = new Set(config.columns ?? shown.map((f) => f.id))
  const full = !every && chosen.size >= MOST_COLUMNS
  // The columns of the table, in the order of the data: the choices below are made of them.
  const inTable = shown.filter((f) => chosen.has(f.id))
  const visitorColumns = config.public_columns
  const forVisitors = new Set(visitorColumns ?? [])
  // The last column visitors see cannot leave the table: they would see every column instead.
  const lastForVisitors = (id: string) => visitorColumns?.length === 1 && visitorColumns[0] === id
  // What hangs on the table's columns goes with a column that is taken off it.
  const keptWith = (next: string[]): Partial<ItemConfig> => {
    const left = new Set(next)
    const visitors = visitorColumns?.filter((id) => left.has(id))
    return {
      public_columns: visitors?.length ? visitors : undefined,
      order: config.order && left.has(config.order.field) ? config.order : undefined,
      link_column:
        config.link_column && left.has(config.link_column) ? config.link_column : undefined,
    }
  }
  const choose = (id: string, on: boolean) => {
    const next = shown.map((f) => f.id).filter((x) => (x === id ? on : chosen.has(x)))
    if (next.length > 0) set({ columns: next, ...keptWith(next) })
  }
  const chooseForVisitors = (id: string, on: boolean) => {
    const next = inTable.map((f) => f.id).filter((x) => (x === id ? on : forVisitors.has(x)))
    if (next.length > 0) set({ public_columns: next })
  }
  const columnOption = (field: BundleField) => ({
    value: field.id,
    label: inLocale(locale, field.label, field.label_en),
  })
  const orderField = config.order ? inTable.find((f) => f.id === config.order?.field) : undefined
  const linkable = inTable.filter((f) => f.type === 'TEXT' || f.id === config.link_column)

  const page = bundle.pages.find((p) => p.key === pageKey)
  const filters = page ? filtersFor(bundle, page) : []
  // Visitors only see open rows that are not about people and that every member may read.
  const closed = !detail
    ? null
    : detail.is_people
      ? t('editor.rowsItem.publicPeople')
      : detail.classification_code !== 'TERBUKA'
        ? t('editor.rowsItem.publicNotOpen')
        : detail.row_access_code !== 'MEMBERS'
          ? t('editor.rowsItem.publicClosed')
          : null
  const isPublic = config.public_rows === true

  return (
    <>
      <Group title={t('editor.item.kind.ROWS')} hint={t('editor.rowsItem.dataHint')}>
        <Select
          label={t('editor.rowsItem.data')}
          value={datasetId}
          options={options}
          onValue={(dataset) =>
            // Columns and what hangs on them belong to the data they were chosen for.
            set({
              dataset,
              columns: undefined,
              public_rows: undefined,
              public_columns: undefined,
              order: undefined,
              link_column: undefined,
            })
          }
        />
      </Group>
      <Group title={t('editor.rowsItem.columns')} hint={t('editor.rowsItem.columnsHint')}>
        <Check
          label={t('editor.rowsItem.allColumns')}
          checked={every}
          disabled={shown.length === 0}
          onValue={(on) => {
            if (on) return set({ columns: undefined })
            // The first few, and every column something else on this table still uses.
            const needed = new Set([
              ...(visitorColumns ?? []),
              ...(config.order ? [config.order.field] : []),
              ...(config.link_column ? [config.link_column] : []),
            ])
            const next = shown
              .filter((f, i) => i < FIRST_CHOICE || needed.has(f.id))
              .map((f) => f.id)
              .slice(0, MOST_COLUMNS)
            set({ columns: next, ...keptWith(next) })
          }}
        />
        {!every && (
          <fieldset className="min-w-0 space-y-2">
            <legend className="sr-only">{t('editor.rowsItem.columns')}</legend>
            {shown.map((field) => {
              const on = chosen.has(field.id)
              return (
                <Check
                  key={field.id}
                  label={inLocale(locale, field.label, field.label_en)}
                  checked={on}
                  // One column at least, and no more than the server takes.
                  disabled={on ? chosen.size === 1 || lastForVisitors(field.id) : full}
                  hint={
                    on && lastForVisitors(field.id)
                      ? t('editor.rowsItem.lastForVisitorsHint')
                      : undefined
                  }
                  onValue={(next) => choose(field.id, next)}
                />
              )
            })}
            {full && <p className="text-xs text-ink-muted">{t('editor.rowsItem.tooMany')}</p>}
          </fieldset>
        )}
      </Group>
      <Group title={t('editor.rowsItem.order')} hint={t('editor.rowsItem.orderHint')}>
        <Select
          label={t('editor.rowsItem.orderColumn')}
          value={config.order?.field ?? ''}
          options={[
            { value: '', label: t('editor.rowsItem.orderNone') },
            ...inTable.map(columnOption),
          ]}
          onValue={(field) => {
            const picked = inTable.find((f) => f.id === field)
            set({
              order: picked
                ? { field: picked.id, dir: config.order?.dir ?? firstWay(picked) }
                : undefined,
            })
          }}
        />
        {config.order && (
          <Segments
            label={t('editor.rowsItem.orderWay')}
            value={config.order.dir}
            options={directions(t, orderField)}
            onValue={(dir) => config.order && set({ order: { field: config.order.field, dir } })}
          />
        )}
        {config.order && detail?.live_rows && (
          <p className="text-xs leading-snug text-ink-muted">
            {t('editor.rowsItem.orderSlowNote')}
          </p>
        )}
      </Group>
      <Group title={t('editor.rowsItem.link')} hint={t('editor.rowsItem.linkHint')}>
        <Select
          label={t('editor.rowsItem.linkColumn')}
          value={config.link_column ?? ''}
          options={[
            { value: '', label: t('editor.rowsItem.linkNone') },
            ...linkable.map(columnOption),
          ]}
          onValue={(link_column) => set({ link_column: link_column || undefined })}
        />
      </Group>
      <Group title={t('editor.rowsItem.heading')}>
        <Check
          label={t('editor.item.showTitle')}
          checked={config.show_title !== false}
          onValue={(on) => set({ show_title: on ? undefined : false })}
        />
        {config.show_title !== false && (
          <>
            <TextBox
              label={t('editor.item.ownTitle')}
              placeholder={t('board.rows.title', { name })}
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
          </>
        )}
      </Group>
      {filters.length > 0 && (
        <Group title={t('editor.item.interaction')}>
          <FollowsFilters
            bundle={bundle}
            pageKey={pageKey}
            itemKey={config.key}
            datasetId={datasetId}
            onDraft={onDraft}
          />
        </Group>
      )}
      <Group title={t('editor.rowsItem.visitors')}>
        <Switch
          checked={isPublic}
          // Switching it off is always allowed, also when the data has changed since.
          disabled={!isPublic && (closed !== null || !detail)}
          onChange={(on) => set({ public_rows: on || undefined })}
          label={t('editor.rowsItem.public')}
          hint={
            closed
              ? isPublic
                ? `${closed} ${t('editor.rowsItem.publicOff')}`
                : closed
              : item.config.title
                ? t('editor.rowsItem.publicHint')
                : `${t('editor.rowsItem.publicHint')} ${t('editor.rowsItem.publicTitle')}`
          }
        />
        {isPublic && (
          <>
            <Select
              label={t('editor.rowsItem.publicLimit')}
              hint={t('editor.rowsItem.publicLimitHint')}
              value={String(publicLimitOf(config))}
              options={PUBLIC_ROW_LIMITS.map((rows) => ({
                value: String(rows),
                label: t('editor.rowsItem.publicLimitRows', { rows: formatNumber(rows, locale) }),
              }))}
              onValue={(rows) => set({ public_limit: Number(rows) })}
            />
            <fieldset className="min-w-0 space-y-2">
              <legend className="mb-1 text-xs font-semibold text-ink">
                {t('editor.rowsItem.publicColumns')}
              </legend>
              <Check
                label={t('editor.rowsItem.publicAllColumns')}
                hint={t('editor.rowsItem.publicColumnsHint')}
                checked={!visitorColumns}
                disabled={!visitorColumns && inTable.length < 2}
                onValue={(on) =>
                  set({
                    public_columns: on
                      ? undefined
                      : inTable.slice(0, MOST_COLUMNS).map((f) => f.id),
                  })
                }
              />
              {visitorColumns &&
                inTable.map((field) => {
                  const on = forVisitors.has(field.id)
                  return (
                    <Check
                      key={field.id}
                      label={inLocale(locale, field.label, field.label_en)}
                      checked={on}
                      disabled={on && forVisitors.size === 1}
                      onValue={(next) => chooseForVisitors(field.id, next)}
                    />
                  )
                })}
            </fieldset>
            <Switch
              checked={publicSearchOf(config)}
              onChange={(on) => set({ public_search: on ? undefined : false })}
              label={t('editor.rowsItem.publicSearch')}
              hint={t('editor.rowsItem.publicSearchHint')}
            />
          </>
        )}
      </Group>
    </>
  )
}
