import { LOCALES } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { createI18n, resources } from './index'
import { localeTexts } from './labels'

const TEXTS = {
  id: new Map(localeTexts(resources.id.common)),
  en: new Map(localeTexts(resources.en.common)),
}
/** The values a text is filled with: "{{count}} kolom" needs "count". */
const holes = (text: string) =>
  [...text.matchAll(/\{\{\s*(\w+)[^}]*\}\}/g)]
    .map((match) => match[1])
    .sort()
    .join(', ')

describe('texts in two languages', () => {
  it('have the same keys', () => {
    const missing = (from: Map<string, string>, to: Map<string, string>) =>
      [...from.keys()].filter((key) => !to.has(key))
    expect(missing(TEXTS.id, TEXTS.en)).toEqual([])
    expect(missing(TEXTS.en, TEXTS.id)).toEqual([])
  })

  it.each(LOCALES)('are never empty (%s)', (locale) => {
    const empty = [...TEXTS[locale]].filter(([, text]) => !text.trim()).map(([key]) => key)
    expect(empty).toEqual([])
  })

  it('are filled with the same values', () => {
    const uneven = [...TEXTS.id]
      // "Every hour" needs no number where the other language writes "Setiap 1 Jam".
      .filter(([key]) => !key.endsWith('_one'))
      .filter(([key, text]) => holes(text) !== holes(TEXTS.en.get(key) ?? ''))
      .map(([key, text]) => `${key}: "${text}" / "${TEXTS.en.get(key)}"`)
    expect(uneven).toEqual([])
  })

  it.each(LOCALES)('borrow only texts that exist (%s)', (locale) => {
    const unknown = [...TEXTS[locale]].flatMap(([key, text]) =>
      [...text.matchAll(/\$t\(([^),]+)/g)]
        .map((match) => match[1] as string)
        .filter((borrowed) => !TEXTS[locale].has(borrowed))
        .map((borrowed) => `${key} -> ${borrowed}`),
    )
    expect(unknown).toEqual([])
  })

  it('show a borrowed text as it is written on its own screen, in lists too', () => {
    const { t } = createI18n('id')
    expect(t('guide.topic.open.intro')).toBe(
      `Semua dashboard yang sedang tayang ada di **${t('nav.gallery')}**.`,
    )
    const steps = t('guide.topic.approve.steps', { returnObjects: true })
    expect(steps[0]).toContain(`**${t('nav.requests')}**`)
    expect(steps.join(' ')).not.toContain('$t(')
  })
})
