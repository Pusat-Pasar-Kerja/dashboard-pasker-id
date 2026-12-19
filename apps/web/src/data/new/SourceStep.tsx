import type { ConnectionChoice, SourceTable } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Database, FileSpreadsheet, SquareTerminal, Table2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { FormAlert, SelectField } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useConnections } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatNumber } from '../../lib/format'
import { spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'
import { ChoiceCards } from '../ChoiceCards'
import { aboutPeople, fromSql, fromTable, fromUpload } from '../columns'
import { FileDrop } from '../FileDrop'
import { SheetPicker } from '../SheetPicker'
import { SqlEditor } from '../sql/SqlEditor'
import { searchTables, SHOWN, sqlName, useSourceTables } from '../sql/tables'
import { QuickSearch } from '../sql/TableTree'
import type { Prepared, SourceDraft } from './draft'

/** Rows enough to show examples and recognise personal columns. */
const LOOK = 200

/** Step 1: pick the source. The columns are read here, so step 2 starts with facts. */
export function SourceStep({
  code,
  isAdmin,
  draft,
  onChange,
  onReady,
}: {
  code: string
  isAdmin: boolean
  draft: SourceDraft
  onChange: (draft: SourceDraft) => void
  onReady: (prepared: Prepared) => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const connections = useConnections(code)
  const list = connections.data ?? []
  const connection = list.find((c) => c.id === draft.connection) ?? list[0] ?? null
  const mode = connection?.allow_sql ? draft.mode : 'TABLE'
  const { upload, table, sql } = draft

  const look = useMutation({
    mutationFn: async (): Promise<Prepared | null> => {
      if (draft.origin === 'FILE') {
        return upload
          ? {
              source: { kind: 'FILE', upload },
              columns: fromUpload(upload),
              rows: upload.row_count,
              people: upload.looks_like_people,
            }
          : null
      }
      if (!connection) return null
      if (mode === 'SQL') {
        const result = await ds.runSql(code, { connection_id: connection.id, sql })
        const columns = fromSql(result)
        return {
          source: { kind: 'SQL', connection: connection.id, sql: sql.trim() },
          columns,
          rows: result.truncated ? null : result.row_count,
          people: aboutPeople(columns),
        }
      }
      if (!table) return null
      const columns = connection.allow_sql
        ? fromSql(
            await ds.runSql(code, {
              connection_id: connection.id,
              sql: `SELECT * FROM ${sqlName(table.name)} LIMIT ${LOOK}`,
            }),
            table.columns,
          )
        : fromTable(table)
      return {
        source: { kind: 'TABLE', connection: connection.id, table },
        columns,
        rows: table.rows,
        people: aboutPeople(columns),
      }
    },
    onSuccess: (prepared) => prepared && onReady(prepared),
  })

  const complete =
    draft.origin === 'FILE'
      ? upload !== null && upload.row_count > 0 && upload.columns.length > 0
      : draft.origin === 'DATABASE' &&
        connection !== null &&
        (mode === 'SQL' ? sql.trim().length >= 8 : table !== null)

  return (
    <Section title={t('data.new.sourceTitle')} description={t('data.new.sourceIntro')}>
      <div className="space-y-6">
        <ChoiceCards
          legend={t('data.new.origin')}
          value={draft.origin}
          onChange={(origin) => {
            look.reset()
            onChange({ ...draft, origin })
          }}
          choices={[
            {
              value: 'FILE',
              label: t('data.new.originFile'),
              hint: t('data.new.originFileHint'),
              icon: FileSpreadsheet,
            },
            {
              value: 'DATABASE',
              label: t('data.new.originDatabase'),
              hint: t('data.new.originDatabaseHint'),
              icon: Database,
            },
          ]}
        />

        {draft.origin === 'FILE' && (
          <div className="animate-fade-in space-y-4">
            <FileDrop
              code={code}
              current={upload}
              onPreview={(preview) => onChange({ ...draft, upload: preview })}
            />
            {upload && (
              <SheetPicker
                code={code}
                preview={upload}
                onPreview={(preview) => onChange({ ...draft, upload: preview })}
              />
            )}
            {upload && upload.row_count === 0 && <FormAlert message={t('data.new.emptyFile')} />}
            {upload && upload.row_count > 0 && upload.columns.length === 0 && (
              <FormAlert message={t('data.new.onlyPersonal')} />
            )}
          </div>
        )}

        {draft.origin === 'DATABASE' && (
          <div className="animate-fade-in space-y-5">
            {connections.isPending ? (
              <LoadingState rows={3} />
            ) : connections.isError ? (
              <ErrorState error={connections.error} onRetry={() => void connections.refetch()} />
            ) : !connection ? (
              <EmptyState
                title={t('data.sql.noConnectionTitle')}
                description={t('data.sql.noConnection')}
                action={
                  isAdmin ? (
                    <Link to="/admin/koneksi" className="font-semibold text-brand-700 underline">
                      {t('nav.connections')}
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <DatabaseSource
                code={code}
                connections={list}
                connection={connection}
                mode={mode}
                draft={draft}
                onChange={(next) => {
                  look.reset()
                  onChange(next)
                }}
              />
            )}
          </div>
        )}

        <FormAlert message={look.isError ? apiErrorText(t, look.error) : null} />
        <div className="flex justify-end border-t border-line pt-4">
          <Button
            icon={ArrowRight}
            loading={look.isPending}
            disabled={!complete}
            onClick={() => look.mutate()}
          >
            {t('data.new.toColumns')}
          </Button>
        </div>
      </div>
    </Section>
  )
}

function DatabaseSource({
  code,
  connections,
  connection,
  mode,
  draft,
  onChange,
}: {
  code: string
  connections: ConnectionChoice[]
  connection: ConnectionChoice
  mode: SourceDraft['mode']
  draft: SourceDraft
  onChange: (draft: SourceDraft) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <SelectField
        className="max-w-md"
        label={t('data.sql.connection')}
        required
        value={connection.id}
        onChange={(event) => onChange({ ...draft, connection: event.target.value, table: null })}
        options={connections.map((c) => ({ value: c.id, label: c.name }))}
      />
      <ChoiceCards
        legend={t('data.new.mode')}
        value={mode}
        onChange={(next) => onChange({ ...draft, connection: connection.id, mode: next })}
        choices={[
          {
            value: 'TABLE',
            label: t('data.new.modeTable'),
            hint: t('data.new.modeTableHint'),
            icon: Table2,
          },
          {
            value: 'SQL',
            label: t('data.new.modeSql'),
            hint: t('data.new.modeSqlHint'),
            icon: SquareTerminal,
            blocked: connection.allow_sql ? undefined : t('data.new.modeSqlBlocked'),
          },
        ]}
      />
      {mode === 'TABLE' ? (
        <TablePicker
          key={connection.id}
          code={code}
          connection={connection.id}
          picked={draft.table?.name ?? null}
          onPick={(table) => onChange({ ...draft, connection: connection.id, table })}
        />
      ) : (
        <SqlEditor
          label={t('data.sql.statement')}
          value={draft.sql}
          onChange={(sql) => onChange({ ...draft, connection: connection.id, sql })}
          hint={
            <>
              {t('data.new.sqlHint')}{' '}
              <Link
                to={spacePath(code, 'sql')}
                className="font-semibold text-brand-700 underline underline-offset-2"
              >
                {t('data.new.openLab')}
              </Link>
            </>
          }
        />
      )}
    </>
  )
}

/** One table out of many: search, then pick. */
function TablePicker({
  code,
  connection,
  picked,
  onPick,
}: {
  code: string
  connection: string
  picked: string | null
  onPick: (table: SourceTable) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const tables = useSourceTables(code, connection)
  const [words, setWords] = useState('')
  if (tables.isPending) return <LoadingState rows={5} />
  if (tables.isError) {
    return <ErrorState error={tables.error} onRetry={() => void tables.refetch()} />
  }
  const found = searchTables(tables.data, words)
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="mb-2 text-sm font-medium">{t('data.new.pickTable')}</legend>
      <div className="max-w-md">
        <QuickSearch label={t('data.sql.searchTables')} value={words} onChange={setWords} />
      </div>
      {found.length === 0 ? (
        <EmptyState filtered={words !== ''} description={t('data.sql.noTables')} />
      ) : (
        <div className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {found.slice(0, SHOWN).map((table) => (
            <label
              key={table.name}
              className={`flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5 text-sm ${
                picked === table.name ? 'bg-brand-50' : 'hover:bg-brand-50/60'
              }`}
            >
              <input
                type="radio"
                name="source-table"
                checked={picked === table.name}
                onChange={() => onPick(table)}
                className="mt-0.5 size-4 shrink-0 accent-brand-700"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-all">{table.name}</span>
                {table.comment && (
                  <span className="block text-xs break-words text-ink-muted">{table.comment}</span>
                )}
              </span>
              <span className="shrink-0 text-right text-xs text-ink-muted tabular-nums">
                {table.rows !== null && (
                  <span className="block">
                    {t('data.sql.aboutRows', { rows: formatNumber(table.rows, locale) })}
                  </span>
                )}
                <span className="block">
                  {t('data.new.columnCount', { count: table.columns.length })}
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
      {found.length > SHOWN && (
        <p className="text-xs text-ink-muted">
          {t('data.sql.moreTables', { count: found.length - SHOWN })}
        </p>
      )}
    </fieldset>
  )
}
