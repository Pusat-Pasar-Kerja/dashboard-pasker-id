import type { GrantDto, QueryResult, RuleDto, WorkspaceMemberDto } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { dataset, person, showPage, space } from '../../data/test-kit'
import type { DataSource } from '../../services/data-source'
import { DatasetPage } from './DatasetPage'

const member: WorkspaceMemberDto = {
  user: {
    id: '8',
    display_name: 'Pembaca Contoh',
    email: 'pembaca@example.test',
    is_active: true,
    system_role: null,
  },
  role_code: 'VIEWER',
  joined_at: '2026-12-01T00:00:00.000Z',
}
const grant: GrantDto = {
  id: '30',
  user: { id: '8', display_name: 'Pembaca Contoh', email: 'pembaca@example.test' },
  purpose: 'Bahan rapat wilayah',
  expires_at: '2027-01-10T16:59:59.000Z',
  expired: false,
  granted_by: null,
  granted_at: '2026-12-19T00:00:00.000Z',
}
const provinces: QueryResult['rows'] = [
  { d: ['Riau'], m: [5] },
  { d: ['Bali'], m: [9] },
] as QueryResult['rows']

const show = (tab: string, answers: Partial<DataSource>) =>
  showPage(
    '/ruang/:code/data/:id',
    <DatasetPage />,
    `/ruang/CONTOH/data/5?tab=${tab}`,
    {
      getCurrentUser: () => Promise.resolve(person(true)),
      getWorkspace: () => Promise.resolve(space()),
      listMembers: () => Promise.resolve([member]),
      listAdminUsers: () => Promise.resolve([]),
      ...answers,
    },
    { elsewhere: ['/ruang/:code/data'] },
  )

describe('permission for the rows of one person', () => {
  const people = dataset({ is_people: true, row_access_code: 'GRANTED', mask_order: ['provinsi'] })

  it('needs a written purpose and ends by itself', async () => {
    let list: GrantDto[] = []
    const addGrant = vi
      .fn<DataSource['addGrant']>()
      .mockImplementation(() => Promise.resolve((list = [grant])))
    const { user } = show('baris', {
      getDataset: () => Promise.resolve(people),
      listGrants: () => Promise.resolve(list),
      addGrant,
    })
    const pick = await screen.findByRole('combobox', { name: /^Orang/ })
    await screen.findByRole('option', { name: /Pembaca Contoh/ })
    await user.selectOptions(pick, '8')
    await user.type(screen.getByRole('textbox', { name: /^Tujuan/ }), 'Rapat')
    await user.click(screen.getByRole('button', { name: 'Beri Izin' }))
    expect(screen.getByText('Terlalu pendek (minimal 10 karakter)')).toBeInTheDocument()
    expect(addGrant).not.toHaveBeenCalled()

    await user.type(screen.getByRole('textbox', { name: /^Tujuan/ }), ' wilayah Januari')
    await user.click(screen.getByRole('button', { name: 'Beri Izin' }))
    expect(await screen.findByText('Bahan rapat wilayah')).toBeInTheDocument()
    const sent = addGrant.mock.calls[0]?.[2]
    expect(sent).toMatchObject({ user_id: '8', purpose: 'Rapat wilayah Januari' })
    expect(sent?.expires_at).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('is not lost half-written', async () => {
    const { user, router } = show('baris', {
      getDataset: () => Promise.resolve(people),
      listGrants: () => Promise.resolve([]),
    })
    await user.type(await screen.findByRole('textbox', { name: /^Tujuan/ }), 'Bahan rapat')
    // Changing the access itself hides the form for a while, nothing more.
    await user.click(screen.getByRole('button', { name: /^Ubah/ }))
    expect(screen.queryByRole('textbox', { name: /^Tujuan/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.getByRole('textbox', { name: /^Tujuan/ })).toHaveValue('Bahan rapat')

    await user.click(screen.getByRole('tab', { name: 'Pembaruan' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(router.state.location.search).toBe('?tab=baris')
    await user.click(within(dialog).getByRole('button', { name: 'Tinggalkan' }))
    await waitFor(() => expect(router.state.location.search).toBe('?tab=pembaruan'))
  })
})

describe('what one person sees', () => {
  const rule: RuleDto = {
    id: '40',
    user: { id: '8', display_name: 'Pembaca Contoh' },
    field: { id: '51', label: 'Provinsi' },
    operator_code: 'IN',
    values: ['Bali'],
  }

  it('is chosen from what the data contains', async () => {
    let list: RuleDto[] = []
    const saveRule = vi
      .fn<DataSource['saveRule']>()
      .mockImplementation(() => Promise.resolve((list = [rule])))
    const { user } = show('akses', {
      getDataset: () => Promise.resolve(dataset()),
      listRules: () => Promise.resolve(list),
      ask: () => Promise.resolve({ rows: provinces } as QueryResult),
      saveRule,
    })
    await screen.findByRole('option', { name: /Pembaca Contoh/ })
    await user.selectOptions(screen.getByRole('combobox', { name: /^Orang/ }), '8')
    await user.selectOptions(screen.getByRole('combobox', { name: /^Kolom/ }), '51')
    const values = await screen.findByRole('group', { name: /^Isi Kolom/ })
    expect(within(values).getAllByRole('checkbox')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Simpan Aturan' }))
    expect(screen.getByText('Pilih sedikitnya satu isi kolom.')).toBeInTheDocument()

    await user.click(within(values).getByRole('checkbox', { name: 'Bali' }))
    await user.click(screen.getByRole('button', { name: 'Simpan Aturan' }))
    expect(await screen.findByText('hanya melihat Provinsi: Bali')).toBeInTheDocument()
    expect(saveRule).toHaveBeenCalledWith('CONTOH', '5', {
      user_id: '8',
      field_id: '51',
      operator_code: 'IN',
      values: ['Bali'],
    })
  })

  it('asks before leaving only when something was changed', async () => {
    const { user, router } = show('akses', {
      getDataset: () => Promise.resolve(dataset()),
      listRules: () => Promise.resolve([rule]),
      listSnapshots: () => Promise.resolve([]),
      ask: () => Promise.resolve({ rows: provinces } as QueryResult),
    })
    await user.click(await screen.findByRole('button', { name: 'Ubah Aturan Pembaca Contoh' }))
    const values = await screen.findByRole('group', { name: /^Isi Kolom/ })
    expect(within(values).getByRole('checkbox', { name: 'Bali' })).toBeChecked()
    await user.click(screen.getByRole('tab', { name: 'Pembaruan' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(router.state.location.search).toBe('?tab=pembaruan')
  })
})
