import { screen } from '@testing-library/react'
import { expect } from 'vitest'

/** What only the source code should show: the key of a missing text, an unfilled value. */
const LEFTOVER =
  /\{\{|\}\}|\$t\(|\*\*|\bundefined\b|\bNaN\b|\[object |\b(?:actions|admin|board|chart|codes|data|editor|fields|filters|form|guide|nav|pages|public|recovery|removal|server|shell|states)\.[a-z]\w*/

const CONTROLS = [
  'button',
  'link',
  'textbox',
  'searchbox',
  'spinbutton',
  'combobox',
  'checkbox',
  'radio',
  'switch',
  'tab',
] as const

/**
 * What holds for every page: complete texts, one main title, a name on everything people can
 * press or fill in, and ids that point to one thing only.
 */
export function expectSoundPage(): void {
  expect(document.body.textContent).not.toMatch(LEFTOVER)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  for (const role of CONTROLS) {
    for (const control of screen.queryAllByRole(role)) expect(control).toHaveAccessibleName()
  }
  const ids = [...document.querySelectorAll('[id]')].map((element) => element.id)
  expect(ids.filter((id, at) => ids.indexOf(id) !== at)).toEqual([])
}
