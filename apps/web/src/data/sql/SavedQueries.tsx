import type { SavedQueryDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../components/ui/Badge'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { CheckboxField, FormAlert, TextArea, TextField } from '../../components/ui/Form'
import { FormDialog } from '../../components/ui/FormDialog'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatDate } from '../../lib/format'
import { useDataSource } from '../../services/use-data-source'
import { orNull } from '../fields'
import { useSavedQueries } from './use-saved-queries'

/** Statements kept for later: one's own, and those a colleague shared. */
export function SavedQueries({
  code,
  isAdmin,
  current,
  onOpen,
  onDeleted,
}: {
  code: string
  isAdmin: boolean
  current: string | null
  onOpen: (query: SavedQueryDto) => void
  onDeleted: (id: string) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const client = useQueryClient()
  const saved = useSavedQueries(code)
  const [target, setTarget] = useState<SavedQueryDto | null>(null)
  const [asking, setAsking] = useState(false)
  const remove = useMutation({
    mutationFn: (query: SavedQueryDto) => ds.deleteSavedQuery(code, query.id),
    onSuccess: async (_, query) => {
      setAsking(false)
      onDeleted(query.id)
      await client.invalidateQueries({ queryKey: ['saved-queries', code] })
      toast.show(t('data.sql.deleted', { name: query.title }))
    },
    onError: (error) => {
      setAsking(false)
      toast.show(apiErrorText(t, error), 'error')
    },
  })
  if (saved.isPending) return <LoadingState rows={4} />
  if (saved.isError) return <ErrorState error={saved.error} onRetry={() => void saved.refetch()} />
  if (saved.data.length === 0) {
    return <EmptyState title={t('data.sql.noneTitle')} description={t('data.sql.none')} />
  }
  return (
    <>
      <ul className="max-h-72 space-y-2 overflow-y-auto pr-1 xl:max-h-[calc(100dvh-20rem)]">
        {saved.data.map((query) => (
          <li
            key={query.id}
            className={`flex items-start gap-1 rounded-lg border p-1 ${
              current === query.id ? 'border-brand-600 bg-brand-50' : 'border-line'
            }`}
          >
            <button
              type="button"
              aria-current={current === query.id || undefined}
              onClick={() => onOpen(query)}
              className="min-h-11 min-w-0 flex-1 rounded-md px-2 py-1 text-left text-sm hover:bg-brand-50"
            >
              <span className="block font-medium break-words">{query.title}</span>
              {query.description && (
                <span className="line-clamp-2 text-xs break-words text-ink-muted">
                  {query.description}
                </span>
              )}
              <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                {formatDate(query.updated_at, locale)}
                {query.is_shared && (
                  <Badge
                    tone="info"
                    icon={Users}
                    label={query.is_mine ? t('data.sql.shared') : t('data.sql.fromColleague')}
                  />
                )}
              </span>
            </button>
            {(query.is_mine || isAdmin) && (
              <button
                type="button"
                aria-label={t('data.sql.deleteName', { name: query.title })}
                onClick={() => {
                  setTarget(query)
                  setAsking(true)
                }}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={asking}
        title={t('data.sql.deleteTitle', { name: target?.title })}
        body={target?.is_shared ? t('data.sql.deleteShared') : t('data.sql.deleteBody')}
        confirmLabel={t('actions.delete')}
        busy={remove.isPending}
        onConfirm={() => target && remove.mutate(target)}
        onCancel={() => setAsking(false)}
      />
    </>
  )
}

export interface SaveForm {
  title: string
  description: string
  is_shared: boolean
}

/** Name a statement, so it can be found again. */
export function SaveQueryDialog({
  open,
  code,
  connection,
  sql,
  existing,
  onSaved,
  onCancel,
}: {
  open: boolean
  code: string
  connection: string
  sql: string
  /** Change this one instead of keeping a new one. */
  existing: SavedQueryDto | null
  onSaved: (query: SavedQueryDto) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const client = useQueryClient()
  const empty: SaveForm = { title: '', description: '', is_shared: false }
  const [form, setForm] = useState(empty)
  const [tried, setTried] = useState(false)
  // Every opening starts from the statement at hand.
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setTried(false)
      setForm(
        existing
          ? {
              title: existing.title,
              description: existing.description ?? '',
              is_shared: existing.is_shared,
            }
          : empty,
      )
    }
  }
  const save = useMutation({
    mutationFn: () => {
      const input = {
        connection_id: connection,
        title: form.title.trim(),
        description: orNull(form.description),
        sql,
        is_shared: form.is_shared,
      }
      return existing
        ? ds.updateSavedQuery(code, existing.id, input)
        : ds.createSavedQuery(code, input)
    },
    onSuccess: async (query) => {
      await client.invalidateQueries({ queryKey: ['saved-queries', code] })
      onSaved(query)
    },
  })
  return (
    <FormDialog
      open={open}
      title={existing ? t('data.sql.updateTitle') : t('data.sql.saveTitle')}
      submitLabel={t('actions.save')}
      busy={save.isPending}
      onCancel={() => {
        save.reset()
        onCancel()
      }}
      onSubmit={() => {
        setTried(true)
        if (form.title.trim()) save.mutate()
      }}
    >
      <TextField
        label={t('fields.title')}
        required
        maxLength={200}
        value={form.title}
        error={tried && !form.title.trim() ? t('form.required') : undefined}
        onChange={(event) => setForm({ ...form, title: event.target.value })}
      />
      <TextArea
        label={t('fields.description')}
        rows={2}
        maxLength={500}
        value={form.description}
        onChange={(event) => setForm({ ...form, description: event.target.value })}
      />
      <CheckboxField
        label={t('data.sql.share')}
        hint={t('data.sql.shareHint')}
        checked={form.is_shared}
        onChange={(event) => setForm({ ...form, is_shared: event.target.checked })}
      />
      <FormAlert message={save.isError ? apiErrorText(t, save.error) : null} />
    </FormDialog>
  )
}
