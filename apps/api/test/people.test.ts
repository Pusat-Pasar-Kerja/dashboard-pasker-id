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

  const provinces: Source = { provinsi: [[], 'TEXT'], jenis: [[], 'TEXT'] }
  const byProvince: ChartQueryInput = {
    dims: [{ field: '1' }],
    measures: [{ field: null }],
    sort: { by: 'VALUE', dir: 'DESC' },
  }

  it('hides every part of a member that is hidden without colours', () => {
    // Without colours S (5 people) is hidden, and M (24) to protect it: together 29. Beside a
    // colour M would show 24, and so S at most 5.
    const on = persons(
      [
        [100, ['K1', 's1']],
        [100, ['K1', 's2']],
        [75, ['K2', 's1']],
        [75, ['K2', 's2']],
        [40, ['Q', 's1']],
        [40, ['Q', 's2']],
        [11, ['P', 's1']],
        [30, ['P', 's2']],
        [24, ['M', 's1']],
        [5, ['S', 's1']],
      ],
      provinces,
    )
    expect(pairs(askOf(on, byProvince))).toEqual([
      ['K1', 200],
      ['K2', 150],
      ['Q', 80],
      ['P', 41],
    ])
    const result = askOf(on, { ...byProvince, series: { field: '2' } })
    expect(pairs(result)).toEqual([
      ['K1', 's1', 100],
      ['K1', 's2', 100],
      ['K2', 's1', 75],
      ['K2', 's2', 75],
      ['Q', 's1', 40],
      ['Q', 's2', 40],
      ['P', 's1', 11],
      ['P', 's2', 30],
    ])
    expect(result.masked).toBe(2)
  })

  it('hides a "Lainnya" that holds nothing but a member hidden without colours', () => {
    // M (24) protects S (5) without colours, and is all there is of "Lainnya" in s2.
    const on = persons(
      [
        [100, ['K1', 's1']],
        [100, ['K1', 's2']],
        [75, ['K2', 's1']],
        [75, ['K2', 's2']],
        [80, ['Q', 's1']],
        [41, ['P', 's1']],
        [24, ['M', 's2']],
        [5, ['S', 's1']],
      ],
      provinces,
    )
    const result = askOf(on, {
      ...byProvince,
      series: { field: '2' },
      limit: { count: 2, other: true },
    })
    // K2 goes with it, so that no line is left with a single hole.
    expect(pairs(result)).toEqual([
      ['K1', 's1', 100],
      ['K1', 's2', 100],
    ])
    expect(result.masked).toBe(4)
    // Without "Lainnya" on the chart, what it leaves out may not be worked out either.
    const silent = askOf(on, {
      ...byProvince,
      series: { field: '2' },
      limit: { count: 2, other: false },
    })
    expect(pairs(silent)).toEqual([
      ['K1', 's1', 100],
      ['K1', 's2', 100],
    ])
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

  it('shows no running total from a hidden month on, until the true total at the end', () => {
    // February (4) and March (50) are hidden: April would leave them out, a wrong figure, or tell
    // them, so it shows nothing. May, the last month, tells the true total.
    expect(line([100, 4, 50, 120, 90], 'RUNNING_TOTAL')).toEqual([
      ['2026-01', 100],
      ['2026-04', null],
      ['2026-05', 364],
    ])
    expect(line([100, 6, 60, 7, 90], 'RUNNING_TOTAL')).toEqual([
      ['2026-01', 100],
      ['2026-03', null],
      ['2026-05', 263],
    ])
  })

  it('never lets a running total step over one hidden group alone', () => {
    // C-F (4 people) is hidden, with C-M (20) and A to protect it. B follows hidden A, so it
    // shows nothing; D, the end, tells the totals of F and M, as the chart by sex does.
    const on = persons(
      [
        [50, ['A', 'M']],
        [50, ['A', 'F']],
        [50, ['B', 'M']],
        [50, ['B', 'F']],
        [20, ['C', 'M']],
        [4, ['C', 'F']],
        [50, ['D', 'M']],
        [50, ['D', 'F']],
      ],
      { provinsi: [[], 'TEXT'], jenis: [[], 'TEXT'] },
    )
    const result = askOf(on, {
      dims: [{ field: '1' }],
      series: { field: '2' },
      measures: [{ field: null }, { field: null, calc: 'RUNNING_TOTAL' }],
      sort: { by: 'LABEL', dir: 'ASC' },
    })
    expect(pairs(result)).toEqual([
      ['B', 'F', 50, null],
      ['B', 'M', 50, null],
      ['D', 'F', 50, 154],
      ['D', 'M', 50, 170],
    ])
  })
})

describe('a chart beside the charts by each of its fields alone', () => {
  /** One row per member (A, B, …) and colour (s1, s2, …), with its number of people. */
  const crossOf = (counts: number[][], asWomen = false) => {
    const cells = counts.flatMap((row, i) =>
      row.map((n, j) => ({ member: String.fromCharCode(65 + i), colour: `s${j + 1}`, n })),
    )
    // As women, the counts stand beside 100 men in every group, so no group is small.
    const rows = asWomen ? cells : cells.filter((c) => c.n > 0)
    return dataOf(
      {
        anggota: [rows.map((c) => c.member), 'TEXT'],
        seri: [rows.map((c) => c.colour), 'TEXT'],
        orang: [rows.map((c) => String(asWomen ? c.n + 100 : c.n)), 'INTEGER'],
        perempuan: [rows.map((c) => String(c.n)), 'INTEGER'],
      },
      { column: 'orang', min: 10 },
    )
  }
  const everybody = { field: '3', agg: 'SUM' as const }
  const women = { field: '4', agg: 'SUM' as const }
  const cross = (measure: typeof everybody, calc?: 'RUNNING_TOTAL'): ChartQueryInput => ({
    dims: [{ field: '1' }],
    series: { field: '2' },
    measures: calc ? [measure, { ...measure, calc }] : [measure],
  })
  /** Members by region and colour; per member: w1-s1, w1-s2, w2-s1, w2-s2, w3-s1, w3-s2. */
  const regionsOf = (cube: number[][]) => {
    const cells = cube.flatMap((member, i) =>
      member.map((n, t) => [
        String.fromCharCode(65 + i),
        `w${Math.floor(t / 2) + 1}`,
        `s${(t % 2) + 1}`,
        String(n),
      ]),
    )
    const present = cells.filter((cell) => cell[3] !== '0')
    return dataOf(
      {
        anggota: [present.map((cell) => cell[0] as string), 'TEXT'],
        wilayah: [present.map((cell) => cell[1] as string), 'TEXT'],
        seri: [present.map((cell) => cell[2] as string), 'TEXT'],
        orang: [present.map((cell) => cell[3] as string), 'INTEGER'],
      },
      { column: 'orang', min: 10 },
    )
  }
  const cube = [
    [20, 0, 7, 3, 9, 0],
    [13, 6, 39, 1, 0, 0],
    [49, 0, 15, 0, 4, 30],
  ]

  it('shows no running total from the first hidden group of a line until its end', () => {
    // B is hidden in both lines: from there on a running total would leave it out, a wrong figure,
    // or tell it. H, the last point of both lines, is hidden too: the true totals are not told here.
    const first = crossOf([
      [81, 32],
      [21, 5],
      [31, 117],
      [95, 49],
      [5, 8],
      [124, 8],
      [34, 26],
      [2, 2],
    ])
    expect(pairs(askOf(first, cross(everybody, 'RUNNING_TOTAL')))).toEqual([
      ['A', 's1', 81, 81],
      ['A', 's2', 32, 32],
      ['C', 's1', 31, null],
      ['C', 's2', 117, null],
      ['D', 's1', 95, null],
      ['D', 's2', 49, null],
      ['G', 's1', 34, null],
      ['G', 's2', 26, null],
    ])
    // Every line runs up to its first hidden group: B in s1 and s3, C in s2. The last point tells
    // the true total, as the chart by colour does: 361, 276 and 411.
    const second = crossOf([
      [34, 118, 115],
      [31, 33, 25],
      [3, 9, 1],
      [1, 20, 35],
      [147, 1, 107],
      [32, 5, 3],
      [113, 90, 125],
    ])
    expect(pairs(askOf(second, cross(everybody, 'RUNNING_TOTAL')))).toEqual([
      ['A', 's1', 34, 34],
      ['A', 's2', 118, 118],
      ['A', 's3', 115, 115],
      ['B', 's2', 33, 151],
      ['D', 's3', 35, null],
      ['E', 's1', 147, null],
      ['G', 's1', 113, 361],
      ['G', 's2', 90, 276],
      ['G', 's3', 125, 411],
    ])
  })

  it('ends no line on a total that a chart without its first field hides', () => {
    // Seven women in all, too few for the total: from February on, not even the last month shows it.
    const on = dataOf(
      {
        bulan: [['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01', '2026-05-01'], 'DATE'],
        orang: [['100', '100', '100', '100', '100'], 'INTEGER'],
        perempuan: [['0', '3', '0', '4', '0'], 'INTEGER'],
      },
      { column: 'orang', min: 10 },
    )
    const result = askOf(on, {
      dims: [{ field: '1', grain: 'MONTH' }],
      measures: [
        { field: '3', agg: 'SUM' },
        { field: '3', agg: 'SUM', calc: 'RUNNING_TOTAL' },
      ],
    })
    expect(result.totals).toEqual([null, null])
    expect(pairs(result)).toEqual([
      ['2026-01', 0, 0],
      ['2026-02', null, null],
      ['2026-03', 0, null],
      ['2026-04', null, null],
      ['2026-05', 0, null],
    ])
    // The chart by colour hides s2 (46) and s3 (3). The line of s2 must not end on 46, which
    // would tell s3: nothing of s2 and s3 is shown at all. In s1, A comes first and is hidden.
    const colours = crossOf([
      [50, 12, 1],
      [60, 11, 1],
      [70, 10, 1],
      [80, 13, 0],
    ])
    expect(pairs(askOf(colours, cross(everybody, 'RUNNING_TOTAL')))).toEqual([
      ['B', 's1', 60, null],
      ['C', 's1', 70, null],
    ])
    // Region and colour together hide w1-s1 (82) beside w1-s2 (6). Ending the line of w1-s1 on
    // 82 would tell 6, as the chart by region shows w1 (88).
    const sum = { field: '4', agg: 'SUM' as const }
    const three = askOf(regionsOf(cube), {
      dims: [{ field: '1' }, { field: '2' }],
      series: { field: '3' },
      measures: [sum, { ...sum, calc: 'RUNNING_TOTAL' }],
    })
    expect(pairs(three)).toEqual([['C', 'w1', 's1', 49, null]])
  })

  it('never hides a group to protect another where the chart by its other field tells it', () => {
    // F has s1 only: the chart by member tells F-s1 (13), and hiding it protects nobody. Hidden
    // beside A-s1, colour s1 (288) minus the rest would tell A-s1 (12), and A (16) A-s2 (4).
    const on = crossOf([
      [12, 4, 0],
      [132, 40, 2],
      [101, 0, 0],
      [0, 35, 0],
      [30, 53, 1],
      [13, 0, 0],
    ])
    expect(pairs(askOf(on, { dims: [{ field: '1' }], measures: [everybody] }))).toContainEqual([
      'F',
      13,
    ])
    expect(pairs(askOf(on, cross(everybody)))).toEqual([
      ['B', 's1', 132],
      ['C', 's1', 101],
      ['F', 's1', 13],
    ])
  })

  it('still hides a group alone in a line where three fields meet', () => {
    // C-w2-s1 (15) is alone in C-w2, but the chart by member and region hides C-w2: hiding it
    // protects. Shown with C-w3-s2 (30), the chart by member, C (98), would tell C-w3-s1 (4).
    const regions = regionsOf(cube)
    const sum = { field: '4', agg: 'SUM' as const }
    const byRegion = askOf(regions, {
      dims: [{ field: '1' }],
      series: { field: '2' },
      measures: [sum],
    })
    expect(pairs(byRegion)).not.toContainEqual(['C', 'w2', 15])
    expect(pairs(askOf(regions, { dims: [{ field: '1' }], measures: [sum] }))).toContainEqual([
      'C',
      98,
    ])
    const three = askOf(regions, {
      dims: [{ field: '1' }, { field: '2' }],
      series: { field: '3' },
      measures: [sum],
    })
    expect(pairs(three)).toEqual([['C', 'w1', 's1', 49]])
  })

  it('hides every group of a member that the chart by its field alone hides', () => {
    // The chart by colour shows s1 (123) and hides s2 (50) and s3 (2). Every group of s2 shown
    // would tell 50, and the total of 175 would then tell s3.
    const counts = [
      [11, 20, 1],
      [12, 20, 1],
      [100, 10, 0],
    ]
    const on = crossOf(counts)
    expect(pairs(askOf(on, cross(everybody)))).toEqual([['B', 's1', 12]])
    // The same with the colour as the second field of a plain table.
    const table = askOf(on, { dims: [{ field: '1' }, { field: '2' }], measures: [everybody] })
    expect(pairs(table)).toEqual([['B', 's1', 12]])
    expect(table.masked).toBe(7)
    // The same for a figure: plenty of people, but the women of s2 and s3 are hidden by colour.
    const many = crossOf(counts, true)
    expect(pairs(askOf(many, { dims: [{ field: '2' }], measures: [women] }))).toEqual([
      ['s1', 123],
      ['s2', null],
      ['s3', null],
    ])
    expect(pairs(askOf(many, cross(women)))).toEqual([
      ['A', 's1', null],
      ['A', 's2', null],
      ['A', 's3', null],
      ['B', 's1', 12],
      ['B', 's2', null],
      ['B', 's3', null],
      ['C', 's1', null],
      ['C', 's2', null],
      ['C', 's3', null],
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

describe('exact figures, switched on by an administrator', () => {
  /** The same fields of study, shown as they are: what the source itself publishes. */
  const exact = (counts: (number | null)[]): EngineData => ({
    ...majors(counts),
    people: { column: 'orang', min: 0, rounded: false },
  })

  it('shows every group with its exact figure, small ones too', () => {
    const result = askOf(exact([502, 43, 4, 81]), byMajor)
    expect(pairs(result)).toEqual([
      ['Bisnis', 502],
      ['Hukum', 43],
      ['Seni', 4],
      ['Teknik', 81],
    ])
    expect(result.masked).toBe(0)
    expect(result.totals).toEqual([630])
  })

  it('hides no other group for one whose number of people is unknown', () => {
    const result = askOf(exact([500, 40, null, 80]), byMajor)
    expect(result.masked).toBe(0)
    expect(pairs(result).map(([name]) => name)).toEqual(['Bisnis', 'Hukum', 'Seni', 'Teknik'])
  })

  it('offers every value in a filter', () => {
    expect([...offeredMembers(exact([500, 40, 4]), { field: '1' })].sort()).toEqual([
      'Bisnis',
      'Hukum',
      'Seni',
    ])
  })

  it('still never tells the smallest or the largest value of one person', () => {
    const result = askOf(exact([500, 40, 4]), {
      dims: [{ field: '1' }],
      measures: [{ field: '2', agg: 'MAX' }],
    })
    expect(result.rows.length).toBeGreaterThan(0)
    expect(result.rows.every((row) => row.m.every((v) => v === null))).toBe(true)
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

  it('lets a visitor read only the first rows the editor opened', () => {
    const ask = (page: number) =>
      rowsPage(
        on,
        [...on.fields.values()],
        { filters: [], sort: null, page, pageSize: 10, limit: 15 },
        null,
      )
    expect(ask(1).rows).toHaveLength(10)
    // The rest of the second page is for members who sign in.
    expect(ask(2).rows).toHaveLength(5)
    expect(ask(3).rows).toHaveLength(0)
    expect(ask(1).total).toBe(25)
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
