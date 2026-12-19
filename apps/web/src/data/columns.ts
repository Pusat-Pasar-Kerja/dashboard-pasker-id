import {
  fieldKey,
  fieldLabel,
  type FieldType,
  type SourceTable,
  type SqlResult,
  type UploadPreview,
} from '@dashboard/shared'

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

/** The keys the server will give columns of a table or a statement; a file answers with its own. */
export function columnKeys(names: string[]): string[] {
  const taken = new Set<string>()
  return names.map((name) => fieldKey(name, taken))
}

/** A key that is still free, for a calculated field. */
export const freeKey = (label: string, taken: string[]): string =>
  fieldKey(label.trim() || 'hitungan', new Set(taken))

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
  const same = (name: string) => fieldLabel(name).trim()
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
    label: fieldLabel(heading),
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
      label: fieldLabel(column.name),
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
    label: fieldLabel(column.name),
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

/** "lowongan-per_provinsi.xlsx" -> "Lowongan per Provinsi"; real words stay as typed. */
export const nameFromFile = (filename: string): string => {
  const name = filename.replace(/\.[^.]+$/, '')
  return fieldLabel(/\s/.test(name) ? name : name.replaceAll('-', '_'))
}
