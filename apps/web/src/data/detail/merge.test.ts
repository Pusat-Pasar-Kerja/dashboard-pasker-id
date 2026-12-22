import { datasetUpdateSchema, type PrepStep } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  firstName,
  planMerges,
  readDismissed,
  rowsAfter,
  shownValues,
  writeDismissed,
} from './merge'
import { draftOf, stepOf } from './steps'

const values = [
  { value: 'JAWA TENGAH', rows: 120 },
  { value: 'Jawa Tengah', rows: 30 },
  { value: 'Bali', rows: 25 },
  { value: 'Jateng', rows: 4 },
]

describe('merges as clean-up steps', () => {
  it('go at the end, without the name itself among the values', () => {
    const before: PrepStep[] = [{ step: 'TRIM', field: 'provinsi' }]
    const planned = planMerges(before, 'provinsi', [
      { values: ['JAWA TENGAH', 'Jawa Tengah', 'Jateng'], into: ' Jawa Tengah ' },
    ])
    expect(planned).toEqual({
      steps: [
        { step: 'TRIM', field: 'provinsi' },
        {
          step: 'MERGE',
          field: 'provinsi',
          into: 'Jawa Tengah',
          values: ['JAWA TENGAH', 'Jateng'],
        },
      ],
    })
    if ('steps' in planned) {
      expect(datasetUpdateSchema.safeParse({ prep_steps: planned.steps }).error).toBeUndefined()
    }
  })

  it('join an earlier merge into the same name when nothing after it touches the column', () => {
    const before: PrepStep[] = [
      { step: 'MERGE', field: 'provinsi', into: 'Jawa Tengah', values: ['JAWA TENGAH'] },
      { step: 'TRIM', field: 'kota' },
    ]
    expect(planMerges(before, 'provinsi', [{ values: ['Jateng'], into: 'Jawa Tengah' }])).toEqual({
      steps: [
        {
          step: 'MERGE',
          field: 'provinsi',
          into: 'Jawa Tengah',
          values: ['JAWA TENGAH', 'Jateng'],
        },
        { step: 'TRIM', field: 'kota' },
      ],
    })
  })

  it('stand on their own after a later step on the same column', () => {
    const before: PrepStep[] = [
      { step: 'MERGE', field: 'provinsi', into: 'Jawa Tengah', values: ['JAWA TENGAH'] },
      { step: 'KEEP', field: 'provinsi', op: 'NOT_IN', values: ['Luar Negeri'] },
    ]
    const planned = planMerges(before, 'provinsi', [{ values: ['Jateng'], into: 'Jawa Tengah' }])
    expect('steps' in planned && planned.steps).toEqual([
      ...before,
      { step: 'MERGE', field: 'provinsi', into: 'Jawa Tengah', values: ['Jateng'] },
    ])
  })

  it('split over steps beyond the most values one step holds', () => {
    const many = Array.from({ length: 501 }, (_, i) => `Desa ${i}`)
    const planned = planMerges([], 'desa', [{ values: many, into: 'Lainnya' }])
    expect(
      'steps' in planned && planned.steps.map((s) => 'values' in s && s.values.length),
    ).toEqual([500, 1])
  })

  it('say what is missing or unclear', () => {
    expect(planMerges([], 'provinsi', [{ values: ['Bali'], into: '  ' }])).toEqual({
      problem: { code: 'NO_NAME' },
    })
    expect(planMerges([], 'provinsi', [{ values: ['Bali'], into: 'x'.repeat(301) }])).toEqual({
      problem: { code: 'TOO_LONG' },
    })
    expect(planMerges([], 'provinsi', [])).toEqual({ problem: { code: 'NOTHING' } })
    expect(planMerges([], 'provinsi', [{ values: ['Bali'], into: 'Bali' }])).toEqual({
      problem: { code: 'NOTHING' },
    })
    expect(
      planMerges([], 'provinsi', [
        { values: ['Jateng', 'JAWA TENGAH'], into: 'Jawa Tengah' },
        { values: ['Jateng'], into: 'JATENG' },
      ]),
    ).toEqual({ problem: { code: 'TWICE', value: 'Jateng' } })
    // Merged away in one and the name of another: which one wins would be a guess.
    expect(
      planMerges([], 'provinsi', [
        { values: ['Jateng'], into: 'JAWA TENGAH' },
        { values: ['JAWA TENGAH'], into: 'Jawa Tengah' },
      ]),
    ).toEqual({ problem: { code: 'TWICE', value: 'JAWA TENGAH' } })
    const full: PrepStep[] = Array.from({ length: 60 }, () => ({ step: 'TRIM', field: 'kota' }))
    expect(planMerges(full, 'provinsi', [{ values: ['Jateng'], into: 'Jawa Tengah' }])).toEqual({
      problem: { code: 'TOO_MANY_STEPS' },
    })
  })
})

describe('the list of values', () => {
  it('finds values however they are written', () => {
    expect(shownValues(values, 'tengah', 'ROWS').map((v) => v.value)).toEqual([
      'JAWA TENGAH',
      'Jawa Tengah',
    ])
    expect(shownValues(values, 'jawa-tengah', 'ROWS')).toHaveLength(2)
    expect(shownValues(values, '', 'NAME').map((v) => v.value)).toEqual([
      'Bali',
      'Jateng',
      'JAWA TENGAH',
      'Jawa Tengah',
    ])
  })

  it('starts with the ticked value with the most rows, and counts the rows after merging', () => {
    expect(firstName(values, new Set(['Jateng', 'Jawa Tengah']))).toBe('Jawa Tengah')
    expect(firstName(values, new Set())).toBe('')
    expect(rowsAfter(values, ['Jateng'], 'Jawa Tengah')).toBe(34)
    expect(rowsAfter(values, ['Jateng'], 'Nama Baru')).toBe(4)
  })
})

describe('suggestions put aside', () => {
  it('are remembered per dataset and column on this device', () => {
    writeDismissed('5', 'provinsi', new Set(['a', 'b']))
    expect([...readDismissed('5', 'provinsi')]).toEqual(['a', 'b'])
    expect(readDismissed('5', 'kota').size).toBe(0)
    expect(readDismissed('6', 'provinsi').size).toBe(0)
    writeDismissed('5', 'provinsi', new Set())
    expect(window.localStorage.length).toBe(0)
  })
})

describe('a merge opened in the list of steps', () => {
  it('keeps values exactly as saved while they are left alone', () => {
    const saved: PrepStep = {
      step: 'MERGE',
      field: 'provinsi',
      into: 'Jawa Tengah',
      values: [' Jateng', 'JAWA\nTENGAH'],
    }
    const draft = draftOf(saved, 1)
    expect(stepOf(draft)).toEqual(saved)
    expect(stepOf({ ...draft, values: `${draft.values}\nJATENG` })).toEqual({
      ...saved,
      values: ['Jateng', 'JAWA', 'TENGAH', 'JATENG'],
    })
  })
})
