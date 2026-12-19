import {
  formatWib,
  type ContentDetail,
  type ContentKind,
  type RevisionDto,
} from '@dashboard/shared'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Eye, RotateCcw, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Overlay } from '../board/Overlay'
import { Badge } from '../components/ui/Badge'
import { ConfirmDialog } from '../components/ui/Dialog'
import { FormAlert } from '../components/ui/Form'
import { ErrorState, LoadingState } from '../components/ui/States'
import { useToast } from '../components/ui/toast-context'
import { KIND_PATH, useContentChanged } from '../hooks/content'
import { useLocale } from '../i18n/use-locale'
import { apiErrorText } from '../lib/api-errors'
import { siteBase } from '../lib/download'
import { useDataSource } from '../services/use-data-source'

const TOOL =
  'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50'

/** Earlier versions: look at one in another tab, or bring it back as the newest version. */
export function RevisionsDialog({
  code,
  kind,
  id,
  onClose,
  onRestored,
}: {
  code: string
  kind: ContentKind
  id: string
  onClose: () => void
  onRestored: (detail: ContentDetail) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const { show } = useToast()
  const changed = useContentChanged()
  const [asking, setAsking] = useState<RevisionDto | null>(null)
  const list = useQuery({
    queryKey: ['content-item', code, kind, id, 'revisions'],
    queryFn: () => ds.listRevisions(code, kind, id),
    staleTime: 0,
  })
  const restore = useMutation({
    mutationFn: (version: number) => ds.restoreRevision(code, kind, id, version),
    onSuccess: (detail) => {
      changed(code, detail)
      setAsking(null)
      show(t('editor.versions.restored'))
      onRestored(detail)
    },
    onError: () => setAsking(null),
  })
  return (
    <>
      <Overlay
        label={t('editor.versions.title')}
        onClose={onClose}
        className="flex max-h-full max-w-2xl flex-col p-5 sm:p-6"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 pb-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{t('editor.versions.title')}</h2>
            <p className="text-sm text-ink-muted">{t('editor.versions.lead')}</p>
          </div>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-neutral-soft"
          >
            <X aria-hidden="true" className="size-5" />
            <span className="sr-only">{t('actions.close')}</span>
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
          {restore.isError && <FormAlert message={apiErrorText(t, restore.error)} />}
          {list.isPending ? (
            <LoadingState rows={4} />
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <ol className="divide-y divide-line">
              {list.data.map((revision) => (
                <li
                  key={revision.version_number}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                      {t('editor.versions.number', { version: revision.version_number })}
                      {revision.is_current && (
                        <Badge tone="info" label={t('editor.versions.current')} />
                      )}
                      {revision.is_public && (
                        <Badge tone="success" label={t('editor.versions.public')} />
                      )}
                    </p>
                    <p className="text-xs break-words text-ink-muted">
                      {formatWib(revision.created_at, locale)}
                      {revision.created_by && ` · ${revision.created_by.display_name}`}
                      {revision.change_note && ` · ${revision.change_note}`}
                    </p>
                  </div>
                  {!revision.is_current && (
                    <span className="flex">
                      <a
                        href={`${siteBase()}ruang/${code}/${KIND_PATH[kind]}/${id}?versi=${revision.version_number}`}
                        target="_blank"
                        rel="noreferrer"
                        className={TOOL}
                      >
                        <Eye aria-hidden="true" className="size-4" />
                        {t('editor.versions.view')}
                      </a>
                      <button
                        type="button"
                        disabled={restore.isPending}
                        onClick={() => setAsking(revision)}
                        className={TOOL}
                      >
                        <RotateCcw aria-hidden="true" className="size-4" />
                        {t('actions.restore')}
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </Overlay>
      <ConfirmDialog
        open={asking !== null}
        title={t('editor.versions.askTitle', { version: asking?.version_number ?? '' })}
        body={t(`editor.versions.askBody.${kind}`)}
        confirmLabel={t('actions.restore')}
        tone="primary"
        busy={restore.isPending}
        onCancel={() => setAsking(null)}
        onConfirm={() => asking && restore.mutate(asking.version_number)}
      />
    </>
  )
}
