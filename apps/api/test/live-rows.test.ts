import type { FieldType, PrepStep, QueryFilter } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { mergeSame } from '../src/data/detail-rows.js'
import {
  filterSql,
  liveId,
  liveIndex,
  LiveRuleProblem,
  liveWhere,
  sourceMembers,
  type LiveColumn,
} from '../src/data/live-rows.js'
import type { FieldMeta } from '../src/data/service.js'
import { applySteps, maskContacts, stepsOnValue } from '../src/engine/build.js'
import { makeSafe, safeTable } from '../src/engine/rows.js'
import { cellValue, type Table } from '../src/engine/table.js'
import { build } from './support/engine.js'

const column = (name: string, type: FieldType, index: number): LiveColumn => ({
  name,
  key: name,
  label: name,
  type,
  id: liveId(index),
  identity: false,
})
const provinsi = column('provinsi', 'TEXT', 0)
const tayang = column('tanggal_tayang', 'DATETIME', 1)
const umur = column('umur', 'INTEGER', 2)

const field = (id: string, key: string, type: FieldType = 'TEXT'): FieldMeta => ({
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

const merge: PrepStep = {
  step: 'MERGE',
  field: 'provinsi',
  into: 'Jawa Tengah',
  values: ['Jateng', 'JAWA TENGAH'],
}
const NOTHING_MARKS = 6

describe('ids of source columns', () => {
  it('stand apart from every id the database hands out', () => {
    expect(liveIndex(liveId(7))).toBe(7)
    expect(liveId(7)).toHaveLength(20)
    expect(liveIndex('51')).toBe(-1)
    expect(liveIndex('99999999999999999999')).toBe(-1)
  })
})

describe('the source values behind a value on the screen', () => {
  it('finds the merged names, and nothing for a name that no longer shows', () => {
    expect(sourceMembers([merge], ['Jawa Tengah'])).toEqual(['Jawa Tengah', 'Jateng'])
    expect(sourceMembers([merge], ['Jateng'])).toEqual([])
  })

  it('follows a whole replacement back, and refuses one inside longer text', () => {
    const replace: PrepStep = {
      step: 'REPLACE',
      field: 'provinsi',
      find: 'DKI',
      with: 'DKI Jakarta',
      whole: true,
    }
    expect(sourceMembers([replace], ['DKI Jakarta'])).toEqual(['DKI Jakarta', 'DKI'])
    expect(sourceMembers([replace], ['DKI'])).toEqual([])
    expect(sourceMembers([{ ...replace, whole: false }], ['DKI Jakarta'])).toBeNull()
  })

  it('treats a value replaced by nothing as empty', () => {
    const blank: PrepStep = { step: 'REPLACE', field: 'provinsi', find: 'x', with: '', whole: true }
    expect(sourceMembers([blank], [null])).toEqual([null, 'x'])
  })

  it('finds empty source values behind a filled one, and no empty value after filling', () => {
    const fill: PrepStep = { step: 'FILL', field: 'provinsi', with: 'Tidak Diketahui' }
    expect(sourceMembers([fill], ['Tidak Diketahui'])).toEqual(['Tidak Diketahui', null])
    expect(sourceMembers([fill], [null])).toEqual([])
  })

  it('walks several steps from the last one back', () => {
    const tidy: PrepStep = { step: 'TRIM', field: 'provinsi' }
    const replace: PrepStep = {
      step: 'REPLACE',
      field: 'provinsi',
      find: 'Jateng.',
      with: 'Jateng',
      whole: true,
    }
    // "Jateng." becomes "Jateng" first, and both are merged afterwards.
    expect(sourceMembers([tidy, replace, merge], ['Jawa Tengah'])).toEqual([
      'Jawa Tengah',
      'Jateng',
      'Jateng.',
    ])
  })
})

describe('a filter written as SQL', () => {
  it('keeps values apart from the text, and finds empty cells by their marks too', () => {
    const part = filterSql(provinsi, { field: provinsi.id, op: 'IN', values: ['Bali', null] }, [])
    expect(part?.sql).toBe(
      `(\`provinsi\` IN (?) OR (\`provinsi\` IS NULL OR TRIM(\`provinsi\`) IN (${Array(
        NOTHING_MARKS,
      )
        .fill('?')
        .join(', ')})))`,
    )
    expect(part?.values).toEqual(['Bali', '', '-', '–', '—', 'n/a', 'null'])
  })

  it('leaves empty cells out of a NOT_IN, the way the engine does', () => {
    const part = filterSql(provinsi, { field: provinsi.id, op: 'NOT_IN', values: ['Bali'] }, [])
    expect(part).toEqual({ sql: 'NOT COALESCE((`provinsi` IN (?)), 0)', values: ['Bali'] })
  })

  it('searches text literally', () => {
    const part = filterSql(
      provinsi,
      { field: provinsi.id, op: 'CONTAINS', values: ['50%_a\\'] },
      [],
    )
    expect(part).toEqual({ sql: '`provinsi` LIKE ?', values: ['%50\\%\\_a\\\\%'] })
    // After a merge the screen shows other text than the source holds.
    expect(
      filterSql(provinsi, { field: provinsi.id, op: 'CONTAINS', values: ['Jawa'] }, [merge]),
    ).toBeNull()
  })

  it('compares days of a time column, and periods the way the engine names them', () => {
    const range: QueryFilter = {
      field: tayang.id,
      op: 'BETWEEN',
      from: '2026-01-01',
      to: '2026-03-31',
    }
    expect(filterSql(tayang, range, [])).toEqual({
      sql: 'DATE(`tanggal_tayang`) >= ? AND DATE(`tanggal_tayang`) <= ?',
      values: ['2026-01-01', '2026-03-31'],
    })
    const month: QueryFilter = { field: tayang.id, grain: 'MONTH', op: 'IN', values: ['2026-02'] }
    expect(filterSql(tayang, month, [])).toEqual({
      sql: "(DATE_FORMAT(DATE(`tanggal_tayang`), '%Y-%m') IN (?))",
      values: ['2026-02'],
    })
  })

  it('compares tidied text the way the screen shows it, without extra spaces', () => {
    const trim: PrepStep[] = [{ step: 'TRIM', field: 'provinsi' }]
    const tidied = "TRIM(REGEXP_REPLACE(`provinsi`, '[[:space:]]+', ' '))"
    expect(filterSql(provinsi, { field: provinsi.id, op: 'IN', values: ['Bali'] }, trim)).toEqual({
      sql: `(${tidied} IN (?))`,
      values: ['Bali'],
    })
    expect(
      filterSql(provinsi, { field: provinsi.id, op: 'CONTAINS', values: ['Jawa B'] }, trim),
    ).toEqual({ sql: `${tidied} LIKE ?`, values: ['%Jawa B%'] })
    // Numbers and days have no spaces to tidy.
    expect(filterSql(umur, { field: umur.id, op: 'GTE', from: 18 }, trim)?.sql).toBe('`umur` >= ?')
  })

  it('compares text in the collation of its column, which a view may set apart', () => {
    const status: LiveColumn = {
      ...column('status_lowongan', 'TEXT', 3),
      collation: 'utf8mb4_unicode_ci',
    }
    const own = '? COLLATE utf8mb4_unicode_ci'
    const part = filterSql(status, { field: status.id, op: 'IN', values: ['Aktif', null] }, [])
    expect(part?.sql).toBe(
      `(\`status_lowongan\` IN (${own}) OR (\`status_lowongan\` IS NULL OR ` +
        `TRIM(\`status_lowongan\`) IN (${Array(NOTHING_MARKS).fill(own).join(', ')})))`,
    )
    expect(part?.values).toEqual(['Aktif', '', '-', '–', '—', 'n/a', 'null'])
    expect(filterSql(status, { field: status.id, op: 'CONTAINS', values: ['Tidak'] }, [])).toEqual({
      sql: `\`status_lowongan\` LIKE ${own}`,
      values: ['%Tidak%'],
    })
    // The words the tidying adds are compared in the same collation.
    const trim: PrepStep[] = [{ step: 'TRIM', field: 'status_lowongan' }]
    expect(
      filterSql(status, { field: status.id, op: 'NOT_IN', values: ['Aktif'] }, trim)?.sql,
    ).toBe(
      'NOT COALESCE((TRIM(REGEXP_REPLACE(`status_lowongan`, ' +
        "'[[:space:]]+' COLLATE utf8mb4_unicode_ci, ' ' COLLATE utf8mb4_unicode_ci)) " +
        `IN (${own})), 0)`,
    )
  })

  it('refuses what it cannot follow', () => {
    expect(filterSql(provinsi, { field: provinsi.id, op: 'GTE', from: 3 }, [])).toBeNull()
    expect(filterSql(umur, { field: umur.id, op: 'LAST', count: 3 }, [])).toBeNull()
    expect(
      filterSql(provinsi, { field: provinsi.id, grain: 'YEAR', op: 'IN', values: ['2026'] }, []),
    ).toBeNull()
  })
})

describe('everything that narrows the rows of a source table', () => {
  const meta = {
    fields: new Map([
      ['51', field('51', 'provinsi')],
      ['52', field('52', 'umur', 'INTEGER')],
    ]),
    prep_steps: [
      { step: 'KEEP', field: 'provinsi', op: 'NOT_IN', values: ['Luar Negeri'] },
      merge,
    ] satisfies PrepStep[],
  }

  it('joins the steps that keep rows, the limits and the filters', () => {
    const where = liveWhere(
      meta,
      [provinsi, umur],
      [{ field: '51', op: 'IN', values: ['Jawa Tengah'] }],
      [{ field: '52', op: 'GTE', from: 18 }],
    )
    expect(where.sql).toBe(
      '(NOT COALESCE((`provinsi` IN (?)), 0)) AND (`umur` >= ?) AND ((`provinsi` IN (?, ?)))',
    )
    expect(where.values).toEqual(['Luar Negeri', 18, 'Jawa Tengah', 'Jateng'])
    expect(where.ignored).toEqual([])
  })

  it('treats a search typed into the table like a filter of the dataset', () => {
    const where = liveWhere(
      meta,
      [provinsi, umur],
      [{ field: provinsi.id, op: 'IN', values: ['Jawa Tengah'] }],
      [],
    )
    expect(where.sql).toBe('(NOT COALESCE((`provinsi` IN (?)), 0)) AND ((`provinsi` IN (?, ?)))')
    expect(where.values).toEqual(['Luar Negeri', 'Jawa Tengah', 'Jateng'])
  })

  it('names a filter it cannot follow instead of failing', () => {
    const where = liveWhere(
      meta,
      [provinsi, umur],
      [
        { field: '51', op: 'CONTAINS', values: ['Jawa'] },
        { field: '77', op: 'IN', values: ['x'] },
      ],
      [],
    )
    expect(where.ignored).toEqual(['provinsi', '77'])
  })

  it('never leaves out a limit an administrator set', () => {
    expect(() =>
      liveWhere(meta, [provinsi, umur], [], [{ field: '51', op: 'CONTAINS', values: ['Jawa'] }]),
    ).toThrow(LiveRuleProblem)
  })
})

describe('rows about people that look the same once masked', () => {
  const read = (table: Table, key: string) => {
    const col = table.columns.get(key)
    return col ? Array.from({ length: table.rows }, (_, row) => cellValue(col, row)) : []
  }

  it('show once with the people added up, so no small group can be read', () => {
    const { table } = build({
      provinsi: [['Bali', 'Bali', 'Riau'], 'TEXT'],
      umur: [['20-24', '25-29', '20-24'], 'TEXT'],
      jumlah: [['6', '7', '12'], 'INTEGER'],
    })
    const visible = ['provinsi', 'umur', 'jumlah']
    const people = { column: 'jumlah', min: 10 }
    const safe = makeSafe(table, visible, ['umur'], people)
    const blanked = safeTable(table, visible, ['umur'], safe)
    // Masked but not merged, Bali shows twice: 6 and 7 people, both fewer than ten.
    expect(read(blanked, 'jumlah')).toEqual([6, 7, 12])
    const merged = mergeSame(blanked, ['provinsi', 'umur'], 'jumlah', safe)
    expect(read(merged, 'provinsi')).toEqual(['Bali', 'Riau'])
    expect(read(merged, 'umur')).toEqual([null, '20-24'])
    expect(read(merged, 'jumlah')).toEqual([13, 12])
  })

  it('leaves out rows that stay too small however much is masked', () => {
    const { table } = build({
      provinsi: [['Bali', 'Riau'], 'TEXT'],
      jumlah: [['3', '12'], 'INTEGER'],
    })
    const visible = ['provinsi', 'jumlah']
    const safe = makeSafe(table, visible, [], { column: 'jumlah', min: 10 })
    const merged = mergeSame(safeTable(table, visible, [], safe), ['provinsi'], 'jumlah', safe)
    expect(read(merged, 'provinsi')).toEqual(['Riau'])
    expect(safe.withheld).toBe(3)
  })
})

describe('contacts inside text that everybody can read', () => {
  // Sixteen digits are a NIK to the masking; this one is plainly made up.
  const FAKE_NIK = '9'.repeat(16)
  it('blanks phone numbers, e-mail addresses and NIK, and keeps the rest', () => {
    expect(
      maskContacts(
        'Kirim lamaran ke rekrut@contoh.test atau WA 0812-3456-7890 sebelum 20 Januari.',
      ),
    ).toBe('Kirim lamaran ke ••• atau WA ••• sebelum 20 Januari.')
    expect(maskContacts('Hubungi +6281234567890.')).toBe('Hubungi •••.')
    expect(maskContacts(`NIK ${FAKE_NIK} tertera.`)).toBe('NIK ••• tertera.')
    expect(maskContacts('Gaji Rp5.000.000, 2 orang.')).toBe('Gaji Rp5.000.000, 2 orang.')
  })
})

describe('one value read straight from the source', () => {
  it('ends as the same value a copy of the data holds', () => {
    const steps: PrepStep[] = [
      { step: 'TRIM', field: 'provinsi' },
      { step: 'CASE', field: 'provinsi', to: 'TITLE' },
      { step: 'REPLACE', field: 'provinsi', find: 'Provinsi ', with: '', whole: false },
      { step: 'REPLACE', field: 'provinsi', find: 'Luar Negeri', with: '', whole: true },
      merge,
      { step: 'FILL', field: 'provinsi', with: 'Tidak Diketahui' },
    ]
    const values = [
      '  JAWA   TENGAH ',
      'jateng',
      'PROVINSI BALI',
      'Luar Negeri',
      '',
      null,
      ' ',
      'Kalimantan Timur',
    ]
    const { table } = build({ provinsi: [values, 'TEXT'] })
    const copy = applySteps(table, steps)
    const col = copy.columns.get('provinsi')
    const expected = values.map((_, row) => (col ? cellValue(col, row) : undefined))
    expect(values.map((v) => stepsOnValue(steps, v))).toEqual(expected)
    expect(expected).toEqual([
      'Jawa Tengah',
      'Jawa Tengah',
      'Bali',
      'Tidak Diketahui',
      'Tidak Diketahui',
      'Tidak Diketahui',
      'Tidak Diketahui',
      'Kalimantan Timur',
    ])
  })
})
