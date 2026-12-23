import { emailSchema, type CurrentUser, type TwoFactorChallenge } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Eye, EyeOff, LogIn } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useSearchParams } from 'react-router'
import { SignInCode } from '../components/two-factor/SignInCode'
import { Button } from '../components/ui/Button'
import { CheckboxField, FormAlert, TextField } from '../components/ui/Form'
import { useCurrentUser, usePublicSettings } from '../hooks/queries'
import { usePageTitle } from '../hooks/use-page-title'
import { storeLocale } from '../i18n'
import { PublicSiteLayout } from '../layout/PublicSiteLayout'
import { apiErrorText } from '../lib/api-errors'
import { homeOf } from '../lib/home'
import { safeNext } from '../lib/safe-next'
import { ApiClientError } from '../services/api-client'
import { useDataSource } from '../services/use-data-source'

/** What stays in memory when someone signs in; everything else is asked again as them. */
const KEPT = new Set<unknown>(['me', 'public-settings'])

/** Signed in: the language of the profile, a clean memory, and the page moves on. */
function useEnter() {
  const { i18n } = useTranslation()
  const queryClient = useQueryClient()
  return async (user: CurrentUser) => {
    // The language of the profile first, so the next page never starts in another one.
    await i18n.changeLanguage(user.preferred_locale)
    storeLocale(user.preferred_locale)
    queryClient.removeQueries({ predicate: ({ queryKey }) => !KEPT.has(queryKey[0]) })
    // The page itself moves on as soon as it knows who this is.
    queryClient.setQueryData(['me'], user)
  }
}

function PasswordForm({
  hidden,
  notice,
  onCode,
}: {
  /** The second step is on screen; the e-mail waits here for a new start. */
  hidden: boolean
  /** Why the sign-in starts again (the code step ended). */
  notice: string | null
  onCode: (challenge: TwoFactorChallenge) => void
}) {
  const { t } = useTranslation()
  const publicSettings = usePublicSettings()
  const ds = useDataSource()
  const enter = useEnter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const rememberDays = publicSettings.data?.['auth.remember_days'] ?? 0

  const login = useMutation({
    mutationFn: () => ds.login(email.trim(), password, remember && rememberDays > 0),
    onSuccess: async (answer) => {
      // A code is still needed: the password is not kept for a moment longer than this.
      if ('challenge' in answer) {
        setPassword('')
        return onCode(answer)
      }
      await enter(answer)
    },
    onError: () => setPassword(''),
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const found = {
      email: !email.trim()
        ? t('form.required')
        : emailSchema.safeParse(email).success
          ? undefined
          : t('recovery.request.invalidEmail'),
      password: password ? undefined : t('form.required'),
    }
    setErrors(found)
    if (!found.email && !found.password) login.mutate()
  }

  const status = login.error instanceof ApiClientError ? login.error.status : 0
  const message = !login.isError
    ? login.isPending
      ? null
      : notice
    : status === 401
      ? t('pages.login.invalid')
      : status === 429
        ? t('pages.login.locked')
        : apiErrorText(t, login.error)

  return (
    <form onSubmit={onSubmit} noValidate hidden={hidden} className="mt-6 space-y-4">
      <TextField
        label={t('fields.email')}
        type="email"
        name="email"
        autoComplete="username"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
      />
      <div className="relative">
        <TextField
          label={t('fields.password')}
          type={showPassword ? 'text' : 'password'}
          name="password"
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          className="[&_input]:pr-12"
        />
        <button
          type="button"
          onClick={() => setShowPassword((shown) => !shown)}
          aria-pressed={showPassword}
          className="absolute top-6 right-0 inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:text-brand-700"
        >
          {showPassword ? (
            <EyeOff aria-hidden="true" className="size-4.5" />
          ) : (
            <Eye aria-hidden="true" className="size-4.5" />
          )}
          <span className="sr-only">{t('signIn.showPassword')}</span>
        </button>
      </div>
      {rememberDays > 0 && (
        <CheckboxField
          label={t('pages.login.remember')}
          checked={remember}
          onChange={(event) => setRemember(event.target.checked)}
        />
      )}
      <FormAlert message={message} />
      <Button type="submit" icon={LogIn} loading={login.isPending} className="min-h-12 w-full">
        {t('pages.login.submit')}
      </Button>
      <p className="text-sm text-ink-muted">{t('pages.login.noAccount')}</p>
    </form>
  )
}

const BARS = [46, 62, 38, 78, 58, 90]

/** A small dashboard in the theme's own colours, so it also fits the dark theme. */
function MiniDashboard() {
  return (
    <svg aria-hidden="true" viewBox="0 0 360 236" className="mx-auto w-full max-w-sm">
      <rect
        x="1"
        y="1"
        width="358"
        height="234"
        rx="18"
        strokeWidth="2"
        className="fill-surface stroke-line"
      />
      <rect x="20" y="20" width="96" height="9" rx="4.5" className="fill-brand-800" />
      <rect x="20" y="36" width="148" height="6" rx="3" className="fill-line-strong" />
      <rect x="284" y="18" width="56" height="22" rx="11" className="fill-brand-700" />
      {['fill-brand-600', 'fill-teal-500', 'fill-brand-800'].map((color, index) => (
        <g key={color} transform={`translate(${20 + index * 110} 58)`}>
          <rect width="100" height="44" rx="10" className="fill-brand-50" />
          <rect x="12" y="11" width="44" height="5" rx="2.5" className="fill-line-strong" />
          <rect x="12" y="23" width={64 - index * 10} height="10" rx="5" className={color} />
        </g>
      ))}
      <rect x="20" y="114" width="190" height="102" rx="10" className="fill-brand-50" />
      {BARS.map((height, index) => (
        <rect
          key={index}
          x={36 + index * 28}
          y={206 - height}
          width="16"
          height={height}
          rx="4"
          className={index === BARS.length - 1 ? 'fill-teal-500' : 'fill-brand-500'}
        />
      ))}
      <rect x="220" y="114" width="120" height="102" rx="10" className="fill-brand-50" />
      <circle cx="280" cy="165" r="30" fill="none" strokeWidth="16" className="stroke-brand-200" />
      <circle
        cx="280"
        cy="165"
        r="30"
        fill="none"
        strokeWidth="16"
        strokeDasharray="122 188.5"
        transform="rotate(-90 280 165)"
        className="stroke-brand-600"
      />
      <circle
        cx="280"
        cy="165"
        r="30"
        fill="none"
        strokeWidth="16"
        strokeDasharray="36 188.5"
        transform="rotate(143 280 165)"
        className="stroke-teal-500"
      />
    </svg>
  )
}

/**
 * The sign-in page. Accounts are made by an administrator, so it asks for nothing but the
 * e-mail and the password; whoever is signed in already goes straight on.
 */
export function SignInPage() {
  const { t } = useTranslation()
  const publicSettings = usePublicSettings()
  const me = useCurrentUser()
  const enter = useEnter()
  const [params] = useSearchParams()
  // The second step lives in this page's memory only: a reload starts again from the password.
  const [challenge, setChallenge] = useState<TwoFactorChallenge | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  usePageTitle(t('nav.signIn'))

  if (me.data) return <Navigate to={safeNext(params.get('next')) ?? homeOf(me.data)} replace />

  const siteName = publicSettings.data?.['site.name'] ?? 'DashBoard oleh Pasker ID'
  const support = publicSettings.data?.['site.support_contact']
  const guide = (
    <>
      <BookOpen aria-hidden="true" className="size-4" />
      {t('signIn.welcome.guide')}
    </>
  )

  return (
    <PublicSiteLayout>
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[28px] card-pasker lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <aside className="hidden flex-col justify-between gap-8 bg-gradient-to-br from-brand-50 via-surface to-teal-50 p-10 lg:flex">
          <div>
            <p className="text-sm font-semibold tracking-wide text-teal-700 uppercase">
              {t('signIn.welcome.eyebrow')}
            </p>
            <p className="mt-2 text-3xl font-bold text-brand-800">{t('signIn.welcome.title')}</p>
            <p className="mt-3 text-ink-muted">{t('signIn.welcome.body')}</p>
          </div>
          <MiniDashboard />
          <Link
            to="/panduan#masuk"
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-surface px-4 text-sm font-semibold text-brand-700 shadow-xs ring-1 ring-brand-100 hover:bg-brand-50"
          >
            {guide}
          </Link>
        </aside>

        <section className="p-6 sm:p-10">
          <h1 className="text-2xl font-bold break-words text-brand-800 sm:text-3xl">
            {t('pages.login.titleSite', { name: siteName })}
          </h1>
          {!challenge && <p className="mt-2 text-ink-muted">{t('signIn.intro')}</p>}
          <PasswordForm
            hidden={challenge !== null}
            notice={notice}
            onCode={(next) => {
              setNotice(null)
              setChallenge(next)
            }}
          />
          {challenge && (
            <SignInCode
              challenge={challenge}
              onSignedIn={enter}
              onRestart={(reason) => {
                setNotice(reason)
                setChallenge(null)
              }}
            />
          )}
          <nav
            aria-label={t('recovery.help')}
            className="mt-6 flex flex-wrap gap-x-5 border-t border-line pt-3 text-sm font-semibold text-brand-700"
          >
            <Link to="/recover" className="inline-flex min-h-11 items-center hover:underline">
              {t('recovery.forgotPassword')}
            </Link>
            <Link
              to="/recover?type=email"
              className="inline-flex min-h-11 items-center hover:underline"
            >
              {t('recovery.forgotEmail')}
            </Link>
            <Link
              to="/panduan#masuk"
              className="inline-flex min-h-11 items-center gap-2 hover:underline lg:hidden"
            >
              {guide}
            </Link>
          </nav>
          {support && (
            <p className="mt-2 text-sm break-words whitespace-pre-line text-ink-muted">
              {t('pages.login.support', { contact: support })}
            </p>
          )}
        </section>
      </div>
    </PublicSiteLayout>
  )
}
