import { isOneOf, LOCALES, type Locale } from '@dashboard/shared'
import i18next, { type i18n } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { readStored, writeStored } from '../lib/storage'
import enAdmin from './locales/en/admin.json'
import enBoard from './locales/en/board.json'
import enChart from './locales/en/chart.json'
import enCore from './locales/en/core.json'
import enData from './locales/en/data.json'
import enEditor from './locales/en/editor.json'
import enErrors from './locales/en/server.json'
import enGuide from './locales/en/guide.json'
import enPublic from './locales/en/public.json'
import idAdmin from './locales/id/admin.json'
import idBoard from './locales/id/board.json'
import idChart from './locales/id/chart.json'
import idCore from './locales/id/core.json'
import idData from './locales/id/data.json'
import idEditor from './locales/id/editor.json'
import idErrors from './locales/id/server.json'
import idGuide from './locales/id/guide.json'
import idPublic from './locales/id/public.json'

/** One file per part of the site, one namespace for the screens: t('board.save'). */
export const resources = {
  id: {
    common: {
      ...idCore,
      server: idErrors,
      admin: idAdmin,
      board: idBoard,
      chart: idChart,
      data: idData,
      editor: idEditor,
      guide: idGuide,
      public: idPublic,
    },
  },
  en: {
    common: {
      ...enCore,
      server: enErrors,
      admin: enAdmin,
      board: enBoard,
      chart: enChart,
      data: enData,
      editor: enEditor,
      guide: enGuide,
      public: enPublic,
    },
  },
} as const

const STORAGE_KEY = 'dp.locale'
const isLocale = isOneOf(LOCALES)

/** Language chosen on this device; once signed in the profile decides (RequireAuth). */
export function readStoredLocale(): Locale | null {
  const value = readStored(STORAGE_KEY)
  return isLocale(value) ? value : null
}

export const storeLocale = (locale: Locale): void => writeStored(STORAGE_KEY, locale)

export function createI18n(initialLocale: Locale): i18n {
  const instance = i18next.createInstance()
  void instance.use(initReactI18next).init({
    resources,
    lng: initialLocale,
    fallbackLng: 'id',
    supportedLngs: [...LOCALES],
    defaultNS: 'common',
    ns: ['common'],
    interpolation: { escapeValue: false }, // React already escapes output.
    returnNull: false,
    initAsync: false,
    showSupportNotice: false,
  })
  instance.on('languageChanged', (lng) => {
    document.documentElement.lang = lng
  })
  document.documentElement.lang = initialLocale
  return instance
}
