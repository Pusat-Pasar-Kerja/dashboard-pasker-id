import { describe, expect, it } from 'vitest'
import { dashboardStateSchema, filterTargetSchema } from './content.js'
import { affixesOf, formatNumber } from './format.js'
import { grainFits, numberFormatSchema, querySchema } from './query.js'

const valid = (query: unknown) => querySchema.safeParse(query).success

describe('a grain that follows the selection', () => {
  it('is for the categories and colours of a chart only', () => {
    expect(valid({ dims: [{ field: '1', grain: 'AUTO' }] })).toBe(true)
    expect(valid({ dims: [{ field: '1' }], series: { field: '1', grain: 'AUTO' } })).toBe(true)
    expect(valid({ filters: [{ field: '1', grain: 'AUTO', op: 'IN', values: ['2026'] }] })).toBe(
      false,
    )
    expect(filterTargetSchema.safeParse({ dataset: '1', field: '2', grain: 'AUTO' }).success).toBe(
      false,
    )
    const click = (grain: string) =>
      dashboardStateSchema.safeParse({ clicks: { c1: { field: '1', grain, values: ['2026'] } } })
        .success
    expect(click('AUTO')).toBe(false)
    expect(click('YEAR')).toBe(true)
    expect(valid({ dims: [{ field: '1', grain: 'SOMETIMES' }] })).toBe(false)
  })

  it('fits clicks on months and years, and nothing else', () => {
    expect(grainFits('AUTO', 'MONTH')).toBe(true)
    expect(grainFits('AUTO', 'YEAR')).toBe(true)
    expect(grainFits('AUTO', 'QUARTER')).toBe(false)
    expect(grainFits('AUTO', undefined)).toBe(false)
    expect(grainFits('MONTH', 'MONTH')).toBe(true)
    expect(grainFits('MONTH', 'YEAR')).toBe(false)
    expect(grainFits(undefined, undefined)).toBe(true)
  })
})

describe('the words around a figure', () => {
  const millions = { style: 'NUMBER' as const, decimals: 1, suffix: ' juta', suffix_en: ' million' }

  it('are written in the language of the page, and in Indonesian where English is left out', () => {
    expect(formatNumber(12.3, millions, 'id')).toBe('12,3 juta')
    expect(formatNumber(12.3, millions, 'en')).toBe('12.3 million')
    const rupiah = { prefix: 'Rp', suffix: ' rb', prefix_en: 'IDR ' }
    expect(formatNumber(450, rupiah, 'id')).toBe('Rp450 rb')
    expect(formatNumber(450, rupiah, 'en')).toBe('IDR 450 rb')
    expect(affixesOf({ suffix_en: ' people' }, 'id')).toEqual({ prefix: '', suffix: '' })
    expect(affixesOf({ suffix: ' orang', suffix_en: '' }, 'en')).toEqual({
      prefix: '',
      suffix: ' orang',
    })
    // No figure stays "no figure", in every language.
    expect(formatNumber(null, millions, 'en')).toBe('–')
  })

  it('are checked as the Indonesian ones are', () => {
    expect(numberFormatSchema.safeParse(millions).success).toBe(true)
    expect(numberFormatSchema.safeParse({ prefix_en: 'x'.repeat(13) }).success).toBe(false)
    expect(numberFormatSchema.safeParse({ suffix_en: 5 }).success).toBe(false)
    expect(numberFormatSchema.safeParse({ suffix_english: ' million' }).success).toBe(false)
  })
})
