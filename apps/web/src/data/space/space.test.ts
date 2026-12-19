import type { ContentListItem } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { readDraft, writeDraft } from '../sql/draft'
import { searchTables, sqlName } from '../sql/tables'
import { listItem } from '../test-kit'
import { daysLeft } from './days'
import { matches } from './people'
import { newest, todosOf } from './todos'

const content = (id: string, more: Partial<ContentListItem> = {}): ContentListItem => ({
  id,
  kind: 'DASHBOARD',
  title: `Dashboard ${id}`,
  title_en: null,
  description: null,
  chart_type: null,
  dataset_id: null,
  dataset_name: null,
  parts: 1,
  updated_at: `2026-12-0${id}T00:00:00.000Z`,
  updated_by: null,
  share: null,
  sketch: [],
  visibility_code: 'PRIVATE',
  current_version: 1,
  published_version: null,
  published_at: null,
  pending: null,
  rejected: null,
  ...more,
})

const pending = { id: '1', version_number: 1, requested_at: '2026-12-03T00:00:00.000Z' }

describe('what needs attention', () => {
  it('starts with the figures, then the requests that came back', () => {
    const todos = todosOf(
      [
        listItem(),
        listItem({ id: '6', attention: 'FAILED' }),
        listItem({ id: '7', attention: 'HELD' }),
      ],
      [
        content('1', { pending }),
        content('2', {
          rejected: { decided_at: '2026-12-04T00:00:00.000Z', decision_note: 'Betulkan judulnya.' },
        }),
        content('3'),
      ],
    )
    expect(todos.map((todo) => [todo.kind, todo.page])).toEqual([
      ['HELD', 'data/7?tab=pembaruan'],
      ['FAILED', 'data/6?tab=pembaruan'],
      ['REJECTED', 'dashboard/2'],
      ['PENDING', 'dashboard/1'],
    ])
  })

  it('forgets a rejection once it was asked again', () => {
    const again = content('1', {
      pending,
      rejected: { decided_at: '2026-12-02T00:00:00.000Z', decision_note: null },
    })
    expect(todosOf([], [again]).map((todo) => todo.kind)).toEqual(['PENDING'])
  })
})

describe('lists of a workspace', () => {
  it('show the newest first', () => {
    expect(newest([content('1'), content('3'), content('2')], 2).map((c) => c.id)).toEqual([
      '3',
      '2',
    ])
  })

  it('count the days something stays in the trash', () => {
    const now = Date.parse('2026-12-19T10:00:00.000Z')
    expect(daysLeft('2026-12-20T09:00:00.000Z', now)).toBe(1)
    expect(daysLeft('2026-12-26T10:00:00.000Z', now)).toBe(7)
    expect(daysLeft('2026-12-19T09:00:00.000Z', now)).toBe(0)
  })

  it('find people by name or e-mail, in any order', () => {
    const user = { display_name: 'Budi Contoh', email: 'budi@example.test' }
    expect(matches(user, 'contoh budi')).toBe(true)
    expect(matches(user, 'example')).toBe(true)
    expect(matches(user, '')).toBe(true)
    expect(matches(user, 'budi lain')).toBe(false)
  })
})

describe('the SQL Lab', () => {
  const table = (name: string, comment: string | null, ...columns: string[]) => ({
    name,
    comment,
    rows: null,
    columns: columns.map((column) => ({ name: column, type: 'text', comment: null })),
  })

  it('finds a table by its name first, then by its note or columns', () => {
    const tables = [
      table('a', null, 'provinsi'),
      table('b', 'Daftar Provinsi'),
      table('provinsi', null),
    ]
    expect(searchTables(tables, ' PROVINSI ').map((t) => t.name)).toEqual(['provinsi', 'a', 'b'])
    expect(searchTables(tables, '')).toBe(tables)
  })

  it('quotes only names that need it', () => {
    expect(['lowongan_2026', '2026', 'nama kolom', 'a`b'].map(sqlName)).toEqual([
      'lowongan_2026',
      '`2026`',
      '`nama kolom`',
      '`a``b`',
    ])
  })

  it('keeps the statement for each workspace, and survives a broken note', () => {
    const draft = { connection: '4', sql: 'SELECT 1', saved: null }
    writeDraft('CONTOH', draft)
    expect(readDraft('CONTOH')).toEqual(draft)
    expect(readDraft('LAIN').sql).toBe('')
    window.sessionStorage.setItem('dp.sql.CONTOH', '{')
    expect(readDraft('CONTOH').sql).toBe('')
    window.sessionStorage.clear()
  })
})
