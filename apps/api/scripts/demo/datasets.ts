import type { FieldInput } from '@dashboard/shared'
import {
  greenVacancies,
  indicators,
  seekerDetails,
  seekers,
  vacancies,
  type Figures,
} from './figures.js'

/** Said wherever these figures appear, so nobody takes them for real ones. */
export const SAMPLE = {
  id: 'Data contoh, bukan angka resmi',
  en: 'Sample data, not official figures',
} as const

export const DATASET_KEYS = [
  'indikator',
  'lowongan',
  'pencaker',
  'rincian',
  'hijau',
  'keahlian',
  'keahlian_lowongan',
] as const
export type DatasetKey = (typeof DATASET_KEYS)[number]

type Calculated = Pick<
  FieldInput,
  | 'field_key'
  | 'label'
  | 'label_en'
  | 'description'
  | 'description_en'
  | 'field_role'
  | 'data_type'
  | 'formula'
  | 'format'
>

export interface DatasetDefinition {
  key: DatasetKey
  name: string
  name_en: string
  description: string
  as_of: string
  figures: Figures
  /** Key of the column with a number of people; null = the data is not about people. */
  people: string | null
  /** Label in Indonesian and English per column. */
  labels: Record<string, [string, string]>
  calculated: Calculated[]
  /** Who may open the detail rows, and which columns go first when a group is too small. */
  rows: { access: 'NONE' | 'MEMBERS' | 'GRANTED'; mask: string[] }
}

const PLACE_LABELS: Record<string, [string, string]> = {
  provinsi: ['Provinsi', 'Province'],
  kabupaten_kota: ['Kabupaten/Kota', 'Regency/City'],
}

const ABOUT_LABELS: Record<string, [string, string]> = {
  jenis_kelamin: ['Jenis Kelamin', 'Sex'],
  kondisi_fisik: ['Kondisi Fisik', 'Physical Condition'],
  pendidikan: ['Pendidikan', 'Education'],
}

export function datasets(): DatasetDefinition[] {
  const green = greenVacancies()
  return [
    {
      key: 'indikator',
      name: 'Indikator Ketenagakerjaan',
      name_en: 'Labour Force Indicators',
      description:
        'Penduduk usia kerja, angkatan kerja, penduduk bekerja, dan pengangguran dua kali setahun. Angka dibuat untuk contoh: seolah-olah penduduk usia kerja berjumlah 100 juta orang.',
      as_of: '2026-08-31',
      figures: indicators(),
      people: null,
      labels: {
        periode: ['Periode', 'Period'],
        pengelompokan: ['Pengelompokan', 'Breakdown'],
        kategori: ['Kategori', 'Category'],
        provinsi: ['Provinsi', 'Province'],
        penduduk_usia_kerja: ['Penduduk Usia Kerja', 'Working-Age Population'],
        angkatan_kerja: ['Angkatan Kerja', 'Labour Force'],
        bekerja: ['Penduduk Bekerja', 'Employed People'],
        penganggur: ['Pengangguran', 'Unemployed People'],
      },
      calculated: [
        {
          field_key: 'tpak',
          label: 'TPAK',
          label_en: 'Participation Rate',
          description:
            'Tingkat Partisipasi Angkatan Kerja: angkatan kerja dibagi penduduk usia kerja.',
          description_en: 'Labour force participation rate: labour force over working-age people.',
          field_role: 'MEASURE',
          data_type: 'DECIMAL',
          formula: 'SUM([angkatan_kerja]) / SUM([penduduk_usia_kerja])',
          format: { style: 'PERCENT', decimals: 2 },
        },
        {
          field_key: 'tpt',
          label: 'TPT',
          label_en: 'Unemployment Rate',
          description: 'Tingkat Pengangguran Terbuka: pengangguran dibagi angkatan kerja.',
          description_en: 'Open unemployment rate: unemployed people over the labour force.',
          field_role: 'MEASURE',
          data_type: 'DECIMAL',
          formula: 'SUM([penganggur]) / SUM([angkatan_kerja])',
          format: { style: 'PERCENT', decimals: 2 },
        },
      ],
      rows: { access: 'MEMBERS', mask: [] },
    },
    {
      key: 'lowongan',
      name: 'Lowongan',
      name_en: 'Vacancies',
      description:
        'Lowongan kerja per bulan menurut tempat, jabatan, dan syaratnya. Seluruh angkanya dibuat untuk contoh.',
      as_of: '2026-11-30',
      figures: vacancies(),
      people: null,
      labels: {
        bulan_tayang: ['Bulan Tayang', 'Month Posted'],
        sumber: ['Sumber Lowongan', 'Vacancy Source'],
        ...PLACE_LABELS,
        status_lowongan: ['Status Lowongan', 'Vacancy Status'],
        ...ABOUT_LABELS,
        kelompok_gaji: ['Gaji', 'Wage Range'],
        keahlian: ['Keahlian', 'Skill'],
        bidang_jabatan: ['Jabatan Pekerjaan', 'Occupation'],
        lapangan_usaha: ['Lapangan Usaha', 'Industry'],
        jumlah_orang: ['Lowongan', 'Vacancies'],
        jumlah_postingan: ['Postingan', 'Job Posts'],
        jumlah_perusahaan: ['Perusahaan', 'Companies'],
      },
      calculated: [],
      rows: { access: 'MEMBERS', mask: [] },
    },
    {
      key: 'pencaker',
      name: 'Pencari Kerja',
      name_en: 'Job Seekers',
      description:
        'Jumlah pencari kerja terdaftar per bulan menurut tempat dan ciri umumnya. Seluruh angkanya dibuat untuk contoh; kelompok di bawah 10 orang tetap disembunyikan seperti pada data asli.',
      as_of: '2026-11-30',
      figures: seekers(),
      people: 'jumlah',
      labels: {
        bulan_daftar: ['Bulan Daftar', 'Month Registered'],
        ...PLACE_LABELS,
        status_pencaker: ['Status Pencari Kerja', 'Job Seeker Status'],
        ...ABOUT_LABELS,
        kelompok_umur: ['Kelompok Umur', 'Age Group'],
        jumlah: ['Pencari Kerja', 'Job Seekers'],
      },
      calculated: [],
      rows: { access: 'GRANTED', mask: ['kabupaten_kota', 'kondisi_fisik', 'pendidikan'] },
    },
    {
      key: 'rincian',
      name: 'Rincian Pencari Kerja',
      name_en: 'Job Seeker Details',
      description:
        'Asal sekolah, keterampilan, jurusan, dan program pelatihan pencari kerja. Nama sekolahnya tidak ada di dunia nyata dan seluruh angkanya dibuat untuk contoh.',
      as_of: '2026-11-30',
      figures: seekerDetails(),
      people: 'jumlah',
      labels: {
        jenis: ['Jenis Rincian', 'Kind of Detail'],
        rincian: ['Rincian', 'Detail'],
        bulan_daftar: ['Bulan Daftar', 'Month Registered'],
        ...PLACE_LABELS,
        status_pencaker: ['Status Pencari Kerja', 'Job Seeker Status'],
        jumlah: ['Pencari Kerja', 'Job Seekers'],
      },
      calculated: [],
      rows: { access: 'NONE', mask: [] },
    },
    {
      key: 'hijau',
      name: 'Lowongan Hijau',
      name_en: 'Green Vacancies',
      description:
        'Satu baris untuk satu lowongan pekerjaan hijau. Nama perusahaannya tidak ada di dunia nyata dan seluruh angkanya dibuat untuk contoh.',
      as_of: '2026-11-30',
      figures: green.vacancies,
      people: null,
      labels: {
        kode_lowongan: ['Kode Lowongan', 'Vacancy Code'],
        kategori_hijau: ['Kategori Hijau', 'Green Category'],
        tanggal_tayang: ['Tanggal Tayang', 'Date Posted'],
        perusahaan: ['Perusahaan', 'Company'],
        provinsi: ['Provinsi', 'Province'],
        lapangan_usaha: ['Lapangan Usaha', 'Industry'],
        golongan_jabatan: ['Golongan Jabatan', 'Occupation Group'],
        jabatan: ['Jabatan', 'Occupation'],
        ...ABOUT_LABELS,
        kuota: ['Kebutuhan Tenaga Kerja', 'Workers Needed'],
        jumlah_pelamar: ['Pelamar', 'Applicants'],
        gaji_minimum: ['Gaji Minimum', 'Minimum Wage Offered'],
      },
      calculated: [
        {
          field_key: 'pelamar_per_posisi',
          label: 'Pelamar per Posisi',
          label_en: 'Applicants per Opening',
          description: 'Jumlah pelamar dibagi jumlah tenaga kerja yang dibutuhkan.',
          description_en: 'Applicants over the number of workers needed.',
          field_role: 'MEASURE',
          data_type: 'DECIMAL',
          formula: 'SUM([jumlah_pelamar]) / SUM([kuota])',
          format: { decimals: 1 },
        },
      ],
      rows: { access: 'MEMBERS', mask: [] },
    },
    {
      key: 'keahlian',
      name: 'Keahlian',
      name_en: 'Skills',
      description: 'Daftar keahlian yang diminta lowongan hijau contoh.',
      as_of: '2026-11-30',
      figures: green.skills,
      people: null,
      labels: {
        id_keahlian: ['Kode Keahlian', 'Skill Code'],
        keahlian: ['Keahlian', 'Skill'],
      },
      calculated: [],
      rows: { access: 'NONE', mask: [] },
    },
    {
      key: 'keahlian_lowongan',
      name: 'Keahlian per Lowongan',
      name_en: 'Skills per Vacancy',
      description:
        'Keahlian yang diminta setiap lowongan hijau contoh. Terhubung ke Lowongan Hijau dan Keahlian.',
      as_of: '2026-11-30',
      figures: green.links,
      people: null,
      labels: {
        kode_lowongan: ['Kode Lowongan', 'Vacancy Code'],
        id_keahlian: ['Kode Keahlian', 'Skill Code'],
      },
      calculated: [],
      rows: { access: 'NONE', mask: [] },
    },
  ]
}

/** Which dataset looks something up in which other one. */
export const RELATIONS: { left: DatasetKey; right: DatasetKey; field: string }[] = [
  { left: 'keahlian_lowongan', right: 'hijau', field: 'kode_lowongan' },
  { left: 'keahlian_lowongan', right: 'keahlian', field: 'id_keahlian' },
]
