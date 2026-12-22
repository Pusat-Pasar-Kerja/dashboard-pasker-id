import { formatWib, type RowRequestDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, RotateCw, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { CheckboxField, FormAlert, TextArea } from '../../components/ui/Form'
import { FormDialog } from '../../components/ui/FormDialog'
import { PageHeader } from '../../components/ui/PageHeader'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { RowRequestCard } from '../../data/rows/RowRequestCard'
import { refreshRowRequests, useRowRequests } from '../../data/rows/use-row-requests'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatNumber } from '../../lib/format'
import { ADMIN_HOME } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

/** The server's limit for a note. */
const NOTE_MAX = 300

/** One answer: the lists are asked again, so the next waiting request is on screen at once. */
function useDecision(request: RowRequestDto, onDone: () => void) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const client = useQueryClient()
  const decide = useMutation({
    mutationFn: (input: { approve: boolean; real_identity?: boolean; note?: string }) =>
      ds.decideRowRequest(request.id, input),
    onSuccess: (_, { approve }) => {
      refreshRowRequests(client)
      toast.show(t(approve ? 'admin.rowRequests.approved' : 'admin.rowRequests.rejected'))
      onDone()
    },
  })
  const close = () => {
    // Someone else may have answered first: the list is asked again only once the reason
    // has been read, or the dialog would vanish with it.
    if (decide.isError) refreshRowRequests(client)
    decide.reset()
    onDone()
  }
  return { decide, close }
}

function ApproveDialog({
  request,
  open,
  onClose,
}: {
  request: RowRequestDto
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [real, setReal] = useState(false)
  const { decide, close } = useDecision(request, onClose)
  // Real NIK and names only for level 2 on data about people, and only where the rows are read
  // from a source table that holds them: a copy never does. The server checks it again.
  const canReveal =
    request.level === 'FULL' && request.dataset.is_people && request.has_identity === true
  return (
    <FormDialog
      open={open}
      title={t('admin.rowRequests.approveTitle', { name: request.dataset.name })}
      description={t('admin.rowRequests.approveBody', {
        rows: formatNumber(request.rows, locale),
        person: request.requester.display_name,
      })}
      submitLabel={t('admin.rowRequests.approve')}
      busy={decide.isPending}
      onSubmit={() => decide.mutate({ approve: true, real_identity: canReveal && real })}
      onCancel={() => {
        setReal(false)
        close()
      }}
    >
      {canReveal && (
        <CheckboxField
          label={t('admin.rowRequests.realIdentity')}
          hint={t('admin.rowRequests.realIdentityHint')}
          checked={real}
          onChange={(event) => setReal(event.target.checked)}
        />
      )}
      <FormAlert message={decide.isError ? apiErrorText(t, decide.error) : null} />
    </FormDialog>
  )
}

function RejectDialog({
  request,
  open,
  onClose,
}: {
  request: RowRequestDto
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [note, setNote] = useState('')
  const [missing, setMissing] = useState(false)
  const { decide, close } = useDecision(request, onClose)
  return (
    <FormDialog
      open={open}
      title={t('admin.rowRequests.rejectTitle', { name: request.dataset.name })}
      description={t('admin.rowRequests.rejectBody')}
      submitLabel={t('admin.rowRequests.reject')}
      busy={decide.isPending}
      onSubmit={() => {
        setMissing(!note.trim())
        if (note.trim()) decide.mutate({ approve: false, note: note.trim() })
      }}
      onCancel={close}
    >
      <TextArea
        label={t('admin.rowRequests.note')}
        hint={t('admin.rowRequests.noteHint')}
        required
        rows={4}
        maxLength={NOTE_MAX}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        error={missing && !note.trim() ? t('admin.rowRequests.noteRequired') : undefined}
      />
      <FormAlert message={decide.isError ? apiErrorText(t, decide.error) : null} />
    </FormDialog>
  )
}

function RequestCard({ request }: { request: RowRequestDto }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const client = useQueryClient()
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null)
  const retry = useMutation({
    mutationFn: () => ds.retryRowRequest(request.id),
    onSuccess: () => toast.show(t('admin.rowRequests.retried')),
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
    onSettled: () => refreshRowRequests(client),
  })
  const waiting = request.status === 'WAITING'
  return (
    <RowRequestCard
      request={request}
      showRequester
      sentence={t(`admin.rowRequests.state.${request.status}`, {
        name: request.decided_by?.display_name ?? t('admin.deletedAccount'),
        date: formatWib(request.expires_at, locale),
      })}
      actions={
        waiting ? (
          <>
            <Button icon={CheckCheck} onClick={() => setDialog('approve')}>
              {t('admin.rowRequests.approve')}
            </Button>
            <Button variant="ghost" icon={Undo2} onClick={() => setDialog('reject')}>
              {t('admin.rowRequests.reject')}
            </Button>
          </>
        ) : request.status === 'FAILED' ? (
          <Button
            variant="secondary"
            icon={RotateCw}
            loading={retry.isPending}
            onClick={() => retry.mutate()}
          >
            {t('actions.retry')}
          </Button>
        ) : null
      }
    >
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
    </RowRequestCard>
  )
}

/** "Pengajuan Unduhan": files of detail rows people asked for, the waiting ones first. */
export function RowRequestsPage() {
  const { t } = useTranslation()
  const requests = useRowRequests(false)
  return (
    <>
      <PageHeader
        title={t('nav.rowRequests')}
        subtitle={t('admin.rowRequests.subtitle')}
        crumbs={[{ label: t('nav.adminSection'), to: ADMIN_HOME }, { label: t('nav.rowRequests') }]}
      />
      {requests.isPending ? (
        <LoadingState rows={4} />
      ) : requests.isError ? (
        <Section>
          <ErrorState error={requests.error} onRetry={() => void requests.refetch()} />
        </Section>
      ) : requests.data.length === 0 ? (
        <Section>
          <EmptyState
            title={t('admin.rowRequests.emptyTitle')}
            description={t('admin.rowRequests.empty')}
          />
        </Section>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {requests.data.map((request) => (
            <RequestCard key={request.id} request={request} />
          ))}
        </ul>
      )}
    </>
  )
}
