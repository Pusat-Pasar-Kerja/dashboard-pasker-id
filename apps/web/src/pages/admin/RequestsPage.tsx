import { slugSchema, type PublishRequestDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  BadgeCheck,
  CheckCheck,
  CircleX,
  Eye,
  Lock,
  RefreshCw,
  Sparkles,
  Undo2,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { contentPath, KIND_ICON } from '../../components/admin/content-kind'
import { refreshRequests } from '../../components/admin/refresh'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { FormAlert, TextArea, TextField } from '../../components/ui/Form'
import { FormDialog } from '../../components/ui/FormDialog'
import { PageHeader } from '../../components/ui/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { Tabs } from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/toast-context'
import { useAdminSummary, useRequests, useWorkspaces } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import { formatDateTime, formatShortDateTime } from '../../lib/format'
import { spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

/** One answer to a request: the list comes back, so the next one is on screen at once. */
function useDecision(request: PublishRequestDto, onDone: () => void) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      decision: 'APPROVED' | 'REJECTED'
      decision_note?: string
      slug?: string
    }) => ds.decideRequest(request.id, input),
    onSuccess: (waiting, { decision }) => {
      queryClient.setQueryData(['requests', false], waiting)
      refreshRequests(queryClient)
      toast.show(
        t(decision === 'APPROVED' ? 'admin.requests.approved' : 'admin.requests.rejected', {
          title: request.content.title,
        }),
      )
      onDone()
    },
    // Someone else may have answered first, or the data may have been closed again.
    onError: () => void queryClient.invalidateQueries({ queryKey: ['requests'] }),
  })
}

function ApproveDialog({
  request,
  open,
  onClose,
}: {
  request: PublishRequestDto
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [slug, setSlug] = useState('')
  const [note, setNote] = useState('')
  const [slugError, setSlugError] = useState<string>()
  const decide = useDecision(request, onClose)
  const serverSlug = serverText(t, apiFieldErrors(decide.error).slug)

  const submit = () => {
    const address = slug.trim()
    if (address && !slugSchema.safeParse(address).success) {
      setSlugError(t('admin.share.invalid.slug'))
      return
    }
    setSlugError(undefined)
    decide.mutate({
      decision: 'APPROVED',
      ...(note.trim() && { decision_note: note.trim() }),
      ...(address && { slug: address }),
    })
  }

  return (
    <FormDialog
      open={open}
      title={t('admin.requests.approveTitle', { title: request.content.title })}
      description={t(
        request.replaces_public ? 'admin.requests.approveReplaces' : 'admin.requests.approveNew',
        { version: request.version_number },
      )}
      submitLabel={t('admin.requests.approve')}
      busy={decide.isPending}
      onSubmit={submit}
      onCancel={() => {
        decide.reset()
        onClose()
      }}
    >
      {!request.replaces_public && (
        <TextField
          label={t('admin.share.slug')}
          hint={t('admin.requests.slugHint')}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={120}
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          error={slugError ?? serverSlug ?? undefined}
        />
      )}
      <TextArea
        label={t('admin.requests.note')}
        hint={t('admin.requests.noteApproveHint')}
        rows={2}
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <FormAlert message={decide.isError && !serverSlug ? apiErrorText(t, decide.error) : null} />
    </FormDialog>
  )
}

function RejectDialog({
  request,
  open,
  onClose,
}: {
  request: PublishRequestDto
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [note, setNote] = useState('')
  const [missing, setMissing] = useState(false)
  const decide = useDecision(request, onClose)
  return (
    <FormDialog
      open={open}
      title={t('admin.requests.rejectTitle', { title: request.content.title })}
      description={t(
        request.replaces_public
          ? 'admin.requests.rejectBodyReplaces'
          : 'admin.requests.rejectBodyNew',
      )}
      submitLabel={t('admin.requests.reject')}
      busy={decide.isPending}
      onSubmit={() => {
        setMissing(!note.trim())
        if (note.trim()) decide.mutate({ decision: 'REJECTED', decision_note: note.trim() })
      }}
      onCancel={() => {
        decide.reset()
        onClose()
      }}
    >
      <TextArea
        label={t('admin.requests.note')}
        hint={t('admin.requests.noteRejectHint')}
        required
        rows={4}
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        error={missing && !note.trim() ? t('admin.requests.noteRequired') : undefined}
      />
      <FormAlert message={decide.isError ? apiErrorText(t, decide.error) : null} />
    </FormDialog>
  )
}

/** The data that still has to be marked as open, each with a link to where that is done. */
function Blockers({ request }: { request: PublishRequestDto }) {
  const { t } = useTranslation()
  return (
    <div className="rounded-xl border border-warning/30 bg-warning-soft p-3 text-sm">
      <p className="flex items-start gap-2 font-semibold text-warning">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t('admin.requests.blockedTitle')}
      </p>
      <p className="mt-1 text-ink">{t('admin.requests.blockedBody')}</p>
      <ul className="mt-2 space-y-1">
        {request.blocked_by.map((data) => (
          <li key={data.dataset_id} className="flex flex-wrap items-center gap-x-2">
            <Link
              to={`${spacePath(request.content.workspace_code, 'data')}/${data.dataset_id}`}
              className="inline-flex min-h-8 pointer-coarse:min-h-11 items-center font-semibold break-words text-brand-700 underline hover:text-brand-800"
            >
              {data.name || t('admin.requests.deletedData')}
            </Link>
            <span className="text-ink-muted">
              ({t(`data.classification.${data.classification}`)})
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function RequestCard({ request, spaceName }: { request: PublishRequestDto; spaceName: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null)
  const { content } = request
  const Icon = KIND_ICON[content.kind]
  const waiting = request.status_code === 'PENDING'
  const blocked = waiting && request.blocked_by.length > 0
  const time = (iso: string) => (
    <time dateTime={iso} title={formatDateTime(iso, locale)}>
      {formatShortDateTime(iso, locale)}
    </time>
  )

  return (
    <li className="space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold break-words">{content.title}</h2>
          <p className="text-sm break-words text-ink-muted">
            {t(`board.kind.${content.kind}`)} · {spaceName} ·{' '}
            {t('admin.requests.version', { version: request.version_number })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {request.status_code === 'APPROVED' && (
          <Badge tone="success" icon={BadgeCheck} label={t('admin.requests.status.APPROVED')} />
        )}
        {request.status_code === 'REJECTED' && (
          <Badge tone="danger" icon={CircleX} label={t('admin.requests.status.REJECTED')} />
        )}
        {waiting &&
          (request.replaces_public ? (
            <Badge tone="info" icon={RefreshCw} label={t('admin.requests.replaces')} />
          ) : (
            <Badge tone="brand" icon={Sparkles} label={t('admin.requests.first')} />
          ))}
      </div>
      <div className="space-y-2 text-sm">
        <p className="text-ink-muted">
          {t('admin.requests.by', { name: request.requested_by.display_name })} ·{' '}
          {time(request.requested_at)}
        </p>
        {request.request_note && (
          <blockquote className="border-l-4 border-brand-200 pl-3 break-words whitespace-pre-line">
            {request.request_note}
          </blockquote>
        )}
        {request.decided_at && (
          <p className="text-ink-muted">
            {t(
              request.status_code === 'REJECTED'
                ? 'admin.requests.rejectedBy'
                : 'admin.requests.approvedBy',
              { name: request.decided_by?.display_name ?? t('admin.system') },
            )}{' '}
            · {time(request.decided_at)}
          </p>
        )}
        {request.decision_note && (
          <blockquote
            className={`border-l-4 pl-3 break-words whitespace-pre-line ${
              request.status_code === 'REJECTED' ? 'border-danger/40' : 'border-success/40'
            }`}
          >
            {request.decision_note}
          </blockquote>
        )}
      </div>
      {blocked && <Blockers request={request} />}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {waiting && (
          <Button icon={CheckCheck} disabled={blocked} onClick={() => setDialog('approve')}>
            {t('admin.requests.approve')}
          </Button>
        )}
        <ButtonLink
          to={contentPath(content.workspace_code, content.kind, content.id, request.version_number)}
          variant="secondary"
          icon={Eye}
        >
          {t('admin.requests.view', { version: request.version_number })}
        </ButtonLink>
        {waiting && (
          <Button variant="ghost" icon={Undo2} onClick={() => setDialog('reject')}>
            {t('admin.requests.reject')}
          </Button>
        )}
      </div>
      {waiting && (
        <>
          <ApproveDialog
            request={request}
            open={dialog === 'approve'}
            onClose={() => setDialog(null)}
          />
          <RejectDialog
            request={request}
            open={dialog === 'reject'}
            onClose={() => setDialog(null)}
          />
        </>
      )}
    </li>
  )
}

function RequestList({ done }: { done: boolean }) {
  const { t } = useTranslation()
  const requests = useRequests(done)
  const spaces = useWorkspaces()
  if (requests.isPending) return <LoadingState rows={4} />
  if (requests.isError) {
    return <ErrorState error={requests.error} onRetry={() => void requests.refetch()} />
  }
  if (requests.data.length === 0) {
    return (
      <EmptyState
        title={t(done ? 'admin.requests.emptyDoneTitle' : 'admin.requests.emptyTitle')}
        description={t(done ? 'admin.requests.emptyDone' : 'admin.requests.empty')}
      />
    )
  }
  const nameOf = (code: string) =>
    spaces.data?.find((space) => space.workspace_code === code)?.name ?? code
  return (
    <ul className="grid gap-4 xl:grid-cols-2">
      {requests.data.map((request) => (
        <RequestCard
          key={request.id}
          request={request}
          spaceName={nameOf(request.content.workspace_code)}
        />
      ))}
    </ul>
  )
}

/** "Pengajuan Tayang": what editors want to show to the public, waiting for an answer. */
export function RequestsPage() {
  const { t } = useTranslation()
  const summary = useAdminSummary(true)
  const [params, setParams] = useSearchParams()
  const active = params.get('status') === 'selesai' ? 'selesai' : 'menunggu'
  return (
    <>
      <PageHeader
        title={t('nav.requests')}
        subtitle={t('admin.requests.subtitle')}
        // The administration opens on this page: its name needs no link back to it.
        crumbs={[{ label: t('nav.adminSection') }, { label: t('nav.requests') }]}
      />
      <Tabs
        label={t('nav.requests')}
        active={active}
        onChange={(id) => setParams(id === 'selesai' ? { status: id } : {}, { replace: true })}
        tabs={[
          {
            id: 'menunggu',
            label: t('admin.requests.waiting'),
            count: summary.data?.pending_requests,
            content: <RequestList done={false} />,
          },
          {
            id: 'selesai',
            label: t('admin.requests.done'),
            content: <RequestList done />,
          },
        ]}
      />
    </>
  )
}
