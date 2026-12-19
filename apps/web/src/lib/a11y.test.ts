import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  A11Y_STORAGE_KEY,
  applyA11y,
  COLOR_FILTERS,
  DEFAULT_A11Y,
  readA11y,
  setA11y,
  TEXT_SIZES,
  THEMES,
  type A11ySettings,
} from './a11y'

const root = document.documentElement
const BOOT = readFileSync(resolve(process.cwd(), 'public/a11y-boot.js'), 'utf8')

/** Everything the settings leave on <html>. */
const look = () => ({ fontSize: root.style.fontSize, ...root.dataset })
const clear = () => {
  root.style.fontSize = ''
  for (const name of Object.keys(root.dataset)) delete root.dataset[name]
}
function boot() {
  const script = document.createElement('script')
  script.textContent = BOOT
  document.head.append(script)
  script.remove()
}

const FLAGS = [
  'spacing',
  'readable',
  'underline',
  'guide',
  'bigCursor',
  'hideImages',
  'reduceMotion',
] as const
const ALL_ON: A11ySettings = {
  size: 4,
  theme: 'contrast',
  filter: 'grayscale',
  spacing: true,
  readable: true,
  underline: true,
  guide: true,
  bigCursor: true,
  hideImages: true,
  reduceMotion: true,
}

// A device in dark mode. The app and a script in the page each see their own window object here.
const windows = [window, document.defaultView as Window]
beforeEach(() => {
  for (const view of windows) Object.assign(view, { matchMedia: () => ({ matches: true }) })
})
afterEach(() => {
  for (const view of windows) Reflect.deleteProperty(view, 'matchMedia')
  window.localStorage.clear()
  clear()
  applyA11y(DEFAULT_A11Y)
})

describe('accessibility settings', () => {
  it('are applied to <html>, kept, and taken off again', () => {
    setA11y(ALL_ON)
    expect(look()).toMatchObject({
      fontSize: '140%',
      theme: 'contrast',
      filter: 'grayscale',
      spacing: 'on',
      readable: 'on',
      underline: 'on',
      bigCursor: 'on',
      hideImages: 'on',
      reduceMotion: 'on',
    })
    expect(readA11y()).toEqual(ALL_ON)

    setA11y(DEFAULT_A11Y)
    expect(look()).toEqual({ fontSize: '', theme: 'light' })
    expect(readA11y()).toEqual(DEFAULT_A11Y)
  })

  it.each(['{"size":99,"theme":"neon","filter":"sepia","spacing":"yes"}', '{broken', 'null'])(
    'fall back to the normal look when the stored value is damaged: %s',
    (stored) => {
      window.localStorage.setItem(A11Y_STORAGE_KEY, stored)
      expect(readA11y()).toEqual(DEFAULT_A11Y)
      clear()
      expect(boot).not.toThrow()
    },
  )

  // The boot script runs before the app, so a dark page never flashes white. It is written by
  // hand: every choice must leave the same marks on <html> as the app does.
  it.each<[string, Partial<A11ySettings>]>([
    ...TEXT_SIZES.map((scale, size): [string, Partial<A11ySettings>] => [
      `size ${scale}`,
      { size },
    ]),
    ...THEMES.map((theme): [string, Partial<A11ySettings>] => [`theme ${theme}`, { theme }]),
    ...COLOR_FILTERS.map((filter): [string, Partial<A11ySettings>] => [
      `filter ${filter}`,
      { filter },
    ]),
    ...FLAGS.map((flag): [string, Partial<A11ySettings>] => [flag, { [flag]: true }]),
    ['everything', ALL_ON],
  ])('look the same from the boot script: %s', (_name, patch) => {
    clear()
    setA11y({ ...DEFAULT_A11Y, ...patch })
    const fromApp = look()
    clear()
    boot()
    expect(look()).toEqual(fromApp)
  })
})
