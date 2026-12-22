import type { DatasetDetail } from '@dashboard/shared'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { dataset, person, showPage, space } from '../../data/test-kit'
import type { DataSource } from '../../services/data-source'
import { DatasetPage } from './DatasetPage'

/** How figures about people are protected, and when an administrator shows them exactly. */
const show = (admin: boolean, answers: Partial<DataSource>) =>
  showPage(
    '/ruang/:code/data/:id',
    <DatasetPage />,
    '/ruang/CONTOH/data/5?tab=ringkasan',
    {
      getCurrentUser: () => Promise.resolve(person(admin)),
      getWorkspace: () => Promise.resolve(space()),
      listSnapshots: () => Promise.resolve([]),
      ...answers,
    },
    { elsewhere: ['/ruang/:code/data'] },
  )

const jobSeekers = (more: Partial<DatasetDetail> = {}) =>
  dataset({ is_people: true, row_access_code: 'GRANTED', mask_order: ['provinsi'], ...more })

describe('exact figures about people', () => {
  it('are switched on by an administrator, with a warning first', async () => {
    let current = jobSeekers()
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockImplementation((_code, _id, change) => {
        current = { ...current, ...(change as Partial<DatasetDetail>) }
        return Promise.resolve({ dataset: current, refresh: null })
      })
    const { user } = show(true, { getDataset: () => Promise.resolve(current), updateDataset })
    expect(
      await screen.findByText(/Kelompok di bawah 10 orang disembunyikan\. Di halaman publik/),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ubah: Perlindungan Data' }))
    const exact = await screen.findByRole('switch', { name: 'Angka Tepat tanpa Penyamaran' })
    expect(exact).not.toBeChecked()
    await user.click(exact)
    expect(screen.getByText(/angka kecil tentang orang tampil apa adanya/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(updateDataset).toHaveBeenCalledWith('CONTOH', '5', { exact_people: true })
    expect(
      await screen.findByText(/Tepat seperti sumbernya\. Semua kelompok tampil/),
    ).toBeInTheDocument()
  })

  it('cannot be switched on by an editor', async () => {
    const { user } = show(false, { getDataset: () => Promise.resolve(jobSeekers()) })
    await user.click(await screen.findByRole('button', { name: 'Ubah: Perlindungan Data' }))
    const exact = await screen.findByRole('switch', { name: 'Angka Tepat tanpa Penyamaran' })
    expect(exact).toBeDisabled()
    expect(screen.getByText(/Hanya Admin yang bisa menyalakannya/)).toBeInTheDocument()
  })

  it('can be switched off by an editor', async () => {
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockResolvedValue({ dataset: jobSeekers(), refresh: null })
    const { user } = show(false, {
      getDataset: () => Promise.resolve(jobSeekers({ exact_people: true })),
      updateDataset,
    })
    await user.click(await screen.findByRole('button', { name: 'Ubah: Perlindungan Data' }))
    const exact = await screen.findByRole('switch', { name: 'Angka Tepat tanpa Penyamaran' })
    expect(exact).toBeEnabled()
    await user.click(exact)
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(updateDataset).toHaveBeenCalledWith('CONTOH', '5', { exact_people: false })
  })
})
