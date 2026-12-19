import 'i18next'
import type { resources } from './index'

/**
 * Every text, or every list of texts, by its full path: 'actions.save' | …. i18next can work
 * these out from the nested files itself, but with this many texts that is more than the
 * compiler accepts.
 */
type Paths<T, Kind, Before extends string = ''> = {
  [K in keyof T & string]: T[K] extends Kind
    ? `${Before}${K}`
    : T[K] extends string | string[]
      ? never
      : Paths<T[K], Kind, `${Before}${K}.`>
}[keyof T & string]

type Texts = (typeof resources)['id']['common']

// Type-safe translation keys: t('actions.save') is checked at compile time.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    /** For the types only; at run time the dots still lead into the nested files. */
    keySeparator: false
    resources: {
      common: Record<Paths<Texts, string>, string> & Record<Paths<Texts, string[]>, string[]>
    }
  }
}
