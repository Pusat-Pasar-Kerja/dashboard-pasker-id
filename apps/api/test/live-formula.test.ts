import { parseFormula, type FieldType, type PrepStep } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  formulaColumns,
  formulaSql,
  liveId,
  liveWhere,
  type LiveColumn,
} from '../src/data/live-rows.js'
import type { FieldMeta } from '../src/data/service.js'

/** Calculated columns in a table read straight from the source. Made-up columns only. */

const column = (name: string, type: FieldType, index: number, more: Partial<LiveColumn> = {}) => ({
  name,
  key: name,
  label: name,
  type,
  id: liveId(index),
  identity: false,
  ...more,
})
const COLLATION = 'utf8mb4_unicode_ci'
const berakhir = column('tanggal_berakhir_normalized', 'DATE', 0)
const posting = column('tanggal_posting', 'DATETIME', 1)
const jabatan = column('jabatan', 'TEXT', 2, { collation: COLLATION })
const formasi = column('formasi', 'INTEGER', 3)
const nama = column('nama', 'TEXT', 4, { identity: true, collation: COLLATION })
const COLUMNS = [berakhir, posting, jabatan, formasi, nama]

const field = (id: string, key: string, type: FieldType): FieldMeta => ({
  id,
  key,
  label: key,
  label_en: null,
  type,
  format: {},
  formula: null,
  dataset_id: '5',
  description: null,
  description_en: null,
  description_public: false,
  role: 'DIMENSION',
  aggregation: 'NONE',
  formula_text: null,
  is_hidden: false,
})
const PLAIN: FieldMeta[] = [
  field('61', 'tanggal_berakhir_normalized', 'DATE'),
  field('62', 'tanggal_posting', 'DATE'),
  field('63', 'jabatan', 'TEXT'),
  field('64', 'formasi', 'INTEGER'),
  field('65', 'nama', 'TEXT'),
]

/** A dataset with one calculated column, id 70. */
function withFormula(text: string, steps: PrepStep[] = [], people = false) {
  const kind = (type: FieldType) =>
    type === 'INTEGER' || type === 'DECIMAL' ? 'number' : type === 'DATE' ? 'date' : 'text'
  const parsed = parseFormula(text, (key) => {
    const found = PLAIN.find((f) => f.key === key)
    return found ? { id: found.id, type: kind(found.type) } : null
  })
  if (!parsed.ok) throw new Error(`${parsed.error} at ${parsed.at}`)
  const calc: FieldMeta = {
    ...field('70', 'status', parsed.type === 'number' ? 'DECIMAL' : 'TEXT'),
    formula: { node: parsed.node, aggregate: parsed.aggregate },
    formula_text: text,
  }
  return {
    fields: new Map([...PLAIN, calc].map((f) => [f.id, f])),
    prep_steps: steps,
    is_people: people,
    node: parsed.node,
  }
}
const DAYS = { TODAY: '2026-12-28', REFERENCE_DATE: '2026-12-22' }
const STATUS = "IF([tanggal_berakhir_normalized] >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')"

describe('a filter on a calculated status', () => {
  const meta = withFormula(STATUS)

  it('becomes the condition itself, so the source can use its index', () => {
    const active = liveWhere(
      meta,
      COLUMNS,
      [{ field: '70', op: 'IN', values: ['Aktif'] }],
      [],
      DAYS,
    )
    expect(active.sql).toBe('((`tanggal_berakhir_normalized` >= CAST(? AS DATE)))')
    expect(active.values).toEqual(['2026-12-22'])
    expect(active.ignored).toEqual([])

    const ended = liveWhere(
      meta,
      COLUMNS,
      [{ field: '70', op: 'IN', values: ['Tidak Aktif'] }],
      [],
      {
        ...DAYS,
        REFERENCE_DATE: DAYS.TODAY,
      },
    )
    expect(ended.sql).toBe('(NOT COALESCE((`tanggal_berakhir_normalized` >= CAST(? AS DATE)), 0))')
    expect(ended.values).toEqual(['2026-12-28'])
  })

  it('keeps every row for both words, and none for a word it never gives', () => {
    const both = liveWhere(
      meta,
      COLUMNS,
      [{ field: '70', op: 'IN', values: ['Aktif', 'Tidak Aktif'] }],
      [],
      DAYS,
    )
    expect(both.sql).toBe('(1)')
    const other = liveWhere(meta, COLUMNS, [{ field: '70', op: 'IN', values: ['Lain'] }], [], DAYS)
    expect(other.sql).toBe('(0)')
    const notActive = liveWhere(
      meta,
      COLUMNS,
      [{ field: '70', op: 'NOT_IN', values: ['Aktif'] }],
      [],
      DAYS,
    )
    expect(notActive.sql).toBe(
      '(NOT COALESCE((`tanggal_berakhir_normalized` >= CAST(? AS DATE)), 0))',
    )
  })

  it('reaches an administrator limit too, which is never left out', () => {
    const limited = liveWhere(
      meta,
      COLUMNS,
      [],
      [{ field: '70', op: 'IN', values: ['Aktif'] }],
      DAYS,
    )
    expect(limited.sql).toBe('((`tanggal_berakhir_normalized` >= CAST(? AS DATE)))')
  })
})

describe('a formula worked out in SQL', () => {
  const sql = (text: string, steps: PrepStep[] = []) => {
    const meta = withFormula(text, steps)
    return formulaSql(meta.node, meta, COLUMNS)
  }

  it('treats empty words as no value, in the collation of the column', () => {
    const part = sql("CONCAT([jabatan], ' - ', [formasi])")
    expect(part?.sql).toContain('CASE WHEN (`jabatan` IS NULL OR TRIM(`jabatan`) IN (')
    expect(part?.sql).toContain(`? COLLATE ${COLLATION}`)
    expect(part?.sql.startsWith('CONCAT(COALESCE(')).toBe(true)
    expect(part?.values).toContain(' - ')
  })

  it('counts days and divides like the engine', () => {
    expect(sql('DAYS_BETWEEN([tanggal_posting], [tanggal_berakhir_normalized])')?.sql).toBe(
      'DATEDIFF(`tanggal_berakhir_normalized`, DATE(`tanggal_posting`))',
    )
    expect(sql('[formasi] / 0')?.sql).toBe('(`formasi` / NULLIF(0, 0))')
    expect(sql('[formasi] = 3')?.sql).toBe(
      `IF(COALESCE((\`formasi\` <=> 3), 0), ? COLLATE ${COLLATION}, ? COLLATE ${COLLATION})`,
    )
  })

  it('refuses what SQL cannot say the same way', () => {
    // Names and NIK are never worked into a column.
    expect(sql('LEFT([nama], 1)')).toBeNull()
    // Totals belong to charts.
    expect(sql('SUM([formasi])')).toBeNull()
    // A clean-up that changes values cannot be repeated in SQL.
    const merge: PrepStep = { step: 'MERGE', field: 'jabatan', into: 'Guru', values: ['Pengajar'] }
    expect(sql("IF([jabatan] = 'Guru', 1, 0)", [merge])).toBeNull()
    // Tidied spaces can.
    expect(sql('UPPER([jabatan])', [{ step: 'TRIM', field: 'jabatan' }])?.sql).toContain(
      'REGEXP_REPLACE',
    )
  })
})

describe('the calculated columns a table shows', () => {
  it('are worked out per row, with the days of the question', () => {
    const shown = formulaColumns(withFormula(STATUS), COLUMNS, DAYS)
    expect(shown).toHaveLength(1)
    expect(shown[0]?.id).toBe('70')
    expect(shown[0]?.sql?.sql).toBe(
      `IF((\`tanggal_berakhir_normalized\` >= CAST(? AS DATE)), ? COLLATE ${COLLATION}, ? COLLATE ${COLLATION})`,
    )
    expect(shown[0]?.sql?.values).toEqual(['2026-12-22', 'Aktif', 'Tidak Aktif'])
  })

  it('never show for data about people', () => {
    expect(formulaColumns(withFormula(STATUS, [], true), COLUMNS, DAYS)).toEqual([])
  })

  it('leave a source column alone when they are empty and only give it a name', () => {
    // A link that differs on every row stays out of the copy of the data. An empty column with
    // its name lets an editor choose it, and the table reads the links from the source.
    const source = [...COLUMNS, column('status', 'TEXT', 5, { collation: COLLATION })]
    for (const empty of ["''", "' '", "'-'"]) {
      expect(formulaColumns(withFormula(empty), source, DAYS), empty).toEqual([])
    }
    // A filter on it is left out with a notice, rather than answered with no rows at all.
    const filter = { field: '70', op: 'IN' as const, values: ['Aktif'] }
    expect(liveWhere(withFormula("''"), source, [filter], [], DAYS)).toEqual({
      sql: '',
      values: [],
      ignored: ['status'],
    })
    // Without such a source column it shows as it is, and so does a formula that says something.
    expect(formulaColumns(withFormula("''"), COLUMNS, DAYS)).toHaveLength(1)
    expect(formulaColumns(withFormula(STATUS), source, DAYS)).toHaveLength(1)
  })
})
