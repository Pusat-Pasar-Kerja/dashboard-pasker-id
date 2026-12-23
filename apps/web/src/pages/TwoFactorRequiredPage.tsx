import type { CurrentUser, TwoFactorCodes } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LogOut, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { BackupCodesPanel } from '../components/two-factor/BackupCodesPanel'
import { SETUP_KEY } from '../components/two-factor/setup-key'
import { SetupFlow } from '../components/two-factor/SetupFlow'
import { Button } from '../components/ui/Button'
import { useToast } from '../components/ui/toast-context'
import { usePageTitle } from '../hooks/use-page-title'
import { PublicSiteLayout } from '../layout/PublicSiteLayout'
import { useDataSource } from '../services/use-data-source'

/**
 * Administrators must have two-step verification. Until they do, this screen stands in for
 * every page; the address stays, so once it is set up the page they opened appears.
 */
export function TwoFactorRequiredPage({ user }: { user: CurrentUser }) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [answer, setAnswer] = useState<TwoFactorCodes | null>(null)
  usePageTitle(t('twoFactor.setUp'))

  const signOut = useMutation({
    mutationFn: () => ds.logout(),
    onSettled: () => {
      queryClient.clear()
      navigate('/login', { replace: true })
    },
  })

  return (
    <PublicSiteLayout>
      <div className="mx-auto max-w-3xl space-y-6 rounded-[28px] p-6 card-pasker sm:p-10">
        <header className="space-y-2">
          <span
            aria-hidden="true"
            className="inline-flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700"
          >
            <ShieldCheck className="size-6" />
          </span>
          <h1 className="text-2xl font-bold break-words text-brand-800 sm:text-3xl">
            {t('twoFactor.setUp')}
          </h1>
          <p className="text-ink-muted">{t('twoFactor.required.intro')}</p>
        </header>
        {answer ? (
          <BackupCodesPanel
            codes={answer.backup_codes}
            account={user.email}
            onDone={() => {
              queryClient.removeQueries({ queryKey: SETUP_KEY })
              // Only now: the page that was asked for takes the place of this one.
              queryClient.setQueryData(['me'], answer.user)
              toast.show(t('twoFactor.turnedOn'))
            }}
          />
        ) : (
          <>
            <SetupFlow onConfirmed={setAnswer} />
            <div className="border-t border-line pt-4">
              <Button
                variant="ghost"
                icon={LogOut}
                loading={signOut.isPending}
                onClick={() => signOut.mutate()}
              >
                {t('shell.signOut')}
              </Button>
            </div>
          </>
        )}
      </div>
    </PublicSiteLayout>
  )
}
