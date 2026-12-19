import type { ChartQueryInput } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { hideSmallGroups, linesOf } from '../src/engine/people.js'
import { offeredMembers } from '../src/engine/query.js'
import { makeSafe, pickRows, rowsPage, safeTable } from '../src/engine/rows.js'
import type { EngineData } from '../src/engine/select.js'
import { askOf, dataOf, pairs, withFormula, type Source } from './support/engine.js'

/** One row per field of study, with the number of people in it. */
const majors = (counts: (number | null)[], rounded = false) =>
  dataOf(
    {
      jurusan: [
        ['Bisnis', 'Hukum', 'Seni', 'Teknik', 'Musik', 'Kimia', 'Gizi'].slice(0, counts.length),
        'TEXT',
      ],
      orang: [counts.map((n) => (n === null ? null : String(n))), 'INTEGER'],
    },
    { column: 'orang', min: 10, rounded },
  )
const heads = { field: '2', agg: 'SUM' as const }
const byMajor: ChartQueryInput = { dims: [{ field: '1' }], measures: [heads] }

/** Groups of rows, one row per person. */
const persons = (groups: [count: number, values: (string | null)[]][], columns: Source) => {
  const rows = groups.flatMap(([count, values]) => Array.from({ length: count }, () => values))
  const source = Object.fromEntries(
    Object.entries(columns).map(([key, [, type]], i) => [key, [rows.map((r) => r[i]), type]]),
  ) as Source
  return dataOf(source, { column: null, min: 10 })
}

describe('small groups', () => {
  it('leaves them out, and one more so the total gives nothing away', () => {
    const result = askOf(majors([500, 40, 4, 80]), byMajor)
    expect(pairs(result)).toEqual([
      ['Bisnis', 500],
      ['Teknik', 80],
    ])
    expect(result.masked).toBe(2)
    expect(result.members).toBe(2)
    expect(result.totals).toEqual([624])
    // Their names alone say who is in the data; a list without figures leaves them out too.
    expect(pairs(askOf(majors([500, 40, 4, 80]), { dims: [{ field: '1' }] }))).toEqual([
      ['Bisnis'],
      ['Teknik'],
    ])
  })

  it('leaves large groups alone', () => {
    const result = askOf(majors([500, 40, 10]), byMajor)
    expect(result.masked).toBe(0)
    expect(result.rows).toHaveLength(3)
  })

  it('answers nobody and a handful of people the same way', () => {
    const on = majors([500, 40, 4, 80])
    const only = (name: string) =>
      askOf(on, { ...byMajor, filters: [{ field: '1', op: 'IN', values: [name] }] })
    expect(only('Seni')).toEqual(only('Tidak Ada'))
    expect(only('Seni')).toMatchObject({ rows: [], totals: [null], source_rows: 0, masked: 0 })
  })

  it('treats a missing number of people as too small', () => {
    expect(pairs(askOf(majors([500, 40, null, 80]), byMajor))).toEqual([
      ['Bisnis', 500],
      ['Teknik', 80],
    ])
  })

  it('never leaves a single hole in a cross table', () => {
    // Rows A B C by columns X Y Z; only A-X is small.
    const sizes = Float64Array.from([4, 50, 60, 70, 80, 90, 100, 110, 120])
    const a = Uint32Array.from([0, 0, 0, 1, 1, 1, 2, 2, 2])
    const b = Uint32Array.from([0, 1, 2, 0, 1, 2, 0, 1, 2])
    const hidden = hideSmallGroups(sizes, () => linesOf([a, b], 9), 10)
    for (const axis of [a, b]) {
      for (let line = 0; line < 3; line += 1) {
        const count = [...hidden].filter((h, g) => h === 1 && axis[g] === line).length
        expect(count).not.toBe(1)
      }
    }
    expect(hidden[0]).toBe(1)
    expect([...hidden].filter(Boolean).length).toBeLessThan(9)
  })

  it('says nothing about a tail that is too small to be worked out', () => {
    // Largest four of five: the fifth would be the total minus the four.
    const top = { ...byMajor, sort: { by: 'VALUE', dir: 'DESC' } } satisfies ChartQueryInput
    const cut = askOf(majors([500, 80, 40, 12, 4]), { ...top, limit: { count: 4 } })
    expect(pairs(cut)).toEqual([
      ['Bisnis', 500],
      ['Hukum', 80],
      ['Seni', 40],
    ])
    expect(cut.masked).toBe(2)
    expect(cut.totals).toEqual([636])
    const small = askOf(majors([500, 80, 40, 12, 3]), {
      ...top,
      limit: { count: 4 },
      filters: [{ field: '1', op: 'NOT_IN', values: ['Teknik'] }],
    })
    // Four members left, the smallest of 3 people: the next smallest goes with it.
    expect(pairs(small)).toEqual([
      ['Bisnis', 500],
      ['Hukum', 80],
    ])
  })

  it('joins small members in "Lainnya" when they are large enough together', () => {
    const result = askOf(majors([500, 80, 40, 4, 3, 2, 2]), {
      ...byMajor,
      sort: { by: 'VALUE', dir: 'DESC' },
      limit: { count: 5, other: true },
    })
    expect(result.rows).toEqual([
      { d: ['Bisnis'], m: [500] },
      { d: ['Hukum'], m: [80] },
      { d: ['Seni'], m: [40] },
      { d: [null], m: [11], o: 1 },
    ])
    expect(result.masked).toBe(0)
  })

  it('offers only members that are large enough', () => {
    expect([...offeredMembers(majors([500, 40, 4, 80]), { field: '1' })].sort()).toEqual([
      'Bisnis',
      'Teknik',
    ])
    expect(offeredMembers(dataOf({ kota: [['A', null], 'TEXT'] }), { field: '1' }).size).toBe(2)
  })
})

describe('figures that speak about few people', () => {
  const columns: Source = { jurusan: [[], 'TEXT'], upah: [[], 'INTEGER'] }

  it('hides an average of one filled-in wage in a large group', () => {
    const on = persons(
      [
        [14, ['Bisnis', null]],
        [1, ['Bisnis', '9000000']],
        [15, ['Teknik', '5000000']],
        [40, ['Hukum', '4000000']],
      ],
      columns,
    )
    const result = askOf(on, {
      dims: [{ field: '1' }],
      measures: [{ field: null }, { field: '2', agg: 'AVG' }, { field: '2', agg: 'COUNT' }],
    })
    expect(result.rows).toEqual([
      { d: ['Bisnis'], m: [15, null, null], x: 1 },
      { d: ['Hukum'], m: [40, 4_000_000, 40] },
      { d: ['Teknik'], m: [15, null, null], x: 1 },
    ])
  })

  it('never shows the smallest or largest value: it belongs to one person', () => {
    const on = persons([[40, ['Bisnis', '5000000']]], columns)
    const result = askOf(on, {
      dims: [{ field: '1' }],
      measures: [
        { field: '2', agg: 'MIN' },
        { field: '2', agg: 'MAX' },
        { field: '2', agg: 'MEDIAN' },
      ],
    })
    expect(result.rows[0]?.m).toEqual([null, null, 5_000_000])
    const spread = withFormula(on, 'MAX([upah]) - MIN([upah])')
    expect(askOf(spread, { measures: [{ field: '9' }] }).totals).toEqual([null])
  })

  it('looks at the people a formula picks out, not at the rows around them', () => {
    const on = withFormula(
      persons(
        [
          [40, ['Bisnis', '5000000']],
          [2, ['Seni', '7000000']],
        ],
        columns,
      ),
      "SUM(IF([jurusan] = 'Seni', [upah], 0))",
    )
    expect(askOf(on, { measures: [{ field: '9' }] }).totals).toEqual([null])
  })

  it('knows a column that counts people: three women among forty', () => {
    const on = dataOf(
      {
        kota: [['Bandung', 'Bogor', 'Depok'], 'TEXT'],
        orang: [['500', '40', '80'], 'INTEGER'],
        perempuan: [['240', '3', '30'], 'INTEGER'],
      },
      { column: 'orang', min: 10 },
    )
    const result = askOf(on, {
      dims: [{ field: '1' }],
      measures: [heads, { field: '3', agg: 'SUM' }],
    })
    expect(result.rows).toEqual([
      { d: ['Bandung'], m: [500, 240] },
      { d: ['Bogor'], m: [40, null], x: 1 },
      { d: ['Depok'], m: [80, null], x: 1 },
    ])
    expect(result.totals).toEqual([620, 273])
  })
})

describe('shares, running totals and changes about people', () => {
  const months = (counts: number[]) =>
    dataOf(
      {
        bulan: [counts.map((_, i) => `2026-0${i + 1}-01`), 'DATE'],
        orang: [counts.map(String), 'INTEGER'],
      },
      { column: 'orang', min: 10 },
    )
  const line = (counts: number[], calc: 'CHANGE' | 'RUNNING_TOTAL', dir: 'ASC' | 'DESC' = 'ASC') =>
    pairs(
      askOf(months(counts), {
        dims: [{ field: '1', grain: 'MONTH' }],
        measures: [{ ...heads, calc }],
        sort: { by: 'LABEL', dir },
      }),
    )

  it('counts hidden parts in the whole of a share', () => {
    const on = dataOf(
      {
        kota: [['Bandung', 'Bandung', 'Bandung', 'Bandung'], 'TEXT'],
        jenjang: [['SD', 'SMP', 'SMA', 'S1'], 'TEXT'],
        orang: [['4', '16', '30', '50'], 'INTEGER'],
      },
      { column: 'orang', min: 10 },
    )
    const result = askOf(on, {
      dims: [{ field: '1' }],
      series: { field: '2' },
      measures: [{ field: '3', agg: 'SUM', calc: 'PERCENT_OF_GROUP' }],
    })
    expect(pairs(result)).toEqual([
      ['Bandung', 'S1', 0.5],
      ['Bandung', 'SMA', 0.3],
    ])
  })

  it('compares with the month before, whatever the order on the screen', () => {
    expect(line([100, 4, 50, 120, 90], 'CHANGE', 'DESC')).toEqual([
      ['2026-05', -30],
      // April follows a hidden month.
      ['2026-04', null],
      ['2026-01', null],
    ])
  })

  it('lets hidden months join a running total only when they are large enough together', () => {
    expect(line([100, 4, 50, 120, 90], 'RUNNING_TOTAL')).toEqual([
      ['2026-01', 100],
      ['2026-04', 274],
      ['2026-05', 364],
    ])
    expect(line([100, 6, 60, 7, 90], 'RUNNING_TOTAL')).toEqual([
      ['2026-01', 100],
      ['2026-03', 160],
      ['2026-05', 263],
    ])
  })
})

describe('what visitors see', () => {
  it('counts people in fives', () => {
    const result = askOf(majors([502, 43, 81], true), byMajor)
    expect(pairs(result)).toEqual([
      ['Bisnis', 500],
      ['Hukum', 45],
      ['Seni', 80],
    ])
    expect(result.totals).toEqual([625])
  })

  it('tells other figures no finer than the share of one person', () => {
    const on = (count: number): EngineData => {
      const base = persons([[count, ['Bisnis', '5123456']]], {
        jurusan: [[], 'TEXT'],
        upah: [[], 'INTEGER'],
      })
      return { ...base, people: { column: null, min: 10, rounded: true } }
    }
    const average = (count: number) =>
      askOf(on(count), { measures: [{ field: '2', agg: 'AVG' }] }).totals[0]
    expect(average(12)).toBe(5_000_000)
    expect(average(5000)).toBe(5_124_000)
  })

  it('shows signed-in people the exact figures', () => {
    expect(askOf(majors([502, 43, 81]), byMajor).totals).toEqual([626])
  })
})

describe('detail rows about people', () => {
  const on = persons(
    [
      [12, ['Bandung', 'Teknik']],
      [6, ['Cimahi', 'Hukum']],
      [6, ['Cimahi', 'Seni']],
      [1, ['Sumedang', 'Musik']],
    ],
    { kota: [[], 'TEXT'], jurusan: [[], 'TEXT'] },
  )
  const visible = ['kota', 'jurusan']
  const order = ['jurusan', 'kota']
  const rule = { column: null, min: 10 }

  it('blanks columns until nobody stands out, and only counts the rest', () => {
    const safe = makeSafe(on.table, visible, order, rule)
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

  it('judges sameness among the rows somebody is limited to', () => {
    // Limited to law students: six rows, too few whatever is left blank.
    const six = { name: 'hukum', rows: Uint32Array.from({ length: 6 }, (_, i) => 12 + i) }
    const safe = makeSafe(on.table, visible, order, rule, six)
    expect(safe.withheld).toBe(6)
    const limited: EngineData = {
      ...on,
      table: safeTable(on.table, visible, order, safe, six),
    }
    expect(pickRows(limited, { filters: [], sort: null }, safe)).toHaveLength(0)
  })
})
