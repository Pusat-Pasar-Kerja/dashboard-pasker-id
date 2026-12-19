import type { ContentDetail, DashboardBundle, DashboardSaveInput } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { person, space } from '../../data/test-kit'
import { ApiClientError } from '../../services/api-client'
import type { DataSource } from '../../services/data-source'
import { count, dashboard } from '../../test/board'
import { renderPages } from '../../test/render'
import { onALaptop } from '../../test/sized'
import { DashboardEditorPage } from './DashboardEditorPage'

onALaptop()
beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined
})

/** What the server keeps: the saved dashboard and its version. */
const detail = (
  more: Partial<ContentDetail<DashboardBundle>> = {},
): ContentDetail<DashboardBundle> => ({
  id: '12',
  kind: 'DASHBOARD',
  workspace_id: '1',
  bundle: dashboard(),
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  updated_by: null,
  can_edit: true,
  share: null,
  stamps: {},
  visibility_code: 'PRIVATE',
  current_version: 3,
  published_version: null,
  published_at: null,
  pending: null,
  rejected: null,
  ...more,
})

const open = (at: string, source: Partial<DataSource> = {}, role: 'EDITOR' | 'VIEWER' = 'EDITOR') =>
  renderPages(
    [
      { path: '/ruang/:code/dashboard/baru', element: <DashboardEditorPage /> },
      { path: '/ruang/:code/dashboard/:id/ubah', element: <DashboardEditorPage /> },
    ],
    {
      at,
      source: {
        getCurrentUser: () => Promise.resolve(person(false, [space({ role_code: role })])),
        getWorkspace: () => Promise.resolve(space({ role_code: role })),
        listContent: () => Promise.resolve([]),
        listDatasets: () => Promise.resolve([]),
        getContent: (() => Promise.resolve(detail())) as DataSource['getContent'],
        askMany: (_, items) =>
          Promise.resolve(
            count(dashboard(), {
              items: items.map((i) => i.key),
              state: { filters: {}, clicks: {} },
            }),
          ),
        ...source,
      },
    },
  )
const title = () => screen.findByRole('textbox', { name: 'Judul Dashboard' })
const save = () => screen.getByRole('button', { name: 'Simpan' })
const sent = (mock: { mock: { lastCall?: unknown[] } }) =>
  mock.mock.lastCall?.at(-1) as DashboardSaveInput & { base_version?: number }

describe('a new dashboard', () => {
  it('needs a title, and goes on at its own address once it is saved', async () => {
    const createContent = vi.fn(() =>
      Promise.resolve(detail({ current_version: 1 })),
    ) as unknown as DataSource['createContent']
    const { address } = open('/ruang/CONTOH/dashboard/baru', { createContent })
    const user = userEvent.setup()
    const name = await title()
    expect(save()).toBeDisabled()
    await user.type(name, 'Lowongan 2026')
    await user.click(screen.getByRole('button', { name: 'Tombol' }))
    await user.click(save())

    await waitFor(() => expect(address()).toBe('/ruang/CONTOH/dashboard/12/ubah'))
    const input = sent(vi.mocked(createContent))
    expect(input.title).toBe('Lowongan 2026')
    expect(input.pages).toHaveLength(1)
    expect(input.pages[0]).toMatchObject({ key: 'halaman-1', title: 'Halaman 1' })
    expect(input.pages[0]?.items.map((i) => i.config)).toEqual([
      { key: 'tombol-1', title: 'Atur Ulang', action: 'RESET' },
    ])
    expect(input.base_version).toBeUndefined()
    // The work goes along to the new address, with the steps that can be undone.
    await waitFor(() => expect(save()).toBeDisabled())
    expect(await title()).toHaveValue('Lowongan 2026')
    await user.click(screen.getByRole('button', { name: 'Urungkan' }))
    expect(screen.queryByRole('group', { name: /^Tombol: Atur Ulang/ })).toBeNull()
    expect(save()).toBeEnabled()
  })
})

describe('a dashboard that exists', () => {
  it('is saved over the version it started from, also from the keyboard', async () => {
    const saveContent = vi.fn(() =>
      Promise.resolve(detail({ current_version: 4 })),
    ) as unknown as DataSource['saveContent']
    open('/ruang/CONTOH/dashboard/12/ubah', { saveContent })
    const user = userEvent.setup()
    const name = await title()
    expect(name).toHaveValue('Lowongan Contoh 2026')
    expect(save()).toBeDisabled()
    await user.type(name, ' Baru')
    await user.keyboard('{Control>}s{/Control}')
    expect(await screen.findByText('Tersimpan.')).toBeInTheDocument()
    expect(sent(vi.mocked(saveContent))).toMatchObject({
      title: 'Lowongan Contoh 2026 Baru',
      base_version: 3,
    })
    // Everything on it went along, and nothing else.
    expect(sent(vi.mocked(saveContent)).pages).toEqual(dashboard().pages)
  })

  it('undoes and repeats what was taken away', async () => {
    open('/ruang/CONTOH/dashboard/12/ubah')
    const user = userEvent.setup()
    const name = { name: /^Grafik: Lowongan per Provinsi/ }
    const card = await screen.findByRole('group', name)
    card.focus()
    await user.keyboard('{Delete}')
    await waitFor(() => expect(screen.queryByRole('group', name)).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Urungkan' }))
    expect(screen.getByRole('group', name)).toBeInTheDocument()
    expect(save()).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Ulangi' }))
    expect(screen.queryByRole('group', name)).toBeNull()
    expect(save()).toBeEnabled()
  })

  it('never overwrites a colleague without asking', async () => {
    const newer = new ApiClientError(409, 'CONFLICT', 'Newer version', null, [
      { field: 'base_version', message: 'NEWER|Budi Contoh' },
    ])
    const saveContent = vi
      .fn()
      .mockRejectedValueOnce(newer)
      .mockResolvedValue(detail({ current_version: 5 })) as unknown as DataSource['saveContent']
    open('/ruang/CONTOH/dashboard/12/ubah', { saveContent })
    const user = userEvent.setup()
    await user.type(await title(), '!')
    await user.click(save())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Budi Contoh')
    expect(within(alert).getByRole('button', { name: 'Pakai Versi Terbaru' })).toBeInTheDocument()
    expect(await title()).toHaveValue('Lowongan Contoh 2026!')

    await user.click(within(alert).getByRole('button', { name: 'Simpan Versi Saya' }))
    expect(await screen.findByText('Tersimpan.')).toBeInTheDocument()
    expect(sent(vi.mocked(saveContent)).base_version).toBeUndefined()
  })

  it('takes the version of the colleague when asked to', async () => {
    const newer = new ApiClientError(409, 'CONFLICT', 'Newer version', null, [
      { field: 'base_version', message: 'NEWER|Budi Contoh' },
    ])
    const theirs = detail({ current_version: 4, bundle: dashboard({ title: 'Judul dari Budi' }) })
    const getContent = vi
      .fn()
      .mockResolvedValueOnce(detail())
      .mockResolvedValue(theirs) as unknown as DataSource['getContent']
    open('/ruang/CONTOH/dashboard/12/ubah', {
      getContent,
      saveContent: (() => Promise.reject(newer)) as unknown as DataSource['saveContent'],
    })
    const user = userEvent.setup()
    await user.type(await title(), '!')
    await user.click(save())
    await user.click(await screen.findByRole('button', { name: 'Pakai Versi Terbaru' }))
    await waitFor(async () => expect(await title()).toHaveValue('Judul dari Budi'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not open for a reader', async () => {
    open('/ruang/CONTOH/dashboard/12/ubah', {}, 'VIEWER')
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Judul Dashboard' })).not.toBeInTheDocument()
  })
})
