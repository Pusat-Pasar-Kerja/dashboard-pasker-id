import { describe, expect, it } from 'vitest'
import { axisFigure, figuresThatFit, fittingFigure, shortFigure } from './text'

/** The words around a figure follow the language of the page, also where it is short. */
describe('figures on a chart', () => {
  const millions = { decimals: 1, suffix: ' juta', suffix_en: ' million' }

  it('carry the words of the page, and the Indonesian ones where English is left out', () => {
    expect(shortFigure(12.3, millions, 'id')).toBe('12 juta')
    expect(shortFigure(12.3, millions, 'en')).toBe('12 million')
    expect(fittingFigure(12.3, millions, 'id', 500, 12, 'sans-serif')).toBe('12,3 juta')
    expect(fittingFigure(12.3, millions, 'en', 500, 12, 'sans-serif')).toBe('12.3 million')
    expect(axisFigure(20, millions, 'en', { step: 5, high: 40 })).toBe('20 million')
    expect(shortFigure(4_500, { suffix: ' orang' }, 'en')).toBe('4.5k orang')
    expect(shortFigure(4_500, { prefix: 'Rp', prefix_en: 'IDR ' }, 'en')).toBe('IDR 4.5k')
  })

  // Where nothing can be measured, a character is 0.56 of the size: at 12 px, 62 px holds
  // "4 million" (9 characters) but not "0.45 million".
  const tight = 62
  const exact = { decimals: 2, suffix: ' juta', suffix_en: ' million' }

  it('round a single figure further where even the short one does not fit', () => {
    // "1.204.862" is 60 px wide, "1,2 jt" 40 px and "1 jt" 27 px.
    expect(fittingFigure(1_204_862, {}, 'id', 42, 12, 'sans-serif')).toBe('1,2 jt')
    expect(fittingFigure(1_204_862, {}, 'id', 30, 12, 'sans-serif')).toBe('1 jt')
    // "172.800" is 47 px wide and "172,8 rb" wider still; "173 rb" is 40 px.
    expect(fittingFigure(172_800, {}, 'id', 42, 12, 'sans-serif')).toBe('173 rb')
    // A shorter figure that reads zero is untrue: the full one stays, too wide or not.
    expect(fittingFigure(0.45, exact, 'en', tight, 12, 'sans-serif')).toBe('0.45 million')
  })

  it('round a figure to fit, but never into a zero that is not one', () => {
    const fit = (values: (number | null)[]) =>
      figuresThatFit(values, exact, 'en', tight, 12, 'sans-serif')
    expect(fit([4.12, 6.2])).toEqual(['4 million', '6 million'])
    expect(fit([0.45, 1.15])).toBeNull()
    expect(fit([0, null, 1.15])).toEqual(['0 million', '', '1 million'])
    // Words that carry digits do not count as the figure.
    const years = { decimals: 2, suffix: ' (2025)', suffix_en: ' (2025)' }
    expect(figuresThatFit([0.45], years, 'en', 500, 12, 'sans-serif')).toEqual(['0.45 (2025)'])
    expect(figuresThatFit([0.45], years, 'en', 70, 12, 'sans-serif')).toBeNull()
  })

  it('start an axis at a plain zero', () => {
    expect(axisFigure(0, exact, 'en', { step: 0.5, high: 2 })).toBe('0')
    expect(axisFigure(0, { prefix: 'Rp', suffix_en: 'M' }, 'en', { step: 5e6, high: 2e7 })).toBe(
      '0',
    )
    expect(axisFigure(0.5, exact, 'en', { step: 0.5, high: 2 })).toBe('0.5 million')
    expect(axisFigure(0, { style: 'PERCENT' }, 'id', { step: 0.1, high: 0.4 })).toBe('0%')
  })
})
