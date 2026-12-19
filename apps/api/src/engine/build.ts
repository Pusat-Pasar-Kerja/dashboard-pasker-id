import type { FieldRole, FieldType, PrepStep } from '@dashboard/shared'
import {
  dayNumber,
  makeCodes,
  makeTable,
  NO_DAY,
  type Column,
  type Table,
  type TextColumn,
} from './table.js'

/**
 * Turns rows from a file or a query into columns. Every value arrives as text first; the type
 * is decided from the distinct values, which is fast and treats a whole column the same way.
 */
export class TextBuilder {
  private codes = new Uint32Array(1024)
  private readonly index = new Map<string, number>()
  readonly dict: string[] = []
  length = 0

  push(value: string | null) {
    if (this.length === this.codes.length) {
      const bigger = new Uint32Array(this.codes.length * 2)
      bigger.set(this.codes)
      this.codes = bigger
    }
    let code = 0
    if (value !== null && value !== '') {
      const known = this.index.get(value)
      if (known === undefined) {
        this.dict.push(value)
        code = this.dict.length
        this.index.set(value, code)
      } else code = known
    }
    this.codes[this.length] = code
    this.length += 1
  }

  finish(): TextColumn {
    const codes = makeCodes(this.length, this.dict.length)
    codes.set(this.codes.subarray(0, this.length))
    return { kind: 'text', codes, dict: this.dict }
  }
}

/** Apply a function to every distinct text; texts that become equal are joined. */
export function mapText(
  column: TextColumn,
  change: (value: string) => string | null,
  empty: string | null = null,
): TextColumn {
  const dict: string[] = []
  const index = new Map<string, number>()
  const codeOf = (value: string | null): number => {
    if (value === null || value === '') return 0
    let code = index.get(value)
    if (code === undefined) {
      dict.push(value)
      code = dict.length
      index.set(value, code)
    }
    return code
  }
  const map = new Uint32Array(column.dict.length + 1)
  map[0] = codeOf(empty)
  column.dict.forEach((value, i) => {
    map[i + 1] = codeOf(change(value))
  })
  const codes = makeCodes(column.codes.length, dict.length)
  for (let i = 0; i < codes.length; i += 1) codes[i] = map[column.codes[i] as number] as number
  return { kind: 'text', codes, dict }
}

// ---------------------------------------------------------------------------- numbers

const MARKS = /^\s*(?:Rp\.?|IDR)?\s*|\s*%?\s*$/gi
const NOTHING = /^(?:-|–|—|\.|n\/?a|null|none|nan|tidak ada|#n\/a)$/i

/** "1.234.567,5" (Indonesia) or "1,234,567.5"; null when the text is not a number. */
export function numberReader(samples: string[]): ((text: string) => number | null) | null {
  let indonesian = 0
  let english = 0
  let numeric = 0
  let checked = 0
  for (const sample of samples) {
    const text = sample.replace(MARKS, '')
    if (text === '' || NOTHING.test(text)) continue
    checked += 1
    if (/^-?\d+$/.test(text)) numeric += 1
    else if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text) && !/^-?0\./.test(text)) {
      numeric += 1
      indonesian += text.includes(',') || (text.match(/\./g) ?? []).length > 1 ? 3 : 1
    } else if (/^-?\d+,\d+$/.test(text)) {
      numeric += 1
      indonesian += /^-?\d{1,3},\d{3}$/.test(text) ? 1 : 3
    } else if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(text) || /^-?\d{1,3}(,\d{3}){2,}$/.test(text)) {
      numeric += 1
      english += 3
    } else if (/^-?\d*\.\d+(e[+-]?\d+)?$/i.test(text)) {
      numeric += 1
      english += 3
    }
  }
  if (checked === 0 || numeric < checked) return null
  const comma = indonesian > english
  return (value) => {
    const text = value.replace(MARKS, '')
    if (text === '' || NOTHING.test(text)) return null
    const plain = comma ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '')
    const number = Number(plain)
    return Number.isFinite(number) ? number : null
  }
}

// ---------------------------------------------------------------------------- dates

const MONTHS: Record<string, number> = {}
;[
  'jan januari january',
  'feb februari february pebruari',
  'mar maret march',
  'apr april',
  'mei may',
  'jun juni june',
  'jul juli july',
  'agu agustus aug august agt ags',
  'sep september sept',
  'okt oktober oct october',
  'nov november nopember',
  'des desember dec december',
].forEach((names, i) => {
  for (const name of names.split(' ')) MONTHS[name] = i + 1
})

/** A day number from the ways dates are written in Indonesian files, or null. */
export function readDay(text: string): number | null {
  const value = text.trim()
  let y: number
  let m: number
  let d: number
  let match = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?:[T ].*)?$/.exec(value)
  if (match) {
    y = Number(match[1])
    m = Number(match[2])
    d = match[3] ? Number(match[3]) : 1
  } else if ((match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[T ].*)?$/.exec(value))) {
    d = Number(match[1])
    m = Number(match[2])
    y = Number(match[3])
  } else if ((match = /^(?:(\d{1,2})[\s-]+)?([A-Za-z]{3,9})[\s-]+(\d{4})$/.exec(value))) {
    d = match[1] ? Number(match[1]) : 1
    m = MONTHS[(match[2] as string).toLowerCase()] ?? 0
    y = Number(match[3])
  } else return null
  if (y < 1800 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const day = dayNumber(y, m, d)
  // 31 February becomes March; that is a typing mistake, not a date.
  return new Date(day * 86_400_000).getUTCDate() === d ? day : null
}

// ---------------------------------------------------------------------------- types

const YES = /^(ya|yes|true|y|benar)$/i
const NO = /^(tidak|no|false|n|salah|t)$/i

export function guessType(column: Column): FieldType {
  if (column.kind === 'date') return 'DATE'
  if (column.kind === 'number') {
    for (const v of column.values) if (!Number.isNaN(v) && !Number.isInteger(v)) return 'DECIMAL'
    return 'INTEGER'
  }
  const { dict } = column
  if (dict.length === 0) return 'TEXT'
  const step = Math.max(1, Math.floor(dict.length / 5000))
  const samples = dict.filter((_, i) => i % step === 0)
  // "0812..." or "01" is a code, not an amount.
  const coded = samples.some((v) => /^0\d+$/.test(v.trim()))
  const reader = coded ? null : numberReader(samples)
  if (reader) {
    return samples.some((v) => !Number.isInteger(reader(v) ?? 0)) ? 'DECIMAL' : 'INTEGER'
  }
  if (samples.every((v) => readDay(v) !== null)) {
    return samples.some((v) => /[T ]\d{1,2}:\d{2}/.test(v) && !/[T ]00:00(:00)?/.test(v))
      ? 'DATETIME'
      : 'DATE'
  }
  if (dict.length <= 2 && samples.every((v) => YES.test(v) || NO.test(v))) return 'BOOLEAN'
  return 'TEXT'
}

/** A column as the wanted type. Values that do not fit become empty and are counted. */
export function convert(column: Column, type: FieldType): { column: Column; lost: number } {
  const rows =
    column.kind === 'text'
      ? column.codes.length
      : column.kind === 'number'
        ? column.values.length
        : column.days.length
  if (type === 'INTEGER' || type === 'DECIMAL') {
    if (column.kind === 'number') return { column, lost: 0 }
    const values = new Float64Array(rows).fill(NaN)
    if (column.kind === 'date') return { column: { kind: 'number', values }, lost: rows }
    const reader =
      numberReader(column.dict) ?? numberReader(column.dict.filter((v) => /^[\s\d.,-]+$/.test(v)))
    const map = new Float64Array(column.dict.length + 1).fill(NaN)
    const bad = new Uint8Array(column.dict.length + 1)
    column.dict.forEach((text, i) => {
      const v = reader?.(text) ?? null
      if (v === null) bad[i + 1] = NOTHING.test(text.trim()) ? 0 : 1
      else map[i + 1] = v
    })
    let lost = 0
    for (let i = 0; i < rows; i += 1) {
      const code = column.codes[i] as number
      values[i] = map[code] as number
      lost += bad[code] as number
    }
    return { column: { kind: 'number', values }, lost }
  }
  if (type === 'DATE' || type === 'DATETIME') {
    if (column.kind === 'date') return { column, lost: 0 }
    const days = new Int32Array(rows).fill(NO_DAY)
    if (column.kind === 'number') return { column: { kind: 'date', days }, lost: rows }
    const map = new Int32Array(column.dict.length + 1).fill(NO_DAY)
    column.dict.forEach((text, i) => {
      map[i + 1] = readDay(text) ?? NO_DAY
    })
    let lost = 0
    for (let i = 0; i < rows; i += 1) {
      const code = column.codes[i] as number
      days[i] = map[code] as number
      if (code !== 0 && days[i] === NO_DAY) lost += 1
    }
    return { column: { kind: 'date', days }, lost }
  }
  const text = asText(column)
  if (type === 'BOOLEAN') {
    return {
      column: mapText(text, (v) =>
        YES.test(v.trim()) || v === '1' ? 'true' : NO.test(v.trim()) || v === '0' ? 'false' : null,
      ),
      lost: 0,
    }
  }
  return { column: text, lost: 0 }
}

export function asText(column: Column): TextColumn {
  if (column.kind === 'text') return column
  const builder = new TextBuilder()
  if (column.kind === 'number') {
    for (const v of column.values) builder.push(Number.isNaN(v) ? null : String(v))
  } else {
    for (const day of column.days) {
      builder.push(day === NO_DAY ? null : new Date(day * 86_400_000).toISOString().slice(0, 10))
    }
  }
  return builder.finish()
}

const DIMENSION_NAME =
  /(^|_)(id|kode|code|tahun|year|bulan|month|minggu|week|hari|tanggal|no|nomor|urutan|rank|kbji|kbli)(_|$)/

export const guessRole = (key: string, type: FieldType): FieldRole =>
  (type === 'INTEGER' || type === 'DECIMAL') && !DIMENSION_NAME.test(key) ? 'MEASURE' : 'DIMENSION'

/** "Jumlah Orang (Laki-laki)" -> "jumlah_orang_laki_laki" */
export function fieldKey(label: string, taken: Set<string>): string {
  let base = label
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56)
  if (!/^[a-z]/.test(base)) base = `kolom_${base}`.replace(/_+$/, '')
  let key = base
  for (let n = 2; taken.has(key); n += 1) key = `${base}_${n}`
  taken.add(key)
  return key
}

/** "jumlah_orang" -> "Jumlah Orang"; headings people typed stay as they are. */
export function fieldLabel(source: string): string {
  const text = source.replace(/\s+/g, ' ').trim()
  if (/\s/.test(text) || !/^[a-z0-9_]+$/i.test(text)) return text.slice(0, 150)
  if (/[a-z][A-Z]/.test(text)) return text.replace(/([a-z])([A-Z])/g, '$1 $2').slice(0, 150)
  return text
    .split('_')
    .filter(Boolean)
    .map((word) =>
      word.length <= 4 && /^(id|kbji|kbli|bps|ump|umk|smk|sma|nib)$/i.test(word)
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(' ')
    .slice(0, 150)
}

// ---------------------------------------------------------------------------- clean-up steps

const titleCase = (text: string) =>
  text
    .toLowerCase()
    .replace(/(^|[\s\-/(])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())

export function applySteps(table: Table, steps: PrepStep[]): Table {
  let { rows } = table
  let columns = new Map(table.columns)
  for (const step of steps) {
    const source = columns.get(step.field)
    if (!source) continue
    const column = asText(source)
    if (step.step === 'TRIM') {
      columns.set(
        step.field,
        mapText(column, (v) => v.replace(/\s+/g, ' ').trim()),
      )
    } else if (step.step === 'CASE') {
      columns.set(
        step.field,
        mapText(column, (v) =>
          step.to === 'UPPER'
            ? v.toUpperCase()
            : step.to === 'LOWER'
              ? v.toLowerCase()
              : titleCase(v),
        ),
      )
    } else if (step.step === 'REPLACE') {
      columns.set(
        step.field,
        mapText(column, (v) =>
          step.whole
            ? v === step.find
              ? step.with
              : v
            : step.find === ''
              ? v
              : v.split(step.find).join(step.with),
        ),
      )
    } else if (step.step === 'FILL') {
      columns.set(
        step.field,
        mapText(column, (v) => v, step.with),
      )
    } else {
      const wanted = new Set(step.values)
      const keep = new Uint8Array(column.dict.length + 1)
      keep[0] = step.op === 'NOT_IN' ? 1 : 0
      column.dict.forEach((v, i) => {
        keep[i + 1] = step.op === 'NOT_EMPTY' ? 1 : wanted.has(v) === (step.op === 'IN') ? 1 : 0
      })
      const index: number[] = []
      for (let i = 0; i < rows; i += 1) if (keep[column.codes[i] as number]) index.push(i)
      const picked = Int32Array.from(index)
      columns = new Map([...columns].map(([key, c]) => [key, pick(c, picked)]))
      rows = picked.length
    }
  }
  return makeTable(rows, columns)
}

function pick(column: Column, index: Int32Array): Column {
  if (column.kind === 'text') {
    const codes = makeCodes(index.length, column.dict.length)
    for (let i = 0; i < index.length; i += 1) codes[i] = column.codes[index[i] as number] as number
    return { kind: 'text', codes, dict: column.dict }
  }
  if (column.kind === 'number') {
    const values = new Float64Array(index.length)
    for (let i = 0; i < index.length; i += 1)
      values[i] = column.values[index[i] as number] as number
    return { kind: 'number', values }
  }
  const days = new Int32Array(index.length)
  for (let i = 0; i < index.length; i += 1) days[i] = column.days[index[i] as number] as number
  return { kind: 'date', days }
}

// ---------------------------------------------------------------------------- personal data

/** Column names that only ever hold personal data; such columns are never stored. */
const PERSONAL_NAME =
  /(^|_)(nik|nip|ktp|npwp|email|surel|phone|telepon|telp|tlp|nohp|handphone|ponsel|nowa|whatsapp|password|kata_sandi|token)(_|$)|^(no_)?(hp|wa|kk)$|^(tanggal|tgl|tempat)_lahir$|^(birth_date|date_of_birth|dob)$|^(nama|name|nama_lengkap|full_?name|nama_(pencaker|pelamar|ibu|cp|pengguna))$|^(id_(pencaker|pelamar|user|job_?seeker)|(pencaker|pelamar|user|job_?seeker)_id)$/

/** Names that often do; people are asked to look. */
const DOUBTFUL_NAME =
  /(^|_)(kontak|contact|alamat|address|kecamatan|kelurahan|lahir|birth|agama|religion|marital|perkawinan|kawin|nikah|disabilitas|disability|deskripsi|description|kualifikasi|qualifications?)(_|$)/

const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i
const PHONE = /(?:^|\D)(?:\+?62|0)8\d{8,11}(?:\D|$)/
const NIK = /(?:^|\D)\d{16}(?:\D|$)/

export type Privacy = 'PERSONAL' | 'DOUBTFUL' | null

/** Judge one column by its name and by what is in it. */
export function privacyOf(key: string, column: Column, aboutPeople: boolean): Privacy {
  if (PERSONAL_NAME.test(key)) {
    // "Nama" in a list of provinces is not a person; "nama" next to people is.
    if (/^(nama|name)$/.test(key) && !aboutPeople) return 'DOUBTFUL'
    return 'PERSONAL'
  }
  if (column.kind === 'text' && column.dict.length > 0) {
    const step = Math.max(1, Math.floor(column.dict.length / 2000))
    let checked = 0
    let found = 0
    for (let i = 0; i < column.dict.length; i += step) {
      const text = column.dict[i] as string
      checked += 1
      if (EMAIL.test(text) || PHONE.test(text) || NIK.test(text)) found += 1
    }
    if (found / checked >= 0.3) return 'PERSONAL'
    if (found > 0) return 'DOUBTFUL'
  }
  return DOUBTFUL_NAME.test(key) ? 'DOUBTFUL' : null
}
