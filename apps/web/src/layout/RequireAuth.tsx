import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { ErrorState } from '../components/ui/States'
import { useCurrentUser } from '../hooks/queries'
import { storeLocale } from '../i18n'
import { useI18n } from '../i18n/use-locale'
import { ApiClientError } from '../services/api-client'
import { FirstLoad } from './FirstLoad'

const TwoFactorRequiredPage = lazy(async () => ({
  default: (await import('../pages/TwoFactorRequiredPage')).TwoFactorRequiredPage,
}))

const heldForTwoFactor = (error: unknown) =>
  error instanceof ApiClientError && error.code === 'TWO_FACTOR_REQUIRED'

/**
 * Sends anonymous visitors to /login (keeping where they wanted to go). UX only - the API
 * rejects every unauthenticated request anyway.
 * After sign-in the language of the profile is the one that counts.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useCurrentUser()
  const location = useLocation()
  const i18n = useI18n()
  const queryClient = useQueryClient()
  const appliedFor = useRef<string | null>(null)

  // An account made administrator while signed in, or a session from before the update: the
  // server holds every request until two-step verification is set up, so ask who this is again.
  useEffect(() => {
    const check = (error: unknown) => {
      if (heldForTwoFactor(error)) void queryClient.invalidateQueries({ queryKey: ['me'] })
    }
    const queries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'error') check(event.action.error)
    })
    const mutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'error') check(event.action.error)
    })
    return () => {
      queries()
      mutations()
    }
  }, [queryClient])

  const user = me.data
  useEffect(() => {
    if (!user || appliedFor.current === user.id) return
    appliedFor.current = user.id
    storeLocale(user.preferred_locale)
    if (i18n.resolvedLanguage !== user.preferred_locale) {
      void i18n.changeLanguage(user.preferred_locale)
    }
  }, [user, i18n])

  // The same calm mark as while the page itself downloads, so a first visit shows one
  // waiting screen and not two different ones.
  if (me.isPending) return <FirstLoad />
  if (me.isError) return <ErrorState error={me.error} onRetry={() => void me.refetch()} />
  if (!user) {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  if (user.two_factor.must_set_up) {
    return (
      <Suspense fallback={<FirstLoad />}>
        <TwoFactorRequiredPage user={user} />
      </Suspense>
    )
  }
  return children
}
