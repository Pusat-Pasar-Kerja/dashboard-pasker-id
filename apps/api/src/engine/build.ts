import {
  fieldKey,
  tidyName,
  type FieldRole,
  type FieldType,
  type PrepStep,
} from '@dashboard/shared'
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
/** "1 300 000": a space between groups of three figures. */
const SPACED = /(?<=\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g

/**
 * "1.234.567,5" (Indonesia) or "1,234,567.5"; null when the text is not a number. One mark
 * followed by exactly three figures ("1.234", "1,234") is read as thousands, unless other
 * values show the column writes decimals with that mark. `tolerant` decides from the values
 * that are numbers and ignores the rest, so one odd cell cannot empty a whole column.
 */
export function numberReader(
  samples: string[],
  tolerant = false,
): ((text: string) => number | null) | null {
  let indonesian = 0
  let english = 0
  let numeric = 0
  let checked = 0
  for (const sample of samples) {
    const text = sample.replace(MARKS, '').replace(SPACED, '')
    if (text === '' || NOTHING.test(text)) continue
    checked += 1
    if (/^-?\d+$/.test(text)) numeric += 1
    else if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text) && !/^-?0\./.test(text)) {
      numeric += 1
      indonesian += text.includes(',') || (text.match(/\./g) ?? []).length > 1 ? 3 : 1
    } else if (/^-?\d+,\d+$/.test(text)) {
      numeric += 1
      // "1,234" is a thousand in an English file; "1,5" and "0,125" are decimals.
      if (/^-?[1-9]\d{0,2},\d{3}$/.test(text)) english += 1
      else indonesian += 3
    } else if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(text) || /^-?\d{1,3}(,\d{3}){2,}$/.test(text)) {
      numeric += 1
      english += 3
    } else if (/^-?\d*\.\d+(e[+-]?\d+)?$/i.test(text)) {
      numeric += 1
      english += 3
    }
  }
  if (tolerant ? numeric === 0 : checked === 0 || numeric < checked) return null
  // A tie goes to the Indonesian way of writing, which most files here use.
  const comma = indonesian >= english
  return (value) => {
    const text = value.replace(MARKS, '').replace(SPACED, '')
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

/** Texts that did not fit, as shown in a warning: three at most, each kept short. */
const EXAMPLES = 3
const exampleOf = (text: string) => (text.length > 40 ? `${text.slice(0, 39)}…` : text)

/**
 * A column as the wanted type. Values that do not fit become empty; they are counted, and a
 * few of them are kept as examples for the warning.
 */
export function convert(
  column: Column,
  type: FieldType,
): { column: Column; lost: number; examples: string[] } {
  const rows =
    column.kind === 'text'
      ? column.codes.length
      : column.kind === 'number'
        ? column.values.length
        : column.days.length
  if (type === 'INTEGER' || type === 'DECIMAL') {
    if (column.kind === 'number') return { column, lost: 0, examples: [] }
    const values = new Float64Array(rows).fill(NaN)
    if (column.kind === 'date') {
      return { column: { kind: 'number', values }, lost: rows, examples: [] }
    }
    const reader = numberReader(column.dict, true)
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
    return { column: { kind: 'number', values }, lost, examples: examplesOf(column.dict, bad) }
  }
  if (type === 'DATE' || type === 'DATETIME') {
    if (column.kind === 'date') return { column, lost: 0, examples: [] }
    const days = new Int32Array(rows).fill(NO_DAY)
    if (column.kind === 'number') {
      return { column: { kind: 'date', days }, lost: rows, examples: [] }
    }
    const map = new Int32Array(column.dict.length + 1).fill(NO_DAY)
    const bad = new Uint8Array(column.dict.length + 1)
    column.dict.forEach((text, i) => {
      const day = readDay(text)
      if (day === null) bad[i + 1] = NOTHING.test(text.trim()) ? 0 : 1
      else map[i + 1] = day
    })
    let lost = 0
    for (let i = 0; i < rows; i += 1) {
      const code = column.codes[i] as number
      days[i] = map[code] as number
      lost += bad[code] as number
    }
    return { column: { kind: 'date', days }, lost, examples: examplesOf(column.dict, bad) }
  }
  const text = asText(column)
  if (type === 'BOOLEAN') {
    return {
      column: mapText(text, (v) =>
        YES.test(v.trim()) || v === '1' ? 'true' : NO.test(v.trim()) || v === '0' ? 'false' : null,
      ),
      lost: 0,
      examples: [],
    }
  }
  return { column: text, lost: 0, examples: [] }
}

function examplesOf(dict: string[], bad: Uint8Array): string[] {
  const out: string[] = []
  for (let i = 0; i < dict.length && out.length < EXAMPLES; i += 1) {
    if (bad[i + 1]) out.push(exampleOf(dict[i] as string))
  }
  return out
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

// ---------------------------------------------------------------------------- clean-up steps

/**
 * What one step does to one text value, or null for a step that keeps rows instead. Rows read
 * straight from a source table go through the same changes as a copy does.
 */
export function stepOnText(step: PrepStep): ((value: string) => string | null) | null {
  switch (step.step) {
    case 'TRIM':
      return (v) => v.replace(/\s+/g, ' ').trim()
    case 'CASE':
      return (v) =>
        step.to === 'UPPER' ? v.toUpperCase() : step.to === 'LOWER' ? v.toLowerCase() : tidyName(v)
    case 'REPLACE':
      return (v) =>
        step.whole
          ? v === step.find
            ? step.with
            : v
          : step.find === ''
            ? v
            : v.split(step.find).join(step.with)
    case 'FILL':
      return (v) => v
    case 'MERGE': {
      const merged = new Set(step.values)
      return (v) => (merged.has(v) ? step.into : v)
    }
    case 'KEEP':
      return null
  }
}

/** The same changes for one cell; an empty result counts as no value, as in a column. */
export function stepsOnValue(steps: PrepStep[], value: string | null): string | null {
  let out = value === '' ? null : value
  for (const step of steps) {
    if (step.step === 'FILL') {
      if (out === null) out = step.with
      continue
    }
    const change = stepOnText(step)
    if (change && out !== null) out = change(out)
    if (out === '') out = null
  }
  return out
}

export function applySteps(table: Table, steps: PrepStep[]): Table {
  let { rows } = table
  let columns = new Map(table.columns)
  for (const step of steps) {
    const source = columns.get(step.field)
    if (!source) continue
    const column = asText(source)
    const change = stepOnText(step)
    if (change) {
      columns.set(step.field, mapText(column, change, step.step === 'FILL' ? step.with : null))
    } else if (step.step === 'KEEP') {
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

const words = (...list: string[]) => new RegExp(`(^|_)(${list.join('|')})(_|$)`)

/** Names of columns that only ever hold personal data; such columns are never stored. */
const PERSONAL_NAMES = [
  // Numbers and addresses of one person, wherever they stand in the name.
  words('nik', 'nip', 'ktp', 'noktp', 'npwp', 'paspor', 'passport', 'rekening', 'norek'),
  words('email', 'surel', 'password', 'kata_sandi', 'token', 'tanda_tangan', 'ttd'),
  words('phone', 'telepon', 'telp', 'tlp', 'notelp', 'nohp', 'hp', 'handphone', 'ponsel'),
  words(
    'nowa',
    'whatsapp',
    '(no|nomor)_(wa|kk|bpjs|sim|identitas|induk(?!_berusaha))',
    'kartu_keluarga',
  ),
  /^(wa|kk|ttl)$/,
  // Day and place of birth; the year alone says less and is only pointed out.
  words('(tanggal|tgl|tempat|tmpt?|waktu)_?(lahir|lhr)', 'birth_?(date|day|place)'),
  words('date_of_birth', 'place_of_birth', 'dob'),
  /^id_(pencaker|pelamar|user|job_?seeker)$|^(pencaker|pelamar|user|job_?seeker)_id$/,
  /^(narahubung|pic|contact_person)$/,
]

/** "Nama" with one of these is somebody's name … */
const NAME = words('nama', 'nm', 'name')
const PERSON = words(
  ...['lengkap', 'depan', 'belakang', 'panggilan', 'asli', 'orang', 'individu', 'kontak', 'cp'],
  ...['pencaker', 'pencari_kerja', 'pelamar', 'pendaftar', 'pemohon', 'peserta', 'penerima'],
  ...['pekerja', 'karyawan', 'pegawai', 'petugas', 'siswa', 'mahasiswa', 'alumni', 'lulusan'],
  ...['responden', 'anggota', 'pengguna', 'pemilik', 'penanggung_jawab', 'pimpinan', 'direktur'],
  ...['ibu', 'ayah', 'suami', 'istri', 'anak', 'wali', 'pmi', 'tki', 'tka', 'pic', 'narahubung'],
  ...['full', 'first', 'last', 'middle', 'nick', 'family', 'contact', 'user', 'applicant'],
  ...['candidate', 'employee', 'person', 'job_?seeker'],
)
const JOINED_NAME = /^(nama(lengkap|depan|belakang|panggilan)|(full|first|last|nick|user)name)$/
/** … unless it is the name of one of these. */
const THING = words(
  ...['perusahaan', 'company', 'pt', 'jabatan', 'pekerjaan', 'job', 'lembaga', 'instansi', 'unit'],
  ...['sekolah', 'kampus', 'universitas', 'program', 'pelatihan', 'kegiatan', 'kelompok', 'grup'],
  ...['group', 'kategori', 'jenis', 'provinsi', 'kabupaten', 'kota', 'negara', 'wilayah'],
  ...['kecamatan', 'kelurahan', 'desa', 'produk', 'usaha', 'bidang', 'sektor', 'jurusan'],
)

/** Next to people these are theirs; next to companies they are often public. */
const THEIRS = words(
  ...['alamat', 'address', 'username', 'instagram', 'facebook', 'linkedin', 'twitter', 'tiktok'],
  ...['telegram', 'foto', 'photo', 'url_cv', 'cv_url', 'file_cv', 'cv_file', 'latitude'],
  ...['longitude'],
)

/** Names that often hold something personal; people are asked to look. */
const DOUBTFUL_NAME = words(
  ...['kontak', 'contact', 'kecamatan', 'kelurahan', 'lahir', 'birth', 'agama', 'religion'],
  ...['marital', 'perkawinan', 'kawin', 'nikah', 'disabilitas', 'disability', 'deskripsi'],
  ...['description', 'kualifikasi', 'qualifications?'],
)

export function privacyOfName(key: string, aboutPeople: boolean): Privacy {
  if (PERSONAL_NAMES.some((name) => name.test(key)) || JOINED_NAME.test(key)) return 'PERSONAL'
  // "Nama" in a list of provinces is not a person; "nama" next to people is.
  if (/^(nama|nm|name)$/.test(key)) return aboutPeople ? 'PERSONAL' : 'DOUBTFUL'
  if (NAME.test(key) && PERSON.test(key)) return THING.test(key) ? 'DOUBTFUL' : 'PERSONAL'
  if (THEIRS.test(key)) return aboutPeople ? 'PERSONAL' : 'DOUBTFUL'
  return DOUBTFUL_NAME.test(key) ? 'DOUBTFUL' : null
}

/** Bounded on both sides of the @: unbounded, one long text without spaces takes minutes. */
const EMAIL = /[^\s@]{1,64}@[^\s@]{1,255}\.[a-z]{2,24}/i
const PHONE = /(?:^|\D)(?:\+?62|0)(?:8\d{8,11}|[ -]?8\d{1,2}[ -]\d{3,4}[ -]?\d{3,5})(?:\D|$)/
const NIK = /(?:^|\D)\d{16}(?:\D|$)/
/** Stored as a number: region, birth date (women: day + 40) and a serial number. */
const NIK_NUMBER =
  /^(1[1-9]|[2-9]\d)\d{4}(0[1-9]|[12]\d|3[01]|4[1-9]|[56]\d|7[01])(0[1-9]|1[0-2])\d{6}$/
const PHONE_NUMBER = /^(62)?8[1-9]\d{7,10}$/

const EMAIL_ANYWHERE = new RegExp(EMAIL.source, 'gi')
const PHONE_ANYWHERE =
  /(^|\D)((?:\+?62|0)(?:8\d{8,11}|[ -]?8\d{1,2}[ -]\d{3,4}[ -]?\d{3,5}))(?=\D|$)/g
const NIK_ANYWHERE = /(^|\D)\d{16}(?=\D|$)/g
export const MASKED_CONTACT = '•••'

/**
 * Text for everybody to read: e-mail addresses, phone numbers and NIK inside it are blanked.
 * Job descriptions often carry the phone number of a recruiter.
 */
export function maskContacts(text: string): string {
  if (!/\d|@/.test(text)) return text
  return text
    .replace(EMAIL_ANYWHERE, MASKED_CONTACT)
    .replace(PHONE_ANYWHERE, `$1${MASKED_CONTACT}`)
    .replace(NIK_ANYWHERE, `$1${MASKED_CONTACT}`)
}

/** About 2,000 values, spread over the whole column. */
function sample<T>(values: ArrayLike<T>): T[] {
  const step = Math.max(1, Math.floor(values.length / 2000))
  const out: T[] = []
  for (let i = 0; i < values.length; i += step) out.push(values[i] as T)
  return out
}

function privacyOfValues(column: Column): Privacy {
  if (column.kind === 'text') {
    const texts = sample(column.dict)
    const found = texts.filter(
      (v) => (v.includes('@') && EMAIL.test(v)) || PHONE.test(v) || NIK.test(v),
    ).length
    return found === 0 ? null : found / texts.length >= 0.3 ? 'PERSONAL' : 'DOUBTFUL'
  }
  if (column.kind === 'number') {
    const texts = sample(column.values)
      .filter((v) => !Number.isNaN(v))
      .map(String)
    const share = (pattern: RegExp) => texts.filter((v) => pattern.test(v)).length / texts.length
    // Amounts may look like one now and then; a whole column of them does not.
    if (texts.length > 0 && share(NIK_NUMBER) >= 0.3) return 'PERSONAL'
    if (texts.length >= 5 && share(PHONE_NUMBER) >= 0.8) return 'PERSONAL'
  }
  return null
}

export type Privacy = 'PERSONAL' | 'DOUBTFUL' | null

/**
 * Judge one column by its name, by what it is called in its own table, and by what is in it.
 * It catches mistakes, not intentions: somebody who may write SQL can always rename things.
 * Source databases should offer views without personal columns.
 */
export function privacyOf(
  key: string,
  column: Column,
  aboutPeople: boolean,
  origin?: string,
): Privacy {
  const found = [
    privacyOfName(key, aboutPeople),
    origin ? privacyOfName(fieldKey(origin, new Set()), aboutPeople) : null,
    privacyOfValues(column),
  ]
  return found.includes('PERSONAL') ? 'PERSONAL' : found.includes('DOUBTFUL') ? 'DOUBTFUL' : null
}
