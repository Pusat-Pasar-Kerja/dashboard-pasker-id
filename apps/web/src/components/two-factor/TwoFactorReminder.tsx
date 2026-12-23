import { ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { useCurrentUser } from '../../hooks/queries'
import { readStored, writeStored } from '../../lib/storage'
import { useExitRef } from '../ui/exit'
import { TWO_FACTOR_PATH } from './anchor'

const CLOSED_KEY = 'dp.two-factor-reminder'
/** Accounts that closed it in this browser; a shared computer keeps each one's choice. */
const MAX_CLOSED = 20

const closedAccounts = (): string[] => (readStored(CLOSED_KEY) ?? '').split(',').filter(Boolean)

/**
 * A calm reminder for administrators and editors without two-step verification, above their
 * pages. Closed once, it stays closed in this browser (the owner's choice); the profile, where
 * it is set up, never shows it.
 */
export function TwoFactorReminder() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const user = useCurrentUser().data
  const [closed, setClosed] = useState(closedAccounts)
  const exitRef = useExitRef<HTMLDivElement>()
  if (!user?.two_factor.remind || closed.includes(user.id) || pathname === '/profile') return null
  return (
    <div
      ref={exitRef}
      role="status"
      className="flex animate-fade-in items-start gap-3 border-b border-line bg-brand-50 px-4 py-2 text-sm text-ink sm:items-center sm:px-6 lg:px-8"
    >
      <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-700 sm:mt-0" />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
        <p className="min-w-0 break-words">{t('twoFactor.reminder.body')}</p>
        <Link
          to={TWO_FACTOR_PATH}
          className="inline-flex min-h-11 items-center font-semibold text-brand-700 underline-offset-2 hover:underline"
        >
          {t('twoFactor.reminder.action')}
        </Link>
      </div>
      <button
        type="button"
        onClick={() => {
          const next = [...closedAccounts().filter((id) => id !== user.id), user.id]
          const kept = next.slice(-MAX_CLOSED)
          setClosed(kept)
          writeStored(CLOSED_KEY, kept.join(','))
        }}
        className="-my-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-brand-100"
      >
        <X aria-hidden="true" className="size-4" />
        <span className="sr-only">{t('twoFactor.reminder.close')}</span>
      </button>
    </div>
  )
}
