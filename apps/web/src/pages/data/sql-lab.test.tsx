import type { SavedQueryDto, SqlResult } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { person, showPage, space } from '../../data/test-kit'
import { ApiClientError } from '../../services/api-client'
import type { DataSource } from '../../services/data-source'
import { SqlLabPage } from './SqlLabPage'

const saved = (more: Partial<SavedQueryDto> = {}): SavedQueryDto => ({
  id: '3',
  connection_id: '4',
  title: 'Lowongan per Provinsi',
  description: null,
  sql: 'SELECT provinsi FROM lowongan',
  is_shared: false,
  is_mine: true,
  updated_at: '2026-12-01T00:00:00.000Z',
  ...more,
})
const result: SqlResult = {
  columns: [
    { name: 'provinsi', type: 'TEXT' },
    { name: 'email', type: 'TEXT', hidden: true },
  ],
  rows: [['Bali', null]],
  row_count: 1,
  truncated: false,
  duration_ms: 1250,
}

const show = (answers: Partial<DataSource> = {}) =>
  showPage(
    '/ruang/:code/sql',
    <SqlLabPage />,
    '/ruang/CONTOH/sql',
    {
      getCurrentUser: () => Promise.resolve(person(false)),
      getWorkspace: () => Promise.resolve(space()),
      listConnections: () =>
        Promise.resolve([
          { id: '4', name: 'Database Contoh', database: 'contoh', allow_sql: true },
        ]),
      listSourceTables: () =>
        Promise.resolve([
          {
            name: 'lowongan',
            comment: null,
            rows: 10,
            columns: [{ name: 'provinsi', type: 'varchar(50)', comment: null }],
          },
        ]),
      listSavedQueries: () => Promise.resolve([]),
      ...answers,
    },
    { elsewhere: ['/ruang/:code/data/baru'] },
  )
const editor = () => screen.findByRole('textbox', { name: /Pernyataan SQL/ })

afterEach(() => window.sessionStorage.clear())

describe('the SQL Lab', () => {
  it('runs with Ctrl+Enter and says which columns stay hidden', async () => {
    const runSql = vi.fn<DataSource['runSql']>().mockResolvedValue(result)
    const { user } = show({ runSql })
    await user.type(await editor(), 'SELECT * FROM lowongan{Control>}{Enter}{/Control}')
    expect(runSql).toHaveBeenCalledWith('CONTOH', {
      connection_id: '4',
      sql: 'SELECT * FROM lowongan',
      saved_query_id: null,
    })
    expect(await screen.findByRole('cell', { name: 'Bali' })).toBeInTheDocument()
    expect(screen.getByText('Isi kolom pribadi disembunyikan: email.')).toBeInTheDocument()
    expect(screen.getByText('1 baris dalam 1,25 detik.')).toBeInTheDocument()
  })

  it('shows what the database refused', async () => {
    const { user } = show({
      runSql: () =>
        Promise.reject(new ApiClientError(422, 'VALIDATION_ERROR', 'ONLY_SELECT', null)),
    })
    await user.type(await editor(), 'DELETE FROM lowongan')
    await user.click(screen.getByRole('button', { name: 'Jalankan' }))
    expect(await screen.findByRole('alert')).not.toHaveTextContent('ONLY_SELECT')
  })

  it('writes a first statement from a table and turns it into data', async () => {
    const { user, router } = show()
    await user.click(await screen.findByRole('button', { name: /lowongan/ }))
    await user.click(await screen.findByRole('button', { name: 'Tulis SELECT dari Tabel Ini' }))
    const sql = 'SELECT\n  provinsi\nFROM lowongan'
    expect(await editor()).toHaveValue(sql)
    await user.click(screen.getByRole('button', { name: 'Jadikan Data' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ruang/CONTOH/data/baru'))
    expect(router.state.location.state).toEqual({ connection_id: '4', sql })
  })

  it('asks before a saved statement replaces what was typed', async () => {
    const { user } = show({ listSavedQueries: () => Promise.resolve([saved()]) })
    await user.type(await editor(), 'SELECT 1 AS satu')
    await user.click(screen.getByRole('tab', { name: /Tersimpan/ }))
    await user.click(await screen.findByRole('button', { name: /^Lowongan per Provinsi/ }))
    const dialog = await screen.findByRole('alertdialog')
    expect(await editor()).toHaveValue('SELECT 1 AS satu')
    await user.click(within(dialog).getByRole('button', { name: 'Ganti' }))
    expect(await editor()).toHaveValue('SELECT provinsi FROM lowongan')
  })

  it('explains what is missing when no connection allows SQL', async () => {
    show({
      listConnections: () =>
        Promise.resolve([
          { id: '4', name: 'Database Contoh', database: 'contoh', allow_sql: false },
        ]),
    })
    expect(await screen.findByText('SQL Belum Diizinkan')).toBeInTheDocument()
  })
})
