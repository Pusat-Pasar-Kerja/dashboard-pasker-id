import { describe, expect, it } from 'vitest'
import { labelCase, localeTexts } from '../i18n/labels'
import en from '../i18n/locales/en/data.json'
import id from '../i18n/locales/id/data.json'

const TEXTS = { id: localeTexts(id), en: localeTexts(en) }
const holes = (text: string) => (text.match(/\{\{\w+\}\}/g) ?? []).sort()

describe('texts of the data screens', () => {
  it('exist in both languages', () => {
    expect(TEXTS.en.map(([key]) => key)).toEqual(TEXTS.id.map(([key]) => key))
    expect([...TEXTS.id, ...TEXTS.en].filter(([, text]) => !text.trim())).toEqual([])
  })

  it('are filled with the same values', () => {
    const english = new Map(TEXTS.en)
    // "Every minute" needs no number where the other language writes one.
    const uneven = TEXTS.id.filter(
      ([key, text]) =>
        !key.endsWith('_one') && `${holes(text)}` !== `${holes(english.get(key) ?? '')}`,
    )
    expect(uneven).toEqual([])
  })

  it.each(['id', 'en'] as const)('write labels with title capitals (%s)', (locale) => {
    const wrong = TEXTS[locale].flatMap(([key, text]) => {
      const right = labelCase(key, text, locale)
      return right === text ? [] : [`${key}: ${text} -> ${right}`]
    })
    expect(wrong).toEqual([])
  })
})
