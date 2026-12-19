import type {
  DashboardSaveInput,
  DateGrain,
  FilterControl,
  FilterValue,
  ItemConfig,
} from '@dashboard/shared'
import type { FindField } from './charts.js'
import type { DatasetKey } from './datasets.js'

type PageInput = DashboardSaveInput['pages'][number]
type ItemInput = PageInput['items'][number]

export interface DashboardDefinition {
  key: string
  /** End of the public address. */
  slug: string
  body: DashboardSaveInput
}

/** One thing in a row: how many of the 12 columns it takes, and what it is. */
interface Part {
  w: number
  item: Omit<ItemInput, 'layout'>
}

/** Rows of equal height below each other, so nothing overlaps and every edge lines up. */
function stack(...rows: [height: number, ...parts: Part[]][]): ItemInput[] {
  const out: ItemInput[] = []
  let y = 0
  for (const [h, ...parts] of rows) {
    let x = 0
    for (const { w, item } of parts) {
      out.push({ ...item, layout: { lg: { x, y, w, h } } })
      x += w
    }
    if (x !== 12) throw new Error(`Row at ${y} is ${x} columns wide instead of 12.`)
    y += h
  }
  return out
}

const text = (w: number, key: string, id: string, en: string, more: Partial<ItemConfig> = {}) => ({
  w,
  item: { type: 'TEXT' as const, config: { key, text: id, text_en: en, ...more } },
})

const MADE_UP = {
  id: 'Seluruh angka di sini adalah data contoh, bukan angka resmi.',
  en: 'All figures here are sample data, not official figures.',
}
const UPDATED = {
  id: `**Diperbarui:** {diperbarui}. Data per {data_per}. ${MADE_UP.id}`,
  en: `**Updated:** {diperbarui}. Data as of {data_per}. ${MADE_UP.en}`,
}

export function dashboards(
  find: FindField,
  datasetId: (key: DatasetKey) => string,
  chartId: (key: string) => string,
): DashboardDefinition[] {
  const chart = (w: number, key: string): Part => ({
    w,
    item: { type: 'WORKSHEET', worksheet_id: chartId(key), config: { key } },
  })
  /** A filter names the column it means in every dataset it has to reach. */
  const filter = (
    w: number,
    key: string,
    control: FilterControl,
    [title, title_en]: [string, string],
    targets: [dataset: DatasetKey, column: string, owner?: DatasetKey][],
    more: Partial<ItemConfig> & { grain?: DateGrain; default?: FilterValue } = {},
  ): Part => {
    const { grain, ...config } = more
    return {
      w,
      item: {
        type: 'FILTER',
        config: {
          key,
          control,
          title,
          title_en,
          targets: targets.map(([dataset, column, owner]) => ({
            dataset: datasetId(dataset),
            field: find(owner ?? dataset, column),
            ...(grain && { grain }),
          })),
          ...config,
        },
      },
    }
  }
  const page = (key: string, title: string, title_en: string, items: ItemInput[]): PageInput => ({
    key,
    title,
    title_en,
    items,
  })
  const everywhere = { all_pages: true }

  return [
    {
      key: 'struktur',
      slug: 'struktur-ketenagakerjaan',
      body: {
        title: 'Struktur Ketenagakerjaan',
        title_en: 'Labour Force Structure',
        description: `Penduduk usia kerja, angkatan kerja, penduduk bekerja, dan pengangguran. ${MADE_UP.id}`,
        description_en: `Working-age population, labour force, employment and unemployment. ${MADE_UP.en}`,
        theme: { palette: 'PASKER', header: 'BANNER', background: 'SOFT', show_source: true },
        interaction: { play_filter: 'periode', play_seconds: 1.5 },
        pages: [
          page(
            'ringkasan',
            'Ringkasan',
            'Summary',
            stack(
              [4, chart(4, 'usia-kerja'), chart(4, 'angkatan-kerja'), chart(4, 'tpak')],
              [4, chart(4, 'bekerja'), chart(4, 'penganggur'), chart(4, 'tpt')],
              [7, chart(6, 'bekerja-kelamin'), chart(6, 'tpt-kelamin')],
              [10, chart(6, 'bekerja-umur'), chart(6, 'penganggur-umur')],
              [10, chart(6, 'bekerja-pendidikan'), chart(6, 'penganggur-pendidikan')],
              [12, chart(6, 'bekerja-lapangan'), chart(6, 'bekerja-jenis')],
              [11, chart(6, 'tpt-tertinggi'), chart(6, 'tpt-terendah')],
              [
                2,
                text(
                  12,
                  'sumber',
                  `**Sumber:** data contoh per {data_per}. ${MADE_UP.id}`,
                  `**Source:** sample data as of {data_per}. ${MADE_UP.en}`,
                  { tone: 'SOFT' },
                ),
              ],
            ),
          ),
          page(
            'provinsi',
            'Perbandingan Provinsi',
            'Comparison of Provinces',
            stack(
              [
                3,
                filter(4, 'periode', 'SELECT', ['Periode', 'Period'], [['indikator', 'periode']], {
                  grain: 'MONTH',
                  multiple: false,
                  default: { values: ['2026-08'] },
                  exclude: ['tpt-tren'],
                }),
                text(
                  8,
                  'petunjuk',
                  'Pilih periode, atau tekan **Putar** untuk melihat perubahannya dari waktu ke waktu. Klik satu provinsi di peta untuk menyorotnya di tabel.',
                  'Choose a period, or press **Play** to watch the change over time. Click a province on the map to pick it out in the table.',
                  { tone: 'SOFT' },
                ),
              ],
              [12, chart(7, 'tpt-peta'), chart(5, 'tpt-tren')],
              [13, chart(12, 'indikator-provinsi')],
            ),
          ),
        ],
      },
    },
    {
      key: 'kebutuhan',
      slug: 'kebutuhan-tenaga-kerja',
      body: {
        title: 'Kebutuhan Tenaga Kerja',
        title_en: 'Labour Demand',
        description: `Jumlah, status, dan syarat lowongan kerja dari berbagai sumber. ${MADE_UP.id}`,
        description_en: `Number, status and requirements of vacancies from several sources. ${MADE_UP.en}`,
        theme: { palette: 'PASKER', header: 'BANNER', background: 'SOFT', show_source: true },
        interaction: { play_filter: 'tahun', play_seconds: 2 },
        pages: [
          page(
            'ringkasan',
            'Ringkasan',
            'Summary',
            stack(
              [
                3,
                filter(2, 'tahun', 'SELECT', ['Tahun', 'Year'], [['lowongan', 'bulan_tayang']], {
                  grain: 'YEAR',
                  ...everywhere,
                }),
                filter(2, 'bulan', 'SELECT', ['Bulan', 'Month'], [['lowongan', 'bulan_tayang']], {
                  grain: 'MONTH_OF_YEAR',
                  ...everywhere,
                }),
                filter(
                  2,
                  'sumber',
                  'SELECT',
                  ['Sumber', 'Source'],
                  [['lowongan', 'sumber']],
                  everywhere,
                ),
                filter(
                  3,
                  'provinsi',
                  'SEARCH',
                  ['Provinsi', 'Province'],
                  [['lowongan', 'provinsi']],
                  everywhere,
                ),
                filter(
                  3,
                  'status',
                  'SLIDER',
                  ['Status Lowongan', 'Vacancy Status'],
                  [['lowongan', 'status_lowongan']],
                  everywhere,
                ),
              ],
              [
                4,
                chart(4, 'lowongan-total'),
                chart(4, 'postingan-total'),
                chart(4, 'perusahaan-total'),
              ],
              [10, chart(8, 'lowongan-tren'), chart(4, 'lowongan-status')],
              [
                10,
                chart(4, 'lowongan-kelamin'),
                chart(4, 'lowongan-fisik'),
                chart(4, 'lowongan-pendidikan'),
              ],
              [10, chart(6, 'lowongan-gaji'), chart(6, 'lowongan-keahlian')],
              [11, chart(6, 'lowongan-provinsi'), chart(6, 'lowongan-kabupaten')],
              [11, chart(6, 'lowongan-jabatan'), chart(6, 'lowongan-usaha')],
              [
                2,
                text(9, 'diperbarui', UPDATED.id, UPDATED.en),
                {
                  w: 3,
                  item: {
                    type: 'BUTTON',
                    config: {
                      key: 'unduh',
                      action: 'DOWNLOAD',
                      title: 'Unduh PDF',
                      title_en: 'Download PDF',
                    },
                  },
                },
              ],
            ),
          ),
          page(
            'peta',
            'Peta dan Perbandingan',
            'Map and Comparison',
            stack(
              [12, chart(7, 'lowongan-peta'), chart(5, 'lowongan-tahun')],
              [9, chart(12, 'lowongan-pola')],
              [12, chart(6, 'lowongan-pendidikan-gaji'), chart(6, 'lowongan-usaha-jabatan')],
            ),
          ),
        ],
      },
    },
    {
      key: 'persediaan',
      slug: 'persediaan-tenaga-kerja',
      body: {
        title: 'Persediaan Tenaga Kerja',
        title_en: 'Labour Supply',
        description: `Siapa yang mencari kerja, dari mana, dan apa bekalnya. ${MADE_UP.id}`,
        description_en: `Who is looking for work, from where, and with what background. ${MADE_UP.en}`,
        theme: { palette: 'TEAL', header: 'BANNER', background: 'SOFT', show_source: true },
        interaction: { play_filter: 'tahun', play_seconds: 2 },
        pages: [
          page(
            'ringkasan',
            'Ringkasan',
            'Summary',
            stack(
              [
                3,
                filter(
                  2,
                  'tahun',
                  'SELECT',
                  ['Tahun Daftar', 'Year Registered'],
                  [
                    ['pencaker', 'bulan_daftar'],
                    ['rincian', 'bulan_daftar'],
                  ],
                  { grain: 'YEAR', ...everywhere },
                ),
                filter(
                  2,
                  'bulan',
                  'SELECT',
                  ['Bulan Daftar', 'Month Registered'],
                  [
                    ['pencaker', 'bulan_daftar'],
                    ['rincian', 'bulan_daftar'],
                  ],
                  { grain: 'MONTH_OF_YEAR', ...everywhere },
                ),
                filter(
                  2,
                  'provinsi',
                  'SELECT',
                  ['Provinsi', 'Province'],
                  [
                    ['pencaker', 'provinsi'],
                    ['rincian', 'provinsi'],
                  ],
                  everywhere,
                ),
                filter(
                  3,
                  'kabupaten',
                  'SELECT',
                  ['Kabupaten/Kota', 'Regency/City'],
                  [
                    ['pencaker', 'kabupaten_kota'],
                    ['rincian', 'kabupaten_kota'],
                  ],
                  { cascade: true, ...everywhere },
                ),
                filter(
                  3,
                  'status',
                  'SLIDER',
                  ['Status Pencari Kerja', 'Job Seeker Status'],
                  [
                    ['pencaker', 'status_pencaker'],
                    ['rincian', 'status_pencaker'],
                  ],
                  everywhere,
                ),
              ],
              [
                4,
                chart(3, 'pencaker-total'),
                chart(3, 'pencaker-baru'),
                chart(3, 'pencaker-ditempatkan'),
                chart(3, 'pencaker-disabilitas'),
              ],
              [10, chart(8, 'pencaker-tren'), chart(4, 'pencaker-status')],
              [
                10,
                chart(4, 'pencaker-kelamin'),
                chart(4, 'pencaker-umur'),
                chart(4, 'pencaker-fisik'),
              ],
              [11, chart(6, 'pencaker-pendidikan'), chart(6, 'pencaker-sekolah')],
              [
                11,
                chart(4, 'pencaker-keterampilan'),
                chart(4, 'pencaker-jurusan'),
                chart(4, 'pencaker-pelatihan'),
              ],
              [11, chart(6, 'pencaker-provinsi'), chart(6, 'pencaker-kabupaten')],
              [2, text(12, 'diperbarui', UPDATED.id, UPDATED.en)],
            ),
          ),
          page(
            'peta',
            'Peta dan Perbandingan',
            'Map and Comparison',
            stack(
              [12, chart(7, 'pencaker-peta'), chart(5, 'pencaker-tahun')],
              [13, chart(6, 'pencaker-umur-pendidikan'), chart(6, 'pencaker-tabel')],
            ),
          ),
        ],
      },
    },
    {
      key: 'hijau',
      slug: 'lowongan-hijau',
      body: {
        title: 'Lowongan Hijau',
        title_en: 'Green Vacancies',
        description: `Kebutuhan tenaga kerja untuk pekerjaan yang menjaga lingkungan. ${MADE_UP.id}`,
        description_en: `Workers needed for jobs that protect the environment. ${MADE_UP.en}`,
        theme: { palette: 'GREEN', header: 'BANNER', background: 'SOFT', show_source: true },
        interaction: { play_filter: 'kategori', play_seconds: 2 },
        pages: [
          page(
            'ringkasan',
            'Ringkasan',
            'Summary',
            stack(
              [
                3,
                filter(
                  4,
                  'kategori',
                  'SELECT',
                  ['Kategori Hijau', 'Green Category'],
                  [
                    ['hijau', 'kategori_hijau'],
                    ['keahlian_lowongan', 'kategori_hijau', 'hijau'],
                  ],
                  everywhere,
                ),
                filter(
                  4,
                  'provinsi',
                  'SEARCH',
                  ['Provinsi', 'Province'],
                  [
                    ['hijau', 'provinsi'],
                    ['keahlian_lowongan', 'provinsi', 'hijau'],
                  ],
                  everywhere,
                ),
                filter(
                  4,
                  'tanggal',
                  'DATE_RANGE',
                  ['Tanggal Tayang', 'Date Posted'],
                  [
                    ['hijau', 'tanggal_tayang'],
                    ['keahlian_lowongan', 'tanggal_tayang', 'hijau'],
                  ],
                  everywhere,
                ),
              ],
              [
                4,
                chart(3, 'hijau-lowongan'),
                chart(3, 'hijau-kuota'),
                chart(3, 'hijau-pelamar'),
                chart(3, 'hijau-rasio'),
              ],
              [11, chart(5, 'hijau-kategori'), chart(7, 'hijau-bulan')],
              [12, chart(7, 'hijau-peta'), chart(5, 'hijau-provinsi')],
              [11, chart(6, 'hijau-usaha'), chart(6, 'hijau-jabatan')],
              [
                11,
                chart(4, 'hijau-pendidikan'),
                chart(4, 'hijau-keahlian'),
                chart(4, 'hijau-gaji'),
              ],
              [2, text(12, 'diperbarui', UPDATED.id, UPDATED.en)],
            ),
          ),
          page(
            'daftar',
            'Daftar Jabatan',
            'List of Occupations',
            stack([13, chart(12, 'hijau-tabel')]),
          ),
        ],
      },
    },
    {
      key: 'ringkasan',
      slug: 'ringkasan-pasar-kerja',
      body: {
        title: 'Ringkasan Pasar Kerja',
        title_en: 'Labour Market at a Glance',
        description: `Empat angka utama dan dua tren dalam satu layar. ${MADE_UP.id}`,
        description_en: `Four key figures and two trends on one screen. ${MADE_UP.en}`,
        theme: { palette: 'PASKER', header: 'PLAIN', background: 'SOFT', show_source: true },
        pages: [
          page(
            'utama',
            'Ringkasan',
            'Summary',
            stack(
              [
                3,
                filter(
                  4,
                  'tahun',
                  'BUTTONS',
                  ['Tahun', 'Year'],
                  [
                    ['lowongan', 'bulan_tayang'],
                    ['pencaker', 'bulan_daftar'],
                    ['hijau', 'tanggal_tayang'],
                  ],
                  { grain: 'YEAR' },
                ),
                filter(
                  4,
                  'provinsi',
                  'SEARCH',
                  ['Provinsi', 'Province'],
                  [
                    ['lowongan', 'provinsi'],
                    ['pencaker', 'provinsi'],
                    ['hijau', 'provinsi'],
                  ],
                ),
                text(
                  4,
                  'catatan',
                  'Saringan berlaku untuk semua angka kecuali **TPT Nasional**.',
                  'The filters apply to every figure except the **National Unemployment Rate**.',
                  { tone: 'SOFT' },
                ),
              ],
              [
                4,
                chart(3, 'tpt'),
                chart(3, 'lowongan-total'),
                chart(3, 'pencaker-total'),
                chart(3, 'hijau-lowongan'),
              ],
              [9, chart(6, 'lowongan-tren'), chart(6, 'pencaker-tren')],
            ),
          ),
        ],
      },
    },
  ]
}
