import type { AdminUserDto, TrashItem, WorkspaceMemberDto } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { listItem, person, showPage, space } from '../../data/test-kit'
import type { DataSource } from '../../services/data-source'
import { MembersPage } from './MembersPage'
import { SpaceHomePage } from './SpaceHomePage'
import { TrashPage } from './TrashPage'
import { WorkspacesPage } from './WorkspacesPage'

const signedIn = (admin: boolean, own = space()): Partial<DataSource> => ({
  getCurrentUser: () => Promise.resolve(person(admin, [own])),
  listWorkspaces: () => Promise.resolve([own]),
  getWorkspace: () => Promise.resolve(own),
})

describe('Ruang Kerja', () => {
  const show = (answers: Partial<DataSource>) =>
    showPage('/ruang', <WorkspacesPage />, '/ruang', answers, { elsewhere: ['/ruang/:code'] })

  it('goes straight to the only workspace somebody has', async () => {
    const { router } = show(signedIn(false))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ruang/CONTOH'))
  })

  it('shows an administrator every workspace with its size', async () => {
    const own = space({
      counts: { dashboards: 3, worksheets: 8, stories: 1, datasets: 2, members: 4 },
    })
    show(signedIn(true, own))
    const card = await screen.findByRole('link', { name: /Ruang Contoh/ })
    expect(card).toHaveAttribute('href', '/ruang/CONTOH')
    expect(card).toHaveTextContent('Dashboard3')
    expect(screen.getByRole('link', { name: 'Kelola Ruang Kerja' })).toBeInTheDocument()
  })

  it('tells somebody without a workspace what to do', async () => {
    show({
      getCurrentUser: () => Promise.resolve(person(false, [])),
      listWorkspaces: () => Promise.resolve([]),
    })
    expect(await screen.findByText('Belum Ada Ruang Kerja')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Buka Galeri' })).toHaveAttribute('href', '/')
  })
})

describe('the first page of a workspace', () => {
  const show = (answers: Partial<DataSource>) =>
    showPage('/ruang/:code', <SpaceHomePage />, '/ruang/CONTOH', answers)

  it('shows an editor what waits and the first step still to do', async () => {
    show({
      ...signedIn(false, space({ counts: { ...space().counts, datasets: 1 } })),
      listDatasets: () => Promise.resolve([listItem({ attention: 'HELD' })]),
      listContent: () => Promise.resolve([]),
    })
    const todo = await screen.findByRole('link', { name: /Lowongan Contoh/ })
    expect(todo).toHaveAttribute('href', '/ruang/CONTOH/data/5?tab=pembaruan')
    const steps = screen.getByRole('region', { name: 'Dari Data ke Dashboard' })
    expect(within(steps).getByRole('link', { name: 'Lihat 1 data' })).toBeInTheDocument()
    const next = within(steps).getAllByRole('listitem')[1]
    expect(next).toHaveAttribute('aria-current', 'step')
    expect(next).toHaveTextContent('Buat Grafik')
  })

  it('shows a reader only the dashboards', async () => {
    show({
      ...signedIn(false, space({ role_code: 'VIEWER' })),
      listContent: () => Promise.resolve([]),
    })
    expect(await screen.findByText('Belum Ada Dashboard')).toBeInTheDocument()
    expect(screen.queryByText('Dari Data ke Dashboard')).not.toBeInTheDocument()
  })
})

const member = (more: Partial<WorkspaceMemberDto['user']> = {}): WorkspaceMemberDto => ({
  user: {
    id: '8',
    display_name: 'Rekan Contoh',
    email: 'rekan@example.test',
    is_active: true,
    system_role: null,
    ...more,
  },
  role_code: 'VIEWER',
  joined_at: '2026-12-01T00:00:00.000Z',
})
const account = (id: string, display_name: string, email: string): AdminUserDto => ({
  id,
  display_name,
  email,
  preferred_locale: 'id',
  is_active: true,
  system_role: null,
  is_super_admin: false,
  has_password: true,
  is_permanent: false,
  created_at: '2026-12-01T00:00:00.000Z',
  last_seen_at: null,
  workspaces: [],
  reset_link: null,
  two_factor: null,
})

describe('Anggota', () => {
  const show = (answers: Partial<DataSource>) =>
    showPage('/ruang/:code/anggota', <MembersPage />, '/ruang/CONTOH/anggota', answers)

  it('only shows who is in, for people who are not administrators', async () => {
    show({ ...signedIn(false), listMembers: () => Promise.resolve([member()]) })
    expect(await screen.findByText('Rekan Contoh')).toBeInTheDocument()
    expect(screen.queryByText('Tambah Anggota')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Keluarkan/ })).not.toBeInTheDocument()
  })

  it('lets an administrator add somebody by name or e-mail', async () => {
    const addMember = vi
      .fn<DataSource['addMember']>()
      .mockResolvedValue([member(), member({ id: '9', display_name: 'Orang Baru' })])
    const { user } = show({
      ...signedIn(true),
      listMembers: () => Promise.resolve([member()]),
      listAdminUsers: () =>
        Promise.resolve([
          account('8', 'Rekan Contoh', 'rekan@example.test'),
          account('9', 'Orang Baru', 'baru@example.test'),
        ]),
      addMember,
    })
    await user.type(await screen.findByLabelText('Nama atau Email'), 'example')
    // Somebody who is in already is shown as such, so nobody looks for them again.
    expect(
      await screen.findByRole('button', { name: /Rekan Contoh.*sudah anggota/ }),
    ).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /Orang Baru/ }))
    await user.click(screen.getByRole('radio', { name: /Penyunting/ }))
    await user.click(screen.getByRole('button', { name: 'Tambahkan' }))
    expect(addMember).toHaveBeenCalledWith('CONTOH', '9', 'EDITOR')
    expect(await screen.findByText('Orang Baru ditambahkan.')).toBeInTheDocument()
    expect(screen.getByText('2 anggota')).toBeInTheDocument()
  })

  it('names the person before removing them', async () => {
    const removeMember = vi.fn<DataSource['removeMember']>().mockResolvedValue([])
    const { user } = show({
      ...signedIn(true),
      listMembers: () => Promise.resolve([member()]),
      listAdminUsers: () => Promise.resolve([]),
      removeMember,
    })
    await user.click(await screen.findByRole('button', { name: 'Keluarkan Rekan Contoh' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Keluarkan Rekan Contoh?' })
    expect(removeMember).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Keluarkan' }))
    expect(removeMember).toHaveBeenCalledWith('CONTOH', '8')
    expect(await screen.findByText('Belum Ada Anggota')).toBeInTheDocument()
  })
})

const trashed = (more: Partial<TrashItem> = {}): TrashItem => ({
  id: '5',
  kind: 'DATASET',
  title: 'Lowongan Lama',
  deleted_at: '2026-12-18T00:00:00.000Z',
  purge_at: '2999-01-01T00:00:00.000Z',
  ...more,
})

describe('Tempat Sampah', () => {
  const show = (answers: Partial<DataSource>) =>
    showPage('/ruang/:code/sampah', <TrashPage />, '/ruang/CONTOH/sampah', answers)

  it('brings something back', async () => {
    let list = [trashed()]
    const restoreTrash = vi.fn<DataSource['restoreTrash']>(() => Promise.resolve((list = [])))
    const { user } = show({
      ...signedIn(false),
      listTrash: () => Promise.resolve(list),
      restoreTrash,
    })
    await user.click(await screen.findByRole('button', { name: 'Pulihkan Lowongan Lama' }))
    expect(restoreTrash).toHaveBeenCalledWith('CONTOH', 'DATASET', '5')
    expect(await screen.findByText('Lowongan Lama sudah dipulihkan.')).toBeInTheDocument()
    expect(screen.getByText('Tempat Sampah Kosong')).toBeInTheDocument()
    // Deleting for good is for administrators.
    expect(screen.queryByRole('button', { name: /Hapus Permanen/ })).not.toBeInTheDocument()
  })

  it('deletes for good only after a yes that names it', async () => {
    const purgeTrash = vi.fn<DataSource['purgeTrash']>().mockResolvedValue([])
    const { user } = show({
      ...signedIn(true),
      listTrash: () => Promise.resolve([trashed()]),
      purgeTrash,
    })
    await user.click(await screen.findByRole('button', { name: 'Hapus Permanen Lowongan Lama' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Hapus Lowongan Lama secara permanen?' })
    expect(dialog).toHaveTextContent('Semua salinan datanya ikut terhapus.')
    expect(purgeTrash).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Hapus Permanen' }))
    expect(purgeTrash).toHaveBeenCalledWith('CONTOH', 'DATASET', '5')
  })

  it('is closed for readers', async () => {
    show(signedIn(false, space({ role_code: 'VIEWER' })))
    expect(await screen.findByText('Halaman Ini untuk Penyunting')).toBeInTheDocument()
  })
})
