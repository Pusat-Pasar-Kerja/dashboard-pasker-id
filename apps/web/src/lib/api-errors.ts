import { FORMULA_ERRORS, isOneOf } from '@dashboard/shared'
import type { TFunction } from 'i18next'
import texts from '../i18n/locales/id/server.json'
import { ApiClientError } from '../services/api-client'

/**
 * The server answers with short codes ("IN_USE|Dashboard A"); people read a sentence that
 * says what to do next. Anything unknown falls back to a calm general sentence for its error
 * code, so neither a code nor English server text reaches the screen.
 */
type ServerCode = Exclude<keyof typeof texts, 'formula'>

/** Messages of the account part and of the form rules, which are written out in English. */
const SENTENCES: Record<string, ServerCode> = {
  'Current password is incorrect': 'WRONG_PASSWORD',
  'Password must not contain your e-mail name': 'PASSWORD_HAS_EMAIL',
  'Request origin is not allowed.': 'RELOAD',
  'Missing or invalid CSRF token.': 'RELOAD',
  'You do not have permission to perform this action.': 'NO_PERMISSION',
  'Unknown account': 'UNKNOWN_ACCOUNT',
  'Choose a chart': 'CHOOSE_CHART',
  'Choose a field': 'CHOOSE_FIELD',
  'Choose a picture': 'CHOOSE_PICTURE',
  'Wider than the canvas': 'WIDER',
  'Not a web address': 'NOT_WEB_ADDRESS',
}

const isFormulaError = isOneOf(FORMULA_ERRORS)
const isKnown = (code: string): code is ServerCode => code !== 'formula' && code in texts

/** Plain words for one server message or detail code, or null when unknown. */
export function serverText(t: TFunction, message: string | null | undefined): string | null {
  if (!message) return null
  const sentence = SENTENCES[message]
  if (sentence) return t(`server.${sentence}`, { detail: '' })
  const parts = /^([A-Z_]+)(?:\||: )?([\s\S]*)$/.exec(message)
  if (!parts) return null
  const [, code = '', detail = ''] = parts
  // "UNKNOWN_FIELD|12|gaji": a formula problem also says where it is.
  const formula = /^(\d+)\|?([\s\S]*)$/.exec(detail)
  if (isFormulaError(code) && message.includes('|') && formula) {
    return t(`server.formula.${code}`, { detail: formula[2] ?? '' })
  }
  return isKnown(code) ? t(`server.${code}`, { detail }) : null
}

/** User-facing text for a failed request, always in the reader's language. */
export function apiErrorText(t: TFunction, error: unknown): string {
  if (error instanceof ApiClientError) {
    return (
      serverText(t, error.details[0]?.message) ??
      serverText(t, error.message) ??
      t(`errors.${error.code}`)
    )
  }
  return t('errors.INTERNAL_ERROR')
}

/** Field -> server detail (raw) for a 422/409 response; translate with serverText. */
export function apiFieldErrors(error: unknown): Record<string, string> {
  return error instanceof ApiClientError ? error.fieldErrors() : {}
}

/** The first detail code of a failed request, for screens that react to it. */
export function apiErrorCode(error: unknown): string | null {
  const message = error instanceof ApiClientError ? error.details[0]?.message : undefined
  return message?.split('|')[0] ?? null
}
