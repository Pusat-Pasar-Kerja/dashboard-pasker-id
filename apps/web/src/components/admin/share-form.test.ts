import { describe, expect, it } from 'vitest'
import { share } from '../../test/samples'
import {
  changesOf,
  dayOf,
  draftOf,
  problemsOf,
  sitesOf,
  stateOf,
  wrongSite,
  type ShareDraft,
} from './share-form'

const TODAY = '2026-12-19'
const edited = (parts: Partial<ShareDraft>, from = share()) => ({ ...draftOf(from), ...parts })

describe('settings of a public link', () => {
  it('sends nothing while nothing has changed', () => {
    for (const link of [
      share(),
      share({ sizing_code: 'RATIO', ratio_width: 4, ratio_height: 3 }),
      share({ sizing_code: 'FIXED', height_px: 640 }),
      share({ allowed_origins: ['https://contoh.test'], locale: 'en', color_mode: 'DARK' }),
      share({ expires_at: '2026-12-31T16:59:59.000Z', max_height_px: 2000 }),
    ]) {
      expect(changesOf(link, draftOf(link), true)).toEqual({})
      expect(problemsOf(link, draftOf(link), true, TODAY)).toEqual([])
    }
  })

  it('sends only the fields that belong to the chosen kind of frame', () => {
    const draft = edited({ sizing: 'RATIO', ratioWidth: '4', ratioHeight: '3', height: '900' })
    expect(changesOf(share(), draft, true)).toEqual({
      sizing_code: 'RATIO',
      ratio_width: 4,
      ratio_height: 3,
    })
  })

  it('sends Muat Semua for an editor too, with any kind of frame', () => {
    expect(changesOf(share(), edited({ fit: 'FIT' }), false)).toEqual({ fit_code: 'FIT' })
    const fixed = share({ sizing_code: 'FIXED', height_px: 640, fit_code: 'FIT' })
    expect(changesOf(fixed, draftOf(fixed), false)).toEqual({})
    expect(changesOf(fixed, edited({ fit: 'SCROLL' }, fixed), false)).toEqual({
      fit_code: 'SCROLL',
    })
  })

  it('never sends for an editor what only an administrator decides', () => {
    const draft = edited({
      active: false,
      listed: false,
      slug: 'nama-lain',
      expires: '2027-01-31',
      ownSites: true,
      sites: 'https://contoh.test',
      color: 'DARK',
    })
    expect(changesOf(share(), draft, false)).toEqual({ color_mode: 'DARK' })
    expect(changesOf(share(), draft, true)).toEqual({
      color_mode: 'DARK',
      is_active: false,
      is_listed: false,
      slug: 'nama-lain',
      expires_at: '2027-01-31',
      allowed_origins: ['https://contoh.test'],
    })
  })

  it('empties an end date and a list of websites again', () => {
    const link = share({
      expires_at: '2026-12-31T16:59:59.000Z',
      allowed_origins: ['https://contoh.test'],
    })
    const draft = edited({ expires: '', ownSites: false }, link)
    expect(changesOf(link, draft, true)).toEqual({ expires_at: null, allowed_origins: null })
  })

  it('names every field that cannot be saved like this', () => {
    expect(
      problemsOf(
        share(),
        edited({ min: '50', max: '30000', slug: 'a b', ownSites: true, expires: '2026-12-18' }),
        true,
        TODAY,
      ),
    ).toEqual(['min', 'max', 'slug', 'sites', 'expires'])
    expect(problemsOf(share(), edited({ min: '900', max: '400' }), true, TODAY)).toEqual(['max'])
    expect(problemsOf(share(), edited({ sizing: 'RATIO', ratioWidth: '' }), true, TODAY)).toEqual([
      'ratio',
    ])
    expect(problemsOf(share(), edited({ sizing: 'FIXED', height: '12.5' }), true, TODAY)).toEqual([
      'height',
    ])
    // The same form in the hands of an editor has no fields about access.
    expect(problemsOf(share(), edited({ slug: 'a b' }), false, TODAY)).toEqual([])
  })

  it('leaves a link alone that ended before today', () => {
    const link = share({ expires_at: '2026-12-01T16:59:59.000Z' })
    expect(problemsOf(link, edited({ color: 'DARK' }, link), true, TODAY)).toEqual([])
  })

  it('reads websites as people write them', () => {
    expect(sitesOf('https://Contoh.test/\nhttps://contoh.test, https://*.contoh.test')).toEqual([
      'https://contoh.test',
      'https://*.contoh.test',
    ])
    expect(wrongSite('https://contoh.test\ncontoh.test')).toBe('contoh.test')
    expect(wrongSite('https://contoh.test')).toBeUndefined()
  })

  it('counts days as in Jakarta', () => {
    expect(dayOf('2026-12-31T16:59:59.000Z')).toBe('2026-12-31')
    expect(dayOf('2026-12-31T17:00:00.000Z')).toBe('2027-01-01')
    expect(dayOf(null)).toBe('')
  })

  it('knows whether a link opens right now', () => {
    const now = Date.parse('2026-12-19T05:00:00.000Z')
    expect(stateOf(share(), now)).toBe('ON')
    expect(stateOf(share({ is_active: false }), now)).toBe('OFF')
    expect(stateOf(share({ expires_at: '2026-12-18T16:59:59.000Z' }), now)).toBe('EXPIRED')
    expect(stateOf(share({ expires_at: '2026-12-19T16:59:59.000Z' }), now)).toBe('ON')
  })
})
