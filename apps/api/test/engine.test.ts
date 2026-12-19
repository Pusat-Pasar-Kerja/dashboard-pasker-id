import { parseFormula, querySchema, type ChartQueryInput, type FieldType } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { hideSmallGroups } from '../src/engine/aggregate.js'
import {
  applySteps,
  convert,
  guessRole,
  guessType,
  numberReader,
  privacyOf,
  readDay,
  TextBuilder,
} from '../src/engine/build.js'
import { runQuery } from '../src/engine/query.js'
import { makeSafe, pickRows, rowsPage, safeTable } from '../src/engine/rows.js'
import { QueryProblem, type EngineData, type EngineField } from '../src/engine/select.js'
import {
  cellValue,
  dayText,
  decodeTable,
  encodeTable,
  makeTable,
  type Column,
  type Table,
} from '../src/engine/table.js'

const textColumn = (values: (string | null)[]): Column => {
  const builder = new TextBuilder()
  for (const v of values) builder.push(v)
  return builder.finish()
}
const column = (values: (string | null)[], type: FieldType) =>
  convert(textColumn(values), type).column

/** Made-up vacancies: 8 rows. */
const VACANCIES: Record<string, [(string | null)[], FieldType]> = {
  tanggal: [
    [
      '2026-01-10',
      '2026-01-20',
      '2026-02-05',
      '2026-02-28',
      '2026-03-01',
      '2026-03-31',
      '2026-03-31',
      null,
    ],
    'DATE',
  ],
  provinsi: [
    ['Jawa Barat', 'Bali', 'Jawa Barat', 'Riau', 'Jawa Barat', 'Bali', null, 'Riau'],
    'TEXT',
  ],
  jenis: [['Tetap', 'Tetap', 'Kontrak', 'Kontrak', 'Tetap', 'Kontrak', 'Tetap', 'Tetap'], 'TEXT'],
  formasi: [['10', '5', '20', '1', '30', null, '4', '2'], 'INTEGER'],
  upah: [
    ['5.000.000', '4.000.000', null, '3.500.000', '6.000.000', '4.500.000', null, null],
    'INTEGER',
  ],
}

function build(source: typeof VACANCIES): { table: Table; fields: Map<string, EngineField> } {
  const columns = new Map<string, Column>()
  const fields = new Map<string, EngineField>()
  let rows = 0
  Object.entries(source).forEach(([key, [values, type]], i) => {
    columns.set(key, column(values, type))
    rows = values.length
    const id = String(i + 1)
    fields.set(id, { id, key, label: key, label_en: null, type, format: {}, formula: null })
  })
  return { table: makeTable(rows, columns), fields }
}

const STAMP = { as_of: '2026-03-31', refreshed_at: null }
const data = (source = VACANCIES, people: EngineData['people'] = null): EngineData => ({
  ...build(source),
  people,
  stamp: STAMP,
})
const [DATE, PROVINCE, KIND, OPENINGS, WAGE] = ['1', '2', '3', '4', '5']
const ask = (input: ChartQueryInput, on = data()) => runQuery(on, querySchema.parse(input))
const pairs = (result: ReturnType<typeof ask>) =>
  result.rows.map((r) => [...r.d, ...r.m] as (string | number | null)[])

describe('reading values', () => {
  it('reads Indonesian and English numbers', () => {
    const id = numberReader(['1.234.567', '12,5', 'Rp 3.000'])
    expect(id?.('1.234.567')).toBe(1234567)
    expect(id?.('12,5')).toBe(12.5)
    expect(id?.('Rp 3.000')).toBe(3000)
    const en = numberReader(['1,234.5', '0.75'])
    expect(en?.('1,234.5')).toBe(1234.5)
    expect(numberReader(['1.234', 'abc'])).toBeNull()
    expect(id?.('-')).toBeNull()
  })

  it('reads the ways people write dates', () => {
    const day = (text: string) => {
      const n = readDay(text)
      return n === null ? null : dayText(n)
    }
    expect(day('2026-03-31')).toBe('2026-03-31')
    expect(day('31/03/2026')).toBe('2026-03-31')
    expect(day('31 Maret 2026')).toBe('2026-03-31')
    expect(day('Agustus 2025')).toBe('2025-08-01')
    expect(day('2026-03')).toBe('2026-03-01')
    expect(day('31/02/2026')).toBeNull()
    expect(day('kemarin')).toBeNull()
  })

  it('guesses types, and keeps codes with a leading zero as text', () => {
    expect(guessType(textColumn(['1', '2', null]))).toBe('INTEGER')
    expect(guessType(textColumn(['1,5', '2']))).toBe('DECIMAL')
    expect(guessType(textColumn(['01', '02']))).toBe('TEXT')
    expect(guessType(textColumn(['2026-01-01', '2026-02-01']))).toBe('DATE')
    expect(guessType(textColumn(['2026-01-01 10:20:00']))).toBe('DATETIME')
    expect(guessType(textColumn(['Ya', 'Tidak']))).toBe('BOOLEAN')
    expect(guessRole('jumlah_lowongan', 'INTEGER')).toBe('MEASURE')
    expect(guessRole('tahun', 'INTEGER')).toBe('DIMENSION')
  })

  it('counts values that do not fit the chosen type', () => {
    const { column: numbers, lost } = convert(textColumn(['1', 'dua', '3', '-']), 'INTEGER')
    expect([0, 1, 2, 3].map((i) => cellValue(numbers, i))).toEqual([1, null, 3, null])
    expect(lost).toBe(1)
  })

  it('cleans values in order and joins the ones that become equal', () => {
    const table = makeTable(
      4,
      new Map([['kota', textColumn([' bandung ', 'Bandung', null, 'KOTA BANDUNG'])]]),
    )
    const out = applySteps(table, [
      { step: 'TRIM', field: 'kota' },
      { step: 'CASE', field: 'kota', to: 'TITLE' },
      { step: 'REPLACE', field: 'kota', find: 'Kota Bandung', with: 'Bandung', whole: true },
      { step: 'FILL', field: 'kota', with: 'Tanpa Keterangan' },
    ])
    const kota = out.columns.get('kota') as Column
    expect([0, 1, 2, 3].map((i) => cellValue(kota, i))).toEqual([
      'Bandung',
      'Bandung',
      'Tanpa Keterangan',
      'Bandung',
    ])
    const kept = applySteps(out, [{ step: 'KEEP', field: 'kota', op: 'IN', values: ['Bandung'] }])
    expect(kept.rows).toBe(3)
  })
})

describe('personal data', () => {
  it('stops personal columns by name and by content', () => {
    const plain = textColumn(['a'])
    expect(privacyOf('nik', plain, false)).toBe('PERSONAL')
    expect(privacyOf('email_pencaker', plain, false)).toBe('PERSONAL')
    expect(privacyOf('nama_lengkap', plain, false)).toBe('PERSONAL')
    expect(privacyOf('tanggal_lahir', plain, true)).toBe('PERSONAL')
    for (const key of ['nama_narahubung', 'no_hp', 'nomor_wa', 'first_name', 'pic']) {
      expect(privacyOf(key, plain, false), key).toBe('PERSONAL')
    }
    for (const key of ['nama_perusahaan', 'nama_jabatan', 'nomor_lowongan', 'nama_provinsi']) {
      expect(privacyOf(key, plain, true), key).toBeNull()
    }
    expect(privacyOf('nama', plain, true)).toBe('PERSONAL')
    expect(privacyOf('nama', plain, false)).toBe('DOUBTFUL')
    expect(privacyOf('alamat', plain, true)).toBe('DOUBTFUL')
    expect(privacyOf('provinsi', plain, true)).toBeNull()
    expect(privacyOf('kolom_x', textColumn(['0812345678901', '0813345678901']), true)).toBe(
      'PERSONAL',
    )
    expect(privacyOf('kolom_y', textColumn(['seseorang@contoh.test']), true)).toBe('PERSONAL')
    for (const phone of ['0812-3456-7890', '+62 812 345 6789', '62 813-4567-890']) {
      expect(privacyOf('kolom_z', textColumn([phone]), true), phone).toBe('PERSONAL')
    }
    // Dates, figures and codes look a little like phone numbers too.
    for (const other of ['08-12-2026 10:20', '8.000.000', '2026-08-12', '0801.10.200']) {
      expect(privacyOf('kolom_z', textColumn([other]), true), other).toBeNull()
    }
  })
})

describe('snapshot file', () => {
  it('gives back exactly what was stored', async () => {
    const { table } = data()
    const copy = await decodeTable(await encodeTable(table))
    expect(copy.rows).toBe(table.rows)
    for (const [key, before] of table.columns) {
      const after = copy.columns.get(key) as Column
      for (let i = 0; i < table.rows; i += 1) {
        expect(cellValue(after, i)).toBe(cellValue(before, i))
      }
    }
  })

  it('refuses other files', async () => {
    await expect(decodeTable(Buffer.from('bukan cuplikan'))).rejects.toThrow()
  })
})

describe('questions', () => {
  it('adds up per member and keeps empty names apart', () => {
    const result = ask({ dims: [{ field: PROVINCE }], measures: [{ field: OPENINGS, agg: 'SUM' }] })
    expect(pairs(result)).toEqual([
      ['Bali', 5],
      ['Jawa Barat', 60],
      ['Riau', 3],
      [null, 4],
    ])
    expect(result.totals).toEqual([72])
    expect(result.source_rows).toBe(8)
    expect(result.members).toBe(4)
  })

  it('leaves "no data" empty instead of writing zero', () => {
    const result = ask({
      dims: [{ field: PROVINCE }, { field: KIND }],
      measures: [{ field: WAGE, agg: 'AVG' }, { field: null }],
    })
    const row = result.rows.find((r) => r.d[0] === 'Jawa Barat' && r.d[1] === 'Kontrak')
    expect(row?.m).toEqual([null, 1])
  })

  it('knows every way to total', () => {
    const result = ask({
      measures: [
        { field: OPENINGS, agg: 'MIN' },
        { field: OPENINGS, agg: 'MAX' },
        { field: OPENINGS, agg: 'AVG' },
        { field: OPENINGS, agg: 'MEDIAN' },
        { field: OPENINGS, agg: 'COUNT' },
        { field: PROVINCE, agg: 'COUNT_DISTINCT' },
        { field: null },
      ],
    })
    expect(result.rows[0]?.m).toEqual([1, 30, 72 / 7, 5, 7, 3, 8])
  })

  it('answers an empty selection without rows', () => {
    const result = ask({
      dims: [{ field: PROVINCE }],
      measures: [{ field: null }],
      filters: [{ field: KIND, op: 'IN', values: ['Magang'] }],
    })
    expect(result.rows).toEqual([])
    expect(result.source_rows).toBe(0)
    expect(result.totals).toEqual([null])
  })

  it('groups dates by period, in order of time', () => {
    const result = ask({
      dims: [{ field: DATE, grain: 'MONTH' }],
      measures: [{ field: OPENINGS, agg: 'SUM' }],
      hide_empty: true,
    })
    expect(pairs(result)).toEqual([
      ['2026-01', 15],
      ['2026-02', 21],
      ['2026-03', 34],
    ])
    const days = ask({
      dims: [{ field: DATE, grain: 'DAY_OF_WEEK' }],
      measures: [{ field: null }],
      hide_empty: true,
    })
    // 10 January 2026 was a Saturday, 31 March 2026 a Tuesday.
    expect(pairs(days)).toEqual([
      ['2', 3],
      ['4', 1],
      ['6', 2],
      ['7', 1],
    ])
  })

  it('filters by range, text and the newest periods', () => {
    const count = (filters: ChartQueryInput['filters']) =>
      ask({ measures: [{ field: null }], filters }).rows[0]?.m[0] ?? 0
    expect(count([{ field: DATE, op: 'BETWEEN', from: '2026-02', to: '2026-02' }])).toBe(2)
    expect(count([{ field: DATE, op: 'BETWEEN', from: '2026-02-28' }])).toBe(4)
    expect(count([{ field: DATE, grain: 'MONTH', op: 'LAST', count: 1 }])).toBe(3)
    expect(
      count([
        { field: DATE, grain: 'MONTH', op: 'LAST', count: 1 },
        { field: PROVINCE, op: 'IN', values: ['Riau'] },
      ]),
    ).toBe(1)
    expect(count([{ field: OPENINGS, op: 'GTE', from: 10 }])).toBe(3)
    expect(count([{ field: PROVINCE, op: 'CONTAINS', values: ['jawa'] }])).toBe(3)
    expect(count([{ field: PROVINCE, op: 'IS_NULL' }])).toBe(1)
    expect(count([{ field: PROVINCE, op: 'NOT_IN', values: ['Bali'] }])).toBe(6)
    expect(count([{ field: PROVINCE, op: 'IN', values: [null] }])).toBe(1)
  })

  it('keeps the largest members and joins the rest', () => {
    const result = ask({
      dims: [{ field: PROVINCE }],
      measures: [{ field: OPENINGS, agg: 'SUM' }],
      sort: { by: 'VALUE', dir: 'DESC' },
      limit: { count: 1, other: true },
    })
    expect(result.rows).toEqual([
      { d: ['Jawa Barat'], m: [60] },
      { d: [null], m: [12], o: 1 },
    ])
    expect(result.members).toBe(4)
    const cut = ask({
      dims: [{ field: PROVINCE }],
      measures: [{ field: OPENINGS, agg: 'SUM' }],
      sort: { by: 'VALUE', dir: 'DESC' },
      limit: { count: 2 },
    })
    expect(pairs(cut)).toEqual([
      ['Jawa Barat', 60],
      ['Bali', 5],
    ])
    // The total still speaks about everything that was selected.
    expect(cut.totals).toEqual([72])
  })

  it('averages inside "Lainnya" from the rows, not from the averages', () => {
    const result = ask({
      dims: [{ field: PROVINCE }],
      measures: [{ field: OPENINGS, agg: 'AVG' }],
      sort: { by: 'VALUE', dir: 'DESC' },
      limit: { count: 1, other: true },
    })
    expect(result.rows[1]?.m[0]).toBe((5 + 1 + 4 + 2) / 4)
  })

  it('splits into colours and orders both axes', () => {
    const result = ask({
      dims: [{ field: PROVINCE }],
      series: { field: KIND },
      measures: [{ field: OPENINGS, agg: 'SUM' }],
      sort: { by: 'CUSTOM', order: ['Riau', 'Jawa Barat'] },
      series_sort: { by: 'LABEL', dir: 'DESC' },
      hide_empty: true,
    })
    expect(result.has_series).toBe(true)
    expect(result.rows.map((r) => r.d)).toEqual([
      ['Riau', 'Tetap'],
      ['Riau', 'Kontrak'],
      ['Jawa Barat', 'Tetap'],
      ['Jawa Barat', 'Kontrak'],
      ['Bali', 'Tetap'],
      ['Bali', 'Kontrak'],
    ])
  })

  it('sorts a plain table by a figure', () => {
    const result = ask({
      dims: [{ field: PROVINCE }, { field: KIND }],
      measures: [{ field: OPENINGS, agg: 'SUM' }],
      sort: { by: 'VALUE', dir: 'DESC' },
      hide_empty: true,
    })
    expect(result.rows.map((r) => r.m[0])).toEqual([40, 20, 5, 2, 1, null])
  })

  it('works out shares, running totals and changes', () => {
    const month = { dims: [{ field: DATE, grain: 'MONTH' as const }], hide_empty: true }
    const values = (calc: 'PERCENT_OF_TOTAL' | 'RUNNING_TOTAL' | 'CHANGE' | 'CHANGE_PERCENT') =>
      ask({ ...month, measures: [{ field: OPENINGS, agg: 'SUM', calc }] }).rows.map((r) => r.m[0])
    expect(values('RUNNING_TOTAL')).toEqual([15, 36, 70])
    expect(values('CHANGE')).toEqual([null, 6, 13])
    expect(values('CHANGE_PERCENT')).toEqual([null, 6 / 15, 13 / 21])
    expect(values('PERCENT_OF_TOTAL')).toEqual([15 / 70, 21 / 70, 34 / 70])
    const group = ask({
      dims: [{ field: PROVINCE }],
      series: { field: KIND },
      measures: [{ field: OPENINGS, agg: 'SUM', calc: 'PERCENT_OF_GROUP' }],
      filters: [{ field: PROVINCE, op: 'IN', values: ['Jawa Barat'] }],
    })
    expect(group.rows.map((r) => r.m[0])).toEqual([20 / 60, 40 / 60])
    expect(group.measures[0]?.format).toEqual({ style: 'PERCENT' })
  })

  it('refuses questions that make no sense', () => {
    expect(() => ask({ measures: [{ field: PROVINCE, agg: 'SUM' }] })).toThrow(QueryProblem)
    expect(() => ask({ dims: [{ field: '99' }] })).toThrow(QueryProblem)
    expect(() => ask({ dims: [{ field: PROVINCE, grain: 'YEAR' }] })).toThrow(QueryProblem)
  })
})

describe('formulas', () => {
  const on = data()
  const resolve = (key: string) => {
    const field = [...on.fields.values()].find((f) => f.key === key)
    if (!field) return null
    const type =
      field.type === 'INTEGER' || field.type === 'DECIMAL'
        ? ('number' as const)
        : field.type === 'DATE'
          ? ('date' as const)
          : ('text' as const)
    return { id: field.id, type }
  }
  const withFormula = (text: string): EngineData => {
    const parsed = parseFormula(text, resolve)
    if (!parsed.ok) throw new Error(`${parsed.error} at ${parsed.at}`)
    const fields = new Map(on.fields)
    fields.set('9', {
      id: '9',
      key: 'hitung',
      label: 'Hitung',
      label_en: null,
      type: parsed.type === 'number' ? 'DECIMAL' : 'TEXT',
      format: {},
      formula: { node: parsed.node, aggregate: parsed.aggregate },
    })
    return { ...on, fields }
  }

  it('works per row', () => {
    const kind = withFormula("IF([formasi] >= 10, 'Besar', 'Kecil')")
    expect(pairs(ask({ dims: [{ field: '9' }], measures: [{ field: null }] }, kind))).toEqual([
      ['Besar', 3],
      ['Kecil', 5],
    ])
  })

  it('works on totals per group, with division by nothing left empty', () => {
    const ratio = withFormula('SUM([upah]) / COUNT([upah])')
    const result = ask({ dims: [{ field: PROVINCE }], measures: [{ field: '9' }] }, ratio)
    expect(pairs(result)).toEqual([
      ['Bali', 4_250_000],
      ['Jawa Barat', 5_500_000],
      ['Riau', 3_500_000],
      [null, null],
    ])
    expect(result.measures[0]?.agg).toBe('FORMULA')
    expect(result.measures[0]?.additive).toBe(false)
    expect(() => ask({ dims: [{ field: '9' }] }, ratio)).toThrow(QueryProblem)
  })

  it('reads dates', () => {
    const first = withFormula('COUNT(IF(MONTH([tanggal]) = 3, 1, NULL))')
    expect(ask({ measures: [{ field: '9' }] }, first).rows[0]?.m).toEqual([3])
  })
})

describe('data about people', () => {
  const people = (counts: number[], min = 10) =>
    data(
      {
        jurusan: [['Bisnis', 'Hukum', 'Seni', 'Teknik'].slice(0, counts.length), 'TEXT'],
        orang: [counts.map(String), 'INTEGER'],
      },
      { column: 'orang', min },
    )
  const byMajor = { dims: [{ field: '1' }], measures: [{ field: '2', agg: 'SUM' as const }] }

  it('hides small groups, and one more so the total gives nothing away', () => {
    const result = ask(byMajor, people([500, 40, 4, 80]))
    expect(result.rows).toEqual([
      { d: ['Bisnis'], m: [500] },
      { d: ['Hukum'], m: [null], x: 1 },
      { d: ['Seni'], m: [null], x: 1 },
      { d: ['Teknik'], m: [80] },
    ])
    expect(result.masked).toBe(2)
    expect(result.totals).toEqual([624])
  })

  it('hides everything when the whole selection is too small', () => {
    const result = ask(byMajor, people([3, 2]))
    expect(result.rows.every((r) => r.m[0] === null && r.x === 1)).toBe(true)
    expect(result.totals).toEqual([null])
  })

  it('leaves large groups alone', () => {
    expect(ask(byMajor, people([500, 40, 10])).masked).toBe(0)
  })

  it('protects both directions of a cross table', () => {
    // Rows A B C by columns X Y Z; only A-X is small.
    const sizes = Float64Array.from([4, 50, 60, 70, 80, 90, 100, 110, 120])
    const a = Uint32Array.from([0, 0, 0, 1, 1, 1, 2, 2, 2])
    const b = Uint32Array.from([0, 1, 2, 0, 1, 2, 0, 1, 2])
    const hidden = hideSmallGroups(sizes, [a, b], 10)
    for (const axis of [a, b]) {
      for (let line = 0; line < 3; line += 1) {
        const count = [...hidden].filter((h, g) => h === 1 && axis[g] === line).length
        expect(count).not.toBe(1)
      }
    }
    expect(hidden[0]).toBe(1)
    expect([...hidden].filter(Boolean).length).toBeLessThan(9)
  })

  it('blanks detail rows until nobody stands out, and only counts the rest', () => {
    const rows = [
      ...Array.from({ length: 12 }, () => ['Bandung', 'Teknik']),
      ...Array.from({ length: 6 }, () => ['Cimahi', 'Hukum']),
      ...Array.from({ length: 6 }, () => ['Cimahi', 'Seni']),
      ['Sumedang', 'Musik'],
    ]
    const on = data(
      {
        kota: [rows.map((r) => r[0] as string), 'TEXT'],
        jurusan: [rows.map((r) => r[1] as string), 'TEXT'],
      },
      { column: null, min: 10 },
    )
    const visible = ['kota', 'jurusan']
    const order = ['jurusan', 'kota']
    const safe = makeSafe(on.table, visible, order, { column: null, min: 10 })
    expect(safe.withheld).toBe(1)
    const shown: EngineData = { ...on, table: safeTable(on.table, visible, order, safe) }
    const page = rowsPage(
      shown,
      [...on.fields.values()],
      { filters: [], sort: { field: '1', dir: 'DESC' }, page: 1, pageSize: 100 },
      safe,
    )
    expect(page.total).toBe(24)
    expect(page.withheld).toBe(1)
    expect(page.rows[0]).toEqual(['Cimahi', null])
    expect(page.rows[23]).toEqual(['Bandung', 'Teknik'])
    // What is blank cannot be found with a filter either.
    const found = pickRows(
      shown,
      { filters: [{ field: '2', op: 'IN', values: ['Hukum'] }], sort: null },
      safe,
    )
    expect(found.length).toBe(0)
  })
})

describe('speed', () => {
  it('answers a chart on a million rows well within a second', () => {
    const n = 1_000_000
    const codes = new Uint8Array(n)
    const values = new Float64Array(n)
    for (let i = 0; i < n; i += 1) {
      codes[i] = 1 + (i % 38)
      values[i] = i % 100
    }
    const table = makeTable(
      n,
      new Map<string, Column>([
        [
          'provinsi',
          { kind: 'text', codes, dict: Array.from({ length: 38 }, (_, i) => `Provinsi ${i + 1}`) },
        ],
        ['jumlah', { kind: 'number', values }],
      ]),
    )
    const field = (id: string, key: string, type: FieldType): [string, EngineField] => [
      id,
      { id, key, label: key, label_en: null, type, format: {}, formula: null },
    ]
    const on: EngineData = {
      table,
      fields: new Map([field('1', 'provinsi', 'TEXT'), field('2', 'jumlah', 'INTEGER')]),
      people: null,
      stamp: STAMP,
    }
    const started = performance.now()
    const result = ask(
      {
        dims: [{ field: '1' }],
        measures: [{ field: '2', agg: 'SUM' }],
        sort: { by: 'VALUE', dir: 'DESC' },
        limit: { count: 10, other: true },
      },
      on,
    )
    expect(result.rows).toHaveLength(11)
    expect(performance.now() - started).toBeLessThan(1500)
  })
})
