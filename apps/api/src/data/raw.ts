import { fieldKey, fieldLabel, UPLOAD_LIMITS, type UploadPreview } from '@dashboard/shared'
import { guessType, privacyOf, TextBuilder } from '../engine/build.js'
import { cellValue, type Column } from '../engine/table.js'
import { decodeText, findDelimiter, readCsv } from './csv.js'
import { openWorkbook, WorkbookError } from './xlsx.js'

/** A refresh that cannot go on. `code` is translated on the screen, `detail` is shown as is. */
export class DataProblem extends Error {
  constructor(
    readonly code:
      | 'SOURCE_UNREACHABLE'
      | 'SOURCE_DENIED'
      | 'SOURCE_SECRET_MISSING'
      | 'SOURCE_TIMEOUT'
      | 'SOURCE_SQL'
      | 'SOURCE_OFF'
      | 'MISSING_COLUMNS'
      | 'TOO_MANY_ROWS'
      | 'TOO_MANY_COLUMNS'
      | 'EMPTY'
      | 'UNREADABLE_FILE'
      | 'SHEET_NOT_FOUND'
      | 'INTERRUPTED'
      | 'INTERNAL',
    readonly detail = '',
  ) {
    super(detail ? `${code}: ${detail}` : code)
  }
}

const NOTHING = /^(?:-|–|—|n\/a|null)$/i

/** Collects one column: numbers stay numbers until the first real text arrives. */
export class ValueBuilder {
  private numbers: Float64Array | null = new Float64Array(1024)
  private texts: TextBuilder | null = null
  private length = 0
  private filled = 0

  push(value: string | number | null | undefined): void {
    if (typeof value === 'string') value = value.trim()
    const empty = value === null || value === undefined || value === ''
    if (!empty) this.filled += 1
    if (this.texts) {
      this.texts.push(empty ? null : String(value))
    } else if (empty || typeof value === 'number' || NOTHING.test(value as string)) {
      let { numbers } = this
      if (numbers && this.length === numbers.length) {
        const bigger = new Float64Array(numbers.length * 2)
        bigger.set(numbers)
        this.numbers = bigger
        numbers = bigger
      }
      if (numbers) numbers[this.length] = typeof value === 'number' ? value : NaN
    } else {
      this.texts = new TextBuilder()
      for (let i = 0; i < this.length; i += 1) {
        const v = (this.numbers as Float64Array)[i] as number
        this.texts.push(Number.isNaN(v) ? null : String(v))
      }
      this.numbers = null
      this.texts.push(String(value))
    }
    this.length += 1
  }

  get isEmpty() {
    return this.filled === 0
  }

  finish(): Column {
    if (this.texts) return this.texts.finish()
    // A column without a single value says nothing about its type: text.
    if (this.filled === 0) {
      const builder = new TextBuilder()
      for (let i = 0; i < this.length; i += 1) builder.push(null)
      return builder.finish()
    }
    return {
      kind: 'number',
      values: (this.numbers as Float64Array).slice(0, this.length),
    }
  }
}

/** Rows as they came in: a heading and a column for everything that has one. */
export interface RawTable {
  headings: string[]
  columns: Column[]
  rows: number
  /** From a database: what each column is called in its table ('' = worked out). */
  origins?: string[]
}

export interface FileShape {
  sheet?: string | null
  header_row?: number | null
}

type Reader = (onRow: (cells: (string | number | null)[]) => boolean | void) => void

/**
 * Official tables often start with a title and an empty line. The heading row is the first
 * one that is about as wide as the widest of the first rows.
 */
export function findHeaderRow(rows: (string | number | null)[][]): number {
  const filled = rows.map((r) => r.filter((v) => v !== null && String(v).trim() !== '').length)
  const widest = Math.max(1, ...filled)
  const at = filled.findIndex((n) => n >= Math.max(1, Math.ceil(widest * 0.7)))
  return (at < 0 ? 0 : at) + 1
}

function readWith(read: Reader, shape: FileShape): { raw: RawTable; headerRow: number } {
  let headerRow = shape.header_row ?? 0
  if (!headerRow) {
    const first: (string | number | null)[][] = []
    read((cells) => {
      first.push(cells)
      return first.length < 25
    })
    headerRow = findHeaderRow(first)
  }
  let line = 0
  let headings: string[] = []
  let builders: ValueBuilder[] = []
  let rows = 0
  read((cells) => {
    line += 1
    if (line < headerRow) return
    if (line === headerRow) {
      if (cells.length > UPLOAD_LIMITS.columns) throw new DataProblem('TOO_MANY_COLUMNS')
      headings = cells.map((v) =>
        String(v ?? '')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      builders = headings.map(() => new ValueBuilder())
      return
    }
    if (cells.every((v) => v === null || v === undefined || String(v).trim() === '')) return
    // Values to the right of the last heading still belong to somebody: give them a name.
    while (builders.length < Math.min(cells.length, UPLOAD_LIMITS.columns)) {
      const builder = new ValueBuilder()
      for (let i = 0; i < rows; i += 1) builder.push(null)
      builders.push(builder)
      headings.push('')
    }
    builders.forEach((builder, i) => builder.push(cells[i] ?? null))
    rows += 1
    if (rows > UPLOAD_LIMITS.rows) {
      throw new DataProblem('TOO_MANY_ROWS', UPLOAD_LIMITS.rows.toLocaleString('id-ID'))
    }
  })
  const keep = builders.map((b, i) => headings[i] !== '' || !b.isEmpty)
  return {
    headerRow,
    raw: {
      headings: headings.map((h, i) => h || `Kolom ${i + 1}`).filter((_, i) => keep[i]),
      columns: builders.filter((_, i) => keep[i]).map((b) => b.finish()),
      rows,
    },
  }
}

export interface FileContent {
  raw: RawTable
  sheets: { name: string; rows: number }[]
  sheet: string | null
  headerRow: number
}

/** Read an uploaded CSV or Excel file. */
export function readDataFile(bytes: Buffer, ext: 'csv' | 'xlsx', shape: FileShape): FileContent {
  if (ext === 'csv') {
    const text = decodeText(bytes)
    const delimiter = findDelimiter(text)
    const { raw, headerRow } = readWith((onRow) => readCsv(text, delimiter, onRow), shape)
    return { raw, sheets: [], sheet: null, headerRow }
  }
  try {
    const workbook = openWorkbook(bytes)
    const sheet = shape.sheet ?? (workbook.sheets[0]?.name as string)
    const { raw, headerRow } = readWith((onRow) => workbook.read(sheet, onRow), shape)
    return { raw, sheets: workbook.sheets, sheet, headerRow }
  } catch (error) {
    if (error instanceof WorkbookError) {
      throw new DataProblem(
        error.message === 'SHEET_NOT_FOUND' ? 'SHEET_NOT_FOUND' : 'UNREADABLE_FILE',
        error.message === 'SHEET_NOT_FOUND' ? (shape.sheet ?? '') : '',
      )
    }
    throw error
  }
}

const ABOUT_PEOPLE =
  /pencaker|pencari_kerja|pelamar|job_?seeker|umur|usia|jenis_kelamin|gender|jumlah_orang|penduduk|peserta/

/** The keys of a raw table, in the same order every time the same headings arrive. */
export function rawKeys(headings: string[]): string[] {
  const taken = new Set<string>()
  return headings.map((heading) => fieldKey(heading, taken))
}

export function describeRaw(
  raw: RawTable,
): Pick<UploadPreview, 'columns' | 'row_count' | 'personal' | 'doubtful' | 'looks_like_people'> {
  const keys = rawKeys(raw.headings)
  const people = keys.some((key) => ABOUT_PEOPLE.test(key))
  const personal: string[] = []
  const doubtful: string[] = []
  const columns: UploadPreview['columns'] = []
  raw.columns.forEach((column, i) => {
    const key = keys[i] as string
    const heading = raw.headings[i] as string
    const privacy = privacyOf(key, column, people)
    if (privacy === 'PERSONAL') {
      // Not even a sample leaves the server.
      personal.push(heading)
      return
    }
    if (privacy === 'DOUBTFUL') doubtful.push(heading)
    const samples: string[] = []
    for (let row = 0; row < raw.rows && samples.length < 4; row += 1) {
      const value = cellValue(column, row)
      if (value === null) continue
      const text = String(value).slice(0, 80)
      if (!samples.includes(text)) samples.push(text)
      if (row > 2000) break
    }
    columns.push({ key, label: fieldLabel(heading), type: guessType(column), samples })
  })
  return { columns, row_count: raw.rows, personal, doubtful, looks_like_people: people }
}
