import type { FieldValuesDto, PrepStep } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { dataset, person, showPage, snapshot, space } from '../../data/test-kit'
import { ApiClientError } from '../../services/api-client'
import type { DataSource } from '../../services/data-source'
import { DatasetPage } from './DatasetPage'

/** "Gabungkan Nilai" on the columns of a dataset. Made-up values. */

const signedIn: Partial<DataSource> = {
  getCurrentUser: () => Promise.resolve(person(false)),
  getWorkspace: () => Promise.resolve(space()),
}

const valuesOf = (more: Partial<FieldValuesDto> = {}): FieldValuesDto => ({
  field_key: 'provinsi',
  values: [
    { value: 'JAWA TENGAH', rows: 120 },
    { value: 'Jawa Tengah', rows: 30 },
    { value: 'Bali', rows: 25 },
    { value: 'Riau', rows: 12 },
  ],
  total: 4,
  hidden: 0,
  long: 0,
  ...more,
})

/** A server that keeps what is saved, so the page shows it after saving. */
function server(steps: PrepStep[] = [], more: Partial<FieldValuesDto> = {}) {
  let current = dataset({ prep_steps: steps })
  const getFieldValues = vi.fn<DataSource['getFieldValues']>().mockResolvedValue(valuesOf(more))
  const updateDataset = vi.fn<DataSource['updateDataset']>(async (_code, _id, change) => {
    current = dataset({ prep_steps: (change.prep_steps ?? []) as PrepStep[] })
    return { dataset: current, refresh: null }
  })
  return {
    getFieldValues,
    updateDataset,
    answers: {
      ...signedIn,
      getDataset: () => Promise.resolve(current),
      getFieldValues,
      updateDataset,
    } satisfies Partial<DataSource>,
  }
}

const show = (answers: Partial<DataSource>) =>
  showPage('/ruang/:code/data/:id', <DatasetPage />, '/ruang/CONTOH/data/5?tab=kolom', answers, {
    elsewhere: ['/ruang/:code/data'],
  })

describe('merging values', () => {
  it('suggests one name written two ways and saves it as a step', async () => {
    const { answers, getFieldValues, updateDataset } = server()
    const { user } = show(answers)
    await user.click(await screen.findByRole('button', { name: 'Gabungkan Nilai' }))
    const dialog = await screen.findByRole('dialog', { name: 'Gabungkan Nilai' })
    expect(getFieldValues).toHaveBeenCalledWith('CONTOH', '5', '51')
    const take = await within(dialog).findByRole('checkbox', {
      name: 'Gabungkan Menjadi “Jawa Tengah”',
    })
    expect(within(dialog).getByText(/^Hurufnya sama bila huruf besar-kecil/)).toBeInTheDocument()
    expect(within(dialog).getByText('120 baris')).toBeInTheDocument()
    await user.click(take)
    expect(within(dialog).getByText('1 saran dicentang (150 baris).')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Gabungan' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledTimes(1))
    expect(updateDataset.mock.calls[0]?.[2]).toEqual({
      prep_steps: [
        { step: 'MERGE', field: 'provinsi', into: 'Jawa Tengah', values: ['JAWA TENGAH'] },
      ],
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
      await screen.findByText('Di kolom Provinsi, JAWA TENGAH digabung menjadi “Jawa Tengah”.'),
    ).toBeInTheDocument()
  })

  it('lets a person tick values by hand and choose the name', async () => {
    const { answers, updateDataset } = server()
    const { user } = show(answers)
    expect(screen.queryByRole('button', { name: 'Gabungkan Nilai Jumlah' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Gabungkan Nilai Provinsi' }))
    const dialog = await screen.findByRole('dialog', { name: 'Gabungkan Nilai' })
    await user.click(await within(dialog).findByRole('radio', { name: 'Pilih Sendiri' }))
    await user.type(within(dialog).getByRole('searchbox', { name: 'Cari Nilai' }), 'teng')
    expect(within(dialog).queryByRole('checkbox', { name: /^Bali/ })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('checkbox', { name: /^Jawa Tengah/ }))
    await user.click(within(dialog).getByRole('checkbox', { name: /^JAWA TENGAH/ }))
    // The ticked value with the most rows is the name to start with.
    expect(within(dialog).getByRole('radio', { name: /^JAWA TENGAH/ })).toBeChecked()
    expect(
      within(dialog).getByText('2 nilai digabung menjadi “JAWA TENGAH” (150 baris).'),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('radio', { name: 'Nama Lain' }))
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Gabungan' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Tulis nama gabungannya dulu.')
    expect(updateDataset).not.toHaveBeenCalled()
    await user.type(within(dialog).getByRole('textbox', { name: /^Nama Lain/ }), 'Prov. Jateng')
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Gabungan' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledTimes(1))
    expect(updateDataset.mock.calls[0]?.[2].prep_steps).toEqual([
      {
        step: 'MERGE',
        field: 'provinsi',
        into: 'Prov. Jateng',
        values: ['Jawa Tengah', 'JAWA TENGAH'],
      },
    ])
  })

  it('adds to an earlier merge into the same name', async () => {
    const earlier: PrepStep = {
      step: 'MERGE',
      field: 'provinsi',
      into: 'Jawa Tengah',
      values: ['JATENG'],
    }
    const { answers, updateDataset } = server([earlier])
    const { user } = show(answers)
    await user.click(await screen.findByRole('button', { name: 'Gabungkan Nilai' }))
    const dialog = await screen.findByRole('dialog', { name: 'Gabungkan Nilai' })
    await user.click(
      await within(dialog).findByRole('checkbox', { name: 'Gabungkan Menjadi “Jawa Tengah”' }),
    )
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Gabungan' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalledTimes(1))
    expect(updateDataset.mock.calls[0]?.[2].prep_steps).toEqual([
      { ...earlier, values: ['JATENG', 'JAWA TENGAH'] },
    ])
  })

  it('puts a suggestion aside on this device, and brings it back', async () => {
    const { answers } = server()
    const { user } = show(answers)
    await user.click(await screen.findByRole('button', { name: 'Gabungkan Nilai' }))
    let dialog = await screen.findByRole('dialog', { name: 'Gabungkan Nilai' })
    await user.click(
      await within(dialog).findByRole('button', { name: 'Abaikan: JAWA TENGAH, Jawa Tengah' }),
    )
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(within(dialog).getByText('Tidak Ada Saran')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Batal' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Gabungkan Nilai' }))
    dialog = await screen.findByRole('dialog', { name: 'Gabungkan Nilai' })
    // Nothing left to suggest: the list of values comes first.
    expect(await within(dialog).findByRole('radio', { name: 'Pilih Sendiri' })).toBeChecked()
    await user.click(within(dialog).getByRole('radio', { name: 'Saran (0)' }))
    await user.click(
      within(dialog).getByRole('button', { name: 'Tampilkan 1 Saran yang Diabaikan' }),
    )
    expect(within(dialog).getByText('Diabaikan')).toBeInTheDocument()
    await user.click(
      within(dialog).getByRole('button', { name: 'Kembalikan: JAWA TENGAH, Jawa Tengah' }),
    )
    expect(within(dialog).getByRole('radio', { name: 'Saran (1)' })).toBeChecked()
    expect(
      within(dialog).getByRole('checkbox', { name: 'Gabungkan Menjadi “Jawa Tengah”' }),
    ).toBeEnabled()
  })

  it('says how many values stay hidden in data about people', async () => {
    const { answers } = server([], { hidden: 2 })
    const { user } = show(answers)
    await user.click(await screen.findByRole('button', { name: 'Gabungkan Nilai' }))
    const dialog = await screen.findByRole('dialog', { name: 'Gabungkan Nilai' })
    expect(
      await within(dialog).findByText(/^2 nilai tidak tampil karena kelompoknya terlalu kecil/),
    ).toBeInTheDocument()
  })

  it('explains a dataset that was never read', async () => {
    const { answers } = server()
    const { user } = show({
      ...answers,
      getFieldValues: () =>
        Promise.reject(new ApiClientError(409, 'CONFLICT', 'No figures yet.', null)),
    })
    await user.click(await screen.findByRole('button', { name: 'Gabungkan Nilai' }))
    const dialog = await screen.findByRole('dialog', { name: 'Gabungkan Nilai' })
    expect(await within(dialog).findByText('Belum Ada Data')).toBeInTheDocument()
  })

  it('does not save while the data is being read', async () => {
    const reading = dataset({ latest: snapshot({ status_code: 'RUNNING', is_current: false }) })
    const { answers } = server()
    const { user } = show({ ...answers, getDataset: () => Promise.resolve(reading) })
    await user.click(await screen.findByRole('button', { name: 'Gabungkan Nilai' }))
    const dialog = await screen.findByRole('dialog', { name: 'Gabungkan Nilai' })
    expect(within(dialog).getByText(/^Datanya sedang dibaca ulang/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Simpan Gabungan' })).toBeDisabled()
  })
})
