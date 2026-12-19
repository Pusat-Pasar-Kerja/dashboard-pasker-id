import { fieldLabel, type SourceTable, type SqlResult, type UploadPreview } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  aboutPeople,
  columnKeys,
  freeKey,
  fromSql,
  fromTable,
  fromUpload,
  nameFromFile,
  peopleColumns,
  typeOfColumn,
} from './columns'
import { fileProblem } from './file-check'
import { hasTime, isRefreshChoice, wibTime } from './schedule'

const preview = (more: Partial<UploadPreview>): UploadPreview => ({
  upload_id: 'contoh',
  filename: 'contoh.csv',
  sheets: [],
  sheet: null,
  header_row: 1,
  columns: [],
  row_count: 0,
  skipped: { rows: 0, labels: [] },
  summaries: { rows: 0, labels: [] },
  times_counted: 1,
  personal: [],
  doubtful: [],
  looks_like_people: false,
  ...more,
})

describe('names of columns', () => {
  it('get the keys the server gives them', () => {
    expect(columnKeys(['Jumlah Orang', 'jumlah_orang', '2026', 'Année', '***'])).toEqual([
      'jumlah_orang',
      'jumlah_orang_2',
      'kolom_2026',
      'annee',
      'kolom',
    ])
  })

  it('never take a key that is in use', () => {
    expect(freeKey('Rasio Lamaran', ['rasio_lamaran'])).toBe('rasio_lamaran_2')
    expect(freeKey('  ', [])).toBe('hitungan')
  })

  it('become labels people can read', () => {
    expect(nameFromFile('lowongan_2026.final.xlsx')).toBe('lowongan_2026.final')
    expect(nameFromFile('lowongan_2026.csv')).toBe('Lowongan 2026')
    expect(nameFromFile('lowongan-per_provinsi.xlsx')).toBe('Lowongan per Provinsi')
    expect(nameFromFile('Lowongan 2026 - final.xlsx')).toBe('Lowongan 2026 - final')
  })

  it('start with the type the database says', () => {
    expect(['bigint(20)', 'decimal(10,2)', 'timestamp', 'date', 'varchar(9)'].map(typeOfColumn)) //
      .toEqual(['INTEGER', 'DECIMAL', 'DATETIME', 'DATE', 'TEXT'])
  })
})

describe('columns of a source', () => {
  it('of a file keep the judgement of the server', () => {
    const columns = fromUpload(
      preview({
        columns: [
          { key: 'provinsi', label: 'Provinsi', type: 'TEXT', samples: ['Bali'] },
          { key: 'kontak', label: 'Kontak', type: 'TEXT', samples: [] },
        ],
        personal: ['nik'],
        doubtful: ['Kontak'],
      }),
    )
    expect(columns.map((c) => [c.source, c.personal, c.doubtful])).toEqual([
      ['Provinsi', false, false],
      ['Kontak', false, true],
      ['nik', true, false],
    ])
  })

  it('are doubtful however the heading was written', () => {
    const long = `Alamat ${'tempat bekerja '.repeat(20)}`
    const columns = fromUpload(
      preview({
        columns: [
          { key: 'kontak', label: fieldLabel('KONTAK'), type: 'TEXT', samples: [] },
          { key: 'alamat', label: fieldLabel(long), type: 'TEXT', samples: [] },
          { key: 'jumlah', label: 'Jumlah', type: 'INTEGER', samples: [] },
        ],
        doubtful: ['KONTAK', long],
      }),
    )
    expect(columns.map((c) => c.doubtful)).toEqual([true, true, false])
    expect(columns[1]?.label.length).toBeLessThanOrEqual(150)
  })

  it('of an answer show a few different values and never those of personal columns', () => {
    const result: SqlResult = {
      columns: [
        { name: 'provinsi', type: 'TEXT' },
        { name: 'email', type: 'TEXT', hidden: true },
        { name: 'nama_perusahaan', type: 'TEXT' },
      ],
      rows: [
        ['Bali', null, 'PT Contoh'],
        ['Bali', null, null],
        ['Riau', null, ''],
      ],
      row_count: 3,
      truncated: false,
      duration_ms: 1,
    }
    const columns = fromSql(result)
    expect(columns.map((c) => c.samples)).toEqual([['Bali', 'Riau'], [], ['PT Contoh']])
    expect(columns.map((c) => [c.personal, c.doubtful])).toEqual([
      [false, false],
      [true, false],
      [false, true],
    ])
  })

  it('of a table bring the notes the database has', () => {
    const table: SourceTable = {
      name: 'lowongan',
      comment: null,
      rows: 10,
      columns: [{ name: 'jml', type: 'int(11)', comment: 'Jumlah lowongan' }],
    }
    expect(fromTable(table)[0]).toMatchObject({
      key: 'jml',
      type: 'INTEGER',
      comment: 'Jumlah lowongan',
    })
  })

  it('tell when the data is about people and which column counts them', () => {
    const columns = fromTable({
      name: 'rekap',
      comment: null,
      rows: null,
      columns: [
        { name: 'kelompok_umur', type: 'varchar(20)', comment: null },
        { name: 'tahun', type: 'int', comment: null },
        { name: 'jumlah_orang', type: 'int', comment: null },
      ],
    })
    expect(aboutPeople(columns)).toBe(true)
    expect(aboutPeople(columns.slice(1, 2))).toBe(false)
    const { choices, likely } = peopleColumns(columns)
    expect(choices.map((c) => c.key)).toEqual(['tahun', 'jumlah_orang'])
    expect(likely).toBe('jumlah_orang')
  })
})

describe('a file before it is sent', () => {
  it.each([
    ['data.xls', 10, 'OLD_EXCEL'],
    ['data.pdf', 10, 'TYPE'],
    ['data.csv', 0, 'EMPTY'],
    ['data.xlsx', 10 ** 9, 'TOO_LARGE'],
  ])('%s of %i bytes is refused (%s)', (name, size, code) => {
    expect(fileProblem({ name, size })?.code).toBe(code)
  })

  it('may be CSV or a new Excel file', () => {
    expect(fileProblem({ name: 'Data Lowongan.CSV', size: 10 })).toBeNull()
    expect(fileProblem({ name: 'Data Lowongan.xlsx', size: 10 })).toBeNull()
  })
})

describe('a schedule', () => {
  it('has a time of day from once a day on', () => {
    expect([null, 60, 1440, 10080].map(hasTime)).toEqual([false, false, true, true])
  })

  it('is told in Jakarta time', () => {
    expect(wibTime('2026-12-18T23:30:00.000Z')).toBe('06:30')
    expect(wibTime('2026-12-18T17:00:00.000Z')).toBe('00:00')
  })

  it('knows the choices of the form', () => {
    expect([1440, 1441, null].map(isRefreshChoice)).toEqual([true, false, false])
  })
})
