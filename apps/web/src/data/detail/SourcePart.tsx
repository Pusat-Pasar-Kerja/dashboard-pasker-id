import type { ConnectionChoice, DatasetDetail } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormAlert, SelectField } from '../../components/ui/Form'
import { DescriptionList, Section } from '../../components/ui/Section'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { useConnections } from '../../hooks/queries'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { useDataSource } from '../../services/use-data-source'
import { SourceBadge } from '../badges'
import { columnKeys } from '../columns'
import { SqlEditor } from '../sql/SqlEditor'
import { useSourceTables } from '../sql/tables'
import { useSaveDataset } from '../use-dataset'
import { EditButton, EditForm, type PartProps } from './EditForm'

const PART = 'source'

/** Where the figures come from. The database team may rename a table: then it is changed here. */
export function SourcePart(props: PartProps) {
  const { t } = useTranslation()
  const { code, dataset, isAdmin, editing, onEdit } = props
  const { source } = dataset
  const connections = useConnections(code, source.kind !== 'FILE')
  const connection = connections.data?.find((c) => c.id === dataset.connection?.id)
  // A file is replaced under "Pembaruan"; a statement needs a connection that allows it.
  const editable =
    connection !== undefined &&
    (source.kind === 'TABLE' || (source.kind === 'SQL' && (connection.allow_sql || isAdmin)))
  return (
    <Section
      title={t('data.origin.title')}
      action={
        editable && (
          <EditButton
            editing={editing}
            label={t('data.origin.title')}
            onClick={() => onEdit(PART)}
          />
        )
      }
    >
      {editing === PART && connection ? (
        source.kind === 'SQL' ? (
          <StatementForm {...props} connection={connection} />
        ) : (
          <TableForm {...props} connection={connection} />
        )
      ) : (
        <DescriptionList
          items={[
            { label: t('data.origin.kind'), value: <SourceBadge value={dataset.source_kind} /> },
            ...(source.kind === 'FILE'
              ? [
                  {
                    label: t('data.origin.file'),
                    value: [dataset.source_file_name, source.sheet].filter(Boolean).join(' · '),
                  },
                ]
              : [{ label: t('data.sql.connection'), value: dataset.connection?.name ?? '' }]),
            ...(source.kind === 'TABLE'
              ? [{ label: t('data.origin.table'), value: source.table }]
              : []),
            ...(source.kind === 'SQL'
              ? [
                  {
                    label: t('data.sql.statement'),
                    value: <Statement sql={source.sql} />,
                    wide: true,
                  },
                ]
              : []),
          ]}
        />
      )}
    </Section>
  )
}

function Statement({ sql }: { sql: string }) {
  const { t } = useTranslation()
  return (
    <pre
      role="region"
      tabIndex={0}
      aria-label={t('data.sql.statement')}
      className="max-h-56 overflow-auto rounded-lg border border-line bg-canvas p-3 font-mono text-xs leading-5 whitespace-pre"
    >
      {sql}
    </pre>
  )
}

type FormProps = PartProps & { connection: ConnectionChoice }

/** Columns the dataset already has; another source must still deliver every one of them. */
const promised = (dataset: DatasetDetail) => dataset.fields.filter((field) => !field.formula)

function useMissing(dataset: DatasetDetail) {
  const locale = useLocale()
  return (names: string[]): string[] => {
    const keys = new Set(columnKeys(names))
    return promised(dataset)
      .filter((field) => !keys.has(field.field_key))
      .map((field) => inLocale(locale, field.label, field.label_en))
  }
}

function StatementForm({ code, dataset, connection, onEdit }: FormProps) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const missingIn = useMissing(dataset)
  const before = dataset.source.kind === 'SQL' ? dataset.source.sql : ''
  const [sql, setSql] = useState(before)
  const [missing, setMissing] = useState<string[]>([])
  const save = useSaveDataset(code, dataset.id, () => onEdit(null))
  // The statement runs once before it is kept, so a wrong one never replaces a working one.
  const check = useMutation({
    mutationFn: () => ds.runSql(code, { connection_id: connection.id, sql }),
    onSuccess: (result) => {
      const gone = missingIn(result.columns.map((column) => column.name))
      setMissing(gone)
      if (gone.length === 0) save.mutate({ source: { kind: 'SQL', sql: sql.trim() } })
    },
  })
  return (
    <EditForm
      dirty={sql !== before}
      busy={check.isPending || save.isPending}
      error={check.error ?? save.error}
      onCancel={() => onEdit(null)}
      onSubmit={() => {
        setMissing([])
        if (sql.trim() === before.trim()) onEdit(null)
        else check.mutate()
      }}
    >
      <SqlEditor
        label={t('data.sql.statement')}
        hint={t('data.origin.statementHint')}
        value={sql}
        onChange={setSql}
      />
      <FormAlert
        message={
          missing.length > 0 ? t('data.origin.missing', { names: missing.join(', ') }) : null
        }
      />
    </EditForm>
  )
}

function TableForm({ code, dataset, connection, onEdit }: FormProps) {
  const { t } = useTranslation()
  const missingIn = useMissing(dataset)
  const source = dataset.source.kind === 'TABLE' ? dataset.source : { table: '', columns: [] }
  const tables = useSourceTables(code, connection.id)
  const [name, setName] = useState(source.table)
  const [extra, setExtra] = useState<string[]>([])
  const save = useSaveDataset(code, dataset.id, () => onEdit(null))
  if (tables.isPending) return <LoadingState rows={3} />
  if (tables.isError) {
    return <ErrorState error={tables.error} onRetry={() => void tables.refetch()} />
  }
  const table = tables.data.find((item) => item.name === name)
  const missing = table ? missingIn(table.columns.map((column) => column.name)) : []
  // Without a list every column is taken, new ones included.
  const taken = source.columns ? new Set(source.columns) : null
  const others = taken ? (table?.columns ?? []).filter((c) => !taken.has(c.name)) : []
  const names = tables.data.map((item) => item.name)
  return (
    <EditForm
      dirty={name !== source.table || extra.length > 0}
      busy={save.isPending}
      error={save.error}
      onCancel={() => onEdit(null)}
      onSubmit={() => {
        if (!table || missing.length > 0) return
        if (name === source.table && extra.length === 0) return onEdit(null)
        save.mutate({
          source: {
            kind: 'TABLE',
            table: name,
            ...(source.columns && { columns: [...source.columns, ...extra] }),
          },
        })
      }}
    >
      <SelectField
        className="max-w-md"
        label={t('data.origin.table')}
        hint={t('data.origin.tableHint')}
        required
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          setExtra([])
        }}
        options={[...(names.includes(name) ? [] : [name]), ...names].map((value) => ({
          value,
          label: value,
        }))}
      />
      {others.length > 0 && (
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium">{t('data.origin.moreColumns')}</legend>
          <p className="mt-0.5 text-xs text-ink-muted">{t('data.origin.moreColumnsHint')}</p>
          <div className="mt-2 grid max-h-56 gap-x-4 overflow-y-auto rounded-lg border border-line p-2 sm:grid-cols-2">
            {others.map((column) => (
              <label
                key={column.name}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-1 text-sm hover:bg-brand-50 pointer-coarse:min-h-11"
              >
                <input
                  type="checkbox"
                  checked={extra.includes(column.name)}
                  onChange={(event) =>
                    setExtra(
                      event.target.checked
                        ? [...extra, column.name]
                        : extra.filter((item) => item !== column.name),
                    )
                  }
                  className="size-4 shrink-0 accent-brand-700"
                />
                <span className="min-w-0 break-all">{column.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <FormAlert
        message={
          !table
            ? t('data.origin.tableGone')
            : missing.length > 0
              ? t('data.origin.missing', { names: missing.join(', ') })
              : null
        }
      />
    </EditForm>
  )
}
