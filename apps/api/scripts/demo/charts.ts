import type {
  ChartQueryInput,
  ChartStyle,
  ChartType,
  NumberFormat,
  QueryFilter,
} from '@dashboard/shared'
import type { DatasetKey } from './datasets.js'
import { OCCUPATIONS, REQUIRED_SCHOOLING, SCHOOLING, WAGES } from './lists.js'

/** The id a column got when its dataset was saved. */
export type FindField = (dataset: DatasetKey, column: string) => string

export interface ChartDefinition {
  key: string
  dataset: DatasetKey
  type: ChartType
  title: string
  title_en: string
  subtitle?: string
  subtitle_en?: string
  note?: string
  note_en?: string
  query: ChartQueryInput
  style?: ChartStyle
}

type Text = [id: string, en: string]
type Measure = NonNullable<ChartQueryInput['measures']>[number]

const NEWEST: Text = [
  'Periode terbaru, data contoh bukan angka resmi',
  'Newest period, sample data not official figures',
]
const PEOPLE: Text = [
  'Jumlah orang, periode terbaru (data contoh)',
  'Number of people, newest period (sample data)',
]
const VACANCIES: Text = [
  'Jumlah orang yang dibutuhkan (data contoh)',
  'Number of workers needed (sample data)',
]
const SEEKERS: Text = [
  'Jumlah pencari kerja terdaftar (data contoh)',
  'Number of registered job seekers (sample data)',
]
const GREEN: Text = [
  'Jumlah tenaga kerja yang dibutuhkan (data contoh)',
  'Number of workers needed (sample data)',
]

const UNFINISHED: Text = [
  'Tahun 2026 baru sampai November, jadi belum bisa dibandingkan dengan satu tahun penuh.',
  '2026 only runs to November, so it cannot be compared with a full year yet.',
]

const top10 = { count: 10, from: 'TOP' } as const
const largest = { by: 'VALUE', dir: 'DESC' } as const
const inOrder = (order: readonly string[]) => ({ by: 'CUSTOM' as const, order: [...order] })
const short: NumberFormat = { style: 'COMPACT', decimals: 2 }

export function charts(find: FindField): ChartDefinition[] {
  return [...labourForce(find), ...vacancies(find), ...seekers(find), ...green(find)]
}

// ------------------------------------------------------------------ Struktur Ketenagakerjaan

function labourForce(find: FindField): ChartDefinition[] {
  const field = (column: string) => find('indikator', column)
  const sum = (column: string, more: Partial<Measure> = {}): Measure => ({
    field: field(column),
    agg: 'SUM',
    ...more,
  })
  const of = (kind: string): QueryFilter => ({
    field: field('pengelompokan'),
    op: 'IN',
    values: [kind],
  })
  const newest: QueryFilter = { field: field('periode'), grain: 'MONTH', op: 'LAST', count: 1 }
  const period = { field: field('periode'), grain: 'MONTH' } as const
  const category = { field: field('kategori') }
  const province = { field: field('provinsi') }

  const figure = (
    key: string,
    [title, title_en]: Text,
    column: string,
    icon: string,
    good: 'UP' | 'DOWN' | 'NONE',
    format?: NumberFormat,
  ): ChartDefinition => ({
    key,
    dataset: 'indikator',
    type: 'KPI',
    title,
    title_en,
    query: {
      dims: [period],
      measures: [sum(column, format ? { format } : {})],
      filters: [of('Nasional')],
    },
    style: { kpi: { value: 'LAST', compare: true, spark: true, icon, good } },
  })
  const chart = (
    key: string,
    type: ChartType,
    [title, title_en]: Text,
    [subtitle, subtitle_en]: Text,
    query: ChartQueryInput,
    more: Partial<ChartDefinition> = {},
  ): ChartDefinition => ({
    key,
    dataset: 'indikator',
    type,
    title,
    title_en,
    subtitle,
    subtitle_en,
    query,
    ...more,
  })
  const both: Measure[] = [
    sum('penganggur', { mark: 'BAR', axis: 'LEFT' }),
    sum('tpt', { mark: 'LINE', axis: 'RIGHT' }),
  ]

  return [
    figure(
      'usia-kerja',
      ['Penduduk Usia Kerja', 'Working-Age Population'],
      'penduduk_usia_kerja',
      'users',
      'NONE',
      short,
    ),
    figure(
      'angkatan-kerja',
      ['Angkatan Kerja', 'Labour Force'],
      'angkatan_kerja',
      'briefcase',
      'NONE',
      short,
    ),
    figure('tpak', ['TPAK Nasional', 'National Participation Rate'], 'tpak', 'trend', 'UP'),
    figure(
      'bekerja',
      ['Penduduk Bekerja', 'Employed People'],
      'bekerja',
      'user-check',
      'UP',
      short,
    ),
    figure(
      'penganggur',
      ['Pengangguran', 'Unemployed People'],
      'penganggur',
      'user-x',
      'DOWN',
      short,
    ),
    figure('tpt', ['TPT Nasional', 'National Unemployment Rate'], 'tpt', 'chart', 'DOWN'),
    chart(
      'bekerja-kelamin',
      'BAR_HORIZONTAL',
      ['Penduduk Bekerja Menurut Jenis Kelamin', 'Employed People by Sex'],
      PEOPLE,
      {
        dims: [category],
        measures: [sum('bekerja')],
        filters: [of('Jenis Kelamin'), newest],
        sort: largest,
      },
    ),
    chart(
      'tpt-kelamin',
      'BAR_HORIZONTAL',
      ['TPT Menurut Jenis Kelamin', 'Unemployment Rate by Sex'],
      NEWEST,
      {
        dims: [category],
        measures: [sum('tpt')],
        filters: [of('Jenis Kelamin'), newest],
        sort: largest,
      },
    ),
    chart(
      'bekerja-umur',
      'BAR',
      ['Penduduk Bekerja Menurut Umur', 'Employed People by Age'],
      PEOPLE,
      {
        dims: [category],
        measures: [sum('bekerja')],
        filters: [of('Kelompok Umur'), newest],
        sort: { by: 'LABEL' },
      },
    ),
    chart(
      'penganggur-umur',
      'COMBO',
      ['Pengangguran dan TPT Menurut Umur', 'Unemployed People and Rate by Age'],
      NEWEST,
      {
        dims: [category],
        measures: both,
        filters: [of('Kelompok Umur'), newest],
        sort: { by: 'LABEL' },
      },
    ),
    chart(
      'bekerja-pendidikan',
      'BAR',
      ['Penduduk Bekerja Menurut Pendidikan', 'Employed People by Education'],
      PEOPLE,
      {
        dims: [category],
        measures: [sum('bekerja')],
        filters: [of('Pendidikan'), newest],
        sort: inOrder(SCHOOLING),
      },
    ),
    chart(
      'penganggur-pendidikan',
      'COMBO',
      ['Pengangguran dan TPT Menurut Pendidikan', 'Unemployed People and Rate by Education'],
      NEWEST,
      {
        dims: [category],
        measures: both,
        filters: [of('Pendidikan'), newest],
        sort: inOrder(SCHOOLING),
      },
    ),
    chart(
      'bekerja-lapangan',
      'BAR_HORIZONTAL',
      ['Penduduk Bekerja Menurut Lapangan Pekerjaan', 'Employed People by Industry'],
      PEOPLE,
      {
        dims: [category],
        measures: [sum('bekerja')],
        filters: [of('Lapangan Pekerjaan'), newest],
        sort: largest,
        limit: { ...top10, other: true },
      },
    ),
    chart(
      'bekerja-jenis',
      'BAR_HORIZONTAL',
      ['Penduduk Bekerja Menurut Jenis Pekerjaan', 'Employed People by Occupation'],
      PEOPLE,
      {
        dims: [category],
        measures: [sum('bekerja')],
        filters: [of('Jenis Pekerjaan'), newest],
        sort: largest,
        limit: { count: OCCUPATIONS.length, from: 'TOP' },
      },
    ),
    chart(
      'tpt-tertinggi',
      'BAR_HORIZONTAL',
      ['10 Provinsi dengan TPT Tertinggi', '10 Provinces with the Highest Unemployment Rate'],
      NEWEST,
      {
        dims: [province],
        measures: [sum('tpt')],
        filters: [of('Provinsi'), newest],
        sort: largest,
        limit: top10,
      },
    ),
    chart(
      'tpt-terendah',
      'BAR_HORIZONTAL',
      ['10 Provinsi dengan TPT Terendah', '10 Provinces with the Lowest Unemployment Rate'],
      NEWEST,
      {
        dims: [province],
        measures: [sum('tpt')],
        filters: [of('Provinsi'), newest],
        sort: { by: 'VALUE', dir: 'ASC' },
        limit: { count: 10, from: 'BOTTOM' },
      },
    ),
    chart(
      'tpt-peta',
      'MAP',
      ['Peta TPT Menurut Provinsi', 'Map of Unemployment Rate by Province'],
      [
        'Pengangguran per angkatan kerja (data contoh)',
        'Unemployed people over the labour force (sample data)',
      ],
      { dims: [province], measures: [sum('tpt')], filters: [of('Provinsi'), newest] },
    ),
    chart(
      'tpt-tren',
      'LINE',
      ['Tren TPT Menurut Jenis Kelamin', 'Unemployment Rate by Sex over Time'],
      ['Februari dan Agustus setiap tahun (data contoh)', 'February and August (sample data)'],
      {
        dims: [period],
        series: category,
        measures: [sum('tpt')],
        filters: [of('Jenis Kelamin')],
      },
      { style: { legend: 'TOP' } },
    ),
    chart(
      'indikator-provinsi',
      'TABLE',
      ['Indikator Menurut Provinsi', 'Indicators by Province'],
      ['Seluruh 38 provinsi (data contoh)', 'All 38 provinces (sample data)'],
      {
        dims: [province],
        measures: [
          sum('penduduk_usia_kerja'),
          sum('angkatan_kerja'),
          sum('bekerja'),
          sum('penganggur'),
          sum('tpak'),
          sum('tpt'),
        ],
        filters: [of('Provinsi'), newest],
        sort: { by: 'LABEL' },
      },
      { style: { table: { totals: true, page_size: 10 } } },
    ),
  ]
}

// ------------------------------------------------------------------ Kebutuhan Tenaga Kerja

function vacancies(find: FindField): ChartDefinition[] {
  const field = (column: string) => find('lowongan', column)
  const needed: Measure = { field: field('jumlah_orang'), agg: 'SUM' }
  const month = { field: field('bulan_tayang'), grain: 'MONTH' } as const
  const year = { field: field('bulan_tayang'), grain: 'YEAR' } as const

  const figure = (
    key: string,
    [title, title_en]: Text,
    column: string,
    icon: string,
  ): ChartDefinition => ({
    key,
    dataset: 'lowongan',
    type: 'KPI',
    title,
    title_en,
    query: { dims: [month], measures: [{ field: field(column), agg: 'SUM' }] },
    style: { kpi: { value: 'TOTAL', spark: true, icon } },
  })
  const chart = (
    key: string,
    type: ChartType,
    [title, title_en]: Text,
    query: ChartQueryInput,
    more: Partial<ChartDefinition> = {},
  ): ChartDefinition => ({
    key,
    dataset: 'lowongan',
    type,
    title,
    title_en,
    subtitle: VACANCIES[0],
    subtitle_en: VACANCIES[1],
    query: { measures: [needed], ...query },
    ...more,
  })
  const ranking = (key: string, title: Text, column: string, [note, note_en]: Text) =>
    chart(
      key,
      'BAR_HORIZONTAL',
      title,
      { dims: [{ field: field(column) }], sort: largest, limit: top10 },
      { note, note_en },
    )

  return [
    figure('lowongan-total', ['Total Lowongan', 'Total Vacancies'], 'jumlah_orang', 'briefcase'),
    figure('postingan-total', ['Total Postingan', 'Total Job Posts'], 'jumlah_postingan', 'file'),
    figure(
      'perusahaan-total',
      ['Total Perusahaan', 'Total Companies'],
      'jumlah_perusahaan',
      'building',
    ),
    chart('lowongan-status', 'DONUT', ['Status Lowongan', 'Vacancy Status'], {
      dims: [{ field: field('status_lowongan') }],
      sort: largest,
    }),
    chart(
      'lowongan-tren',
      'AREA',
      ['Tren Lowongan Kerja', 'Vacancies over Time'],
      { dims: [month] },
      {
        subtitle: 'Jumlah orang yang dibutuhkan setiap bulan (data contoh)',
        subtitle_en: 'Number of workers needed every month (sample data)',
      },
    ),
    chart('lowongan-kelamin', 'DONUT', ['Lowongan Menurut Jenis Kelamin', 'Vacancies by Sex'], {
      dims: [{ field: field('jenis_kelamin') }],
      sort: largest,
    }),
    chart(
      'lowongan-fisik',
      'DONUT',
      ['Lowongan Menurut Kondisi Fisik', 'Vacancies by Physical Condition'],
      { dims: [{ field: field('kondisi_fisik') }], sort: largest },
    ),
    chart(
      'lowongan-pendidikan',
      'BAR_HORIZONTAL',
      ['Lowongan Menurut Pendidikan', 'Vacancies by Education'],
      { dims: [{ field: field('pendidikan') }], sort: inOrder(REQUIRED_SCHOOLING) },
    ),
    chart('lowongan-gaji', 'BAR_HORIZONTAL', ['Lowongan Menurut Gaji', 'Vacancies by Wage'], {
      dims: [{ field: field('kelompok_gaji') }],
      sort: inOrder(WAGES),
    }),
    ranking(
      'lowongan-keahlian',
      ['Lowongan Berdasarkan Keahlian', 'Vacancies by Skill'],
      'keahlian',
      [
        'Setiap lowongan dihitung pada satu keahlian yang paling diminta.',
        'Every vacancy counts for the one skill it asks for most.',
      ],
    ),
    ranking(
      'lowongan-provinsi',
      ['Lowongan Berdasarkan Provinsi', 'Vacancies by Province'],
      'provinsi',
      [
        'Provinsi adalah tempat bekerja, bukan alamat kantor pusat perusahaan.',
        'The province is the place of work, not the head office of the company.',
      ],
    ),
    ranking(
      'lowongan-kabupaten',
      ['Lowongan Berdasarkan Kabupaten/Kota', 'Vacancies by Regency/City'],
      'kabupaten_kota',
      [
        'Data contoh hanya memuat beberapa kabupaten/kota dari setiap provinsi.',
        'The sample holds only a few regencies and cities of every province.',
      ],
    ),
    ranking(
      'lowongan-jabatan',
      ['Lowongan Berdasarkan Jabatan Pekerjaan', 'Vacancies by Occupation'],
      'bidang_jabatan',
      [
        'Jabatan yang mirip sudah digabung supaya mudah dibandingkan.',
        'Similar occupations are combined so they are easy to compare.',
      ],
    ),
    ranking(
      'lowongan-usaha',
      ['Lowongan Berdasarkan Lapangan Usaha', 'Vacancies by Industry'],
      'lapangan_usaha',
      [
        'Pengelompokan mengikuti kategori Klasifikasi Baku Lapangan Usaha Indonesia (KBLI).',
        'Groups follow the Indonesian Standard Industrial Classification (KBLI).',
      ],
    ),
    chart('lowongan-peta', 'MAP', ['Peta Lowongan Kerja', 'Map of Vacancies'], {
      dims: [{ field: field('provinsi') }],
    }),
    chart(
      'lowongan-peta-kabupaten',
      'MAP',
      ['Peta Lowongan Berdasarkan Kabupaten/Kota', 'Map of Vacancies by Regency/City'],
      { dims: [{ field: field('kabupaten_kota') }] },
      {
        note: 'Data contoh hanya memuat beberapa kabupaten/kota dari setiap provinsi.',
        note_en: 'The sample holds only a few regencies and cities of every province.',
        // Chosen rather than read from the names, so every download knows it before asking.
        style: { map_level: 'REGENCY' },
      },
    ),
    chart(
      'lowongan-tahun',
      'BAR',
      ['Lowongan per Tahun', 'Vacancies per Year'],
      { dims: [year] },
      { note: UNFINISHED[0], note_en: UNFINISHED[1] },
    ),
    chart(
      'lowongan-pola',
      'LINE',
      ['Pola Lowongan Sepanjang Tahun', 'Vacancies through the Year'],
      { dims: [{ field: field('bulan_tayang'), grain: 'MONTH_OF_YEAR' }], series: year },
      {
        subtitle: 'Bulan yang sama dibandingkan antartahun (data contoh)',
        subtitle_en: 'The same month compared between years (sample data)',
        style: { legend: 'TOP' },
      },
    ),
    chart(
      'lowongan-pendidikan-gaji',
      'HEATMAP',
      ['Pendidikan dan Gaji yang Ditawarkan', 'Education and Wage Offered'],
      {
        dims: [{ field: field('pendidikan') }],
        series: { field: field('kelompok_gaji') },
        sort: inOrder(REQUIRED_SCHOOLING),
        series_sort: inOrder(WAGES),
      },
    ),
    chart(
      'lowongan-usaha-jabatan',
      'TREEMAP',
      ['Lapangan Usaha dan Jabatannya', 'Industries and Their Occupations'],
      {
        dims: [{ field: field('lapangan_usaha') }],
        series: { field: field('bidang_jabatan') },
        sort: largest,
      },
    ),
    chart(
      'lowongan-disabilitas',
      'BAR_HORIZONTAL',
      ['Lowongan bagi Penyandang Disabilitas', 'Vacancies for People with Disabilities'],
      {
        dims: [{ field: field('bidang_jabatan') }],
        filters: [
          {
            field: field('kondisi_fisik'),
            op: 'IN',
            values: ['Penyandang Disabilitas', 'Terbuka untuk Semua'],
          },
        ],
        series: { field: field('kondisi_fisik') },
        sort: largest,
        limit: top10,
      },
      { style: { stack: 'STACK', legend: 'TOP' } },
    ),
  ]
}

// ------------------------------------------------------------------ Persediaan Tenaga Kerja

function seekers(find: FindField): ChartDefinition[] {
  const field = (column: string) => find('pencaker', column)
  const people: Measure = { field: field('jumlah'), agg: 'SUM' }
  const month = { field: field('bulan_daftar'), grain: 'MONTH' } as const

  const chart = (
    key: string,
    type: ChartType,
    [title, title_en]: Text,
    query: ChartQueryInput,
    more: Partial<ChartDefinition> = {},
  ): ChartDefinition => ({
    key,
    dataset: 'pencaker',
    type,
    title,
    title_en,
    ...(type !== 'KPI' && { subtitle: SEEKERS[0], subtitle_en: SEEKERS[1] }),
    query: { measures: [people], ...query },
    ...more,
  })
  const detail = (key: string, title: Text, kind: string): ChartDefinition => ({
    key,
    dataset: 'rincian',
    type: 'BAR_HORIZONTAL',
    title: title[0],
    title_en: title[1],
    subtitle: SEEKERS[0],
    subtitle_en: SEEKERS[1],
    query: {
      dims: [{ field: find('rincian', 'rincian') }],
      measures: [{ field: find('rincian', 'jumlah'), agg: 'SUM' }],
      filters: [{ field: find('rincian', 'jenis'), op: 'IN', values: [kind] }],
      sort: largest,
      limit: top10,
    },
  })

  return [
    chart(
      'pencaker-total',
      'KPI',
      ['Pencari Kerja Terdaftar', 'Registered Job Seekers'],
      { dims: [month] },
      { style: { kpi: { value: 'TOTAL', spark: true, icon: 'users' } } },
    ),
    chart(
      'pencaker-baru',
      'KPI',
      ['Pendaftar Bulan Terakhir', 'Registered in the Newest Month'],
      { dims: [month] },
      {
        style: { kpi: { value: 'LAST', compare: true, spark: true, icon: 'calendar' } },
      },
    ),
    chart(
      'pencaker-ditempatkan',
      'KPI',
      ['Sudah Ditempatkan', 'Already Placed'],
      {
        dims: [month],
        filters: [{ field: field('status_pencaker'), op: 'IN', values: ['Sudah Ditempatkan'] }],
      },
      { style: { kpi: { value: 'TOTAL', spark: true, icon: 'handshake', good: 'UP' } } },
    ),
    chart(
      'pencaker-disabilitas',
      'KPI',
      ['Penyandang Disabilitas', 'People with Disabilities'],
      {
        dims: [month],
        filters: [{ field: field('kondisi_fisik'), op: 'NOT_IN', values: ['Non-Disabilitas'] }],
      },
      { style: { kpi: { value: 'TOTAL', spark: true, icon: 'user' } } },
    ),
    chart(
      'pencaker-tren',
      'AREA',
      ['Tren Pencari Kerja', 'Job Seekers over Time'],
      { dims: [month] },
      {
        subtitle: 'Pencari kerja yang mendaftar setiap bulan (data contoh)',
        subtitle_en: 'People who registered every month (sample data)',
        note: 'Dihitung menurut bulan pendaftaran, bukan bulan mulai mencari kerja.',
        note_en: 'Counted by month of registration, not by the month the search began.',
      },
    ),
    chart('pencaker-status', 'BAR_HORIZONTAL', ['Status Pencari Kerja', 'Job Seeker Status'], {
      dims: [{ field: field('status_pencaker') }],
      sort: largest,
    }),
    chart(
      'pencaker-kelamin',
      'DONUT',
      ['Pencari Kerja Menurut Jenis Kelamin', 'Job Seekers by Sex'],
      { dims: [{ field: field('jenis_kelamin') }], sort: largest },
    ),
    chart('pencaker-umur', 'BAR', ['Pencari Kerja Menurut Umur', 'Job Seekers by Age'], {
      dims: [{ field: field('kelompok_umur') }],
      sort: { by: 'LABEL' },
    }),
    chart(
      'pencaker-fisik',
      'BAR_HORIZONTAL',
      ['Pencari Kerja Menurut Kondisi Fisik', 'Job Seekers by Physical Condition'],
      { dims: [{ field: field('kondisi_fisik') }], sort: largest },
    ),
    chart(
      'pencaker-pendidikan',
      'BAR_HORIZONTAL',
      ['Pencari Kerja Menurut Pendidikan', 'Job Seekers by Education'],
      { dims: [{ field: field('pendidikan') }], sort: inOrder(SCHOOLING) },
    ),
    chart(
      'pencaker-provinsi',
      'BAR_HORIZONTAL',
      ['Pencari Kerja Menurut Provinsi', 'Job Seekers by Province'],
      { dims: [{ field: field('provinsi') }], sort: largest, limit: top10 },
    ),
    chart(
      'pencaker-kabupaten',
      'BAR_HORIZONTAL',
      ['Pencari Kerja Menurut Kabupaten/Kota', 'Job Seekers by Regency/City'],
      { dims: [{ field: field('kabupaten_kota') }], sort: largest, limit: top10 },
    ),
    detail(
      'pencaker-sekolah',
      ['Pencari Kerja Menurut Asal Sekolah', 'Job Seekers by School'],
      'Asal Sekolah',
    ),
    detail(
      'pencaker-keterampilan',
      ['Keterampilan Pencari Kerja', 'Skills of Job Seekers'],
      'Keterampilan',
    ),
    detail(
      'pencaker-jurusan',
      ['Pencari Kerja Menurut Jurusan', 'Job Seekers by Field of Study'],
      'Jurusan',
    ),
    detail(
      'pencaker-pelatihan',
      ['Pencari Kerja Menurut Program Pelatihan', 'Job Seekers by Training Programme'],
      'Program Pelatihan',
    ),
    chart('pencaker-peta', 'MAP', ['Peta Pencari Kerja', 'Map of Job Seekers'], {
      dims: [{ field: field('provinsi') }],
    }),
    chart(
      'pencaker-tahun',
      'BAR',
      ['Pencari Kerja per Tahun', 'Job Seekers per Year'],
      {
        dims: [{ field: field('bulan_daftar'), grain: 'YEAR' }],
        series: { field: field('jenis_kelamin') },
      },
      {
        note: UNFINISHED[0],
        note_en: UNFINISHED[1],
        style: { stack: 'STACK', legend: 'TOP' },
      },
    ),
    chart(
      'pencaker-umur-pendidikan',
      'HEATMAP',
      ['Umur dan Pendidikan Pencari Kerja', 'Age and Education of Job Seekers'],
      {
        dims: [{ field: field('kelompok_umur') }],
        series: { field: field('pendidikan') },
        sort: { by: 'LABEL' },
        series_sort: inOrder(SCHOOLING),
      },
    ),
    chart(
      'pencaker-tabel',
      'TABLE',
      ['Pencari Kerja Setiap Provinsi', 'Job Seekers of Every Province'],
      {
        dims: [{ field: field('provinsi') }],
        measures: [
          people,
          {
            ...people,
            calc: 'PERCENT_OF_TOTAL',
            label: 'Bagian dari Seluruhnya',
            label_en: 'Share of Total',
            format: { style: 'PERCENT', decimals: 1 },
          },
        ],
        sort: largest,
      },
      { style: { table: { totals: true, bars: true, page_size: 10 } } },
    ),
  ]
}

// ------------------------------------------------------------------ Lowongan Hijau

function green(find: FindField): ChartDefinition[] {
  const field = (column: string) => find('hijau', column)
  const needed: Measure = { field: field('kuota'), agg: 'SUM' }
  const month = { field: field('tanggal_tayang'), grain: 'MONTH' } as const

  const figure = (
    key: string,
    [title, title_en]: Text,
    measure: Measure,
    icon: string,
  ): ChartDefinition => ({
    key,
    dataset: 'hijau',
    type: 'KPI',
    title,
    title_en,
    query: { dims: [month], measures: [measure] },
    style: { kpi: { value: 'TOTAL', spark: true, icon } },
  })
  const chart = (
    key: string,
    type: ChartType,
    [title, title_en]: Text,
    query: ChartQueryInput,
    more: Partial<ChartDefinition> = {},
  ): ChartDefinition => ({
    key,
    dataset: 'hijau',
    type,
    title,
    title_en,
    subtitle: GREEN[0],
    subtitle_en: GREEN[1],
    query: { measures: [needed], ...query },
    ...more,
  })
  const ranking = (key: string, title: Text, column: string) =>
    chart(key, 'BAR_HORIZONTAL', title, {
      dims: [{ field: field(column) }],
      sort: largest,
      limit: top10,
    })

  return [
    figure(
      'hijau-lowongan',
      ['Lowongan Hijau', 'Green Vacancies'],
      { field: null, label: 'Lowongan Hijau', label_en: 'Green Vacancies' },
      'leaf',
    ),
    figure('hijau-kuota', ['Kebutuhan Tenaga Kerja', 'Workers Needed'], needed, 'briefcase'),
    figure(
      'hijau-pelamar',
      ['Pelamar', 'Applicants'],
      { field: field('jumlah_pelamar'), agg: 'SUM' },
      'users',
    ),
    figure(
      'hijau-rasio',
      ['Pelamar per Posisi', 'Applicants per Opening'],
      { field: field('pelamar_per_posisi') },
      'chart',
    ),
    chart(
      'hijau-kategori',
      'DONUT',
      ['Lowongan Hijau Menurut Kategori', 'Green Vacancies by Category'],
      { dims: [{ field: field('kategori_hijau') }], sort: largest },
      {
        note: 'Pekerjaan hijau adalah pekerjaan yang membantu menjaga atau memulihkan lingkungan.',
        note_en: 'Green jobs are jobs that help to protect or restore the environment.',
      },
    ),
    chart(
      'hijau-bulan',
      'COMBO',
      ['Kebutuhan dan Pelamar per Bulan', 'Workers Needed and Applicants per Month'],
      {
        dims: [month],
        measures: [
          { ...needed, mark: 'BAR', axis: 'LEFT' },
          { field: field('jumlah_pelamar'), agg: 'SUM', mark: 'LINE', axis: 'LEFT' },
        ],
      },
      { subtitle: 'Jumlah orang (data contoh)', subtitle_en: 'Number of people (sample data)' },
    ),
    chart('hijau-peta', 'MAP', ['Peta Lowongan Hijau', 'Map of Green Vacancies'], {
      dims: [{ field: field('provinsi') }],
    }),
    ranking(
      'hijau-provinsi',
      ['Lowongan Hijau Menurut Provinsi', 'Green Vacancies by Province'],
      'provinsi',
    ),
    ranking(
      'hijau-usaha',
      ['Lowongan Hijau Menurut Lapangan Usaha', 'Green Vacancies by Industry'],
      'lapangan_usaha',
    ),
    ranking(
      'hijau-jabatan',
      ['Lowongan Hijau Menurut Jabatan', 'Green Vacancies by Occupation'],
      'jabatan',
    ),
    chart(
      'hijau-pendidikan',
      'BAR_HORIZONTAL',
      ['Lowongan Hijau Menurut Pendidikan', 'Green Vacancies by Education'],
      { dims: [{ field: field('pendidikan') }], sort: inOrder(REQUIRED_SCHOOLING) },
    ),
    {
      key: 'hijau-keahlian',
      dataset: 'keahlian_lowongan',
      type: 'BAR_HORIZONTAL',
      title: '10 Keahlian Teratas',
      title_en: 'Top 10 Skills',
      subtitle: 'Jumlah lowongan hijau yang memintanya (data contoh)',
      subtitle_en: 'Number of green vacancies that ask for it (sample data)',
      query: {
        dims: [{ field: find('keahlian', 'keahlian') }],
        measures: [{ field: null, label: 'Lowongan Hijau', label_en: 'Green Vacancies' }],
        sort: largest,
        limit: top10,
      },
    },
    chart(
      'hijau-gaji',
      'BAR_HORIZONTAL',
      ['Gaji Terendah Menurut Golongan Jabatan', 'Lowest Wage by Occupation Group'],
      {
        dims: [{ field: field('golongan_jabatan') }],
        measures: [
          {
            field: field('gaji_minimum'),
            agg: 'MIN',
            label: 'Gaji Terendah',
            label_en: 'Lowest Wage',
            format: { style: 'CURRENCY' },
          },
        ],
        sort: largest,
      },
      {
        subtitle: 'Gaji minimum paling rendah yang ditawarkan (data contoh)',
        subtitle_en: 'Lowest minimum wage on offer (sample data)',
      },
    ),
    chart(
      'hijau-tabel',
      'TABLE',
      ['Daftar Jabatan Hijau', 'List of Green Occupations'],
      {
        dims: [{ field: field('jabatan') }, { field: field('kategori_hijau') }],
        measures: [
          { field: null, label: 'Lowongan', label_en: 'Vacancies' },
          needed,
          { field: field('jumlah_pelamar'), agg: 'SUM' },
          { field: field('pelamar_per_posisi') },
          {
            field: field('gaji_minimum'),
            agg: 'MEDIAN',
            label: 'Gaji Minimum Tengah',
            label_en: 'Median Minimum Wage',
            format: { style: 'CURRENCY' },
          },
        ],
        sort: { by: 'VALUE', dir: 'DESC', measure: 1 },
      },
      {
        subtitle: 'Kebutuhan, pelamar, dan gaji setiap jabatan (data contoh)',
        subtitle_en: 'Openings, applicants and wages of every occupation (sample data)',
        style: { table: { totals: true, bars: true, page_size: 10 } },
      },
    ),
  ]
}
