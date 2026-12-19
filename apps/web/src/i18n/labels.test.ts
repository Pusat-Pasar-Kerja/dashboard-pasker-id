import { LOCALES } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { resources } from './index'
import { isLabelText, labelCase, localeTexts } from './labels'

/**
 * Short labels (titles, menus, tabs, buttons, field labels, badges, empty-state titles) are
 * written in Title Case (EN) and PUEBI title capitals (ID); sentences keep sentence case.
 */
describe('label capitals', () => {
  it.each(LOCALES)('every %s label is written through titleCase()', (locale) => {
    const wrong = localeTexts(resources[locale].common).flatMap(([path, value]) => {
      const right = labelCase(path, value, locale)
      return right === value ? [] : [`${path}: "${value}" -> "${right}"`]
    })
    expect(wrong).toEqual([])
  })

  it('tells labels from sentences', () => {
    expect(isLabelText('board.publish.link', 'Atur Tautan')).toBe(true)
    expect(isLabelText('actions.copied', 'Tautan disalin.')).toBe(false)
    expect(isLabelText('board.share.linkHint', 'Tautan pendek dan kode QR')).toBe(false)
    expect(isLabelText('admin.shares.views_other', '{{count}} kali dilihat')).toBe(false)
    expect(isLabelText('form.required', 'Wajib diisi')).toBe(false)
    expect(isLabelText('board.list.updated', 'diubah {{time}}')).toBe(false)
  })
})
