import type { FieldType, SourceTable, SqlResult, UploadPreview } from '@dashboard/shared'

/** A column as the new-dataset steps show it, wherever it comes from. */
export interface DraftColumn {
  /** The field key the server will give it. */
  key: string
  /** The name in the file or the database. */
  source: string
  label: string
  type: FieldType
  samples: string[]
  comment: string | null
  /** Personal data: never stored. */
  personal: boolean
  /** Might be personal: a person has to look. */
  doubtful: boolean
}

/**
 * The same rule the server uses to name a column. It is only needed for tables and SQL; an
 * uploaded file already answers with its keys.
 */
function columnKey(name: string, taken: Set<string>): string {
  let base = name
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

export function columnKeys(names: string[]): string[] {
  const taken = new Set<string>()
  return names.map((name) => columnKey(name, taken))
}

/** A key that is still free, for a calculated field. */
export const freeKey = (label: string, taken: string[]): string =>
  columnKey(label.trim() || 'hitungan', new Set(taken))

const SHORT_NAMES = /^(id|kbji|kbli|bps|ump|umk|smk|sma|nib)$/i

/** As long as the server keeps a label. */
const LONGEST = 150

/** "jumlah_orang" -> "Jumlah Orang"; headings people typed stay as they are. */
export function columnLabel(name: string): string {
  const text = name.replace(/\s+/g, ' ').trim()
  if (/\s/.test(text) || !/^[a-z0-9_]+$/i.test(text)) return text.slice(0, LONGEST)
  if (/[a-z][A-Z]/.test(text)) {
    return text.replace(/([a-z])([A-Z])/g, '$1 $2').slice(0, LONGEST)
  }
  return text
    .split('_')
    .filter(Boolean)
    .map((word) =>
      SHORT_NAMES.test(word)
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(' ')
    .slice(0, LONGEST)
}

/** What a database type usually becomes; the server decides from the values themselves. */
export function typeOfColumn(type: string): FieldType {
  if (/^(tiny|small|medium|big)?int|^bit/i.test(type)) return 'INTEGER'
  if (/^(decimal|numeric|float|double|real)/i.test(type)) return 'DECIMAL'
  if (/^(datetime|timestamp)/i.test(type)) return 'DATETIME'
  if (/^date/i.test(type)) return 'DATE'
  return 'TEXT'
}

export function fromUpload(preview: UploadPreview): DraftColumn[] {
  // The warning names the heading in the file, the column its label: both are read alike,
  // so no column that might be personal slips through without the question.
  const same = (name: string) => columnLabel(name).trim()
  const doubtful = new Set(preview.doubtful.map(same))
  const kept = preview.columns.map((column): DraftColumn => ({
    key: column.key,
    source: column.label,
    label: column.label,
    type: column.type,
    samples: column.samples,
    comment: null,
    personal: false,
    doubtful: doubtful.has(same(column.label)),
  }))
  const personal = preview.personal.map((heading, i): DraftColumn => ({
    key: `personal-${i}`,
    source: heading,
    label: columnLabel(heading),
    type: 'TEXT',
    samples: [],
    comment: null,
    personal: true,
    doubtful: false,
  }))
  return [...kept, ...personal]
}

const SAMPLES = 4

/** Columns of an answer from the database; personal ones arrive without their values. */
export function fromSql(result: SqlResult, comments?: SourceTable['columns']): DraftColumn[] {
  const keys = columnKeys(result.columns.map((c) => c.name))
  const known = new Map(comments?.map((c) => [c.name, c.comment]))
  return result.columns.map((column, i) => {
    const samples: string[] = []
    if (!column.hidden) {
      for (const row of result.rows) {
        const value = row[i]
        if (value === null || value === undefined || value === '') continue
        const text = String(value).slice(0, 80)
        if (!samples.includes(text)) samples.push(text)
        if (samples.length === SAMPLES) break
      }
    }
    return {
      key: keys[i] as string,
      source: column.name,
      label: columnLabel(column.name),
      type: column.type,
      samples,
      comment: known.get(column.name) ?? null,
      personal: Boolean(column.hidden),
      doubtful: !column.hidden && DOUBTFUL.test(keys[i] as string),
    }
  })
}

/** Columns of a table we may only see the structure of. */
export function fromTable(table: SourceTable): DraftColumn[] {
  const keys = columnKeys(table.columns.map((c) => c.name))
  return table.columns.map((column, i) => ({
    key: keys[i] as string,
    source: column.name,
    label: columnLabel(column.name),
    type: typeOfColumn(column.type),
    samples: [],
    comment: column.comment,
    personal: false,
    doubtful: DOUBTFUL.test(keys[i] as string),
  }))
}

/**
 * Names that often hold personal data. Files are judged by the server, contents included; for
 * a database this is the first look, and the server still removes what it recognises.
 */
const DOUBTFUL =
  /(^|_)(nama|name|kontak|contact|alamat|address|kecamatan|kelurahan|lahir|birth|agama|religion|marital|perkawinan|kawin|nikah|disabilitas|disability)(_|$)/

const ABOUT_PEOPLE =
  /pencaker|pencari_kerja|pelamar|job_?seeker|umur|usia|jenis_kelamin|gender|jumlah_orang|penduduk|peserta/

export const aboutPeople = (columns: DraftColumn[]): boolean =>
  columns.some((column) => ABOUT_PEOPLE.test(column.key))

const PEOPLE_COUNT =
  /^(jumlah|total)_(orang|pencaker|pencari_kerja|pelamar|peserta|penduduk)$|^orang$/

const isNumber = (type: FieldType) => type === 'INTEGER' || type === 'DECIMAL'

/** Columns that may hold a number of people, and the one that clearly does. */
export function peopleColumns(columns: DraftColumn[]): {
  choices: DraftColumn[]
  likely: string | null
} {
  const choices = columns.filter((column) => !column.personal && isNumber(column.type))
  return { choices, likely: choices.find((column) => PEOPLE_COUNT.test(column.key))?.key ?? null }
}

/** "Lowongan 2026 (final).xlsx" -> "Lowongan 2026 (final)" */
export const nameFromFile = (filename: string): string =>
  columnLabel(filename.replace(/\.[^.]+$/, ''))
