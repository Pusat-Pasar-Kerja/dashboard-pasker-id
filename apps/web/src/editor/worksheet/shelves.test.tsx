import type { BundleField, ChartQuery, ChartStyle, DatasetSchemaDto } from '@dashboard/shared'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { listItem, person, space } from '../../data/test-kit'
import { renderPages } from '../../test/render'
import { DataPanel } from './DataPanel'
import { emptyDraft, fieldMap, startFor, type WorksheetDraft } from './model'

const field = (id: string, more: Partial<BundleField>): BundleField => ({
  id,
  dataset_id: '5',
  key: `kolom_${id}`,
  label: `Kolom ${id}`,
  label_en: null,
  type: 'TEXT',
  role: 'DIMENSION',
  aggregation: 'NONE',
  format: {},
  description: null,
  description_en: null,
  ...more,
})
/** Made-up vacancies, keys first as they often come. */
const schema: DatasetSchemaDto = {
  id: '5',
  name: 'Lowongan Contoh',
  name_en: null,
  source_label: 'Sumber Contoh',
  source_label_en: null,
  classification: 'TERBATAS',
  fields: Object.fromEntries(
    [
      field('1', { key: 'id_lowongan', label: 'ID Lowongan', type: 'INTEGER' }),
      field('2', { key: 'id_pemberi_kerja', label: 'ID Pemberi Kerja', type: 'INTEGER' }),
      field('3', { key: 'tanggal_tayang', label: 'Tanggal Tayang', type: 'DATE' }),
      field('4', { key: 'nama_jabatan', label: 'Nama Jabatan' }),
      field('5', { key: 'provinsi', label: 'Provinsi' }),
      field('6', {
        key: 'jumlah',
        label: 'Jumlah Lowongan',
        type: 'INTEGER',
        role: 'MEASURE',
        aggregation: 'SUM',
      }),
    ].map((f) => [f.id, f]),
  ),
  related: [],
  is_people: false,
  min_cell_size: 0,
  exact_people: false,
  stamp: { as_of: null, refreshed_at: null },
}

/** The data side of the builder; the question it asks is written out to be read. */
function Builder() {
  const [draft, setDraft] = useState<WorksheetDraft>({
    ...emptyDraft,
    dataset_id: '5',
    ...startFor(schema),
  })
  return (
    <>
      <DataPanel
        draft={draft}
        datasets={[listItem()]}
        schema={schema}
        fields={fieldMap(schema)}
        onDataset={() => undefined}
        onDraft={(next) => setDraft(next)}
      />
      <output data-testid="query">{JSON.stringify(draft.query)}</output>
      <output data-testid="style">{JSON.stringify(draft.style)}</output>
    </>
  )
}
const open = (locale: 'id' | 'en' = 'id') =>
  renderPages([{ path: '/ruang/:code/grafik/baru', element: <Builder /> }], {
    at: '/ruang/CONTOH/grafik/baru',
    locale,
    source: {
      getCurrentUser: () => Promise.resolve(person(false)),
      getWorkspace: () => Promise.resolve(space()),
    },
  })
const asked = () => JSON.parse(screen.getByTestId('query').textContent ?? '{}') as ChartQuery
const styled = () => JSON.parse(screen.getByTestId('style').textContent ?? '{}') as ChartStyle

describe('the columns of a chart', () => {
  it('start with a name that reads well, never with a key', async () => {
    open()
    expect(await screen.findByRole('button', { name: 'Ganti Kolom: Nama Jabatan' })).toBeVisible()
    expect(asked().dims).toEqual([{ field: '4' }])
  })

  it('change in their place with one click on the name', async () => {
    open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Ganti Kolom: Nama Jabatan' }))
    const picker = screen.getByRole('group', { name: 'Ganti Kolom: Nama Jabatan' })
    await user.click(within(picker).getByRole('button', { name: 'Provinsi' }))
    expect(asked()).toMatchObject({
      dims: [{ field: '5' }],
      sort: { by: 'VALUE', dir: 'DESC' },
      limit: { count: 10 },
    })
    expect(screen.getByRole('button', { name: 'Ganti Kolom: Provinsi' })).toHaveFocus()
    // The settings have a button of their own.
    const settings = screen.getByRole('button', { name: 'Pengaturan: Provinsi' })
    await user.click(settings)
    expect(settings).toHaveAttribute('aria-expanded', 'true')
  })

  it('change from the keyboard too, and a date orders itself by time', async () => {
    open()
    const user = userEvent.setup()
    const name = await screen.findByRole('button', { name: 'Ganti Kolom: Nama Jabatan' })
    name.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('searchbox', { name: /Ganti Kolom: Nama Jabatan$/ })).toHaveFocus()
    await user.keyboard('tanggal')
    await user.tab()
    await user.keyboard('{Enter}')
    expect(asked().dims).toEqual([{ field: '3', grain: 'MONTH' }])
    expect(asked().sort).toMatchObject({ by: 'LABEL', dir: 'ASC' })
  })

  it('count the different values when a key is counted, instead of adding it up', async () => {
    open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /^Ganti Kolom: .*Jumlah Lowongan/ }))
    await user.click(screen.getByRole('button', { name: 'ID Pemberi Kerja' }))
    expect(asked().measures).toEqual([{ field: '2', agg: 'COUNT_DISTINCT' }])
  })

  it('start a line with the date', async () => {
    open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('radio', { name: 'Grafik Garis' }))
    expect(asked().dims).toEqual([{ field: '3', grain: 'MONTH' }])
    await user.click(screen.getByRole('radio', { name: 'Angka Kunci' }))
    expect(asked().dims).toEqual([{ field: '3', grain: 'MONTH' }])
    await user.click(screen.getByRole('radio', { name: 'Grafik Donat' }))
    expect(asked().dims).toEqual([{ field: '4' }])
  })

  it('let a trend pick months or years by itself, explained in both languages', async () => {
    for (const [locale, words] of [
      [
        'id',
        {
          line: 'Grafik Garis',
          settings: 'Pengaturan: Tanggal Tayang',
          grain: 'Kelompokkan per',
          auto: 'Otomatis (Bulan atau Tahun)',
          hint: /^Per bulan bila semua tanggal yang terpilih ada dalam satu tahun/,
          per: 'per bulan atau per tahun',
        },
      ],
      [
        'en',
        {
          line: 'Line Chart',
          settings: 'Settings: Tanggal Tayang',
          grain: 'Group By',
          auto: 'Automatic (Month or Year)',
          hint: /^Per month when every selected date falls in one year/,
          per: 'per month or per year',
        },
      ],
    ] as const) {
      const view = open(locale)
      const user = userEvent.setup()
      await user.click(await screen.findByRole('radio', { name: words.line }))
      await user.click(screen.getByRole('button', { name: words.settings }))
      const grain = screen.getByRole('combobox', { name: words.grain })
      await user.selectOptions(grain, words.auto)
      expect(asked().dims).toEqual([{ field: '3', grain: 'AUTO' }])
      expect(grain).toHaveAccessibleDescription(words.hint)
      expect(screen.getByText(words.per)).toBeVisible()
      view.unmount()
    }
  })

  it('take English words around a figure once there are Indonesian ones', async () => {
    for (const [locale, words] of [
      [
        'id',
        {
          settings: 'Pengaturan: Jumlah Lowongan',
          suffix: 'Akhiran',
          english: 'Akhiran (Inggris)',
          prefixEn: 'Awalan (Inggris)',
          hint: 'Untuk halaman berbahasa Inggris, misalnya "million". Bila kosong, dipakai yang Indonesia.',
        },
      ],
      [
        'en',
        {
          settings: 'Settings: Jumlah Lowongan',
          suffix: 'Suffix',
          english: 'Suffix (English)',
          prefixEn: 'Prefix (English)',
          hint: 'For English pages, for example "million". When empty, the Indonesian one is used.',
        },
      ],
    ] as const) {
      const view = open(locale)
      const user = userEvent.setup()
      await user.click(await screen.findByRole('button', { name: words.settings }))
      expect(screen.queryByRole('textbox', { name: words.english })).toBeNull()
      await user.type(screen.getByRole('textbox', { name: words.suffix }), ' lowongan')
      await user.type(screen.getByRole('textbox', { name: words.english }), ' vacancies')
      expect(asked().measures[0]?.format).toEqual({ suffix: ' lowongan', suffix_en: ' vacancies' })
      expect(screen.getByText(words.hint)).toBeVisible()
      // Only the word that has an Indonesian one asks for its English.
      expect(screen.queryByRole('textbox', { name: words.prefixEn })).toBeNull()
      view.unmount()
    }
  })

  it('offer "Lihat Semua" under a top list, and let the maker take it away', async () => {
    for (const [locale, words] of [
      [
        'id',
        {
          most: 'Paling Banyak Ditampilkan',
          seeAll: 'Tampilkan Tombol "Lihat Semua"',
          hint: 'Pembaca bisa membuka daftar lengkapnya sebagai tabel, dengan kotak pencarian.',
        },
      ],
      [
        'en',
        {
          most: 'Show at Most',
          seeAll: 'Show the "See All" Button',
          hint: 'Readers can open the whole list as a table, with a search box.',
        },
      ],
    ] as const) {
      const view = open(locale)
      const user = userEvent.setup()
      const most = await screen.findByRole('spinbutton', { name: words.most })
      expect(asked().limit).toMatchObject({ count: 10 })
      // On by default, and saved without a word, so older charts keep it as well.
      const check = screen.getByRole('checkbox', { name: words.seeAll })
      expect(check).toBeChecked()
      expect(check).toHaveAccessibleDescription(words.hint)
      expect(styled()).toEqual({})
      await user.click(check)
      expect(styled()).toEqual({ see_all: false })
      await user.click(check)
      expect(styled()).toEqual({})
      // Without a limit nothing is left out, so there is nothing more to see.
      await user.clear(most)
      expect(asked().limit).toBeUndefined()
      expect(screen.queryByRole('checkbox', { name: words.seeAll })).toBeNull()
      view.unmount()
    }
  })
})
