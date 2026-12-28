import type { BundleField, CanvasItem, DatasetDetail, FormulaValuesDto } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { dataset, field, person, showPage, space, total } from '../../data/test-kit'
import type { DataSource } from '../../services/data-source'
import { dashboard } from '../../test/board'
import { FieldDialog } from './FieldDialog'
import { FilterPanel } from './FilterPanel'

/** "Buat Filter dengan Rumus" in the dashboard editor. Made-up data only. */

const ENDS = field({
  id: '53',
  field_key: 'tanggal_berakhir',
  label: 'Tanggal Berakhir',
  data_type: 'DATE',
})
const DETAIL = dataset({ id: '1', fields: [field(), total(), ENDS] })
const STATUS = "IF([tanggal_berakhir] >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')"
const MADE: BundleField = {
  id: '77',
  dataset_id: '1',
  key: 'status_aktif',
  label: 'Status Aktif',
  label_en: 'Active Status',
  type: 'TEXT',
  role: 'DIMENSION',
  aggregation: 'NONE',
  format: {},
  description: null,
  description_en: null,
  formula_text: STATUS,
}
const STAMP = { as_of: '2026-11-30', refreshed_at: '2026-12-01T02:00:00.000Z' }
const CHOICES: FormulaValuesDto = {
  values: [
    { value: 'Tidak Aktif', rows: 5320 },
    { value: 'Aktif', rows: 1740 },
  ],
  total: 2,
  hidden: 0,
  blank: 3,
}

function answers() {
  const saved: DatasetDetail = {
    ...DETAIL,
    fields: [...DETAIL.fields, field({ id: '77', field_key: 'status_aktif', formula: STATUS })],
  }
  const bundle = dashboard()
  return {
    getCurrentUser: () => Promise.resolve(person(false)),
    getWorkspace: () => Promise.resolve(space({ role_code: 'EDITOR' })),
    getDataset: vi.fn<DataSource['getDataset']>().mockResolvedValue(DETAIL),
    tryFormula: vi.fn<DataSource['tryFormula']>().mockResolvedValue(CHOICES),
    updateDataset: vi
      .fn<DataSource['updateDataset']>()
      .mockResolvedValue({ dataset: saved, refresh: null }),
    getSchema: vi.fn<DataSource['getSchema']>().mockResolvedValue({
      ...bundle.datasets['1']!,
      fields: { ...bundle.datasets['1']!.fields, '77': MADE },
      related: [],
      is_people: false,
      min_cell_size: 10,
      exact_people: false,
      stamp: STAMP,
    }),
  }
}

function openPanel(
  role: 'EDITOR' | 'VIEWER' = 'EDITOR',
  bundle = dashboard(),
  more: Partial<DataSource> = {},
) {
  const item = bundle.pages[0]!.items.find((i) => i.config.key === 'provinsi') as CanvasItem
  const set = vi.fn()
  const onParts = vi.fn()
  // The mocks of the answers stay reachable; `more` replaces some of them for one test.
  const server = answers()
  const served = {
    ...server,
    getWorkspace: () => Promise.resolve(space({ role_code: role })),
    ...more,
  }
  const page = showPage(
    '/ruang/:code/dashboard/ubah',
    <FilterPanel
      bundle={bundle}
      item={item}
      pageKey="ringkasan"
      parts={{ worksheets: bundle.worksheets, datasets: bundle.datasets }}
      set={set}
      onParts={onParts}
    />,
    '/ruang/CONTOH/dashboard/ubah',
    served,
  )
  return { ...page, set, onParts, server }
}

describe('a filter made with a formula', () => {
  it('starts from a template, shows its choices and takes over the filter once saved', async () => {
    const { user, set, onParts, server } = openPanel()
    await user.click(await screen.findByRole('button', { name: 'Buat Filter dengan Rumus' }))
    const dialog = await screen.findByRole('dialog', { name: 'Buat Filter dengan Rumus' })
    await user.click(
      await within(dialog).findByRole('radio', { name: 'Status Aktif per Tanggal Acuan' }),
    )
    expect(within(dialog).getByRole('textbox', { name: /^Rumus/ })).toHaveValue(STATUS)
    expect(within(dialog).getByRole('textbox', { name: /^Nama Filter(?! \()/ })).toHaveValue(
      'Status Aktif',
    )
    expect(within(dialog).getByRole('combobox', { name: /Kolom yang Dipakai/ })).toHaveValue(
      'tanggal_berakhir',
    )

    await user.click(within(dialog).getByRole('button', { name: 'Lihat Pilihan' }))
    expect(server.tryFormula).toHaveBeenCalledWith('CONTOH', '1', STATUS)
    expect(await within(dialog).findByText('1.740 baris')).toBeVisible()
    expect(within(dialog).getByText('Aktif')).toBeVisible()
    expect(
      within(dialog).getByText('3 baris tidak mendapat nilai, jadi tidak muncul sebagai pilihan.'),
    ).toBeVisible()

    await user.click(within(dialog).getByRole('button', { name: 'Simpan dan Pakai' }))
    await waitFor(() => expect(set).toHaveBeenCalled())
    const sent = server.updateDataset.mock.calls[0]![2]
    expect(sent.fields?.at(-1)).toMatchObject({
      field_key: 'status_aktif',
      label: 'Status Aktif',
      label_en: 'Active Status',
      field_role: 'DIMENSION',
      data_type: 'TEXT',
      formula: STATUS,
    })
    // The columns there were stay in the list: it is always sent whole.
    expect(sent.fields).toHaveLength(4)
    expect(set).toHaveBeenLastCalledWith({
      control: 'SELECT',
      targets: [{ dataset: '1', field: '77' }],
      default: undefined,
    })
    const parts = onParts.mock.calls[0]![0]({ worksheets: {}, datasets: dashboard().datasets })
    expect(parts.datasets['1'].fields['77']).toEqual(MADE)
  })

  it('writes the formula again for another column', async () => {
    const { user } = openPanel()
    await user.click(await screen.findByRole('button', { name: 'Buat Filter dengan Rumus' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(await within(dialog).findByRole('radio', { name: 'Kelompok Angka' }))
    expect(within(dialog).getByRole('textbox', { name: /^Rumus/ })).toHaveValue(
      "IF([jumlah] >= 100, 'Besar', IF([jumlah] >= 10, 'Sedang', 'Kecil'))",
    )
    // Nothing of the template is left once a formula is written by hand.
    await user.click(within(dialog).getByRole('radio', { name: 'Tulis Sendiri' }))
    expect(within(dialog).getByRole('textbox', { name: /^Rumus/ })).toHaveValue('')
    expect(within(dialog).queryByRole('combobox', { name: /Kolom yang Dipakai/ })).toBeNull()
  })

  it('keeps no English text of a template under a description the editor wrote', async () => {
    const { user, server } = openPanel()
    await user.click(await screen.findByRole('button', { name: 'Buat Filter dengan Rumus' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(
      await within(dialog).findByRole('radio', { name: 'Status Aktif per Tanggal Acuan' }),
    )
    const description = within(dialog).getByRole('textbox', { name: /^Keterangan/ })
    await user.clear(description)
    await user.type(description, 'Lowongan yang masih dibuka.')
    await user.click(within(dialog).getByRole('button', { name: 'Simpan dan Pakai' }))
    await waitFor(() => expect(server.updateDataset).toHaveBeenCalled())
    expect(server.updateDataset.mock.calls[0]![2].fields?.at(-1)).toMatchObject({
      description: 'Lowongan yang masih dibuka.',
      description_en: null,
    })
  })

  it('refuses a total, which has one value for all rows', async () => {
    const { user, server } = openPanel()
    await user.click(await screen.findByRole('button', { name: 'Buat Filter dengan Rumus' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(await within(dialog).findByRole('textbox', { name: /^Rumus/ }))
    await user.paste('SUM([jumlah])')
    await user.type(within(dialog).getByRole('textbox', { name: /^Nama Filter(?! \()/ }), 'Total')
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/Filter memilih baris/)
    expect(within(dialog).getByRole('button', { name: 'Lihat Pilihan' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Simpan dan Pakai' }))
    expect(server.updateDataset).not.toHaveBeenCalled()
  })

  it('says where its column comes from, and offers nothing to change to a viewer', async () => {
    openPanel('VIEWER')
    expect(
      await screen.findByText('Filter ini memakai kolom Provinsi langsung dari data.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Buat Filter dengan Rumus' })).toBeNull()
  })
})

describe('the formula of a calculated filter', () => {
  it('is shown, and changed in place for every chart that uses the column', async () => {
    const bundle = dashboard()
    const province = bundle.datasets['1']!.fields['11']!
    const own = { ...province, formula_text: 'UPPER([provinsi_asli])' }
    const calculated = {
      ...bundle,
      datasets: {
        '1': { ...bundle.datasets['1']!, fields: { ...bundle.datasets['1']!.fields, '11': own } },
      },
    }
    const detail = dataset({
      id: '1',
      fields: [
        field({ id: '60', field_key: 'provinsi_asli', label: 'Provinsi Asli' }),
        field({ id: '11', field_key: 'provinsi', formula: 'UPPER([provinsi_asli])', used_by: 3 }),
        total(),
      ],
    })
    const changed = { ...own, formula_text: 'LOWER([provinsi_asli])' }
    const updateDataset = vi
      .fn<DataSource['updateDataset']>()
      .mockResolvedValue({ dataset: detail, refresh: null })
    const { user, set, onParts } = openPanel('EDITOR', calculated, {
      getDataset: () => Promise.resolve(detail),
      updateDataset,
      getSchema: () =>
        Promise.resolve({
          ...calculated.datasets['1'],
          fields: { ...calculated.datasets['1'].fields, '11': changed },
          related: [],
          is_people: false,
          min_cell_size: 10,
          exact_people: false,
          stamp: STAMP,
        }),
    })
    expect(await screen.findByText('UPPER([provinsi_asli])')).toBeVisible()
    await user.click(await screen.findByRole('button', { name: 'Ubah Rumus' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ubah Rumus Filter' })
    const box = await within(dialog).findByRole('textbox', { name: /^Rumus/ })
    expect(box).toHaveValue('UPPER([provinsi_asli])')
    expect(within(dialog).getByText(/berlaku di semua grafik, tabel, dan filter/)).toBeVisible()
    await user.clear(box)
    await user.paste('LOWER([provinsi_asli])')
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Rumus' }))
    await waitFor(() => expect(onParts).toHaveBeenCalled())
    const sent = updateDataset.mock.calls[0]![2].fields ?? []
    expect(sent.find((f) => f.field_key === 'provinsi')).toMatchObject({
      id: '11',
      formula: 'LOWER([provinsi_asli])',
      label: 'Provinsi',
    })
    expect(sent).toHaveLength(3)
    // The same column with the same kind of values: the filter stays as it was.
    expect(set).not.toHaveBeenCalled()
    expect(onParts.mock.calls[0]![0](calculated).datasets['1'].fields['11']).toEqual(changed)
  })
})

describe('the list of columns for a new filter', () => {
  it('leads to a column made with a formula, which becomes the filter', async () => {
    const bundle = dashboard()
    const onPick = vi.fn()
    const onParts = vi.fn()
    const { user } = showPage(
      '/ruang/:code/dashboard/ubah',
      <FieldDialog
        code="CONTOH"
        datasets={[bundle.datasets['1']!]}
        onClose={vi.fn()}
        onPick={onPick}
        onParts={onParts}
      />,
      '/ruang/CONTOH/dashboard/ubah',
      answers(),
    )
    await user.click(await screen.findByRole('button', { name: 'Buat Filter dengan Rumus' }))
    const dialog = await screen.findByRole('dialog', { name: 'Buat Filter dengan Rumus' })
    await user.click(
      await within(dialog).findByRole('radio', { name: 'Status Aktif per Tanggal Acuan' }),
    )
    await user.click(within(dialog).getByRole('button', { name: 'Simpan dan Pakai' }))
    await waitFor(() => expect(onPick).toHaveBeenCalledWith('1', MADE))
    expect(onParts).toHaveBeenCalled()
  })
})
