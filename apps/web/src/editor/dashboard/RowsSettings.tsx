import {
  filtersFor,
  type BundleField,
  type CanvasItem,
  type DashboardBundle,
} from '@dashboard/shared'
import { useTranslation } from 'react-i18next'
import { Switch } from '../../components/a11y/Switch'
import { useDataset } from '../../hooks/queries'
import { useSpace } from '../../hooks/use-space'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { Check, Group, Select, TextBox } from '../controls'
import { FollowsFilters } from './FollowsFilters'
import type { Change, SetConfig } from './ItemPanel'
import { usedDatasets, type Parts } from './model'

/** The most columns one table may name; the server holds the same limit. */
const MOST_COLUMNS = 60
/** Columns ticked when the editor starts choosing them one by one. */
const FIRST_CHOICE = 6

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
  const choose = (id: string, on: boolean) => {
    const next = shown.map((f) => f.id).filter((x) => (x === id ? on : chosen.has(x)))
    if (next.length > 0) set({ columns: next })
  }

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
            // Columns and the public switch belong to the data they were chosen for.
            set({ dataset, columns: undefined, public_rows: undefined })
          }
        />
      </Group>
      <Group title={t('editor.rowsItem.columns')} hint={t('editor.rowsItem.columnsHint')}>
        <Check
          label={t('editor.rowsItem.allColumns')}
          checked={every}
          disabled={shown.length === 0}
          onValue={(on) =>
            set({
              columns: on ? undefined : shown.slice(0, FIRST_CHOICE).map((f) => f.id),
            })
          }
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
                  disabled={on ? chosen.size === 1 : full}
                  onValue={(next) => choose(field.id, next)}
                />
              )
            })}
            {full && <p className="text-xs text-ink-muted">{t('editor.rowsItem.tooMany')}</p>}
          </fieldset>
        )}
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
      </Group>
    </>
  )
}
