import { readTypedCode } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import { ApiClientError } from '../../services/api-client'
import { FormAlert, TextField } from '../ui/Form'
import { FormDialog } from '../ui/FormDialog'

/**
 * The password first, then a code from the app or one backup code: what every change to the
 * verification of a signed-in account asks, so a session left open is not enough.
 */
export function CheckDialog<T>({
  title,
  body,
  submitLabel,
  run,
  onDone,
  onCancel,
}: {
  title: string
  body: string
  submitLabel: string
  run: (password: string, code: string) => Promise<T>
  onDone: (answer: T) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<{ password?: string; code?: string }>({})

  const check = useMutation({
    mutationFn: (typed: string) => run(password, typed),
    onSuccess: onDone,
    onError: (error) => {
      const fields = apiFieldErrors(error)
      const text = (message: string | undefined) =>
        message === undefined ? undefined : (serverText(t, message) ?? t('form.invalid'))
      setErrors({ password: text(fields.password), code: text(fields.code) })
      if (fields.password) setPassword('')
      if (fields.code) setCode('')
    },
  })

  const failed = check.error
  const alert =
    failed === null || Object.keys(apiFieldErrors(failed)).length > 0
      ? null
      : failed instanceof ApiClientError && failed.status === 429
        ? t('pages.login.locked')
        : apiErrorText(t, failed)

  function onSubmit() {
    const typed = readTypedCode(code)
    const found = {
      password: password ? undefined : t('form.required'),
      code: typed ? undefined : t('twoFactor.code.eitherInvalid'),
    }
    setErrors(found)
    if (!found.password && typed) check.mutate(code.trim())
  }

  return (
    <FormDialog
      open
      title={title}
      description={body}
      submitLabel={submitLabel}
      busy={check.isPending}
      onSubmit={onSubmit}
      onCancel={onCancel}
    >
      <TextField
        label={t('fields.password')}
        type="password"
        autoComplete="current-password"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={errors.password}
      />
      <TextField
        label={t('twoFactor.code.either')}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        spellCheck={false}
        required
        maxLength={40}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        hint={t('twoFactor.code.eitherHint')}
        error={errors.code}
        className="[&_input]:font-mono [&_input]:tracking-wider"
      />
      <FormAlert message={alert} />
    </FormDialog>
  )
}
