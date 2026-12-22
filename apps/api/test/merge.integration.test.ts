import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { select } from '../src/db/tx.js'
import {
  addMember,
  createHarness,
  createWorkspace,
  signedIn,
  unique,
  type Client,
} from './support/harness.js'

/** The values of a text column, for merging spellings of one name. Made-up data. */
const h = await createHarness()
afterAll(async () => {
  await h.services.refresher.idle()
  await h.pool.end()
})

let admin: Client
let editor: Client
let viewer: Client
let ws = ''

beforeAll(async () => {
  const workspace = await createWorkspace(h.pool)
  ws = `/workspaces/${workspace.code}`
  admin = (await signedIn(h, { siteAdmin: true })).client
  const a = await signedIn(h)
  const b = await signedIn(h)
  editor = a.client
  viewer = b.client
  await addMember(h.pool, workspace.id, a.user.id, 'EDITOR')
  await addMember(h.pool, workspace.id, b.user.id, 'VIEWER')
})

async function datasetFrom(client: Client, csv: string, extra: Record<string, unknown> = {}) {
  const up = await client.upload(`${ws}/uploads`, { name: 'contoh.csv', data: csv })
  expect(up.status, JSON.stringify(up.json)).toBe(201)
  const made = await client.post(`${ws}/datasets`, {
    name: unique('Data '),
    source_label: 'Data Uji',
    source: { kind: 'FILE' },
    upload_id: up.json.upload_id,
    is_people: false,
    ...extra,
  })
  expect(made.status, JSON.stringify(made.json)).toBe(201)
  const detail = await client.get(`${ws}/datasets/${made.json.dataset_id}`)
  expect(detail.status, JSON.stringify(detail.json)).toBe(200)
  const field = (key: string): string => {
    const found = detail.json.fields.find((f: { field_key: string }) => f.field_key === key)
    expect(found, key).toBeTruthy()
    return found.id
  }
  return { id: made.json.dataset_id as string, field }
}

const valuesOf = (client: Client, id: string, field: string) =>
  client.get(`${ws}/datasets/${id}/fields/${field}/values`)

const logged = (datasetId: string) =>
  select<{ new_values_json: unknown }>(
    h.pool,
    `SELECT new_values_json FROM audit_logs
      WHERE entity_type = 'dataset' AND entity_id = ? AND action_code = 'VIEW_ROWS'
      ORDER BY id`,
    [datasetId],
  )

describe('values of a text column', () => {
  const CSV = [
    'Provinsi;Jumlah',
    'JAWA TENGAH;10',
    'JAWA TENGAH;12',
    'Jawa Tengah;5',
    'Jateng;7',
    'Bali;3',
    ';4',
  ].join('\n')

  it('come with their rows, for editors only', async () => {
    const data = await datasetFrom(editor, CSV)
    const provinsi = data.field('provinsi')
    const found = await valuesOf(editor, data.id, provinsi)
    expect(found.status, JSON.stringify(found.json)).toBe(200)
    expect(found.json).toEqual({
      field_key: 'provinsi',
      values: [
        { value: 'JAWA TENGAH', rows: 2 },
        { value: 'Bali', rows: 1 },
        { value: 'Jateng', rows: 1 },
        { value: 'Jawa Tengah', rows: 1 },
      ],
      total: 4,
      hidden: 0,
      long: 0,
    })
    expect((await valuesOf(viewer, data.id, provinsi)).status).toBe(403)
    // Text columns of the dataset itself only.
    expect((await valuesOf(editor, data.id, data.field('jumlah'))).status).toBe(404)
    expect((await valuesOf(editor, data.id, '999999999')).status).toBe(404)
    expect((await logged(data.id)).length).toBe(0)
  })

  it('follow a merge once it is saved', async () => {
    const data = await datasetFrom(editor, CSV)
    const provinsi = data.field('provinsi')
    const saved = await editor.patch(`${ws}/datasets/${data.id}`, {
      prep_steps: [
        {
          step: 'MERGE',
          field: 'provinsi',
          into: 'JAWA TENGAH',
          values: ['Jawa Tengah', 'Jateng'],
        },
      ],
    })
    expect(saved.status, JSON.stringify(saved.json)).toBe(200)
    await h.services.refresher.idle()
    const found = await valuesOf(editor, data.id, provinsi)
    expect(found.json.values).toEqual([
      { value: 'JAWA TENGAH', rows: 4 },
      { value: 'Bali', rows: 1 },
    ])
  })
})

describe('values in data about people', () => {
  /** 30 in Jawa Tengah, 12 in Bali and 3 misspelt: the 3 can never be told apart. */
  const people = [
    'provinsi,kelamin',
    ...Array.from({ length: 30 }, (_, i) => `Jawa Tengah,${i % 2 ? 'L' : 'P'}`),
    ...Array.from({ length: 12 }, (_, i) => `Bali,${i % 2 ? 'L' : 'P'}`),
    ...Array.from({ length: 3 }, () => 'Jawa Tenggah,P'),
  ].join('\n')

  it('hide small groups from editors as a filter does', async () => {
    const data = await datasetFrom(editor, people, { is_people: true })
    const found = await valuesOf(editor, data.id, data.field('provinsi'))
    expect(found.status, JSON.stringify(found.json)).toBe(200)
    // Bali goes too, or 45 - 30 would give the three away.
    expect(found.json).toMatchObject({
      values: [{ value: 'Jawa Tengah', rows: 30 }],
      total: 1,
      hidden: 2,
    })
    expect(JSON.stringify(found.json)).not.toContain('Tenggah')
    expect((await logged(data.id)).length).toBe(0)
  })

  it('show them to someone who may open every row, and write that down', async () => {
    const data = await datasetFrom(editor, people, { is_people: true })
    const found = await valuesOf(admin, data.id, data.field('provinsi'))
    expect(found.status, JSON.stringify(found.json)).toBe(200)
    expect(found.json.values).toEqual([
      { value: 'Jawa Tengah', rows: 30 },
      { value: 'Bali', rows: 12 },
      { value: 'Jawa Tenggah', rows: 3 },
    ])
    expect(found.json.hidden).toBe(0)
    const records = await logged(data.id)
    expect(records).toHaveLength(1)
    expect(JSON.stringify(records[0]?.new_values_json)).toContain('MERGE_VALUES')
  })
})
