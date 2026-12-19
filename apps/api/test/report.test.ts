import { buildZip } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { findHeaderRow, joinHeadings } from '../src/data/headings.js'
import { describeRaw, readDataFile } from '../src/data/raw.js'
import { cellValue } from '../src/engine/table.js'

/** Tables the way offices make them: for a reader, with more on the sheet than data. */
const read = (lines: string[]) => {
  const file = readDataFile(Buffer.from(lines.join('\n')), 'csv', {})
  const { raw } = file
  return {
    ...file,
    rows: raw.rows,
    types: describeRaw(raw).columns.map((column) => column.type),
    first: Array.from({ length: raw.rows }, (_, row) => cellValue(raw.columns[0]!, row)),
  }
}

describe('totals', () => {
  it('stay behind when they add up', () => {
    const table = read([
      'No,Provinsi,Perusahaan,Lowongan,Rata-rata',
      '1,Aceh,10,"1.200",120',
      '2,Bali,20,"2.300",115',
      '3,Riau,30,700,"23,3"',
      ',J U M L A H,60,"4.200",70',
    ])
    expect(table).toMatchObject({
      rows: 3,
      skipped: { rows: 1, labels: ['JUMLAH'] },
      summaries: { rows: 0, labels: [] },
    })
    expect(table.types).toEqual(['INTEGER', 'TEXT', 'INTEGER', 'INTEGER', 'DECIMAL'])
  })

  it('are found for every group, for groups of groups, and above the rows they sum up', () => {
    const table = read([
      'Wilayah,Kelamin,Orang',
      'Total Keseluruhan,,110',
      'Aceh,L,10',
      'Aceh,P,20',
      'Aceh,Jumlah,30',
      'Bali,L,35',
      'Bali,P,45',
      'Bali,Jumlah,80',
      'Sub Total Contoh,,110',
    ])
    expect(table.first).toEqual(['Aceh', 'Aceh', 'Bali', 'Bali'])
    expect(table.skipped).toEqual({
      rows: 4,
      labels: ['Total Keseluruhan', 'Jumlah', 'Sub Total Contoh'],
    })
  })

  it('may be rounded, an average, the whole country, or have no word beside them', () => {
    const provinces = ['Aceh,1200.4', 'Bali,2300.4', 'Riau,700.4', 'Papua,900.4', 'Banten,100.4']
    for (const [end, label] of [
      ['Total,5202', 'Total'],
      ['Rata-rata,1040.4', 'Rata-rata'],
      ['INDONESIA,5202', 'INDONESIA'],
      [',5202', ''],
    ] as const) {
      const table = read(['Provinsi,Ribu Orang', ...provinces, end])
      expect(table.rows, end).toBe(5)
      expect(table.skipped, end).toEqual({ rows: 1, labels: [label] })
    }
  })

  it('that do not add up are kept, and pointed out', () => {
    const table = read(['Provinsi,Lowongan', 'Aceh,10', 'Bali,20', 'Riau,30', 'JUMLAH,75'])
    expect(table).toMatchObject({
      rows: 4,
      skipped: { rows: 0, labels: [] },
      summaries: { rows: 1, labels: ['JUMLAH'] },
    })
    // In the place where they stood.
    expect(table.first).toEqual(['Aceh', 'Bali', 'Riau', 'JUMLAH'])
  })

  it('with the same name get the same answer', () => {
    const groups = ['Aceh,L,10', 'Aceh,P,20', 'Aceh,Jumlah,30', 'Bali,L,40', 'Bali,P,50']
    const typo = read([
      'Wilayah,Kelamin,Orang',
      ...groups,
      'Bali,Jumlah,91',
      'Riau,L,7',
      'Riau,P,8',
      'Riau,Jumlah,15',
    ])
    expect(typo).toMatchObject({ rows: 6, skipped: { rows: 3 }, summaries: { rows: 0 } })
    // Ordered otherwise, one of them may fit the row above it by chance.
    const mixed = read([
      'Wilayah,Kelamin,Orang',
      'Aceh,L,30',
      'Aceh,Jumlah,30',
      'Bali,P,50',
      'Riau,Jumlah,15',
      'Bali,Jumlah,90',
      'Riau,P,8',
    ])
    expect(mixed).toMatchObject({ rows: 6, skipped: { rows: 0 }, summaries: { rows: 3 } })
  })

  it('with a name of their own are for a person to judge, not those of everything', () => {
    const table = read([
      'Kelompok,Orang',
      'Bekerja,142',
      'Menganggur,7',
      'Jumlah Angkatan Kerja,149',
      'Sekolah,20',
      'Lainnya,42',
      'Jumlah Bukan Angkatan Kerja,62',
      'TOTAL,211',
    ])
    expect(table.rows).toBe(6)
    expect(table.skipped).toEqual({ rows: 1, labels: ['TOTAL'] })
    expect(table.summaries).toEqual({
      rows: 2,
      labels: ['Jumlah Angkatan Kerja', 'Jumlah Bukan Angkatan Kerja'],
    })
  })

  it('are not mistaken for data that happens to be called so', () => {
    const none = { rows: 0, labels: [] }
    const shops = read([
      'Perusahaan,Lowongan',
      'Contoh Abadi,12',
      'Contoh Baru,7',
      'Total Buah Contoh,40',
      'Contoh Jaya,5',
      'Jumlah,64',
    ])
    // The last row counts the shop as well, so it is a total and the shop is not.
    expect(shops.first).toEqual(['Contoh Abadi', 'Contoh Baru', 'Total Buah Contoh', 'Contoh Jaya'])
    expect(shops.summaries).toEqual(none)
    const countries = read(['Negara,Tahun,Orang', 'Malaysia,2025,5', 'Indonesia,2025,5'])
    expect(countries).toMatchObject({ rows: 2, skipped: none, summaries: none })
    const same = read([
      'Kelamin,Provinsi,Orang',
      ...['Aceh', 'Bali', 'Riau', 'Papua'].map((p, i) => `Jumlah,${p},${i + 4}`),
    ])
    expect(same).toMatchObject({ rows: 4, skipped: none, summaries: none })
    const words = read(['Istilah', 'Rata-rata', 'Total', 'Sumber: buku'])
    expect(words).toMatchObject({ rows: 3, skipped: none, summaries: none })
  })
})

describe('lines around a table', () => {
  it('with notes and a signature stay behind, and only their first line is repeated', () => {
    const table = read([
      'Laporan Contoh,,,',
      '',
      'Provinsi,Bulan,Lowongan,Pelamar',
      'Aceh,Januari 2026,10,5',
      'Bali,Januari 2026,20,8',
      ',,,',
      'Sumber: Data contoh,,,',
      ',,"Jakarta, 5 Januari 2026",',
      ',,Nama Karangan,',
      ',,NIP 400101010101010001,',
    ])
    // Empty lines count, so the number is the one people see.
    expect(table.headerRow).toBe(3)
    expect(table.rows).toBe(2)
    expect(table.types).toEqual(['TEXT', 'DATE', 'INTEGER', 'INTEGER'])
    expect(table.skipped).toEqual({ rows: 4, labels: ['Sumber: Data contoh'] })
  })

  it('are part of the table when it goes on below them', () => {
    const table = read([
      'Provinsi,Bulan,Lowongan',
      'Aceh,Januari,10',
      ',,',
      'Wilayah Timur,,',
      'Papua,Januari,4',
    ])
    expect(table.first).toEqual(['Aceh', 'Wilayah Timur', 'Papua'])
    expect(table.skipped.rows).toBe(0)
  })

  it('that number the columns are no data', () => {
    const marked = read(['No,Provinsi,Orang', '(1),(2),(3)', '1,Aceh,10', '2,Bali,20'])
    expect(marked.types).toEqual(['INTEGER', 'TEXT', 'INTEGER'])
    expect(marked.skipped).toEqual({ rows: 1, labels: ['(1) (2) (3) …'] })
    expect(read(['No,Provinsi,Orang', '1,2,3', '1,Aceh,10']).rows).toBe(1)
    // Nothing says so here: these may well be the figures.
    expect(read(['a,b,c', '1,2,3', '4,5,6']).rows).toBe(2)
  })
})

describe('headings on two lines', () => {
  const upper = ['No', 'Provinsi', 'Pencari Kerja', '', 'Upah']
  const lower = ['', '', 'Laki-laki', 'Perempuan', '']

  it('become one name for each column', () => {
    expect(joinHeadings(upper, lower)).toEqual([
      'No',
      'Provinsi',
      'Pencari Kerja Laki-laki',
      'Pencari Kerja Perempuan',
      'Upah',
    ])
    const rows = [
      ['Judul'],
      [],
      upper,
      lower,
      ['(1)', '(2)', '(3)', '(4)', '(5)'],
      [1, 'Aceh', 5, 6, 7],
    ]
    expect(findHeaderRow(rows)).toBe(4)
  })

  it('are not seen in a title, or in the first row of data', () => {
    expect(joinHeadings(['Judul Laporan', '', ''], ['No', 'Provinsi', 'Orang'])).toBeNull()
    expect(joinHeadings(['Jabatan', 'Provinsi', 'Catatan'], ['Analis', 'Bali', ''])).toBeNull()
    expect(joinHeadings(['Provinsi', 'Orang', '', 'Ket'], ['Aceh', '5', '6', ''])).toBeNull()
  })
})

describe('merged cells', () => {
  it('hold for every row they span, but an amount is counted once', () => {
    const cell = (ref: string, value: string | number) =>
      typeof value === 'number'
        ? `<c r="${ref}"><v>${value}</v></c>`
        : `<c r="${ref}" t="inlineStr"><is><t>${value}</t></is></c>`
    const rows = [
      [cell('A1', 'Tahun'), cell('B1', 'Provinsi'), cell('C1', 'Bulan'), cell('D1', 'Orang')],
      [cell('A2', 2026), cell('B2', 'Aceh'), cell('C2', 'Januari'), cell('D2', 30)],
      [cell('C3', 'Februari')],
      ['<c r="C4" s="1"/>'],
      [cell('B5', 'Bali'), cell('C5', 'Januari'), cell('D5', 4)],
    ]
    const text = new TextEncoder()
    const file = (name: string, content: string) => ({ name, data: text.encode(content) })
    const book = buildZip([
      file('[Content_Types].xml', '<Types/>'),
      file(
        'xl/workbook.xml',
        '<workbook><sheets><sheet name="Data" sheetId="1" r:id="r1"/></sheets></workbook>',
      ),
      file(
        'xl/_rels/workbook.xml.rels',
        '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
      ),
      file(
        'xl/worksheets/sheet1.xml',
        `<worksheet><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.join('')}</row>`).join('')}</sheetData>` +
          '<mergeCells count="3"><mergeCell ref="A2:A5"/><mergeCell ref="B2:B4"/><mergeCell ref="D2:D4"/></mergeCells></worksheet>',
      ),
    ])
    const { raw } = readDataFile(Buffer.from(book), 'xlsx', {})
    const table = Array.from({ length: raw.rows }, (_, row) =>
      raw.columns.map((column) => cellValue(column, row)),
    )
    expect(table).toEqual([
      [2026, 'Aceh', 'Januari', 30],
      [2026, 'Aceh', 'Februari', null],
      [2026, 'Bali', 'Januari', 4],
    ])
  })
})
