import { datasetCreateSchema, datasetUpdateSchema, type UploadPreview } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import type { DraftColumn } from '../columns'
import {
  carryOver,
  columnProblem,
  detailProblems,
  firstDetails,
  keptColumns,
  planOf,
  type Details,
  type Prepared,
} from './draft'

const column = (key: string, more: Partial<DraftColumn> = {}): DraftColumn => ({
  key,
  source: key,
  label: key,
  type: 'TEXT',
  samples: [],
  comment: null,
  personal: false,
  doubtful: false,
  ...more,
})

const upload: UploadPreview = {
  upload_id: '11111111-1111-4111-8111-111111111111',
  filename: 'lowongan_2026.csv',
  sheets: [],
  sheet: null,
  header_row: 1,
  columns: [],
  row_count: 3,
  skipped: { rows: 0, labels: [] },
  summaries: { rows: 0, labels: [] },
  times_counted: 1,
  personal: [],
  doubtful: [],
  looks_like_people: false,
}
const fromFile = (columns: DraftColumn[], people = false): Prepared => ({
  source: { kind: 'FILE', upload },
  columns,
  rows: 3,
  people,
})
const fromDatabase = (columns: DraftColumn[]): Prepared => ({
  source: {
    kind: 'TABLE',
    connection: '4',
    table: {
      name: 'lowongan',
      comment: 'Lowongan Contoh',
      rows: 10,
      columns: columns.map((c) => ({ name: c.source, type: 'text', comment: null })),
    },
  },
  columns,
  rows: 10,
  people: false,
})
const details = (prepared: Prepared, more: Partial<Details> = {}): Details => ({
  ...firstDetails(prepared),
  source_label: 'Contoh',
  people: false,
  ...more,
})

describe('columns that are stored', () => {
  const columns = [
    column('provinsi'),
    column('email', { personal: true }),
    column('kontak', { doubtful: true }),
  ]

  it('leave out personal, unwanted and refused ones', () => {
    expect(keptColumns(columns, {}).map((c) => c.key)).toEqual(['provinsi', 'kontak'])
    expect(keptColumns(columns, { kontak: { verdict: 'PERSONAL' } })).toEqual([columns[0]])
    expect(keptColumns(columns, { provinsi: { skip: true } })).toEqual([columns[2]])
  })

  it('need an answer about each doubtful one', () => {
    expect(columnProblem('FILE', columns, {})).toEqual({ code: 'UNDECIDED', key: 'kontak' })
    expect(columnProblem('FILE', columns, { kontak: { verdict: 'SAFE' } })).toBeNull()
  })

  it('cannot come from a file that still holds personal data', () => {
    const edits = { kontak: { verdict: 'PERSONAL' } } as const
    expect(columnProblem('FILE', columns, edits)?.code).toBe('PERSONAL_IN_SOURCE')
    expect(columnProblem('SQL', columns, edits)?.code).toBe('PERSONAL_IN_SOURCE')
    expect(columnProblem('TABLE', columns, edits)).toBeNull()
  })

  it('need a name, and there has to be at least one', () => {
    const only = [column('provinsi')]
    expect(columnProblem('FILE', only, { provinsi: { label: ' ' } })?.code).toBe('NO_LABEL')
    expect(columnProblem('TABLE', only, { provinsi: { skip: true } })?.code).toBe('NOTHING_LEFT')
  })
})

describe('the last step', () => {
  it('starts protected, and asks whether the data is about people', () => {
    const first = firstDetails(fromFile([column('provinsi')]))
    expect(first).toMatchObject({
      name: 'Lowongan 2026',
      classification: 'TERBATAS',
      people: null,
      min_cell: '10',
    })
    expect(detailProblems(first)).toEqual({ source_label: 'REQUIRED', people: 'REQUIRED' })
    const people = firstDetails(fromFile([column('jumlah_orang', { type: 'INTEGER' })], true))
    expect(people).toMatchObject({ people: true, people_key: 'jumlah_orang' })
  })

  it('never goes below ten people', () => {
    const prepared = fromFile([column('umur')], true)
    const ok = details(prepared, { people: true })
    expect(detailProblems(ok)).toEqual({})
    for (const min_cell of ['9', '', '10,5', '1001']) {
      expect(detailProblems({ ...ok, min_cell }).min_cell).toBe('MINIMUM')
    }
  })
})

describe('the requests that make the data', () => {
  it('name the columns of a table only when some stay behind', () => {
    const prepared = fromDatabase([column('provinsi'), column('email', { personal: true })])
    const plan = planOf(prepared, {}, details(prepared))
    expect(plan.create.source).toEqual({ kind: 'TABLE', table: 'lowongan', columns: ['provinsi'] })
    const whole = fromDatabase([column('provinsi')])
    expect(planOf(whole, {}, details(whole)).create.source).toEqual({
      kind: 'TABLE',
      table: 'lowongan',
    })
  })

  it('carry only what differs, in a form the server accepts', () => {
    const prepared = fromFile([column('provinsi'), column('jumlah', { type: 'INTEGER' })], true)
    const plan = planOf(
      prepared,
      { provinsi: { label: ' Provinsi ' }, jumlah: { label: 'jumlah', type: 'DECIMAL' } },
      details(prepared, {
        people: true,
        people_key: 'jumlah',
        min_cell: '25',
        classification: 'TERTUTUP',
        data_producer: ' Unit Contoh ',
        as_of: '2026-12-01',
      }),
    )
    expect(datasetCreateSchema.safeParse(plan.create).error).toBeUndefined()
    expect(datasetUpdateSchema.safeParse(plan.settings).error).toBeUndefined()
    expect(plan.create).toMatchObject({
      is_people: true,
      people_field_key: 'jumlah',
      data_as_of: '2026-12-01',
      upload_id: upload.upload_id,
    })
    expect(plan.settings).toEqual({
      classification_code: 'TERTUTUP',
      data_producer: 'Unit Contoh',
      min_cell_size: 25,
    })
    expect([...plan.columns]).toEqual([
      ['provinsi', { label: 'Provinsi' }],
      ['jumlah', { type: 'DECIMAL' }],
    ])
  })

  it('forget the people column when it is not stored', () => {
    const prepared = fromDatabase([column('provinsi'), column('jumlah', { type: 'INTEGER' })])
    const plan = planOf(
      prepared,
      { jumlah: { skip: true } },
      details(prepared, { people: true, people_key: 'jumlah' }),
    )
    expect(plan.create.people_field_key).toBeNull()
  })
})

describe('another source', () => {
  const before = fromFile([column('provinsi'), column('tahun')])
  const edits = { provinsi: { label: 'Provinsi' } }

  it('that looks the same keeps the answers', () => {
    const next = fromFile([column('provinsi'), column('tahun'), column('bulan')])
    const typed = details(before, { name: 'Nama Saya' })
    expect(carryOver(before, next, edits, typed)).toEqual({ edits, details: typed })
  })

  it('that is something else starts clean', () => {
    const next = fromFile([column('perusahaan'), column('sektor'), column('tahun')])
    const kept = carryOver(before, next, edits, details(before, { name: 'Nama Saya' }))
    expect(kept.edits).toEqual({})
    expect(kept.details.name).toBe('Lowongan 2026')
  })
})
