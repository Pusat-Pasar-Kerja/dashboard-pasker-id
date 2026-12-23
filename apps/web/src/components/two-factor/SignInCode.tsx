import {
  BACKUP_CODES_LOW,
  readTypedCode,
  type CurrentUser,
  type TwoFactorChallenge,
} from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import { ApiClientError } from '../../services/api-client'
import { useDataSource } from '../../services/use-data-source'
import { Button } from '../ui/Button'
import { FormAlert, TextField } from '../ui/Form'
import { useToast } from '../ui/toast-context'

/**
 * The second step of a sign-in: a code from the authenticator app, or one backup code for
 * someone without their phone. A wrong code may be typed again; when the sign-in has ended
 * (five minutes, five wrong codes), the person starts again from the password.
 */
export function SignInCode({
  challenge,
  onSignedIn,
  onRestart,
}: {
  challenge: TwoFactorChallenge
  onSignedIn: (user: CurrentUser) => Promise<void>
  /** Back to the password, with the reason when the sign-in has ended. */
  onRestart: (reason: string | null) => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const field = useRef<HTMLDivElement>(null)
  const [backup, setBackup] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const focusField = () => field.current?.querySelector('input')?.focus()
  useEffect(focusField, [backup])

  const verify = useMutation({
    mutationFn: (typed: string) => ds.verifyLoginCode(challenge.challenge, typed),
    onSuccess: async ({ user, backup_codes_left: left }) => {
      if (left !== null) {
        toast.show(
          t(
            left <= BACKUP_CODES_LOW
              ? 'twoFactor.signIn.codesLowMessage'
              : 'twoFactor.signIn.codesLeftMessage',
            { count: left },
          ),
        )
      }
      await onSignedIn(user)
    },
    onError: (failure) => {
      const fields = apiFieldErrors(failure)
      if (fields.challenge) return onRestart(serverText(t, fields.challenge))
      if (failure instanceof ApiClientError && failure.status === 429) {
        return onRestart(t('pages.login.locked'))
      }
      if (!fields.code) return
      setError(serverText(t, fields.code) ?? t('twoFactor.code.eitherInvalid'))
      setCode('')
      focusField()
    },
  })
  const fields = apiFieldErrors(verify.error)
  const alert = verify.isError && !fields.code && !fields.challenge

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const typed = readTypedCode(code)
    setError(
      typed ? undefined : t(backup ? 'twoFactor.code.eitherInvalid' : 'twoFactor.code.appInvalid'),
    )
    if (typed) verify.mutate(code.trim())
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 animate-fade-in space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{t('twoFactor.title')}</h2>
        <p className="text-sm text-ink-muted">
          {t(backup ? 'twoFactor.signIn.backupIntro' : 'twoFactor.signIn.intro')}
        </p>
      </div>
      <div ref={field}>
        <TextField
          key={backup ? 'backup' : 'app'}
          label={t(backup ? 'twoFactor.code.backup' : 'twoFactor.code.app')}
          name="code"
          required
          inputMode={backup ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          autoCapitalize={backup ? 'characters' : 'none'}
          spellCheck={false}
          maxLength={40}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          hint={t(backup ? 'twoFactor.code.backupHint' : 'twoFactor.code.appHint')}
          error={error}
          className="[&_input]:font-mono [&_input]:tracking-widest"
        />
      </div>
      <FormAlert message={alert ? apiErrorText(t, verify.error) : null} />
      <Button
        type="submit"
        icon={ShieldCheck}
        loading={verify.isPending}
        className="min-h-12 w-full"
      >
        {t('twoFactor.signIn.submit')}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <button
          type="button"
          onClick={() => {
            setBackup((now) => !now)
            setCode('')
            setError(undefined)
          }}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:underline"
        >
          {t(backup ? 'twoFactor.signIn.useApp' : 'twoFactor.signIn.useBackup')}
        </button>
        <button
          type="button"
          onClick={() => onRestart(null)}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-brand-700 hover:underline"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t('actions.back')}
        </button>
      </div>
    </form>
  )
}
