import { formatWib, type RowRequestDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Button } from '../components/ui/Button'
import { FormAlert } from '../components/ui/Form'
import { BUTTON } from '../components/ui/control'
import { ConfirmDialog } from '../components/ui/Dialog'
import { PageHeader } from '../components/ui/PageHeader'
import { Section } from '../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States'
import { useToast } from '../components/ui/toast-context'
import { RowRequestCard } from '../data/rows/RowRequestCard'
import { refreshRowRequests, useMyRowRequests } from '../data/rows/use-row-requests'
import { useLocale } from '../i18n/use-locale'
import { apiErrorText } from '../lib/api-errors'
import { useDataSource } from '../services/use-data-source'

/** Why a download link came back here instead of saving a file (see the file route). */
const PROBLEMS = ['FILE_GONE', 'NOT_FOUND', 'SIGNED_OUT'] as const

/** "Pengajuan Saya": the files of detail rows this person asked for, and where each stands. */
export function MyRequestsPage() {
  const { t } = useTranslation()
  const requests = useMyRowRequests()
  const [search] = useSearchParams()
  const problem = PROBLEMS.find((code) => code === search.get('galat'))
  return (
    <>
      <PageHeader
        title={t('nav.myRequests')}
        subtitle={t('pages.myRequests.subtitle')}
        // The account opens on the profile, the first page of its menu.
        crumbs={[{ label: t('nav.account'), to: '/profile' }, { label: t('nav.myRequests') }]}
      />
      {problem && (
        <div className="mb-4">
          <FormAlert message={t(`pages.myRequests.problem.${problem}`)} />
        </div>
      )}
      {requests.isPending ? (
        <LoadingState rows={4} />
      ) : requests.isError ? (
        <Section>
          <ErrorState error={requests.error} onRetry={() => void requests.refetch()} />
        </Section>
      ) : requests.data.length === 0 ? (
        <Section>
          <EmptyState
            title={t('pages.myRequests.emptyTitle')}
            description={t('pages.myRequests.empty')}
          />
        </Section>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {requests.data.map((request) => (
            <MyRequest key={request.id} request={request} />
          ))}
        </ul>
      )}
    </>
  )
}

function MyRequest({ request }: { request: RowRequestDto }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const client = useQueryClient()
  const [asking, setAsking] = useState(false)
  const cancel = useMutation({
    mutationFn: () => ds.cancelRowRequest(request.id),
    onSuccess: () => toast.show(t('pages.myRequests.cancelled')),
    // An administrator may have answered first: the list then shows the answer.
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
    onSettled: () => {
      setAsking(false)
      refreshRowRequests(client)
    },
  })
  return (
    <RowRequestCard
      request={request}
      showRequester={false}
      sentence={t(`pages.myRequests.state.${request.status}`, {
        date: formatWib(request.expires_at, locale),
      })}
      actions={
        request.can_download || request.status === 'WAITING' ? (
          <>
            {request.can_download && (
              // A plain link: the browser saves the file without holding it in the page.
              <a
                href={ds.rowRequestFileUrl(request.id)}
                className={`${BUTTON} bg-brand-700 text-white shadow-xs hover:bg-brand-800`}
              >
                <Download aria-hidden="true" className="size-4" />
                {t('pages.myRequests.download')}
              </a>
            )}
            {request.status === 'WAITING' && (
              <Button variant="secondary" icon={Undo2} onClick={() => setAsking(true)}>
                {t('pages.myRequests.cancel')}
              </Button>
            )}
          </>
        ) : null
      }
    >
      <ConfirmDialog
        open={asking}
        title={t('pages.myRequests.cancelTitle')}
        body={t('pages.myRequests.cancelBody')}
        confirmLabel={t('pages.myRequests.cancel')}
        tone="danger"
        busy={cancel.isPending}
        onConfirm={() => cancel.mutate()}
        onCancel={() => setAsking(false)}
      />
    </RowRequestCard>
  )
}
