import { formatWib, type ContentDetail } from '@dashboard/shared'
import { Globe, Link2, RotateCcw, Send, Users, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CloseButton } from '../components/ui/CloseButton'
import { Overlay } from '../board/Overlay'
import { bundleDatasetsOf } from '../board/bundle-parts'
import { ShareDialog } from '../components/admin/ShareDialog'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/Dialog'
import { FormAlert, TextArea } from '../components/ui/Form'
import { useToast } from '../components/ui/toast-context'
import { useContentStep } from '../hooks/content'
import { inLocale, useLocale } from '../i18n/use-locale'
import { apiErrorText } from '../lib/api-errors'
import { StatusBadges } from './StatusBadges'

/**
 * Every step between draft and public in one place: for the members, for everybody (asked by
 * an editor, decided by an admin), and back again.
 */
export function PublishDialog({
  code,
  detail,
  isAdmin,
  open,
  onClose,
}: {
  code: string
  detail: ContentDetail
  isAdmin: boolean
  open: boolean
  onClose: () => void
}) {
  return open ? (
    <PublishPanel code={code} detail={detail} isAdmin={isAdmin} onClose={onClose} />
  ) : null
}

function Step({
  icon: Icon,
  title,
  body,
  children,
}: {
  icon: LucideIcon
  title: string
  body: ReactNode
  children?: ReactNode
}) {
  return (
    <section className="flex gap-3 rounded-xl border border-line p-4">
      <span
        aria-hidden="true"
        className="chip-gradient inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-brand-700"
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="text-sm font-bold text-brand-800">{title}</h3>
        <p className="text-sm text-ink-muted">{body}</p>
        {children}
      </div>
    </section>
  )
}

function PublishPanel({
  code,
  detail,
  isAdmin,
  onClose,
}: {
  code: string
  detail: ContentDetail
  isAdmin: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { show } = useToast()
  const [note, setNote] = useState('')
  const [sharing, setSharing] = useState(false)
  const [asking, setAsking] = useState<'draft' | 'unpublish' | null>(null)
  const { kind, id, visibility_code: visibility, current_version: version } = detail

  const internal = useContentStep(code, (ds) => ds.setVisibility(code, kind, id, 'USER_ONLY'))
  const draft = useContentStep(code, (ds) => ds.setVisibility(code, kind, id, 'PRIVATE'))
  const request = useContentStep(code, (ds) => ds.requestPublish(code, kind, id, note.trim()))
  const cancel = useContentStep(code, (ds) => ds.cancelRequest(code, kind, id))
  const publish = useContentStep(code, (ds) =>
    ds.publishNow(code, kind, id, { note: note.trim() || undefined }),
  )
  const steps = [internal, draft, request, cancel, publish]
  const busy = steps.some((step) => step.isPending)
  const failed = steps.find((step) => step.isError)
  const run = (step: (typeof steps)[number], message: string) => {
    for (const other of steps) other.reset()
    step.mutate(undefined, {
      onSuccess: () => {
        setNote('')
        setAsking(null)
        show(message)
      },
      onError: () => setAsking(null),
    })
  }

  const closed = bundleDatasetsOf(detail.bundle).filter((d) => d.classification !== 'TERBUKA')
  const isPublic = visibility === 'PUBLIC'
  // A column underneath changed: the next step makes a new version, so there is something to do.
  const ahead = detail.changed_since_version === true
  const upToDate = detail.published_version === version && !ahead
  const { pending, rejected } = detail

  return (
    <>
      <Overlay
        label={t('board.publish.title')}
        onClose={busy ? () => undefined : onClose}
        className="max-h-full max-w-xl space-y-4 overflow-y-auto p-6"
      >
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <h2 className="text-lg font-semibold">{t('board.publish.title')}</h2>
            <div className="flex flex-wrap gap-1.5">
              <StatusBadges state={detail} editor />
            </div>
            <p className="text-sm text-ink-muted">
              {detail.published_version === null
                ? t('board.publish.versionNone', { version })
                : t('board.publish.versions', { version, published: detail.published_version })}
            </p>
            {ahead && (
              <p className="text-sm text-ink-muted">{t('board.publish.ahead', { version })}</p>
            )}
          </div>
          <CloseButton onClick={onClose} />
        </header>

        {failed && <FormAlert message={apiErrorText(t, failed.error)} />}
        {rejected && !pending && (
          <div className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            <p className="font-semibold">{t('board.publish.rejected')}</p>
            <p className="break-words whitespace-pre-line">{rejected.decision_note}</p>
          </div>
        )}

        {!isPublic && (
          <Step
            icon={Users}
            title={t('board.publish.internalTitle')}
            body={
              visibility === 'USER_ONLY' && upToDate
                ? t('board.publish.internalDone')
                : t('board.publish.internalBody')
            }
          >
            {!(visibility === 'USER_ONLY' && upToDate) && (
              <Button
                variant="secondary"
                disabled={busy}
                loading={internal.isPending}
                onClick={() => run(internal, t('board.publish.internalSaved'))}
              >
                {visibility === 'USER_ONLY'
                  ? t('board.publish.internalUpdate')
                  : t('board.publish.internalAction')}
              </Button>
            )}
          </Step>
        )}

        {pending && (
          <Step
            icon={Send}
            title={t('board.publish.waitingTitle')}
            body={t('board.publish.waitingBody', {
              version: pending.version_number,
              time: formatWib(pending.requested_at, locale),
            })}
          >
            <Button
              variant="secondary"
              disabled={busy}
              loading={cancel.isPending}
              onClick={() => run(cancel, t('board.publish.cancelled'))}
            >
              {t('board.publish.cancel')}
            </Button>
          </Step>
        )}

        {isPublic && upToDate ? (
          <Step
            icon={Globe}
            title={t('board.publish.publicDoneTitle')}
            body={t('board.publish.publicDone', {
              time: formatWib(detail.published_at, locale),
            })}
          />
        ) : (
          !(pending && pending.version_number === version && !isAdmin) && (
            <Step
              icon={Globe}
              title={isAdmin ? t('board.publish.nowTitle') : t('board.publish.askTitle')}
              body={isAdmin ? t('board.publish.nowBody') : t('board.publish.askBody')}
            >
              {closed.length > 0 ? (
                <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
                  {t('board.publish.closedData', {
                    names: closed.map((d) => inLocale(locale, d.name, d.name_en)).join(', '),
                  })}
                </p>
              ) : (
                <>
                  <TextArea
                    label={t('board.publish.note')}
                    hint={isAdmin ? t('board.publish.noteHintAdmin') : t('board.publish.noteHint')}
                    rows={2}
                    maxLength={500}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                  <Button
                    icon={isAdmin ? Globe : Send}
                    disabled={busy}
                    loading={publish.isPending || request.isPending}
                    onClick={() =>
                      isAdmin
                        ? run(publish, t('board.publish.published'))
                        : run(request, t('board.publish.asked'))
                    }
                  >
                    {isAdmin ? t('board.publish.now') : t('board.publish.ask')}
                  </Button>
                </>
              )}
            </Step>
          )
        )}

        {isPublic && detail.share && (
          <Step
            icon={Link2}
            title={t('board.publish.linkTitle')}
            body={t('board.publish.linkBody')}
          >
            <Button variant="secondary" onClick={() => setSharing(true)}>
              {t('board.publish.link')}
            </Button>
          </Step>
        )}

        {visibility !== 'PRIVATE' && (!isPublic || isAdmin) && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            {isPublic && (
              <Button
                variant="secondary"
                icon={Users}
                disabled={busy}
                onClick={() => setAsking('unpublish')}
              >
                {t('board.publish.unpublish')}
              </Button>
            )}
            <Button
              variant="ghost"
              icon={RotateCcw}
              disabled={busy}
              onClick={() => setAsking('draft')}
            >
              {t('board.publish.toDraft')}
            </Button>
          </div>
        )}
      </Overlay>

      <ConfirmDialog
        open={asking !== null}
        title={
          asking === 'draft' ? t('board.publish.toDraftTitle') : t('board.publish.unpublishTitle')
        }
        body={isPublic ? t('board.publish.offBody') : t('board.publish.toDraftBody')}
        confirmLabel={
          asking === 'draft' ? t('board.publish.toDraft') : t('board.publish.unpublish')
        }
        busy={draft.isPending || internal.isPending}
        onCancel={() => setAsking(null)}
        onConfirm={() =>
          asking === 'draft'
            ? run(draft, t('board.publish.drafted'))
            : run(internal, t('board.publish.unpublished'))
        }
      />
      {detail.share && (
        <ShareDialog
          share={detail.share}
          asAdmin={isAdmin}
          workspaceCode={code}
          open={sharing}
          onClose={() => setSharing(false)}
        />
      )}
    </>
  )
}
