import {
  fieldKey,
  fieldLabel,
  ROW_ACCESS,
  sourceNameSchema,
  type DatasetDetail,
  type LiveRows,
  type SourceTable,
  UNREADABLE_SQL_TYPE,
} from '@dashboard/shared'
import { ArrowDown, ArrowUp, Ban, UserCheck, UsersRound, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch } from '../../components/a11y/Switch'
import { Button } from '../../components/ui/Button'
import { FormAlert, SelectField } from '../../components/ui/Form'
import { DescriptionList, Section } from '../../components/ui/Section'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'
import { ChoiceCards } from '../ChoiceCards'
import { differences, isEmpty } from '../fields'
import { useSourceTables } from '../sql/tables'
import { useSaveDataset } from '../use-dataset'
import { EditButton, EditForm, type PartProps } from './EditForm'
import { moved } from './steps'

const PART = 'row-access'
const ICONS = { NONE: Ban, MEMBERS: UsersRound, GRANTED: UserCheck }
/** As many columns as the server keeps in the order. */
const MOST = 20

/** Who may open the rows behind the charts, and what is blanked first when they are people. */
export function RowAccessPart(props: PartProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { dataset, editing, onEdit } = props
  const label = (key: string) => {
    const field = dataset.fields.find((f) => f.field_key === key)
    return field ? inLocale(locale, field.label, field.label_en) : key
  }
  return (
    <>
      <Section
        title={t('data.access.title')}
        action={
          <EditButton
            editing={editing}
            label={t('data.access.title')}
            onClick={() => onEdit(PART)}
          />
        }
      >
        {editing === PART ? (
          <RowAccessForm {...props} label={label} />
        ) : (
          <DescriptionList
            items={[
              {
                label: t('data.protect.rowAccess'),
                value: `${t(`data.rowAccess.${dataset.row_access_code}`)}. ${t(`data.rowAccessMeaning.${dataset.row_access_code}`)}`,
                wide: true,
              },
              ...(dataset.is_people && dataset.mask_order.length > 0
                ? [
                    {
                      label: t('data.access.maskOrder'),
                      value: dataset.mask_order.map(label).join(' → '),
                      wide: true,
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Section>
      {dataset.source_kind !== 'FILE' && dataset.connection && (
        <LiveRowsPart {...props} connection={dataset.connection.id} />
      )}
    </>
  )
}

const LIVE = 'live-rows'
/** As many NIK and name columns as the server keeps back. */
const MOST_IDENTITY = 10
const isSourceName = (name: string) => sourceNameSchema.safeParse(name).success

/** Rows read straight from a table of the source database, page by page: an administrator's call. */
function LiveRowsPart(props: PartProps & { connection: string }) {
  const { t } = useTranslation()
  const { dataset, editing, onEdit } = props
  const live = dataset.live_rows
  return (
    <Section
      title={t('data.live.title')}
      description={t('data.live.hint')}
      action={
        <EditButton editing={editing} label={t('data.live.title')} onClick={() => onEdit(LIVE)} />
      }
    >
      {editing === LIVE ? (
        <LiveRowsForm {...props} />
      ) : (
        <DescriptionList
          items={[
            {
              label: t('data.live.from'),
              value: live ? t('data.live.fromTable', { table: live.table }) : t('data.live.copy'),
              wide: true,
            },
            ...(live
              ? [
                  { label: t('data.live.key'), value: live.key },
                  {
                    label: t('data.live.identity'),
                    value:
                      live.identity.length > 0
                        ? live.identity.join(', ')
                        : t('data.live.identityAuto'),
                  },
                ]
              : []),
          ]}
        />
      )}
    </Section>
  )
}

const sameLive = (a: LiveRows | null, b: LiveRows | null) =>
  a === null || b === null
    ? a === b
    : a.table === b.table && a.key === b.key && a.identity.join() === b.identity.join()

function LiveRowsForm({ code, dataset, onEdit, connection }: PartProps & { connection: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const tables = useSourceTables(code, connection)
  const before = dataset.live_rows
  const [on, setOn] = useState(before !== null)
  const [table, setTable] = useState(
    before?.table ?? (dataset.source.kind === 'TABLE' ? dataset.source.table : ''),
  )
  const [key, setKey] = useState(before?.key ?? '')
  const [identity, setIdentity] = useState<string[]>(before?.identity ?? [])
  const [tried, setTried] = useState(false)
  const save = useSaveDataset(code, dataset.id, () => onEdit(null))
  if (tables.isPending) return <LoadingState rows={3} />
  if (tables.isError) {
    return <ErrorState error={tables.error} onRetry={() => void tables.refetch()} />
  }
  const usable = tables.data.filter((item) => isSourceName(item.name))
  const chosen = usable.find((item) => item.name === table)
  const columns = (chosen?.columns ?? []).map((column) => column.name)
  const named = columns.filter(isSourceName)
  const odd = columns.filter((name) => !isSourceName(name))
  // Tables made for this site number their rows in "no_baris": the usual key.
  const keyNow = key || (named.includes('no_baris') ? 'no_baris' : '')
  const kept = identity.filter((name) => named.includes(name))
  const next: LiveRows | null = on ? { table, key: keyNow, identity: kept } : null
  const valid =
    !on || (chosen !== undefined && named.includes(keyNow) && kept.length <= MOST_IDENTITY)
  const dirty = !sameLive(before, next)
  const pick = { value: '', label: t('data.relation.pick') }
  return (
    <EditForm
      dirty={dirty}
      valid={valid}
      busy={save.isPending}
      error={save.error}
      onCancel={() => onEdit(null)}
      onSubmit={() => {
        setTried(true)
        if (!valid) return
        if (!dirty) return onEdit(null)
        save.mutate({ live_rows: next })
      }}
    >
      <Switch
        checked={on}
        onChange={setOn}
        label={t('data.live.use')}
        hint={t('data.live.useHint')}
      />
      {on && (
        <div className="animate-fade-in space-y-5">
          <SelectField
            className="max-w-md"
            label={t('data.live.table')}
            hint={t('data.live.tableHint')}
            required
            value={table}
            error={
              tried && !chosen
                ? table
                  ? t('data.live.tableGone', { table })
                  : t('form.required')
                : undefined
            }
            onChange={(event) => {
              setTable(event.target.value)
              setKey('')
              setIdentity([])
            }}
            options={[
              ...(table === '' ? [pick] : chosen ? [] : [{ value: table, label: table }]),
              ...usable.map((item) => ({
                value: item.name,
                label:
                  item.rows === null
                    ? item.name
                    : t('data.live.tableOption', {
                        name: item.name,
                        rows: formatNumber(item.rows, locale),
                      }),
              })),
            ]}
          />
          {chosen && (
            <>
              <SelectField
                className="max-w-md"
                label={t('data.live.key')}
                hint={t('data.live.keyHint')}
                required
                value={keyNow}
                error={tried && !named.includes(keyNow) ? t('data.live.keyNeeded') : undefined}
                onChange={(event) => setKey(event.target.value)}
                options={[
                  ...(keyNow === '' ? [pick] : []),
                  ...named.map((name) => ({ value: name, label: name })),
                ]}
              />
              <fieldset className="min-w-0">
                <legend className="text-sm font-medium">{t('data.live.identity')}</legend>
                <p className="mt-0.5 text-xs text-ink-muted">{t('data.live.identityHint')}</p>
                <div className="mt-2 grid max-h-56 gap-x-4 overflow-y-auto rounded-lg border border-line p-2 sm:grid-cols-2">
                  {named.map((name) => (
                    <label
                      key={name}
                      className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-1 text-sm hover:bg-brand-50 pointer-coarse:min-h-11"
                    >
                      <input
                        type="checkbox"
                        checked={kept.includes(name)}
                        onChange={(event) =>
                          setIdentity(
                            event.target.checked
                              ? [...kept, name]
                              : kept.filter((other) => other !== name),
                          )
                        }
                        className="size-4 shrink-0 accent-brand-700"
                      />
                      <span className="min-w-0 break-all">{name}</span>
                    </label>
                  ))}
                </div>
                {kept.length > MOST_IDENTITY && (
                  <p role="alert" className="mt-1 text-xs font-medium text-danger">
                    {t('data.live.tooMany', { max: MOST_IDENTITY })}
                  </p>
                )}
              </fieldset>
              {odd.length > 0 && (
                <p className="text-xs text-ink-muted">
                  {t('data.live.oddNames', { names: odd.join(', ') })}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </EditForm>
  )
}

const formOf = (dataset: DatasetDetail) => ({
  row_access_code: dataset.row_access_code,
  mask_order: dataset.mask_order,
})

/**
 * The columns rows read from a source table can be blanked by: that table's own, keyed as the
 * server keys them, without its key, NIK and names. Null while the table is not known.
 */
function liveMaskColumns(
  tables: SourceTable[] | undefined,
  live: LiveRows,
): { key: string; label: string }[] | null {
  const table = tables?.find((item) => item.name === live.table)
  if (!table) return null
  const taken = new Set<string>()
  const left = new Set([live.key, ...live.identity].map((name) => name.toLowerCase()))
  return table.columns.flatMap((column) => {
    // Skipped before keys are given out, exactly as the server does.
    if (UNREADABLE_SQL_TYPE.test(column.type)) return []
    const key = fieldKey(column.name, taken)
    return left.has(column.name.toLowerCase()) ? [] : [{ key, label: fieldLabel(column.name) }]
  })
}

function RowAccessForm({
  code,
  dataset,
  onEdit,
  label,
}: PartProps & { label: (key: string) => string }) {
  const { t } = useTranslation()
  const [before] = useState(() => formOf(dataset))
  const [form, setForm] = useState(before)
  const [tried, setTried] = useState(false)
  const save = useSaveDataset(code, dataset.id, () => onEdit(null))
  const live = dataset.live_rows
  const tables = useSourceTables(code, live ? (dataset.connection?.id ?? null) : null)
  const fromTable = live ? liveMaskColumns(tables.data, live) : null
  const columns =
    fromTable?.map((column) => column.key) ??
    dataset.fields
      .filter(
        (field) =>
          !field.formula && !field.is_hidden && field.field_key !== dataset.people_field_key,
      )
      .map((field) => field.field_key)
  const nameOf = (key: string) =>
    fromTable?.find((column) => column.key === key)?.label ?? label(key)
  // Rows about people need to know what may be blanked before they can be opened at all.
  const needsOrder = dataset.is_people && form.row_access_code === 'GRANTED'
  const valid = !needsOrder || form.mask_order.length > 0
  const changes = differences(before, form)
  return (
    <EditForm
      dirty={!isEmpty(changes)}
      valid={valid}
      busy={save.isPending}
      error={save.error}
      onCancel={() => onEdit(null)}
      onSubmit={() => {
        setTried(true)
        if (!valid) return
        if (isEmpty(changes)) return onEdit(null)
        save.mutate(changes)
      }}
    >
      <ChoiceCards
        legend={t('data.protect.rowAccess')}
        columns={3}
        value={form.row_access_code}
        onChange={(row_access_code) => setForm((now) => ({ ...now, row_access_code }))}
        choices={ROW_ACCESS.map((access) => ({
          value: access,
          label: t(`data.rowAccess.${access}`),
          hint: t(`data.rowAccessMeaning.${access}`),
          icon: ICONS[access],
          blocked:
            access === 'MEMBERS' && dataset.is_people ? t('data.access.notForPeople') : undefined,
        }))}
      />
      {needsOrder &&
        (live && tables.isPending ? (
          <LoadingState rows={2} />
        ) : live && tables.isError ? (
          <ErrorState error={tables.error} onRetry={() => void tables.refetch()} />
        ) : (
          <MaskOrder
            columns={columns}
            order={form.mask_order}
            label={nameOf}
            onChange={(mask_order) => setForm((now) => ({ ...now, mask_order }))}
          />
        ))}
      <FormAlert message={tried && !valid ? t('data.access.orderNeeded') : null} />
    </EditForm>
  )
}

/** Columns in the order they are blanked until a row fits enough people. */
function MaskOrder({
  columns,
  order,
  label,
  onChange,
}: {
  columns: string[]
  order: string[]
  label: (key: string) => string
  onChange: (order: string[]) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [pick, setPick] = useState('')
  const left = columns.filter((key) => !order.includes(key))
  const ICON =
    'inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-neutral-soft disabled:opacity-40'
  return (
    <fieldset className="min-w-0 animate-fade-in space-y-3">
      <legend className="text-sm font-medium">{t('data.access.maskOrder')}</legend>
      <p className="text-xs text-ink-muted">{t('data.access.maskOrderHint')}</p>
      {order.length > 0 && (
        <ol className="divide-y divide-line rounded-xl border border-line">
          {order.map((key, i) => (
            <li key={key} className="flex items-center gap-2 px-3 py-1">
              <span className="w-6 shrink-0 text-sm font-semibold text-ink-muted tabular-nums">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 text-sm break-words">{label(key)}</span>
              <button
                type="button"
                aria-label={t('data.access.earlier', { name: label(key) })}
                disabled={i === 0}
                onClick={() => onChange(moved(order, i, -1))}
                className={ICON}
              >
                <ArrowUp aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-label={t('data.access.later', { name: label(key) })}
                disabled={i === order.length - 1}
                onClick={() => onChange(moved(order, i, 1))}
                className={ICON}
              >
                <ArrowDown aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-label={t('data.access.removeFromOrder', { name: label(key) })}
                onClick={() => onChange(order.filter((other) => other !== key))}
                className={ICON}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {left.length > 0 && order.length < MOST && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 sm:w-80">
            <label htmlFor={id} className="mb-1 block text-sm font-medium">
              {t('data.access.column')}
            </label>
            <select
              id={id}
              value={pick}
              onChange={(event) => setPick(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus:border-brand-500"
            >
              <option value="">{t('data.relation.pick')}</option>
              {left.map((key) => (
                <option key={key} value={key}>
                  {label(key)}
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="secondary"
            disabled={!pick}
            onClick={() => {
              onChange([...order, pick])
              setPick('')
            }}
          >
            {t('actions.add')}
          </Button>
        </div>
      )}
    </fieldset>
  )
}
