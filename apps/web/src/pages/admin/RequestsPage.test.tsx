import type { PublishRequestDto } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { resources } from '../../i18n'
import { ApiClientError } from '../../services/api-client'
import type { DataSource } from '../../services/data-source'
import { renderPages } from '../../test/render'
import { RequestsPage } from './RequestsPage'

const { requests: TEXT, share: SHARE } = resources.id.common.admin

const request = (parts: Partial<PublishRequestDto> = {}): PublishRequestDto => ({
  id: '31',
  content: { kind: 'DASHBOARD', id: '12', title: 'Lowongan 2026', workspace_code: 'PASAR-KERJA' },
  version_number: 4,
  status_code: 'PENDING',
  request_note: 'Angka November sudah lengkap.',
  decision_note: null,
  requested_by: { id: '7', display_name: 'Sari Contoh' },
  requested_at: '2026-12-01T03:00:00.000Z',
  decided_by: null,
  decided_at: null,
  replaces_public: false,
  blocked_by: [],
  ...parts,
})

function open(source: Partial<DataSource>, at = '/admin/pengajuan') {
  const getAdminSummary = vi.fn<DataSource['getAdminSummary']>().mockResolvedValue({
    pending_requests: 1,
    held_snapshots: 0,
    open_recovery: 0,
    waiting_row_requests: 0,
  })
  renderPages([{ path: '/admin/pengajuan', element: <RequestsPage /> }], {
    at,
    source: { getAdminSummary, listWorkspaces: () => Promise.resolve([]), ...source },
  })
  return { getAdminSummary }
}
const button = (name: string) => screen.getByRole('button', { name })

describe('requests for the public page', () => {
  it('shows who asks for which version, why, and what it replaces', async () => {
    open({ listRequests: () => Promise.resolve([request({ replaces_public: true })]) })
    const card = (await screen.findByRole('heading', { name: 'Lowongan 2026' })).closest('li')
    expect(card).toHaveTextContent('Sari Contoh')
    expect(card).toHaveTextContent('Angka November sudah lengkap.')
    expect(card).toHaveTextContent(TEXT.replaces)
    expect(screen.getByRole('link', { name: 'Lihat Versi 4' })).toHaveAttribute(
      'href',
      '/ruang/PASAR-KERJA/dashboard/12?versi=4',
    )
  })

  it('approves with a note, shows what is left, and asks for the new counts', async () => {
    const user = userEvent.setup()
    const decideRequest = vi.fn<DataSource['decideRequest']>().mockResolvedValue([])
    const listRequests = vi
      .fn<DataSource['listRequests']>()
      .mockResolvedValueOnce([request()])
      .mockResolvedValue([])
    const { getAdminSummary } = open({ listRequests, decideRequest })
    await screen.findByRole('heading', { name: 'Lowongan 2026' })
    await user.click(button(TEXT.approve))
    const dialog = await screen.findByRole('dialog', { name: /Lowongan 2026/ })
    await user.type(within(dialog).getByLabelText(TEXT.note, { exact: false }), 'Terima kasih.')
    await user.click(within(dialog).getByRole('button', { name: TEXT.approve }))
    await screen.findByText(TEXT.emptyTitle)
    expect(decideRequest).toHaveBeenCalledExactlyOnceWith('31', {
      decision: 'APPROVED',
      decision_note: 'Terima kasih.',
    })
    await waitFor(() => expect(getAdminSummary.mock.calls.length).toBeGreaterThan(1))
  })

  it('keeps the dialog open when the chosen address belongs to another page', async () => {
    const user = userEvent.setup()
    open({
      listRequests: () => Promise.resolve([request()]),
      decideRequest: () =>
        Promise.reject(
          new ApiClientError(409, 'CONFLICT', '', null, [
            { field: 'slug', message: 'ALREADY_USED' },
          ]),
        ),
    })
    await screen.findByRole('heading', { name: 'Lowongan 2026' })
    await user.click(button(TEXT.approve))
    const dialog = await screen.findByRole('dialog')
    const address = within(dialog).getByLabelText(SHARE.slug, { exact: false })
    await user.type(address, 'x')
    await user.click(within(dialog).getByRole('button', { name: TEXT.approve }))
    expect(address).toBeInvalid()
    await user.type(address, '-lowongan-2026')
    await user.click(within(dialog).getByRole('button', { name: TEXT.approve }))
    await waitFor(() => expect(address).toHaveAccessibleDescription(/sudah dipakai/i))
  })

  it('cannot approve while a dataset is not open, and leads to that dataset', async () => {
    const blocked = {
      dataset_id: '9',
      name: 'Lowongan Mentah',
      classification: 'TERBATAS',
    } as const
    open({ listRequests: () => Promise.resolve([request({ blocked_by: [blocked] })]) })
    expect(await screen.findByRole('link', { name: 'Lowongan Mentah' })).toHaveAttribute(
      'href',
      '/ruang/PASAR-KERJA/data/9',
    )
    expect(button(TEXT.approve)).toBeDisabled()
    expect(button(TEXT.reject)).toBeEnabled()
  })

  it('sends a request back only with a reason', async () => {
    const user = userEvent.setup()
    const decideRequest = vi.fn<DataSource['decideRequest']>().mockResolvedValue([])
    open({ listRequests: () => Promise.resolve([request()]), decideRequest })
    await screen.findByRole('heading', { name: 'Lowongan 2026' })
    await user.click(button(TEXT.reject))
    const dialog = await screen.findByRole('dialog')
    const send = within(dialog).getByRole('button', { name: TEXT.reject })
    await user.click(send)
    const note = within(dialog).getByLabelText(TEXT.note, { exact: false })
    expect(note).toBeInvalid()
    expect(decideRequest).not.toHaveBeenCalled()
    await user.type(note, 'Sumber datanya belum ditulis.')
    await user.click(send)
    await waitFor(() =>
      expect(decideRequest).toHaveBeenCalledExactlyOnceWith('31', {
        decision: 'REJECTED',
        decision_note: 'Sumber datanya belum ditulis.',
      }),
    )
  })

  it('keeps the finished requests with their answer', async () => {
    const listRequests = vi.fn<DataSource['listRequests']>().mockResolvedValue([
      request({
        status_code: 'REJECTED',
        decision_note: 'Judulnya belum menyebut tahun.',
        decided_by: { id: '2', display_name: 'Budi Contoh' },
        decided_at: '2026-12-02T03:00:00.000Z',
      }),
    ])
    open({ listRequests }, '/admin/pengajuan?status=selesai')
    expect(await screen.findByText('Judulnya belum menyebut tahun.')).toBeVisible()
    expect(screen.getByText(/Budi Contoh/)).toBeVisible()
    expect(listRequests).toHaveBeenCalledWith(true)
    expect(screen.queryByRole('button', { name: TEXT.approve })).not.toBeInTheDocument()
  })
})
