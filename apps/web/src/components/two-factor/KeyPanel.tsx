import { normalizeAppCode, type TwoFactorCodes, type TwoFactorSetup } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { ShieldCheck, Smartphone } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import { useDataSource } from '../../services/use-data-source'
import { QrCode } from '../QrCode'
import { Button } from '../ui/Button'
import { FormAlert, TextField } from '../ui/Form'

/**
 * A new key to scan: the QR code, the same key in groups of four for typing by hand, and the
 * field for the first code. Only a code from the app proves the scan worked, so backup codes
 * are not taken here. `moving`: another phone, while the old one keeps working until now.
 */
export function KeyPanel({
  setup,
  moving = false,
  onConfirmed,
  onCancel,
}: {
  setup: TwoFactorSetup
  moving?: boolean
  onConfirmed: (answer: TwoFactorCodes) => void
  onCancel?: () => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const field = useRef<HTMLDivElement>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()

  const confirm = useMutation({
    mutationFn: (typed: string) => ds.confirmTwoFactor(typed),
    onSuccess: onConfirmed,
    onError: (failure) => {
      const wrong = apiFieldErrors(failure).code
      if (!wrong) return
      setError(serverText(t, wrong) ?? t('twoFactor.code.appInvalid'))
      // The field is emptied and ready: the app shows the next code within seconds.
      setCode('')
      field.current?.querySelector('input')?.focus()
    },
  })
  const alert = confirm.isError && !apiFieldErrors(confirm.error).code

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const typed = normalizeAppCode(code)
    setError(typed ? undefined : t('twoFactor.code.appInvalid'))
    if (typed) confirm.mutate(typed)
  }

  return (
    <div className="grid animate-fade-in gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-start">
      <div className="mx-auto rounded-2xl border border-line bg-white p-3 md:mx-0">
        <QrCode value={setup.uri} size={184} label={t('twoFactor.setup.qr')} />
      </div>
      <div className="min-w-0 space-y-5">
        <div className="space-y-1">
          <h3 className="text-base font-semibold">
            {t(moving ? 'twoFactor.setup.moveTitle' : 'twoFactor.setup.scanTitle')}
          </h3>
          <p className="text-sm text-ink-muted">
            {t(moving ? 'twoFactor.setup.moveBody' : 'twoFactor.setup.scanBody')}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-sm text-ink-muted">{t('twoFactor.setup.keyIntro')}</p>
          <p className="inline-block rounded-lg bg-neutral-soft px-3 py-2 font-mono text-sm font-semibold tracking-wider break-all text-ink select-all">
            <span className="sr-only">{t('twoFactor.setup.key')}: </span>
            {setup.key}
          </p>
        </div>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold">{t('twoFactor.setup.codeTitle')}</h3>
            <p className="text-sm text-ink-muted">{t('twoFactor.setup.codeBody')}</p>
          </div>
          <div ref={field} className="max-w-xs">
            <TextField
              label={t('twoFactor.code.app')}
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              spellCheck={false}
              maxLength={7}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              hint={t('twoFactor.code.appHint')}
              error={error}
              className="[&_input]:font-mono [&_input]:tracking-widest"
            />
          </div>
          <FormAlert message={alert ? apiErrorText(t, confirm.error) : null} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            {onCancel && (
              <Button variant="secondary" onClick={onCancel} disabled={confirm.isPending}>
                {t('actions.cancel')}
              </Button>
            )}
            <Button
              type="submit"
              icon={moving ? Smartphone : ShieldCheck}
              loading={confirm.isPending}
            >
              {t(moving ? 'twoFactor.setup.useNewPhone' : 'twoFactor.setup.turnOn')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
