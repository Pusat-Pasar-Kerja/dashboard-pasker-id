import {
  fieldKey,
  fieldLabel,
  UPLOAD_LIMITS,
  type LeftOut,
  type UploadPreview,
} from '@dashboard/shared'
import { guessRole, guessType, privacyOf, TextBuilder } from '../engine/build.js'
import { cellValue, type Column } from '../engine/table.js'
import { decodeText, findDelimiter, readCsv } from './csv.js'
import { findHeaderRow, headingText, joinHeadings, orderOf } from './headings.js'
import {
  countFilled,
  isFilled,
  judge,
  LONGEST_FOOTER,
  MOST_ASIDE,
  startsFooter,
  summaryOf,
  type Aside,
  type Cell,
  type Verdict,
} from './report.js'
import { openWorkbook, WorkbookError } from './xlsx.js'

/** A refresh that cannot go on. `code` is translated on the screen, `detail` is shown as is. */
export class DataProblem extends Error {
  constructor(
    readonly code:
      | 'SOURCE_UNREACHABLE'
      | 'SOURCE_DENIED'
      | 'SOURCE_OWN'
      | 'SOURCE_SECRET_MISSING'
      | 'SOURCE_PASSWORD_KEY_MISSING'
      | 'SOURCE_PASSWORD_UNREADABLE'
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
      | 'LIVE_TABLE_GONE'
      | 'LIVE_KEY_GONE'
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

/** `held`: numbers of cells merged downwards that also cover this row, by column. */
type OnRow = (cells: Cell[], held?: [number, number][]) => boolean | void
type Reader = (onRow: OnRow) => void

/** Everything below the headings, a column for every cell of a row. */
interface Collected {
  headings: string[]
  columns: Column[]
  /** Has a heading or a value: the others are only the empty margin of a sheet. */
  used: boolean[]
  rows: number
  /** Rows that do not look like data; not in `columns`. */
  aside: Aside[]
  last: { line: number; cells: Cell[] } | null
}

/** Read the rows; with a verdict, all of them except the lines it leaves out. */
function collect(read: Reader, headerRow: number, verdict?: Verdict): Collected {
  let line = 0
  let headings: string[] = []
  let builders: ValueBuilder[] = []
  let rows = 0
  let last: Collected['last'] = null
  let above: Cell[] = []
  /** Columns such as a year or a code: merged downwards, they hold for every row. */
  let repeats: boolean[] = []
  const aside: Aside[] = []
  let footer: Aside[] = []
  /** How many cells a line below the table may fill. */
  let narrow = 0
  /** A list of one column has no totals and no notes. */
  let isTable = false
  let empty = false
  const groupColumns = new Set(verdict?.groups.values())
  /** The name of the group a row belongs to, by column. */
  const groupNames = new Map<number, Cell>()

  const add = (cells: Cell[], at: number) => {
    // Values to the right of the last heading still belong to somebody: give them a name.
    while (builders.length < Math.min(cells.length, UPLOAD_LIMITS.columns)) {
      const builder = new ValueBuilder()
      for (let i = 0; i < rows; i += 1) builder.push(null)
      builders.push(builder)
      headings.push('')
    }
    builders.forEach((builder, i) => builder.push(cells[i] ?? null))
    last = { line: at, cells }
    rows += 1
    if (rows > UPLOAD_LIMITS.rows) {
      throw new DataProblem('TOO_MANY_ROWS', UPLOAD_LIMITS.rows.toLocaleString('id-ID'))
    }
  }

  /** The table goes on, so what seemed to stand below it is part of it. */
  const release = () => {
    for (const row of footer) add(row.cells, row.line)
    footer = []
  }

  read((cells, held) => {
    line += 1
    if (line < headerRow) {
      above = cells
      return
    }
    if (line === headerRow) {
      if (cells.length > UPLOAD_LIMITS.columns) throw new DataProblem('TOO_MANY_COLUMNS')
      headings = joinHeadings(above, cells) ?? cells.map(headingText)
      builders = headings.map(() => new ValueBuilder())
      repeats = headings.map((h) => guessRole(fieldKey(h, new Set()), 'INTEGER') === 'DIMENSION')
      const width = countFilled(headings)
      isTable = width > 1
      narrow = Math.min(3, Math.max(1, Math.floor(width / 3)))
      return
    }
    for (const [column, value] of held ?? []) if (repeats[column]) cells[column] = value
    const filled = countFilled(cells)
    if (filled === 0) {
      empty = true
      return
    }
    const afterEmpty = empty
    empty = false
    if (verdict) {
      if (verdict.drop.has(line)) {
        groupNames.delete(verdict.groups.get(line) ?? -1)
        return
      }
      // A pivot table names a group in its first row only.
      for (const column of groupColumns) {
        if (isFilled(cells[column])) groupNames.set(column, cells[column] as Cell)
        else cells[column] = groupNames.get(column) ?? null
      }
      add(cells, line)
      return
    }
    if (isTable && aside.length < MOST_ASIDE) {
      const isFirst = rows === 0 && aside.length === 0
      const found = (isFirst ? orderOf(cells) : null) ?? summaryOf(cells, last?.cells ?? [])
      if (found) {
        aside.push({ ...found, line, at: rows, cells })
        return
      }
    }
    if (isTable && filled <= narrow && (footer.length > 0 || startsFooter(cells, afterEmpty))) {
      footer.push({ kind: 'NOTE', label: headingText(cells.find(isFilled)), line, at: rows, cells })
      if (footer.length <= LONGEST_FOOTER) return
      narrow = 0
      release()
      return
    }
    release()
    add(cells, line)
  })
  return {
    headings,
    columns: builders.map((b) => b.finish()),
    used: builders.map((b, i) => headings[i] !== '' || !b.isEmpty),
    rows,
    aside: [...aside, ...footer],
    last,
  }
}

function readWith(read: Reader, shape: FileShape): Omit<FileContent, 'sheets' | 'sheet'> {
  let headerRow = shape.header_row ?? 0
  if (!headerRow) {
    const first: Cell[][] = []
    read((cells) => {
      first.push(cells)
      return first.length < 25
    })
    headerRow = findHeaderRow(first)
  }
  let table = collect(read, headerRow)
  const { aside } = table
  const verdict = judge(table, aside)
  const { drop, groups, skipped, summaries, times } = verdict
  // Something that was set apart is data after all, or names are missing: read once more.
  if (groups.size > 0 || aside.length !== drop.size || aside.some((row) => !drop.has(row.line))) {
    table = collect(read, headerRow, verdict)
  }
  const { headings, columns, used, rows } = table
  return {
    headerRow,
    skipped,
    summaries,
    times,
    raw: {
      headings: headings.map((h, i) => h || `Kolom ${i + 1}`).filter((_, i) => used[i]),
      columns: columns.filter((_, i) => used[i]),
      rows,
    },
  }
}

export interface FileContent {
  raw: RawTable
  skipped: LeftOut
  summaries: LeftOut
  times: number
  sheets: { name: string; rows: number }[]
  sheet: string | null
  headerRow: number
}

/** Read an uploaded CSV or Excel file. */
export function readDataFile(bytes: Buffer, ext: 'csv' | 'xlsx', shape: FileShape): FileContent {
  if (ext === 'csv') {
    const text = decodeText(bytes)
    const delimiter = findDelimiter(text)
    const read = readWith((onRow) => readCsv(text, delimiter, onRow), shape)
    return { ...read, sheets: [], sheet: null }
  }
  try {
    const workbook = openWorkbook(bytes)
    const sheet = shape.sheet ?? (workbook.sheets[0]?.name as string)
    const read = readWith(
      (onRow) => workbook.read(sheet, (cells, _row, held) => onRow(cells, held)),
      shape,
    )
    return { ...read, sheets: workbook.sheets, sheet }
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
