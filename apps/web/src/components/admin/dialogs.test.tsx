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

/** The name of a setting in api.env, not a password; named once so it is not taken for one. */
const ENV_NAME = 'SOURCE_CONTOH'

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
  const { server: SERVER, form: FORM, signIn: SIGN_IN } = resources.id.common
  const TEXT = ADMIN.connections
  /** Made-up passwords only. */
  const TYPED = 'Sandi Contoh 1'
  const passwordInput = () =>
    document.querySelector<HTMLInputElement>('input[name="connection-password"]')
  const saveButton = () =>
    within(screen.getByRole('dialog')).getByRole('button', { name: TEXT.saveAndCheck })
  const sources = () => ({
    createConnection: vi
      .fn<DataSource['createConnection']>()
      .mockResolvedValue(connection({ last_check_status: null })),
    updateConnection: vi
      .fn<DataSource['updateConnection']>()
      .mockResolvedValue(connection({ last_check_status: null })),
    checkConnection: vi.fn<DataSource['checkConnection']>().mockResolvedValue(connection()),
  })
  const OLD_WAY = {
    has_password: false,
    password_set_at: null,
    secret_name: ENV_NAME,
    secret_ready: true,
  }

  it('asks for server, port, database, username and password, in that order', async () => {
    const user = userEvent.setup()
    const source = sources()
    show(<ConnectionDialog connection={null} onClose={vi.fn()} />, source)
    await user.type(await screen.findByLabelText(TEXT.name, { exact: false }), 'Data Lowongan')
    const order = [TEXT.host, TEXT.port, TEXT.database, TEXT.user, TEXT.password, TEXT.tls].map(
      (label) => field(label),
    )
    order.slice(1).forEach((next, i) => {
      const before = order[i] as HTMLElement
      expect(before.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
    expect(screen.queryByText(/SOURCE_/)).toBeNull()

    const secret = field(TEXT.password)
    expect(secret).toHaveAttribute('type', 'password')
    expect(secret).toHaveAttribute('autocomplete', 'new-password')
    expect(secret).toBeRequired()
    await user.type(field(TEXT.host), 'db.contoh.test')
    await user.type(field(TEXT.database), 'contoh')
    await user.type(field(TEXT.user), 'pembaca')
    await user.click(saveButton())
    expect(secret).toBeInvalid()
    expect(screen.getByText(FORM.required)).toBeVisible()
    expect(source.createConnection).not.toHaveBeenCalled()

    await user.type(secret, TYPED)
    const eye = screen.getByRole('button', { name: SIGN_IN.showPassword })
    await user.click(eye)
    expect(secret).toHaveAttribute('type', 'text')
    expect(eye).toHaveAttribute('aria-pressed', 'true')
    await user.click(saveButton())
    await waitFor(() => expect(source.checkConnection).toHaveBeenCalled())
    expect(source.createConnection).toHaveBeenCalledWith({
      name: 'Data Lowongan',
      workspace_id: null,
      config: {
        host: 'db.contoh.test',
        port: 3306,
        database: 'contoh',
        user: 'pembaca',
        tls: false,
        allow_sql: false,
        timeout_seconds: 60,
      },
      password: TYPED,
    })
  })

  it('keeps a stored password hidden, and sends it only when it changes', async () => {
    const user = userEvent.setup()
    const source = sources()
    show(<ConnectionDialog connection={connection()} onClose={vi.fn()} />, source)
    expect(await screen.findByText(TEXT.passwordStored)).toBeVisible()
    expect(screen.getByText(/30 Nov 2026/)).toBeVisible()
    expect(document.querySelector('input[type="password"]')).toBeNull()
    const name = screen.getByDisplayValue('Database Contoh')
    await user.type(name, ' Baru')
    await user.click(saveButton())
    await waitFor(() => expect(source.updateConnection).toHaveBeenCalled())
    const sent = source.updateConnection.mock.calls[0]?.[1] ?? {}
    expect(sent).toMatchObject({ name: 'Database Contoh Baru' })
    expect(sent).not.toHaveProperty('password')
    expect(sent).not.toHaveProperty('clear_password')
    expect(sent).not.toHaveProperty('secret_name')
  })

  it('changes a stored password, or removes it, with a way back', async () => {
    const user = userEvent.setup()
    const source = sources()
    show(<ConnectionDialog connection={connection()} onClose={vi.fn()} />, source)
    await user.click(await screen.findByRole('button', { name: TEXT.replacePasswordFull }))
    expect(passwordInput()).toBeRequired()
    await user.click(screen.getByRole('button', { name: TEXT.keepStored }))
    expect(passwordInput()).toBeNull()

    await user.click(screen.getByRole('button', { name: TEXT.removePasswordFull }))
    expect(screen.getByText(TEXT.passwordRemovedNote)).toBeVisible()
    await user.click(saveButton())
    await waitFor(() => expect(source.updateConnection).toHaveBeenCalled())
    expect(source.updateConnection.mock.calls[0]?.[1]).toMatchObject({ clear_password: true })
    expect(source.updateConnection.mock.calls[0]?.[1]).not.toHaveProperty('password')
  })

  it('sends a new password once it is typed', async () => {
    const user = userEvent.setup()
    const source = sources()
    show(<ConnectionDialog connection={connection()} onClose={vi.fn()} />, source)
    await user.click(await screen.findByRole('button', { name: TEXT.replacePasswordFull }))
    await user.type(passwordInput() as HTMLInputElement, 'Sandi Baru 2')
    await user.click(saveButton())
    await waitFor(() => expect(source.updateConnection).toHaveBeenCalled())
    expect(source.updateConnection.mock.calls[0]?.[1]).toMatchObject({ password: 'Sandi Baru 2' })
  })

  it('asks for the password again when the server or the account changes', async () => {
    const user = userEvent.setup()
    const source = sources()
    show(<ConnectionDialog connection={connection()} onClose={vi.fn()} />, source)
    const account = await screen.findByDisplayValue('pembaca')
    await user.type(account, '2')
    expect(passwordInput()).toBeRequired()
    expect(screen.getByText(TEXT.passwordAgain)).toBeVisible()
    await user.click(saveButton())
    expect(source.updateConnection).not.toHaveBeenCalled()
    // Back to the address it was typed for: nothing to type again.
    await user.type(account, '{Backspace}')
    expect(passwordInput()).toBeNull()
    await user.type(account, '2')
    await user.type(passwordInput() as HTMLInputElement, TYPED)
    await user.click(saveButton())
    await waitFor(() => expect(source.updateConnection).toHaveBeenCalled())
    expect(source.updateConnection.mock.calls[0]?.[1]).toMatchObject({
      config: expect.objectContaining({ user: 'pembaca2' }),
      password: TYPED,
    })
  })

  it('shows the older way, and lets a typed password replace it', async () => {
    const user = userEvent.setup()
    const source = sources()
    show(<ConnectionDialog connection={connection(OLD_WAY)} onClose={vi.fn()} />, source)
    expect(await screen.findByText(TEXT.passwordFromServer)).toBeVisible()
    expect(screen.getByText(/SOURCE_CONTOH/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: TEXT.typePassword }))
    expect(passwordInput()).toBeRequired()
    await user.click(screen.getByRole('button', { name: TEXT.keepServer }))
    await user.click(saveButton())
    await waitFor(() => expect(source.updateConnection).toHaveBeenCalled())
    expect(source.updateConnection.mock.calls[0]?.[1]).not.toHaveProperty('password')
  })

  it('says so when the server cannot store passwords yet', async () => {
    const user = userEvent.setup()
    show(<ConnectionDialog connection={connection({ has_password: false })} onClose={vi.fn()} />, {
      updateConnection: () =>
        Promise.reject(
          new ApiClientError(503, 'SERVICE_UNAVAILABLE', '', null, [
            { field: 'password', message: 'PASSWORD_KEY_MISSING' },
          ]),
        ),
    })
    const secret = await screen.findByLabelText(TEXT.password, { exact: false })
    await user.type(secret, TYPED)
    await user.click(saveButton())
    expect(await screen.findByText(SERVER.PASSWORD_KEY_MISSING)).toBeVisible()
    expect(secret).toBeInvalid()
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
