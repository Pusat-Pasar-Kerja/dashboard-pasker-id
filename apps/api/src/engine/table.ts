import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'

/**
 * One data snapshot in memory, column by column. Text is stored once in a dictionary and the
 * rows only hold small numbers, so a million rows fit in a few dozen megabytes and a chart is
 * a loop over plain arrays. Nothing here ever touches the source database.
 */
export type Codes = Uint8Array | Uint16Array | Uint32Array

export interface TextColumn {
  kind: 'text'
  /** Code 0 = empty; code n = dict[n - 1]. */
  codes: Codes
  dict: string[]
}
export interface NumberColumn {
  kind: 'number'
  /** NaN = empty. */
  values: Float64Array
}
export interface DateColumn {
  kind: 'date'
  /** Days since 1 January 1970; NO_DAY = empty. */
  days: Int32Array
}
export type Column = TextColumn | NumberColumn | DateColumn

export const NO_DAY = -2147483648

export interface Table {
  rows: number
  columns: Map<string, Column>
  /** Derived things (member lists, calculated columns) that live as long as the table. */
  cache: Map<string, unknown>
}

export const makeTable = (rows: number, columns: Map<string, Column>): Table => ({
  rows,
  columns,
  cache: new Map(),
})

/** The smallest array that can hold codes up to `max`. */
export function makeCodes(length: number, max: number): Codes {
  if (max <= 0xff) return new Uint8Array(length)
  if (max <= 0xffff) return new Uint16Array(length)
  return new Uint32Array(length)
}

export const DAY_MS = 86_400_000
export const dayNumber = (year: number, month: number, day: number) =>
  Math.round(Date.UTC(year, month - 1, day) / DAY_MS)
export const dayText = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)

export function columnBytes(column: Column): number {
  if (column.kind === 'number') return column.values.byteLength
  if (column.kind === 'date') return column.days.byteLength
  let text = 0
  for (const entry of column.dict) text += 40 + entry.length * 2
  return column.codes.byteLength + text
}

export function tableBytes(table: Table): number {
  let total = 1000
  for (const column of table.columns.values()) total += columnBytes(column)
  return total
}

// ---------------------------------------------------------------------------- file format

const MAGIC = 0x31435044 // "DPC1"

interface ColumnHeader {
  key: string
  kind: Column['kind']
  array: 'u8' | 'u16' | 'u32' | 'i32' | 'f64'
  offset: number
  dict?: string[]
}

function packNumbers(values: Float64Array): {
  array: 'i32' | 'f64'
  data: Int32Array | Float64Array
} {
  const small = new Int32Array(values.length)
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i] as number
    if (Number.isNaN(v)) small[i] = NO_DAY
    else if (Number.isInteger(v) && v > NO_DAY && v <= 2147483647) small[i] = v
    else return { array: 'f64', data: values }
  }
  return { array: 'i32', data: small }
}

const gzipAsync = promisify(gzip)
const gunzipAsync = promisify(gunzip)

/** The table as bytes for the private data folder. */
export async function encodeTable(table: Table): Promise<Buffer> {
  const parts: { offset: number; data: Uint8Array }[] = []
  const columns: ColumnHeader[] = []
  let offset = 0
  for (const [key, column] of table.columns) {
    let array: ColumnHeader['array']
    let data: Codes | Int32Array | Float64Array
    if (column.kind === 'text') {
      data = column.codes
      array = data.BYTES_PER_ELEMENT === 1 ? 'u8' : data.BYTES_PER_ELEMENT === 2 ? 'u16' : 'u32'
    } else if (column.kind === 'date') {
      data = column.days
      array = 'i32'
    } else {
      const packed = packNumbers(column.values)
      data = packed.data
      array = packed.array
    }
    columns.push({
      key,
      kind: column.kind,
      array,
      offset,
      ...(column.kind === 'text' && { dict: column.dict }),
    })
    parts.push({ offset, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) })
    offset += Math.ceil(data.byteLength / 8) * 8
  }
  const header = Buffer.from(JSON.stringify({ rows: table.rows, columns }), 'utf8')
  const start = Math.ceil((8 + header.length) / 8) * 8
  const out = Buffer.alloc(start + offset)
  out.writeUInt32LE(MAGIC, 0)
  out.writeUInt32LE(header.length, 4)
  header.copy(out, 8)
  for (const part of parts) out.set(part.data, start + part.offset)
  return gzipAsync(out, { level: 4 })
}

export async function decodeTable(file: Buffer): Promise<Table> {
  const raw = await gunzipAsync(file)
  if (raw.length < 8 || raw.readUInt32LE(0) !== MAGIC) throw new Error('Not a data snapshot')
  const headerLength = raw.readUInt32LE(4)
  const header = JSON.parse(raw.toString('utf8', 8, 8 + headerLength)) as {
    rows: number
    columns: ColumnHeader[]
  }
  const start = Math.ceil((8 + headerLength) / 8) * 8
  const { rows } = header
  const width = { u8: 1, u16: 2, u32: 4, i32: 4, f64: 8 } as const
  const columns = new Map<string, Column>()
  for (const head of header.columns) {
    // A copy with its own aligned memory, so the big file buffer can be freed.
    const from = start + head.offset
    const bytes = new Uint8Array(raw.subarray(from, from + rows * width[head.array])).buffer
    if (head.kind === 'text') {
      const codes =
        head.array === 'u8'
          ? new Uint8Array(bytes)
          : head.array === 'u16'
            ? new Uint16Array(bytes)
            : new Uint32Array(bytes)
      columns.set(head.key, { kind: 'text', codes, dict: head.dict ?? [] })
    } else if (head.kind === 'date') {
      columns.set(head.key, { kind: 'date', days: new Int32Array(bytes) })
    } else if (head.array === 'f64') {
      columns.set(head.key, { kind: 'number', values: new Float64Array(bytes) })
    } else {
      const small = new Int32Array(bytes)
      const values = new Float64Array(rows)
      for (let i = 0; i < rows; i += 1) {
        const v = small[i] as number
        values[i] = v === NO_DAY ? NaN : v
      }
      columns.set(head.key, { kind: 'number', values })
    }
  }
  return makeTable(rows, columns)
}

/** One cell as the API sends it: text, number, or a day as YYYY-MM-DD. */
export function cellValue(column: Column, row: number): string | number | null {
  if (column.kind === 'text') {
    const code = column.codes[row] as number
    return code === 0 ? null : (column.dict[code - 1] as string)
  }
  if (column.kind === 'number') {
    const v = column.values[row] as number
    return Number.isNaN(v) ? null : v
  }
  const day = column.days[row] as number
  return day === NO_DAY ? null : dayText(day)
}

/** The same column seen through a list of rows; -1 = no match, so the cell is empty. */
export function gather(column: Column, index: Int32Array): Column {
  const n = index.length
  if (column.kind === 'text') {
    const codes = makeCodes(n, column.dict.length)
    for (let i = 0; i < n; i += 1) {
      const r = index[i] as number
      codes[i] = r < 0 ? 0 : (column.codes[r] as number)
    }
    return { kind: 'text', codes, dict: column.dict }
  }
  if (column.kind === 'number') {
    const values = new Float64Array(n)
    for (let i = 0; i < n; i += 1) {
      const r = index[i] as number
      values[i] = r < 0 ? NaN : (column.values[r] as number)
    }
    return { kind: 'number', values }
  }
  const days = new Int32Array(n)
  for (let i = 0; i < n; i += 1) {
    const r = index[i] as number
    days[i] = r < 0 ? NO_DAY : (column.days[r] as number)
  }
  return { kind: 'date', days }
}
