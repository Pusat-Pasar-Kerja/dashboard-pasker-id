import type { Locale } from '@dashboard/shared'
import type { i18n } from 'i18next'
import { useContext } from 'react'
import { getI18n, I18nContext, useTranslation } from 'react-i18next'

/** The language on screen right now. */
export function useLocale(): Locale {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'en' ? 'en' : 'id'
}

/**
 * The instance itself, for effects that change the language. The one of `useTranslation` is a
 * new object after every change, so an effect that depends on it would run again and again.
 */
export function useI18n(): i18n {
  return useContext(I18nContext)?.i18n ?? getI18n()
}

/** Names entered twice: the English one when reading in English and it exists. */
export const inLocale = (locale: Locale, id: string, en: string | null | undefined): string =>
  (locale === 'en' && en) || id
