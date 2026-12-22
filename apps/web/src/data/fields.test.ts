import { datasetUpdateSchema, type PrepStep } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  formatOf,
  formOf,
  NEW_FIELD,
  settled,
  usedInFormulas,
  withField,
  withRole,
} from './detail/field-form'
import { draftOf, moved, newStep, stepOf } from './detail/steps'
import {
  aggregationsFor,
  checkFormula,
  defaultAggregation,
  differences,
  FUNCTIONS,
  functionPattern,
  insertText,
  isTotal,
} from './fields'
import { dataset, field, total } from './test-kit'

const ratio = field({
  id: '53',
  field_key: 'rasio',
  label: 'Rasio',
  field_role: 'MEASURE',
  data_type: 'DECIMAL',
  formula: 'SUM([jumlah]) / COUNT()',
})
const double = field({
  id: '54',
  field_key: 'ganda',
  label: 'Ganda',
  field_role: 'MEASURE',
  data_type: 'INTEGER',
  formula: '[jumlah] * 2',
})

describe('a formula', () => {
  const fields = [field(), total(), ratio, double]

  it('may use columns and other calculated columns', () => {
    expect(checkFormula('[ganda] + 1', fields)).toMatchObject({ ok: true, aggregate: false })
    expect(checkFormula("IF([provinsi] = 'Bali', 1, 0)", fields)).toMatchObject({ type: 'number' })
  })

  it('cannot use itself, an unknown column, or one that already adds up rows', () => {
    expect(checkFormula('[ganda] + 1', fields, 'ganda').ok).toBe(false)
    expect(checkFormula('[tidak_ada] + 1', fields).ok).toBe(false)
    expect(checkFormula('[rasio] + 1', fields).ok).toBe(false)
    expect([ratio, double, total()].map((f) => isTotal(f, fields))).toEqual([true, false, false])
  })

  it('that goes round in a circle is refused', () => {
    const a = field({ id: '1', field_key: 'a', formula: '[b] + 1' })
    const b = field({ id: '2', field_key: 'b', formula: '[a] + 1' })
    expect(checkFormula('[b] + 1', [a, b], 'a').ok).toBe(false)
  })

  it('has an example for every function, readable in both languages', () => {
    const known = [
      total({ field_key: 'kolom', data_type: 'DECIMAL' }),
      total({ field_key: 'column', data_type: 'DECIMAL' }),
      total({ field_key: 'bobot', data_type: 'INTEGER' }),
      total({ field_key: 'weight', data_type: 'INTEGER' }),
      ...['tanggal', 'mulai', 'selesai', 'date', 'start', 'end'].map((key) =>
        field({ field_key: key, data_type: 'DATE' }),
      ),
    ]
    for (const name of FUNCTIONS) {
      for (const locale of ['id', 'en'] as const) {
        const text = functionPattern(name, locale)
        const read = checkFormula(text, known)
        // Only the kind of column may be different; the way it is written has to be right.
        expect([name, read.ok || read.error]).toEqual([name, read.ok ? true : 'TYPE'])
      }
    }
  })

  it('lands where the cursor is, with the first part ready to be replaced', () => {
    const box = document.createElement('textarea')
    document.body.append(box)
    box.value = 'A + B'
    box.setSelectionRange(0, 1)
    let text = ''
    insertText(box, 'SUM([kolom])', (value) => (text = value), true)
    expect(text).toBe('SUM([kolom]) + B')
    expect(box.value.slice(box.selectionStart, box.selectionEnd)).toBe('[kolom]')
    box.remove()
  })
})

describe('the form of a column', () => {
  it('offers only summaries that make sense', () => {
    expect(aggregationsFor('TEXT')).toEqual(['NONE', 'COUNT', 'COUNT_DISTINCT'])
    expect(aggregationsFor('INTEGER')).toContain('MAX')
    expect(defaultAggregation('MEASURE', 'INTEGER')).toBe('SUM')
    expect(defaultAggregation('MEASURE', 'TEXT')).toBe('NONE')
    const form = formOf(total())
    expect(withRole(form, { data_type: 'TEXT' }).default_aggregation).toBe('NONE')
    expect(withRole(form, { field_role: 'DIMENSION' }).default_aggregation).toBe('NONE')
    expect(withRole(form, { data_type: 'DECIMAL' }).default_aggregation).toBe('SUM')
  })

  it('never offers the smallest or largest value of people: that is one person', () => {
    const people = aggregationsFor('INTEGER', { people: true })
    expect(people).not.toContain('MIN')
    expect(people).not.toContain('MAX')
    expect(people).toContain('AVG')
    // One that was chosen before the data were marked stays visible, so it can be changed.
    expect(aggregationsFor('INTEGER', { people: true, now: 'MAX' })).toContain('MAX')
  })

  it('takes type and role from the formula', () => {
    const fields = [total()]
    const sum = checkFormula('SUM([jumlah])', fields)
    expect(settled({ ...NEW_FIELD, field_role: 'DIMENSION' }, sum)).toMatchObject({
      data_type: 'DECIMAL',
      field_role: 'MEASURE',
      default_aggregation: 'NONE',
    })
    const text = checkFormula("IF([jumlah] > 1, 'Banyak', 'Sedikit')", fields)
    expect(settled({ ...NEW_FIELD, field_role: 'DIMENSION' }, text).data_type).toBe('TEXT')
    expect(settled(NEW_FIELD, checkFormula('[', fields))).toBe(NEW_FIELD)
  })

  it('keeps a number format only where it says something', () => {
    expect(formatOf(NEW_FIELD)).toEqual({})
    expect(formatOf({ ...NEW_FIELD, style: 'PERCENT', decimals: '0', suffix: ' orang' })).toEqual({
      style: 'PERCENT',
      decimals: 0,
      suffix: ' orang',
    })
  })

  it('is saved on top of the newest list', () => {
    const newest = dataset({ fields: [field(), total(), double] })
    const changed = withField(newest, '51', { ...formOf(field()), label: ' Nama Provinsi ' })
    expect(changed.map((f) => f.label)).toEqual(['Nama Provinsi', 'Jumlah', 'Ganda'])
    const added = withField(newest, null, { ...NEW_FIELD, label: 'Ganda', formula: ' [jumlah] ' })
    expect(added).toHaveLength(4)
    expect(added[3]).toMatchObject({ field_key: 'ganda_2', formula: '[jumlah]' })
    expect(added[3]).not.toHaveProperty('id')
    expect(datasetUpdateSchema.safeParse({ fields: added }).error).toBeUndefined()
  })

  it('knows which formulas need a column', () => {
    const fields = [field(), total(), ratio, double]
    expect(usedInFormulas(total(), fields).map((f) => f.label)).toEqual(['Rasio', 'Ganda'])
    expect(usedInFormulas(field(), fields)).toEqual([])
  })
})

describe('settings', () => {
  it('are sent only when they differ', () => {
    const before = { name: 'A', note: null as string | null, order: ['x'] }
    expect(differences(before, { ...before, order: ['x'] })).toEqual({})
    expect(differences(before, { name: 'B', note: null, order: [] })).toEqual({
      name: 'B',
      order: [],
    })
  })
})

describe('clean-up steps', () => {
  it('survive being opened and closed', () => {
    const steps: PrepStep[] = [
      { step: 'TRIM', field: 'provinsi' },
      { step: 'CASE', field: 'provinsi', to: 'TITLE' },
      { step: 'REPLACE', field: 'provinsi', find: 'DKI', with: '', whole: false },
      { step: 'FILL', field: 'provinsi', with: 'Lainnya' },
      { step: 'KEEP', field: 'provinsi', op: 'IN', values: ['Bali', 'Riau'] },
      { step: 'KEEP', field: 'provinsi', op: 'NOT_EMPTY', values: [] },
    ]
    const again = steps.map((step, i) => stepOf(draftOf(step, i)))
    expect(again).toEqual(steps)
    expect(datasetUpdateSchema.safeParse({ prep_steps: again }).error).toBeUndefined()
  })

  it('wait until everything is filled in', () => {
    const draft = newStep(1, 'provinsi')
    expect(stepOf({ ...draft, field: '' })).toBeNull()
    expect(stepOf({ ...draft, step: 'REPLACE' })).toBeNull()
    expect(stepOf({ ...draft, step: 'FILL', with: ' ' })).toBeNull()
    expect(stepOf({ ...draft, step: 'KEEP', values: '\n \n' })).toBeNull()
    expect(stepOf({ ...draft, step: 'KEEP', values: 'Bali\n\n Riau \nBali' })).toMatchObject({
      values: ['Bali', 'Riau'],
    })
    const many = Array.from({ length: 201 }, (_, i) => `Kota ${i}`)
    expect(stepOf({ ...draft, step: 'KEEP', values: many.join('\n') })).toBeNull()
    expect(stepOf({ ...draft, step: 'KEEP', values: many.slice(1).join('\n') })).not.toBeNull()
    expect(stepOf({ ...draft, step: 'KEEP', values: 'x'.repeat(301) })).toBeNull()
  })

  it('can change places', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c'])
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b'])
  })
})
