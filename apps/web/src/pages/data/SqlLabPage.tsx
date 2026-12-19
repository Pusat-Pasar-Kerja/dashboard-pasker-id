import type { SourceTable } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { DatabaseZap, FilePlus2, Play, Save, SaveAll } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button, ButtonLink } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FormAlert, SelectField } from '../../components/ui/Form'
import { PageHeader } from '../../components/ui/PageHeader'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { Tabs } from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/toast-context'
import { insertText } from '../../data/fields'
import { SpacePage, type Space } from '../../data/SpacePage'
import { readDraft, writeDraft, type SqlDraft, type SqlHandover } from '../../data/sql/draft'
import { ResultTable } from '../../data/sql/ResultTable'
import { SavedQueries, SaveQueryDialog } from '../../data/sql/SavedQueries'
import { SqlEditor } from '../../data/sql/SqlEditor'
import { sqlName } from '../../data/sql/tables'
import { TableTree } from '../../data/sql/TableTree'
import { useSavedQueries } from '../../data/sql/use-saved-queries'
import { useConnections } from '../../hooks/queries'
import { apiErrorText } from '../../lib/api-errors'
import { spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

export function SqlLabPage() {
  const { t } = useTranslation()
  return (
    <SpacePage editor>
      {(space) => (
        <>
          <PageHeader
            title={t('nav.sql')}
            subtitle={t('data.sql.intro')}
            crumbs={[{ label: space.name, to: spacePath(space.code) }, { label: t('nav.sql') }]}
          />
          <SqlLab space={space} />
        </>
      )}
    </SpacePage>
  )
}

/** The server refuses anything shorter, and it is never a question. */
const SHORTEST = 8
const MANY_COLUMNS = 20

/** A first statement for a table; without a limit, because it may become a dataset. */
const starter = (table: SourceTable) =>
  table.columns.length === 0 || table.columns.length > MANY_COLUMNS
    ? `SELECT *\nFROM ${sqlName(table.name)}`
    : `SELECT\n${table.columns.map((c) => `  ${sqlName(c.name)}`).join(',\n')}\nFROM ${sqlName(table.name)}`

function SqlLab({ space: { code, isAdmin } }: { space: Space }) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const navigate = useNavigate()
  const connections = useConnections(code)
  const saved = useSavedQueries(code)
  const text = useRef<HTMLTextAreaElement>(null)
  const [draft, setDraft] = useState<SqlDraft>(() => readDraft(code))
  const [panel, setPanel] = useState('tables')
  const [saving, setSaving] = useState<'new' | 'update' | null>(null)
  // Something that would replace unsaved text waits for a yes.
  const [next, setNext] = useState<SqlDraft | null>(null)
  const [asking, setAsking] = useState(false)
  useEffect(() => writeDraft(code, draft), [code, draft])

  const usable = (connections.data ?? []).filter((c) => c.allow_sql)
  const connection = usable.find((c) => c.id === draft.connection) ?? usable[0] ?? null
  const source = saved.data?.find((q) => q.id === draft.saved) ?? null
  const changed = draft.sql.trim() !== '' && draft.sql !== source?.sql
  const runnable = connection !== null && draft.sql.trim().length >= SHORTEST

  const run = useMutation({
    mutationFn: () =>
      ds.runSql(code, {
        connection_id: connection?.id ?? '',
        sql: draft.sql,
        saved_query_id: draft.saved,
      }),
  })
  const start = () => {
    if (runnable && !run.isPending) run.mutate()
  }
  const write = useCallback((sql: string) => setDraft((now) => ({ ...now, sql })), [])
  const insert = useCallback((name: string) => insertText(text.current, name, write), [write])
  const replace = (with_: SqlDraft) => {
    if (changed) {
      setNext(with_)
      setAsking(true)
    } else {
      setDraft(with_)
      run.reset()
    }
  }

  if (connections.isPending) return <LoadingState />
  if (connections.isError) {
    return <ErrorState error={connections.error} onRetry={() => void connections.refetch()} />
  }
  if (!connection) {
    const none = connections.data.length === 0
    return (
      <Section>
        <EmptyState
          title={none ? t('data.sql.noConnectionTitle') : t('data.sql.notAllowedTitle')}
          description={none ? t('data.sql.noConnection') : t('data.sql.notAllowed')}
          action={
            isAdmin ? (
              <ButtonLink to="/admin/koneksi">{t('nav.connections')}</ButtonLink>
            ) : undefined
          }
        />
      </Section>
    )
  }

  const canUpdate = source !== null && (source.is_mine || isAdmin)
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[20rem_minmax(0,1fr)]">
      <Section>
        <div className="space-y-4">
          <SelectField
            label={t('data.sql.connection')}
            required
            value={connection.id}
            onChange={(event) => setDraft({ ...draft, connection: event.target.value })}
            options={usable.map((c) => ({ value: c.id, label: c.name }))}
          />
          <Tabs
            label={t('data.sql.helpers')}
            active={panel}
            onChange={setPanel}
            tabs={[
              {
                id: 'tables',
                label: t('data.sql.tables'),
                content: (
                  <TableTree
                    key={connection.id}
                    code={code}
                    connection={connection.id}
                    onInsert={insert}
                    onStart={(table) =>
                      replace({ connection: connection.id, sql: starter(table), saved: null })
                    }
                  />
                ),
              },
              {
                id: 'saved',
                label: t('data.sql.savedTab'),
                count: saved.data?.length,
                content: (
                  <SavedQueries
                    code={code}
                    isAdmin={isAdmin}
                    current={draft.saved}
                    onOpen={(query) =>
                      replace({
                        connection: query.connection_id,
                        sql: query.sql,
                        saved: query.id,
                      })
                    }
                    onDeleted={(id) => {
                      if (id === draft.saved) setDraft({ ...draft, saved: null })
                    }}
                  />
                ),
              },
            ]}
          />
        </div>
      </Section>

      <div className="min-w-0 space-y-5">
        <Section
          title={source ? source.title : t('data.sql.newStatement')}
          description={
            source && changed ? t('data.sql.changed') : (source?.description ?? undefined)
          }
          action={
            <Button
              variant="ghost"
              icon={FilePlus2}
              onClick={() => replace({ connection: connection.id, sql: '', saved: null })}
            >
              {t('data.sql.clear')}
            </Button>
          }
        >
          <div className="space-y-4">
            <SqlEditor
              label={t('data.sql.statement')}
              hint={t('data.sql.statementHint')}
              value={draft.sql}
              onChange={write}
              onRun={start}
              textRef={text}
            />
            <FormAlert message={run.isError ? apiErrorText(t, run.error) : null} />
            <div className="flex flex-wrap gap-2">
              <Button icon={Play} loading={run.isPending} disabled={!runnable} onClick={start}>
                {t('data.sql.run')}
              </Button>
              {canUpdate && (
                <Button
                  variant="secondary"
                  icon={Save}
                  disabled={!changed || !runnable}
                  onClick={() => setSaving('update')}
                >
                  {t('data.sql.saveChange')}
                </Button>
              )}
              <Button
                variant="secondary"
                icon={SaveAll}
                disabled={!runnable}
                onClick={() => setSaving('new')}
              >
                {source ? t('data.sql.saveAsNew') : t('actions.save')}
              </Button>
              <Button
                variant="secondary"
                icon={DatabaseZap}
                disabled={!runnable}
                onClick={() =>
                  void navigate(spacePath(code, 'data/baru'), {
                    state: {
                      connection_id: connection.id,
                      sql: draft.sql,
                    } satisfies SqlHandover,
                  })
                }
              >
                {t('data.sql.toDataset')}
              </Button>
            </div>
          </div>
        </Section>
        <Section title={t('data.sql.result')}>
          {run.isPending ? (
            <LoadingState rows={4} />
          ) : run.data ? (
            <ResultTable result={run.data} />
          ) : (
            <p className="py-6 text-center text-sm text-ink-muted">{t('data.sql.resultEmpty')}</p>
          )}
        </Section>
      </div>

      <SaveQueryDialog
        open={saving !== null}
        code={code}
        connection={connection.id}
        sql={draft.sql}
        existing={saving === 'update' ? source : null}
        onCancel={() => setSaving(null)}
        onSaved={(query) => {
          setSaving(null)
          setDraft({ ...draft, connection: query.connection_id, saved: query.id })
          setPanel('saved')
          toast.show(t('data.sql.savedDone', { name: query.title }))
        }}
      />
      <ConfirmDialog
        open={asking}
        title={t('data.sql.replaceTitle')}
        body={t('data.sql.replaceBody')}
        confirmLabel={t('data.sql.replace')}
        tone="primary"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false)
          if (next) setDraft(next)
          run.reset()
        }}
      />
    </div>
  )
}
