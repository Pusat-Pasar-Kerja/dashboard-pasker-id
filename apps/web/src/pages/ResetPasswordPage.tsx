import {
  passwordSchema,
  RESET_LINK_PROBLEMS,
  isOneOf,
  type ResetLinkProblem,
} from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, KeyRound, LogIn, Unlink } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { ValidityBar } from '../components/recovery/ValidityBar'
import { Button } from '../components/ui/Button'
import { FormAlert, TextField } from '../components/ui/Form'
import { ErrorState, LoadingState } from '../components/ui/States'
import { usePageTitle } from '../hooks/use-page-title'
import { PublicLayout } from '../layout/PublicLayout'
import { apiErrorCode, apiErrorText, apiFieldErrors, serverText } from '../lib/api-errors'
import { ApiClientError } from '../services/api-client'
import { useDataSource } from '../services/use-data-source'

/** The code travels after "#", so the browser never sends it to a server or another site. */
function tokenFromHash(hash: string): string {
  try {
    return decodeURIComponent(hash.replace(/^#/, '')).trim()
  } catch {
    return ''
  }
}

const isProblem = isOneOf(RESET_LINK_PROBLEMS)
const statusOf = (error: unknown) => (error instanceof ApiClientError ? error.status : 0)
/** Unknown, used or out of date (404), or not even a code (422); anything else may pass. */
const isLinkProblem = (error: unknown) => [404, 422].includes(statusOf(error))
const problemOf = (error: unknown): ResetLinkProblem => {
  const code = apiErrorCode(error)
  return isProblem(code) ? code : 'INVALID'
}

function LinkProblem({ problem }: { problem: ResetLinkProblem }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-4">
      <div role="alert" className="space-y-2 rounded-xl bg-danger-soft p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold text-danger">
          <Unlink aria-hidden="true" className="size-4 shrink-0" />
          {t(`recovery.reset.problem.${problem}`)}
        </p>
        <p>{t('recovery.reset.askAgain')}</p>
      </div>
      <Link
        to="/recover"
        className="inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline"
      >
        {t('recovery.reset.newRequest')}
      </Link>
    </div>
  )
}

/** Opened from a reset link: shows whose account it is and takes a new password. */
export function ResetPasswordPage() {
  const { t } = useTranslation()
  const ds = useDataSource()
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const [token] = useState(() => tokenFromHash(location.hash))
  // Keep the code in memory only: out of the address bar and the browser history.
  useEffect(() => {
    if (location.hash) {
      void navigate({ pathname: location.pathname, search: location.search }, { replace: true })
    }
  }, [location.hash, location.pathname, location.search, navigate])
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})

  const link = useQuery({
    queryKey: ['reset-link', token],
    queryFn: () => ds.checkResetLink(token),
    enabled: token !== '',
    retry: false,
    staleTime: Infinity,
    // A secret does not stay in memory longer than the page that uses it.
    gcTime: 0,
  })

  const reset = useMutation({
    mutationFn: () => ds.resetPassword(token, password),
    // The server signed this account out everywhere, perhaps in this browser too.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['me'] }),
    onError: (error) => {
      const field = apiFieldErrors(error).new_password
      if (field) setErrors({ password: serverText(t, field) ?? t('form.tooShort', { min: 8 }) })
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const next = {
      password: passwordSchema.safeParse(password).success
        ? undefined
        : t('form.tooShort', { min: 8 }),
      confirm: confirm === password ? undefined : t('pages.profile.mismatch'),
    }
    setErrors(next)
    if (!next.password && !next.confirm) reset.mutate()
  }

  // A link for an account that never had a password activates that account.
  const activation = Boolean(link.data?.activation)
  const title = activation ? t('recovery.reset.activationTitle') : t('recovery.reset.title')
  usePageTitle(title)

  return (
    <PublicLayout>
      <div className="space-y-2">
        <h1 className="text-xl font-bold text-brand-800">{title}</h1>
        {activation && <p className="text-ink-muted">{t('recovery.reset.activationIntro')}</p>}
      </div>
      {token === '' && <LinkProblem problem="INVALID" />}
      {token !== '' && link.isPending && <LoadingState rows={2} />}
      {link.isError &&
        (isLinkProblem(link.error) ? (
          <LinkProblem problem={problemOf(link.error)} />
        ) : (
          <ErrorState error={link.error} onRetry={() => void link.refetch()} />
        ))}
      {reset.isSuccess && (
        <div className="animate-fade-in space-y-4">
          <div role="status" className="space-y-2 rounded-xl bg-success-soft p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-success">
              <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
              {activation ? t('recovery.reset.activationDone') : t('recovery.reset.doneTitle')}
            </p>
            <p>
              {activation ? t('recovery.reset.activationDoneBody') : t('recovery.reset.doneBody')}
            </p>
          </div>
          <Link
            to="/login"
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 font-semibold text-white hover:bg-brand-800"
          >
            <LogIn aria-hidden="true" className="size-4" />
            {t('recovery.reset.toLogin')}
          </Link>
        </div>
      )}
      {link.isSuccess &&
        !reset.isSuccess &&
        (statusOf(reset.error) === 404 ? (
          <LinkProblem problem={problemOf(reset.error)} />
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <div className="space-y-1 rounded-xl border border-line bg-canvas p-3 text-sm">
              <p className="text-ink-muted">{t('recovery.reset.account')}</p>
              <p className="font-semibold break-words">{link.data.display_name}</p>
              <p className="break-all">{link.data.email}</p>
            </div>
            <ValidityBar issuedAt={link.data.issued_at} expiresAt={link.data.expires_at} />
            {/* Lets password managers save the new password for the right account. */}
            <input
              type="email"
              name="username"
              autoComplete="username"
              value={link.data.email}
              readOnly
              hidden
            />
            <TextField
              label={t('pages.profile.newPassword')}
              hint={t('pages.profile.passwordHint')}
              type="password"
              name="new-password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
            />
            <TextField
              label={t('pages.profile.confirmPassword')}
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={errors.confirm}
            />
            <FormAlert
              message={reset.isError && !errors.password ? apiErrorText(t, reset.error) : null}
            />
            <Button type="submit" icon={KeyRound} loading={reset.isPending} className="w-full">
              {activation ? t('recovery.reset.activationSubmit') : t('recovery.reset.submit')}
            </Button>
          </form>
        ))}
    </PublicLayout>
  )
}
