import { describe, expect, it } from 'vitest'
import type { EngineData } from '../src/engine/select.js'
import { valueCounts, type ValueOptions } from '../src/engine/values.js'
import { dataOf, type Source } from './support/engine.js'

type Groups = [count: number, province: string | null, group: string][]

/** Rows of made-up provinces and a group letter: field '1' is the province, '2' the group. */
const sourceOf = (groups: Groups): Source => {
  const rows = groups.flatMap(([count, province, group]) =>
    Array.from({ length: count }, () => [province, group] as const),
  )
  return {
    provinsi: [rows.map((r) => r[0]), 'TEXT'],
    kelompok: [rows.map((r) => r[1]), 'TEXT'],
  }
}

const plain = (groups: Groups): EngineData => dataOf(sourceOf(groups))
/** One row per person, as in a register of job seekers. */
const people = (groups: Groups): EngineData => dataOf(sourceOf(groups), { column: null, min: 10 })

const options = (extra: Partial<ValueOptions> = {}): ValueOptions => ({
  rules: [],
  everything: false,
  limit: 5000,
  longest: 300,
  ...extra,
})

describe('values of a column', () => {
  it('come with their rows, most rows first, without empty cells', () => {
    const data = plain([
      [3, 'JAWA TENGAH', 'A'],
      [1, 'Jawa Tengah', 'A'],
      [2, 'Bali', 'B'],
      [2, 'Aceh', 'B'],
      [4, null, 'B'],
    ])
    expect(valueCounts(data, '1', options())).toEqual({
      values: [
        { value: 'JAWA TENGAH', rows: 3 },
        { value: 'Aceh', rows: 2 },
        { value: 'Bali', rows: 2 },
        { value: 'Jawa Tengah', rows: 1 },
      ],
      total: 4,
      hidden: 0,
      long: 0,
      revealed: 0,
      // The four rows without a province are counted, not offered.
      blank: 4,
    })
  })

  it('follow the limits on the rows of the person asking', () => {
    const data = plain([
      [3, 'Jawa Tengah', 'A'],
      [2, 'Bali', 'B'],
    ])
    const rules = [{ field: '2', op: 'IN' as const, values: ['B'] }]
    expect(valueCounts(data, '1', options({ rules })).values).toEqual([{ value: 'Bali', rows: 2 }])
  })

  it('stop at the limit and leave out values too long for a step', () => {
    const data = plain([
      [3, 'Jawa Tengah', 'A'],
      [2, 'Bali', 'A'],
      [1, 'Riau', 'A'],
      [1, 'x'.repeat(20), 'A'],
    ])
    const found = valueCounts(data, '1', options({ limit: 2, longest: 12 }))
    expect(found.values.map((v) => v.value)).toEqual(['Jawa Tengah', 'Bali'])
    expect(found.total).toBe(3)
    expect(found.long).toBe(1)
  })
})

describe('values in data about people', () => {
  const data = people([
    [30, 'Jawa Tengah', 'A'],
    [15, 'Jawa Barat', 'A'],
    [3, 'Jawa Tenggah', 'A'],
  ])

  it('hide small groups as the choices of a filter do', () => {
    // "Jawa Tenggah" has 3 people; "Jawa Barat" goes too, or 48 - 30 - 15 would give it away.
    expect(valueCounts(data, '1', options())).toMatchObject({
      values: [{ value: 'Jawa Tengah', rows: 30 }],
      total: 1,
      hidden: 2,
      revealed: 0,
    })
  })

  it('show every value to someone who may open every row, and say how many were revealed', () => {
    expect(valueCounts(data, '1', options({ everything: true }))).toMatchObject({
      values: [
        { value: 'Jawa Tengah', rows: 30 },
        { value: 'Jawa Barat', rows: 15 },
        { value: 'Jawa Tenggah', rows: 3 },
      ],
      hidden: 0,
      revealed: 2,
    })
  })

  it('show nothing when too few people are in all of it', () => {
    const few = people([
      [4, 'Bali', 'A'],
      [3, 'Riau', 'A'],
    ])
    expect(valueCounts(few, '1', options())).toMatchObject({ values: [], total: 0, hidden: 2 })
    // Limits on rows count too: what is left must still be large enough.
    const rules = [{ field: '1', op: 'IN' as const, values: ['Jawa Tenggah'] }]
    expect(valueCounts(data, '1', options({ rules }))).toMatchObject({ values: [], hidden: 1 })
  })
})
