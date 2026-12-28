import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DatasetPage } from '../../pages/data/DatasetPage'
import type { DataSource } from '../../services/data-source'
import { dataset, field, person, showPage, space, total } from '../test-kit'

/** Whether readers of public pages see the description of a column. Made-up data. */

function open(shown = dataset({ fields: [field(), total()] })) {
  const updateDataset = vi
    .fn<DataSource['updateDataset']>()
    .mockResolvedValue({ dataset: shown, refresh: null })
  const page = showPage(
    '/ruang/:code/data/:id',
    <DatasetPage />,
    '/ruang/CONTOH/data/5?tab=kolom',
    {
      getCurrentUser: () => Promise.resolve(person(false)),
      getWorkspace: () => Promise.resolve(space({ role_code: 'EDITOR' })),
      getDataset: () => Promise.resolve(shown),
      updateDataset,
    },
    { elsewhere: ['/ruang/:code/data'] },
  )
  return { ...page, updateDataset }
}

describe('the switch Tampilkan ke Pembaca', () => {
  it('waits for a description, and is sent with it once switched on', async () => {
    const { user, updateDataset } = open()
    await user.click(await screen.findByRole('button', { name: 'Ubah: Provinsi' }))
    const readers = screen.getByRole('checkbox', { name: 'Tampilkan ke Pembaca' })
    expect(readers).toBeDisabled()
    expect(screen.getByText('Tulis deskripsinya dulu.')).toBeVisible()
    await user.type(
      screen.getByRole('textbox', { name: /^Deskripsi(?! \(Inggris)/ }),
      'Provinsi lowongan.',
    )
    expect(readers).toBeEnabled()
    await user.click(readers)
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalled())
    const sent = updateDataset.mock.calls[0]?.[2].fields?.[0]
    expect(sent?.description).toBe('Provinsi lowongan.')
    expect(sent?.description_public).toBe(true)
    // The other columns go back as they were.
    expect(updateDataset.mock.calls[0]?.[2].fields?.[1]?.description_public).toBe(false)
  })

  it('goes off with the description it shows', async () => {
    const { user, updateDataset } = open(
      dataset({
        fields: [field({ description: 'Provinsi lowongan.', description_public: true }), total()],
      }),
    )
    await user.click(await screen.findByRole('button', { name: 'Ubah: Provinsi' }))
    expect(screen.getByRole('checkbox', { name: 'Tampilkan ke Pembaca' })).toBeChecked()
    await user.clear(screen.getByRole('textbox', { name: /^Deskripsi(?! \(Inggris)/ }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalled())
    expect(updateDataset.mock.calls[0]?.[2].fields?.[0]?.description_public).toBe(false)
  })
})
