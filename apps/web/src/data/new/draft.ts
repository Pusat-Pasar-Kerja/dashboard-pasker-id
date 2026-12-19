import {
  MIN_PEOPLE_CELL,
  type Classification,
  type FieldType,
  type SourceTable,
  type UploadPreview,
} from '@dashboard/shared'
import { nameFromFile, peopleColumns, type DraftColumn } from '../columns'
import type { CreationPlan } from '../create'
import { orNull } from '../fields'

/** Where the data comes from, as it is being chosen. */
export interface SourceDraft {
  origin: 'FILE' | 'DATABASE' | null
  upload: UploadPreview | null
  connection: string | null
  mode: 'TABLE' | 'SQL'
  table: SourceTable | null
  sql: string
}

export const NO_SOURCE: SourceDraft = {
  origin: null,
  upload: null,
  connection: null,
  mode: 'TABLE',
  table: null,
  sql: '',
}

/** A source that is complete and was looked at. */
export type Source =
  | { kind: 'FILE'; upload: UploadPreview }
  | { kind: 'TABLE'; connection: string; table: SourceTable }
  | { kind: 'SQL'; connection: string; sql: string }

export interface Prepared {
  source: Source
  columns: DraftColumn[]
  /** Rows in the file, or about how many the database says. */
  rows: number | null
  people: boolean
}

/** What a person changed about a column, by its key. */
export interface ColumnEdit {
  label?: string
  type?: FieldType
  /** Tables only: do not fetch this column. */
  skip?: boolean
  /** The answer about a column that might hold personal data. */
  verdict?: 'SAFE' | 'PERSONAL'
}
export type ColumnEdits = Record<string, ColumnEdit>

/** Columns that will really be stored. */
export const keptColumns = (columns: DraftColumn[], edits: ColumnEdits): DraftColumn[] =>
  columns.filter((column) => {
    const edit = edits[column.key]
    return !column.personal && !edit?.skip && edit?.verdict !== 'PERSONAL'
  })

/** What still stands in the way of the next step, with the column it is about. */
export function columnProblem(
  kind: Source['kind'],
  columns: DraftColumn[],
  edits: ColumnEdits,
): { code: 'UNDECIDED' | 'PERSONAL_IN_SOURCE' | 'NO_LABEL' | 'NOTHING_LEFT'; key?: string } | null {
  for (const column of columns) {
    if (column.personal) continue
    const edit = edits[column.key]
    if (edit?.skip) continue
    if (column.doubtful && !edit?.verdict) return { code: 'UNDECIDED', key: column.key }
    // A table can be read without the column; a file or a statement brings it along.
    if (edit?.verdict === 'PERSONAL' && kind !== 'TABLE') {
      return { code: 'PERSONAL_IN_SOURCE', key: column.key }
    }
    if (edit?.label !== undefined && !edit.label.trim()) {
      return { code: 'NO_LABEL', key: column.key }
    }
  }
  return keptColumns(columns, edits).length === 0 ? { code: 'NOTHING_LEFT' } : null
}

export interface Details {
  name: string
  source_label: string
  data_producer: string
  as_of: string
  classification: Classification
  /** null = not answered yet; it is asked on purpose. */
  people: boolean | null
  /** Empty = every row is one person. */
  people_key: string
  min_cell: string
}

/** A first answer for the last step, from what the source already tells. */
export function firstDetails({ source, columns, people }: Prepared): Details {
  const name =
    source.kind === 'FILE'
      ? nameFromFile(source.upload.filename)
      : source.kind === 'TABLE'
        ? source.table.comment || nameFromFile(source.table.name)
        : ''
  return {
    name: name.slice(0, 200),
    source_label: '',
    data_producer: '',
    as_of: '',
    classification: 'TERBATAS',
    people: people ? true : null,
    people_key: peopleColumns(columns).likely ?? '',
    min_cell: String(MIN_PEOPLE_CELL),
  }
}

/**
 * What stays when another source is picked: a corrected file or statement keeps the names,
 * answers and details that were typed, something different starts clean.
 */
export function carryOver(
  before: Prepared | null,
  next: Prepared,
  edits: ColumnEdits,
  details: Details | null,
): { edits: ColumnEdits; details: Details } {
  const known = new Set(before?.columns.map((column) => column.key))
  const shared = next.columns.filter((column) => known.has(column.key))
  const alike = before?.source.kind === next.source.kind && shared.length * 2 >= next.columns.length
  if (!alike || !details) return { edits: {}, details: firstDetails(next) }
  return {
    edits: Object.fromEntries(shared.flatMap(({ key }) => (edits[key] ? [[key, edits[key]]] : []))),
    details,
  }
}

export type DetailProblem = 'REQUIRED' | 'MINIMUM'

export function detailProblems(details: Details): Partial<Record<keyof Details, DetailProblem>> {
  const out: Partial<Record<keyof Details, DetailProblem>> = {}
  if (!details.name.trim()) out.name = 'REQUIRED'
  if (!details.source_label.trim()) out.source_label = 'REQUIRED'
  if (details.people === null) out.people = 'REQUIRED'
  const least = Number(details.min_cell)
  if (details.people && !(Number.isInteger(least) && least >= MIN_PEOPLE_CELL && least <= 1000)) {
    out.min_cell = 'MINIMUM'
  }
  return out
}

/** Everything that was chosen, as the requests that make it happen. */
export function planOf(
  { source, columns }: Prepared,
  edits: ColumnEdits,
  details: Details,
): CreationPlan {
  const kept = keptColumns(columns, edits)
  const people = details.people === true
  const changes: CreationPlan['columns'] = new Map()
  for (const column of kept) {
    const edit = edits[column.key]
    const label = edit?.label?.trim()
    const change = {
      ...(label && label !== column.label && { label }),
      ...(edit?.type && edit.type !== column.type && { type: edit.type }),
    }
    if (Object.keys(change).length > 0) changes.set(column.key, change)
  }
  const keptKey = kept.some((column) => column.key === details.people_key)
  return {
    create: {
      name: details.name.trim(),
      source_label: details.source_label.trim(),
      is_people: people,
      people_field_key: people && keptKey ? details.people_key : null,
      data_as_of: details.as_of || null,
      ...(source.kind === 'FILE'
        ? {
            source: {
              kind: 'FILE' as const,
              sheet: source.upload.sheet,
              header_row: source.upload.header_row,
            },
            upload_id: source.upload.upload_id,
          }
        : source.kind === 'TABLE'
          ? {
              connection_id: source.connection,
              source: {
                kind: 'TABLE' as const,
                table: source.table.name,
                // Naming the columns keeps personal ones inside the source database.
                ...(kept.length < source.table.columns.length && {
                  columns: kept.map((column) => column.source),
                }),
              },
            }
          : {
              connection_id: source.connection,
              source: { kind: 'SQL' as const, sql: source.sql },
            }),
    },
    settings: {
      ...(details.classification !== 'TERBATAS' && {
        classification_code: details.classification,
      }),
      ...(orNull(details.data_producer) && { data_producer: details.data_producer.trim() }),
      ...(people &&
        Number(details.min_cell) !== MIN_PEOPLE_CELL && {
          min_cell_size: Number(details.min_cell),
        }),
    },
    columns: changes,
  }
}
