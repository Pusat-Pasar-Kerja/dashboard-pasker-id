import { withDays, type ChartQueryInput } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { daysOf, type DatasetMeta } from '../src/data/service.js'
import type { EngineData } from '../src/engine/select.js'
import { askOf, dataOf, pairs, withFormula, type Source } from './support/engine.js'

/** Made-up vacancies: when each one ends. */
const ENDS: Source = {
  berakhir: [
    ['2026-01-10', '2026-02-05', '2026-02-28', '2026-03-01', '2026-03-31', '2026-03-31', null],
    'DATE',
  ],
}
const STATUS = "IF([berakhir] >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')"
const byStatus: ChartQueryInput = { dims: [{ field: '9' }], measures: [{ field: null }] }

/** The status column as the server works it out for a question asked on these days. */
function on(days: { TODAY: string; REFERENCE_DATE: string }, text = STATUS): EngineData {
  const data = withFormula(dataOf(ENDS), text)
  const field = data.fields.get('9')
  if (!field?.formula) throw new Error('no formula')
  const fields = new Map(data.fields)
  fields.set('9', {
    ...field,
    formula: { ...field.formula, node: withDays(field.formula.node, days) },
  })
  return { ...data, fields }
}

const meta = (asOf: string | null): Pick<DatasetMeta, 'snapshot'> => ({
  snapshot: {
    id: '1',
    path: 'contoh.bin',
    rows: 7,
    stamp: { as_of: asOf, refreshed_at: null },
  },
})

describe('a status that counts from the reference date', () => {
  it('follows the day it is asked for', () => {
    const atData = on({ TODAY: '2026-12-28', REFERENCE_DATE: '2026-03-01' })
    expect(pairs(askOf(atData, byStatus))).toEqual([
      ['Aktif', 3],
      ['Tidak Aktif', 4],
    ])
    const earlier = on({ TODAY: '2026-12-28', REFERENCE_DATE: '2026-02-01' })
    expect(pairs(askOf(earlier, byStatus))).toEqual([
      ['Aktif', 5],
      ['Tidak Aktif', 2],
    ])
  })

  it('counts days from today', () => {
    const left = on(
      { TODAY: '2026-03-21', REFERENCE_DATE: '2026-03-31' },
      "IF(DAYS_BETWEEN(HARI_INI(), [berakhir]) <= 10, 'Segera Berakhir', 'Masih Lama')",
    )
    // 2026-03-31 is 10 days after the 21st and the other ends are nearer or past; a vacancy
    // without an end date is never near its end.
    expect(pairs(askOf(left, byStatus))).toEqual([
      ['Masih Lama', 1],
      ['Segera Berakhir', 6],
    ])
  })
})

describe('the days of a question', () => {
  // 28 December 2026, half past midnight in WIB, is still the 27th in UTC.
  const now = Date.UTC(2026, 11, 27, 17, 30)

  it('take the date of the data, unless the reader chose today', () => {
    expect(daysOf(meta('2026-12-22'), undefined, now)).toEqual({
      TODAY: '2026-12-28',
      REFERENCE_DATE: '2026-12-22',
    })
    expect(daysOf(meta('2026-12-22'), 'TODAY', now)).toEqual({
      TODAY: '2026-12-28',
      REFERENCE_DATE: '2026-12-28',
    })
  })

  it('take today when the data has no date', () => {
    expect(daysOf(meta(null), undefined, now).REFERENCE_DATE).toBe('2026-12-28')
    expect(daysOf({ snapshot: null }, undefined, now).REFERENCE_DATE).toBe('2026-12-28')
  })
})
