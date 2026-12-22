import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DatasetPage } from '../../pages/data/DatasetPage'
import type { DataSource } from '../../services/data-source'
import { dataset, field, person, showPage, space, total } from '../test-kit'

/** The words around the figures of a column, in Indonesian and in English. Made-up data. */

describe('the words around the figures of a column', () => {
  it('take an English version for English pages, and show both', async () => {
    const millions = dataset({
      fields: [field(), total({ format: { decimals: 1, suffix: ' juta' } })],
    })
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockResolvedValue({ dataset: millions, refresh: null })
    const { user } = showPage(
      '/ruang/:code/data/:id',
      <DatasetPage />,
      '/ruang/CONTOH/data/5?tab=kolom',
      {
        getCurrentUser: () => Promise.resolve(person(false)),
        getWorkspace: () => Promise.resolve(space({ role_code: 'EDITOR' })),
        getDataset: () => Promise.resolve(millions),
        updateDataset,
      },
      { elsewhere: ['/ruang/:code/data'] },
    )
    await user.click(await screen.findByRole('button', { name: 'Ubah: Jumlah' }))
    const format = screen.getByRole('group', { name: 'Tampilan Angka' })
    expect(within(format).getByRole('textbox', { name: /^Akhiran(?! \(Inggris)/ })).toHaveValue(
      ' juta',
    )
    // Until it is written, English pages use the Indonesian word.
    expect(format).toHaveTextContent(
      'Contoh: 1.234.567,9 juta · Dalam bahasa Inggris: 1,234,567.9 juta',
    )
    await user.type(
      within(format).getByRole('textbox', { name: /^Akhiran \(Inggris\)/ }),
      ' million',
    )
    expect(format).toHaveTextContent('Dalam bahasa Inggris: 1,234,567.9 million')
    expect(
      within(format).getByText(
        'Awalan dan akhiran Inggris dipakai di halaman dan berkas berbahasa Inggris. Bila kosong, dipakai yang Indonesia.',
      ),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalled())
    expect(updateDataset.mock.calls[0]?.[2].fields?.[1]?.format).toEqual({
      decimals: 1,
      suffix: ' juta',
      suffix_en: ' million',
    })
  })
})
