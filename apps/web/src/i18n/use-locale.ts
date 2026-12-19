import type { Locale } from '@dashboard/shared'
import { useTranslation } from 'react-i18next'

/** The language on screen right now. */
export function useLocale(): Locale {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'en' ? 'en' : 'id'
}

/** Names entered twice: the English one when reading in English and it exists. */
export const inLocale = (locale: Locale, id: string, en: string | null | undefined): string =>
  (locale === 'en' && en) || id
