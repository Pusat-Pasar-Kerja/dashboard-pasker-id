import { rowsQuerySchema } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { cellText, nextSort, type RowColumn } from './cell'
import { fileName, parseCsv, workbookOf } from './export'
import { opsFor, rowFilter, type RowFilterDraft } from './filters'

const draft = (more: Partial<RowFilterDraft>): RowFilterDraft => ({
  op: 'CONTAINS',
  text: '',
  from: '',
  to: '',
  ...more,
})
const column = (more: Partial<RowColumn> = {}): RowColumn => ({
  id: '1',
  label: 'Provinsi',
  label_en: null,
  type: 'TEXT',
  format: {},
  ...more,
})

describe('a filter for detail rows', () => {
  it('asks what suits the column', () => {
    expect(opsFor('TEXT')).toContain('CONTAINS')
    expect(opsFor('DATE')).toEqual(opsFor('INTEGER'))
    expect(opsFor('BOOLEAN')).toEqual(['YES', 'NO', 'IS_NULL'])
  })

  it('becomes a question the server understands', () => {
    const filters = [
      rowFilter('1', 'TEXT', draft({ text: ' bali ' })),
      rowFilter('1', 'TEXT', draft({ op: 'IS', text: 'Bali' })),
      rowFilter('2', 'INTEGER', draft({ op: 'BETWEEN', from: '10', to: '20' })),
      rowFilter('3', 'DATE', draft({ op: 'BETWEEN', from: '2026-01-01' })),
      rowFilter('4', 'BOOLEAN', draft({ op: 'NO' })),
      rowFilter('1', 'TEXT', draft({ op: 'NOT_NULL' })),
    ]
    expect(filters).toEqual([
      { field: '1', op: 'CONTAINS', values: ['bali'] },
      { field: '1', op: 'IN', values: ['Bali'] },
      { field: '2', op: 'BETWEEN', from: 10, to: 20 },
      { field: '3', op: 'BETWEEN', from: '2026-01-01' },
      { field: '4', op: 'IN', values: ['false'] },
      { field: '1', op: 'NOT_NULL' },
    ])
    expect(rowsQuerySchema.safeParse({ filters }).error).toBeUndefined()
  })

  it('waits while something is missing or the wrong way round', () => {
    expect(rowFilter('1', 'TEXT', draft({ text: '  ' }))).toBeNull()
    expect(rowFilter('2', 'INTEGER', draft({ op: 'BETWEEN' }))).toBeNull()
    expect(rowFilter('2', 'INTEGER', draft({ op: 'BETWEEN', from: 'x' }))).toBeNull()
    expect(rowFilter('2', 'INTEGER', draft({ op: 'BETWEEN', from: '9', to: '10' }))).not.toBeNull()
    expect(rowFilter('2', 'INTEGER', draft({ op: 'BETWEEN', from: '20', to: '10' }))).toBeNull()
  })
})

describe('a cell', () => {
  const words = { yes: 'Ya', no: 'Tidak' }
  const text = (value: string | number | null, more: Partial<RowColumn>) =>
    cellText(value, column(more), 'id', words)

  it('says nothing is known instead of 0', () => {
    expect(text(null, { type: 'INTEGER' })).toBe('–')
    expect(text('', {})).toBe('–')
    expect(text(0, { type: 'INTEGER', label: 'Jumlah' })).toBe('0')
  })

  it('writes numbers the Indonesian way, but a year as a year', () => {
    expect(text(1234567, { type: 'INTEGER', label: 'Jumlah' })).toBe('1.234.567')
    expect(text(2026, { type: 'INTEGER', label: 'Tahun' })).toBe('2026')
    expect(text(1101, { type: 'INTEGER', label: 'kode_wilayah' })).toBe('1101')
    expect(text('true', { type: 'BOOLEAN' })).toBe('Ya')
    expect(text('2026-12-01', { type: 'DATE' })).toBe('1 Des 2026')
  })
})

describe('a download', () => {
  it('reads commas, quotes and lines inside a value', () => {
    expect(parseCsv('\ufeffA,B\r\n"x, ""y""",1\r\n"dua\nbaris",\r\n')).toEqual([
      ['A', 'B'],
      ['x, "y"', '1'],
      ['dua\nbaris', ''],
    ])
    expect(parseCsv('A\nterakhir')).toEqual([['A'], ['terakhir']])
    expect(parseCsv('')).toEqual([])
  })

  it('becomes a workbook with a sheet about the source', async () => {
    const book = workbookOf(
      "Provinsi,Jumlah\r\n'=1+1,12\r\n",
      [column(), column({ id: '2', label: 'Jumlah', type: 'INTEGER' })],
      { data: 'Baris Rinci', about: 'Keterangan' },
      [
        ['Nama Data', 'Lowongan Contoh'],
        ['Sumber', 'Contoh'],
      ],
    )
    const bytes = new TextDecoder('latin1').decode(await bytesOf(book))
    // Sheets are stored as plain text inside the workbook.
    expect(bytes.startsWith('PK')).toBe(true)
    expect(bytes).toContain('xl/worksheets/sheet2.xml')
  })

  it('gets a name every computer accepts', () => {
    expect(fileName('Lowongan: 2026/2027 ', 'csv')).toBe('Lowongan- 2026-2027.csv')
  })
})

const bytesOf = (blob: Blob) =>
  new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(new Error('unreadable'))
    reader.readAsArrayBuffer(blob)
  })

describe('the order of a table', () => {
  it('goes up, down and back to the order of the data', () => {
    expect(nextSort('7', null, null)).toEqual({ field: '7', dir: 'ASC' })
    expect(nextSort('7', { field: '7', dir: 'ASC' }, null)).toEqual({ field: '7', dir: 'DESC' })
    expect(nextSort('7', { field: '7', dir: 'DESC' }, null)).toBeNull()
  })

  it('turns the order the editor chose around, then back to it', () => {
    const newest = { field: '7', dir: 'DESC' as const }
    expect(nextSort('7', null, newest)).toEqual({ field: '7', dir: 'ASC' })
    expect(nextSort('7', { field: '7', dir: 'ASC' }, newest)).toBeNull()
    // Another column starts from the top while the editor's order waits.
    expect(nextSort('8', null, newest)).toEqual({ field: '8', dir: 'ASC' })
  })
})
