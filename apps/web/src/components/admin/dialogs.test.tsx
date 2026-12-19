import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { resources } from '../../i18n'
import { ApiClientError } from '../../services/api-client'
import type { DataSource } from '../../services/data-source'
import { renderPages } from '../../test/render'
import { account, connection, space } from '../../test/samples'
import { AccountCreateDialog } from './AccountCreateDialog'
import { AccountEditDialog } from './AccountEditDialog'
import { ConnectionDialog } from './ConnectionDialog'
import { SpaceDialog } from './SpaceDialog'

const {
  admin: ADMIN,
  pages: PAGES,
  fields: FIELDS,
  actions: ACTIONS,
  codes: CODES,
} = resources.id.common
const field = (label: string) => screen.getByLabelText(label, { exact: false })
const button = (name: string) => screen.getByRole('button', { name })
const show = (element: React.ReactNode, source: Partial<DataSource>) =>
  renderPages([{ path: '/', element }], {
    source: { listWorkspaces: () => Promise.resolve([space()]), ...source },
  })

describe('workspace dialog', () => {
  it('proposes a code from the name until someone types another one', async () => {
    const user = userEvent.setup()
    const createWorkspace = vi.fn<DataSource['createWorkspace']>().mockResolvedValue(space())
    const onClose = vi.fn()
    show(<SpaceDialog space={null} onClose={onClose} />, { createWorkspace })
    await user.type(
      (await screen.findAllByLabelText(FIELDS.name, { exact: false }))[0] as HTMLElement,
      'Info Pasar Kerja',
    )
    expect(field(ADMIN.spaces.code)).toHaveValue('INFO-PASAR-KERJA')
    await user.clear(field(ADMIN.spaces.code))
    await user.type(field(ADMIN.spaces.code), 'ipk')
    await user.click(button(ADMIN.spaces.create))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(createWorkspace.mock.calls[0]?.[0]).toMatchObject({
      name: 'Info Pasar Kerja',
      workspace_code: 'IPK',
    })
  })

  it('warns before a code changes, and sends only the changes', async () => {
    const user = userEvent.setup()
    const updateWorkspace = vi.fn<DataSource['updateWorkspace']>().mockResolvedValue(space())
    show(<SpaceDialog space={space()} onClose={vi.fn()} />, { updateWorkspace })
    const code = await screen.findByDisplayValue('PASAR-KERJA')
    expect(button(ACTIONS.save)).toBeDisabled()
    await user.clear(code)
    await user.type(code, 'IPK')
    expect(screen.getByText(ADMIN.spaces.codeWarning)).toBeVisible()
    await user.click(button(ACTIONS.save))
    await waitFor(() =>
      expect(updateWorkspace).toHaveBeenCalledWith('1', { workspace_code: 'IPK' }),
    )
  })

  it('points at the code when another workspace has it', async () => {
    const user = userEvent.setup()
    show(<SpaceDialog space={space()} onClose={vi.fn()} />, {
      updateWorkspace: () =>
        Promise.reject(
          new ApiClientError(409, 'CONFLICT', '', null, [
            { field: 'workspace_code', message: 'ALREADY_USED' },
          ]),
        ),
    })
    const code = await screen.findByDisplayValue('PASAR-KERJA')
    await user.type(code, '-2')
    await user.click(button(ACTIONS.save))
    await waitFor(() => expect(code).toBeInvalid())
  })
})

describe('connection dialog', () => {
  it('asks for the name of the password, never for the password itself', async () => {
    show(<ConnectionDialog connection={connection()} onClose={vi.fn()} />, {})
    expect(await screen.findByDisplayValue('SOURCE_CONTOH')).toBeVisible()
    expect(document.querySelector('input[type="password"]')).toBeNull()
  })

  it('saves first, then says whether the connection works', async () => {
    const user = userEvent.setup()
    const updateConnection = vi
      .fn<DataSource['updateConnection']>()
      .mockResolvedValue(connection({ name: 'Nama Baru' }))
    const checkConnection = vi
      .fn<DataSource['checkConnection']>()
      .mockResolvedValue(connection({ name: 'Nama Baru', last_check_status: 'OK' }))
    const onClose = vi.fn()
    show(<ConnectionDialog connection={connection()} onClose={onClose} />, {
      updateConnection,
      checkConnection,
    })
    const name = await screen.findByDisplayValue('Database Contoh')
    await user.clear(name)
    await user.type(name, 'Nama Baru')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Simpan/ }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(updateConnection).toHaveBeenCalledBefore(checkConnection)
    expect(await screen.findByRole('status')).toHaveTextContent('Nama Baru')
  })
})

describe('account dialogs', () => {
  it('show the temporary password once, and not by accident only', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    show(<AccountCreateDialog canGrant={false} onClose={onClose} />, {
      createUser: () =>
        Promise.resolve({ user: account(), temporary_password: 'sementara-contoh' }),
    })
    // Who is not the lead administrator has no say in the roles for the whole website.
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    await user.type(
      await screen.findByLabelText(FIELDS.displayName, { exact: false }),
      'Sari Contoh',
    )
    await user.type(field(FIELDS.email), 'sari@contoh.test')
    await user.click(button(PAGES.adminUsers.create))
    expect(await screen.findByDisplayValue('sementara-contoh')).toBeVisible()
    expect(onClose).not.toHaveBeenCalled()
    await user.click(button(ACTIONS.done))
    expect(onClose).toHaveBeenCalled()
  })

  it('tell the lead administrator what a new role means before it is saved', async () => {
    const user = userEvent.setup()
    const updateUser = vi
      .fn<DataSource['updateUser']>()
      .mockResolvedValue(account({ system_role: 'ADMIN' }))
    show(<AccountEditDialog account={account()} canGrant onClose={vi.fn()} />, { updateUser })
    await user.click(await screen.findByRole('radio', { name: CODES.systemRole.ADMIN }))
    expect(screen.getByRole('status')).toHaveTextContent('Sari Contoh')
    await user.click(button(ACTIONS.save))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith('7', { system_role: 'ADMIN' }))
  })
})
