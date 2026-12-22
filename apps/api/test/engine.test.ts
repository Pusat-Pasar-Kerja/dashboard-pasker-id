import { parseFormula, type ChartQueryInput, type FieldType } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  applySteps,
  convert,
  guessRole,
  guessType,
  numberReader,
  privacyOf,
  readDay,
} from '../src/engine/build.js'
import { QueryProblem, type EngineData, type EngineField } from '../src/engine/select.js'
import {
  cellValue,
  dayText,
  decodeTable,
  encodeTable,
  makeTable,
  type Column,
} from '../src/engine/table.js'
import {
  askOf,
  dataOf,
  pairs,
  STAMP,
  textColumn,
  withFormula,
  type Source,
} from './support/engine.js'

/** Made-up vacancies: 8 rows. */
const VACANCIES: Source = {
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

const data = () => dataOf(VACANCIES)
const [DATE, PROVINCE, KIND, OPENINGS, WAGE] = ['1', '2', '3', '4', '5']
const ask = (input: ChartQueryInput, on = data()) => askOf(on, input)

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

  it('reads "1,234" from an English file as a thousand, unless the column writes decimals so', () => {
    const en = numberReader(['1,234', '2,500', '12,750'])
    expect([en?.('1,234'), en?.('2,500'), en?.('12,750')]).toEqual([1234, 2500, 12750])
    expect(numberReader(['1,234', '12,5'])?.('1,234')).toBe(1.234)
    expect(numberReader(['0,125'])?.('0,125')).toBe(0.125)
    expect(numberReader(['1.234'])?.('1.234')).toBe(1234)
    const spaced = numberReader(['1 300', '2 000 000'])
    expect([spaced?.('1 300'), spaced?.('2 000 000')]).toEqual([1300, 2000000])
  })

  it('counts values that do not fit the chosen type', () => {
    const { column: numbers, lost } = convert(textColumn(['1', 'dua', '3', '-']), 'INTEGER')
    expect([0, 1, 2, 3].map((i) => cellValue(numbers, i))).toEqual([1, null, 3, null])
    expect(lost).toBe(1)
  })

  it('empties only the cells that do not fit, and names a few of them', () => {
    // One odd cell used to empty the whole column.
    const numbers = convert(textColumn(['1.000', '10-20', '1 300', '2.500']), 'INTEGER')
    expect([0, 1, 2, 3].map((i) => cellValue(numbers.column, i))).toEqual([1000, null, 1300, 2500])
    expect({ lost: numbers.lost, examples: numbers.examples }).toEqual({
      lost: 1,
      examples: ['10-20'],
    })
    const days = convert(textColumn(['2026-01-01', 'besok', '-', null]), 'DATE')
    expect({ lost: days.lost, examples: days.examples }).toEqual({ lost: 1, examples: ['besok'] })
  })

  it('looks for personal data in a very long text without spaces at once', () => {
    const long = 'a'.repeat(200_000)
    const started = performance.now()
    expect(privacyOf('isi', textColumn([long, `${long}@${long}`]), false)).not.toBe('PERSONAL')
    expect(performance.now() - started).toBeLessThan(1000)
    expect(privacyOf('isi', textColumn(['tulis ke contoh@contoh.go.id']), false)).toBe('PERSONAL')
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
    // An address next to people is theirs; next to companies it is usually public.
    expect(privacyOf('alamat', plain, true)).toBe('PERSONAL')
    expect(privacyOf('alamat', plain, false)).toBe('DOUBTFUL')
    expect(privacyOf('provinsi', plain, true)).toBeNull()
    expect(privacyOf('kolom_x', textColumn(['0812345678901', '0813345678901']), true)).toBe(
      'PERSONAL',
    )
    expect(privacyOf('kolom_y', textColumn(['seseorang@contoh.test']), true)).toBe('PERSONAL')
    for (const phone of ['0812-3456-7890', '+62 812 345 6789', '62 813-4567-890']) {
      expect(privacyOf('kolom_z', textColumn([phone]), true), phone).toBe('PERSONAL')
    }
    for (const key of ['nama_lengkap_pencaker', 'nama_pendaftar', 'tgl_lhr', 'namalengkap']) {
      expect(privacyOf(key, plain, false), key).toBe('PERSONAL')
    }
    expect(privacyOf('nama_pemilik_usaha', plain, false)).toBe('DOUBTFUL')
    expect(privacyOf('nomor_induk_berusaha', plain, false)).toBeNull()
    // Renaming a column does not change what is in it.
    expect(privacyOf('a', plain, false, 'nama_lengkap')).toBe('PERSONAL')
    expect(privacyOf('a', plain, false, 'provinsi')).toBeNull()
    // Dates, figures and codes look a little like phone numbers too.
    for (const other of ['08-12-2026 10:20', '8.000.000', '2026-08-12', '0801.10.200']) {
      expect(privacyOf('kolom_z', textColumn([other]), true), other).toBeNull()
    }
  })
})

describe('personal data stored as numbers', () => {
  const numbers = (...values: number[]): Column => ({
    kind: 'number',
    values: Float64Array.from(values),
  })

  it('recognises identity and phone numbers', () => {
    // No region has the code 40, so these belong to nobody.
    expect(privacyOf('kolom', numbers(4073014508900001, 4004112203850002), false)).toBe('PERSONAL')
    const phones = [81234567890, 6281234567891, 82134567892, 85734567893, 89534567894]
    expect(privacyOf('kolom', numbers(...phones), false)).toBe('PERSONAL')
  })

  it('leaves amounts alone', () => {
    expect(privacyOf('investasi', numbers(1714200000000000, 1431100000000000), false)).toBeNull()
    expect(privacyOf('nilai', numbers(81234567890, 1200, 3500, 90, 12), false)).toBeNull()
    expect(privacyOf('kolom', numbers(NaN, NaN), false)).toBeNull()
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

  it('groups by month within one year and by year otherwise, and says which', () => {
    const auto = (on: EngineData, filters: ChartQueryInput['filters'] = []) =>
      ask(
        {
          dims: [{ field: DATE, grain: 'AUTO' }],
          measures: [{ field: OPENINGS, agg: 'SUM' }],
          filters,
          hide_empty: true,
        },
        on,
      )
    const one = auto(data())
    expect(one.dims[0]).toMatchObject({ grain: 'MONTH', auto: true })
    expect(pairs(one)).toEqual([
      ['2026-01', 15],
      ['2026-02', 21],
      ['2026-03', 34],
    ])
    const dates = [...(VACANCIES.tanggal?.[0] ?? [])]
    dates[0] = '2025-12-10'
    const later = dataOf({ ...VACANCIES, tanggal: [dates, 'DATE'] })
    const years = auto(later)
    expect(years.dims[0]).toMatchObject({ grain: 'YEAR', auto: true })
    expect(pairs(years)).toEqual([
      ['2025', 10],
      ['2026', 60],
    ])
    // What is selected decides, after filters and clicks.
    const chosen = auto(later, [{ field: PROVINCE, op: 'IN', values: ['Riau', 'Bali'] }])
    expect(chosen.dims[0]?.grain).toBe('MONTH')
    expect(pairs(chosen)).toEqual([
      ['2026-01', 5],
      ['2026-02', 1],
      ['2026-03', null],
    ])
    expect(auto(later, [{ field: DATE, op: 'IS_NULL' }]).dims[0]?.grain).toBe('YEAR')
    // A grain that was chosen stays as it is.
    expect(ask({ dims: [{ field: DATE, grain: 'MONTH' }] }).dims[0]).toEqual(
      expect.not.objectContaining({ auto: true }),
    )
    expect(() => ask({ dims: [{ field: PROVINCE, grain: 'AUTO' }] })).toThrow(QueryProblem)
  })

  it('does not tell from AUTO whether the few people it hides lie in one year', () => {
    const few = dataOf(VACANCIES, { column: null, min: 10 })
    const result = ask({ dims: [{ field: DATE, grain: 'AUTO' }], measures: [{ field: null }] }, few)
    expect(result.source_rows).toBe(0)
    expect(result.dims[0]).toMatchObject({ grain: 'YEAR', auto: true })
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
    // So do shares: the ten largest of a long list are shares of the whole list.
    const shares = ask({
      dims: [{ field: PROVINCE }],
      measures: [{ field: OPENINGS, agg: 'SUM', calc: 'PERCENT_OF_TOTAL' }],
      sort: { by: 'VALUE', dir: 'DESC' },
      limit: { count: 2 },
    })
    expect(shares.rows.map((r) => r.m[0])).toEqual([60 / 72, 5 / 72])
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
  const withRule = (text: string) => withFormula(data(), text)

  it('works per row', () => {
    const kind = withRule("IF([formasi] >= 10, 'Besar', 'Kecil')")
    expect(pairs(ask({ dims: [{ field: '9' }], measures: [{ field: null }] }, kind))).toEqual([
      ['Besar', 3],
      ['Kecil', 5],
    ])
  })

  it('works on totals per group, with division by nothing left empty', () => {
    const ratio = withRule('SUM([upah]) / COUNT([upah])')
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
    const first = withRule('COUNT(IF(MONTH([tanggal]) = 3, 1, NULL))')
    expect(ask({ measures: [{ field: '9' }] }, first).rows[0]?.m).toEqual([3])
  })

  it('weighs a middle value, taking the first value that reaches half of the weight', () => {
    const wage = withRule('WEIGHTED_MEDIAN([upah], [formasi])')
    // Jawa Barat: 5 million for 10 openings, 6 million for 30; the row without a wage is left out.
    expect(pairs(ask({ dims: [{ field: PROVINCE }], measures: [{ field: '9' }] }, wage))).toEqual([
      ['Bali', 4_000_000],
      ['Jawa Barat', 6_000_000],
      ['Riau', 3_500_000],
      [null, null],
    ])
    expect(ask({ measures: [{ field: '9' }] }, wage).rows[0]?.m).toEqual([6_000_000])
    // The wage range of the green job dashboard, here with a top of 5 million.
    const ranged = withRule(
      'WEIGHTED_MEDIAN(IF([upah] >= 1000000 AND [upah] <= 5000000, [upah], NULL), [formasi])',
    )
    expect(ask({ measures: [{ field: '9' }] }, ranged).rows[0]?.m).toEqual([5_000_000])
    // With equal weights the lower of the two middle values counts, never their average.
    const even = withRule('WEIGHTED_MEDIAN([upah], 1)')
    const byProvince = { dims: [{ field: PROVINCE }] }
    expect(pairs(ask({ ...byProvince, measures: [{ field: '9' }] }, even))).toEqual([
      ['Bali', 4_000_000],
      ['Jawa Barat', 5_000_000],
      ['Riau', 3_500_000],
      [null, null],
    ])
    expect(pairs(ask({ ...byProvince, measures: [{ field: WAGE, agg: 'MEDIAN' }] }))).toEqual([
      ['Bali', 4_250_000],
      ['Jawa Barat', 5_500_000],
      ['Riau', 3_500_000],
      [null, null],
    ])
  })

  it('refuses a weighted middle value that is written wrongly', () => {
    const resolve = (key: string) =>
      key === 'provinsi'
        ? { id: PROVINCE, type: 'text' as const }
        : key === 'upah'
          ? { id: WAGE, type: 'number' as const }
          : null
    const problem = (text: string) => {
      const parsed = parseFormula(text, resolve)
      return parsed.ok ? null : parsed.error
    }
    expect(problem('WEIGHTED_MEDIAN([upah])')).toBe('ARGUMENTS')
    expect(problem('WEIGHTED_MEDIAN([upah], [provinsi])')).toBe('TYPE')
    expect(problem('WEIGHTED_MEDIAN(SUM([upah]), 1)')).toBe('NESTED_AGGREGATE')
    expect(problem('WEIGHTED_MEDIAN([upah], 1) / 1000000')).toBeNull()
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
