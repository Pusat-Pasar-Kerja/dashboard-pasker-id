import type { Weighted } from './dice.js'

/** The groups the made-up figures are divided into, with a believable share for each. */

export const AGES = [
  '15–19',
  '20–24',
  '25–29',
  '30–34',
  '35–39',
  '40–44',
  '45–49',
  '50–54',
  '55–59',
  '60+',
] as const

export const SCHOOLING = [
  'SD ke Bawah',
  'SMP',
  'SMA',
  'SMK',
  'Diploma I/II/III',
  'Diploma IV/S1 ke Atas',
] as const

export const REQUIRED_SCHOOLING = ['SD', 'SMP', 'SMA', 'SMK', 'D3', 'S1/D4', 'S2'] as const
export type RequiredSchooling = (typeof REQUIRED_SCHOOLING)[number]

export const WAGES = [
  'Di Bawah Rp2 Juta',
  'Rp2–3 Juta',
  'Rp3–5 Juta',
  'Rp5–8 Juta',
  'Rp8–12 Juta',
  'Di Atas Rp12 Juta',
  'Tidak Dicantumkan',
] as const

/** Main groups of KBLI, as the official labour tables combine them. */
export const SECTORS: Weighted<string> = [
  ['Pertanian, Kehutanan, dan Perikanan', 28.2],
  ['Perdagangan Besar dan Eceran', 19.1],
  ['Industri Pengolahan', 13.9],
  ['Penyediaan Akomodasi dan Makan Minum', 7.8],
  ['Konstruksi', 6.6],
  ['Pendidikan', 4.9],
  ['Pengangkutan dan Pergudangan', 4.3],
  ['Jasa Lainnya', 4.1],
  ['Administrasi Pemerintahan', 3.3],
  ['Kesehatan dan Kegiatan Sosial', 1.9],
  ['Jasa Perusahaan', 1.7],
  ['Pertambangan dan Penggalian', 1.2],
  ['Jasa Keuangan dan Asuransi', 1.2],
  ['Informasi dan Komunikasi', 0.8],
  ['Pengelolaan Air dan Limbah', 0.4],
  ['Pengadaan Listrik dan Gas', 0.3],
  ['Real Estat', 0.3],
]

/** Main groups of KBJI. */
export const OCCUPATIONS: Weighted<string> = [
  ['Pekerja Terampil Pertanian, Kehutanan, dan Perikanan', 24.6],
  ['Tenaga Usaha Jasa dan Penjualan', 24.1],
  ['Pekerja Kasar', 18.3],
  ['Pekerja Pengolahan dan Kerajinan', 11.2],
  ['Operator dan Perakit Mesin', 6.7],
  ['Profesional', 6.1],
  ['Tenaga Tata Usaha', 4.2],
  ['Teknisi dan Asisten Profesional', 2.9],
  ['Manajer', 1.3],
  ['TNI dan POLRI', 0.6],
]

export interface Job {
  name: string
  weight: number
  /** KBJI group. */
  group: string
  sectors: Weighted<string>
  schooling: Weighted<RequiredSchooling>
  skills: string[]
  /** Typical wage in million rupiah. */
  pay: number
}

const MANUAL: Weighted<RequiredSchooling> = [
  ['SD', 14],
  ['SMP', 26],
  ['SMA', 36],
  ['SMK', 24],
]
const MIDDLE: Weighted<RequiredSchooling> = [
  ['SMP', 5],
  ['SMA', 47],
  ['SMK', 38],
  ['D3', 8],
  ['S1/D4', 2],
]
const OFFICE: Weighted<RequiredSchooling> = [
  ['SMA', 22],
  ['SMK', 23],
  ['D3', 24],
  ['S1/D4', 30],
  ['S2', 1],
]
const GRADUATE: Weighted<RequiredSchooling> = [
  ['SMK', 8],
  ['D3', 22],
  ['S1/D4', 64],
  ['S2', 6],
]

const job = (
  name: string,
  weight: number,
  group: string,
  sectors: Weighted<string>,
  schooling: Weighted<RequiredSchooling>,
  skills: string[],
  pay: number,
): Job => ({ name, weight, group, sectors, schooling, skills, pay })

export const JOBS: readonly Job[] = [
  job(
    'Penjualan dan Pemasaran',
    17,
    'Tenaga Usaha Jasa dan Penjualan',
    [
      ['Perdagangan Besar dan Eceran', 60],
      ['Jasa Keuangan dan Asuransi', 22],
      ['Real Estat', 10],
      ['Informasi dan Komunikasi', 8],
    ],
    MIDDLE,
    ['Penjualan', 'Komunikasi', 'Negosiasi', 'Pemasaran Digital'],
    4.2,
  ),
  job(
    'Operator Produksi',
    15,
    'Operator dan Perakit Mesin',
    [['Industri Pengolahan', 100]],
    MANUAL,
    ['Operasi Mesin Produksi', 'Keselamatan Kerja (K3)', 'Kerja Sama Tim'],
    4.4,
  ),
  job(
    'Administrasi Perkantoran',
    10,
    'Tenaga Tata Usaha',
    [
      ['Jasa Perusahaan', 34],
      ['Perdagangan Besar dan Eceran', 26],
      ['Industri Pengolahan', 24],
      ['Konstruksi', 16],
    ],
    OFFICE,
    ['Microsoft Excel', 'Administrasi Perkantoran', 'Komunikasi'],
    4.3,
  ),
  job(
    'Pengemudi dan Kurir',
    9,
    'Operator dan Perakit Mesin',
    [
      ['Pengangkutan dan Pergudangan', 82],
      ['Perdagangan Besar dan Eceran', 18],
    ],
    MANUAL,
    ['Mengemudi', 'Navigasi dan Pengantaran', 'Pelayanan Pelanggan'],
    3.9,
  ),
  job(
    'Pramusaji dan Barista',
    8,
    'Tenaga Usaha Jasa dan Penjualan',
    [['Penyediaan Akomodasi dan Makan Minum', 100]],
    MIDDLE,
    ['Pelayanan Pelanggan', 'Meracik Kopi', 'Komunikasi'],
    3.1,
  ),
  job(
    'Layanan Pelanggan',
    7,
    'Tenaga Tata Usaha',
    [
      ['Informasi dan Komunikasi', 36],
      ['Jasa Keuangan dan Asuransi', 34],
      ['Jasa Perusahaan', 30],
    ],
    OFFICE,
    ['Pelayanan Pelanggan', 'Komunikasi', 'Bahasa Inggris'],
    4.1,
  ),
  job(
    'Teknisi',
    7,
    'Teknisi dan Asisten Profesional',
    [
      ['Industri Pengolahan', 44],
      ['Konstruksi', 24],
      ['Pengadaan Listrik dan Gas', 16],
      ['Informasi dan Komunikasi', 16],
    ],
    MIDDLE,
    ['Perbaikan Mesin', 'Kelistrikan', 'Keselamatan Kerja (K3)'],
    4.9,
  ),
  job(
    'Gudang dan Logistik',
    6,
    'Pekerja Kasar',
    [
      ['Pengangkutan dan Pergudangan', 64],
      ['Perdagangan Besar dan Eceran', 36],
    ],
    MANUAL,
    ['Pengelolaan Stok', 'Operator Forklift', 'Kerja Sama Tim'],
    3.8,
  ),
  job(
    'Kasir',
    5,
    'Tenaga Usaha Jasa dan Penjualan',
    [
      ['Perdagangan Besar dan Eceran', 70],
      ['Penyediaan Akomodasi dan Makan Minum', 30],
    ],
    MIDDLE,
    ['Transaksi Kasir', 'Pelayanan Pelanggan', 'Ketelitian'],
    3.2,
  ),
  job(
    'Akuntansi dan Keuangan',
    4.5,
    'Profesional',
    [
      ['Jasa Keuangan dan Asuransi', 46],
      ['Jasa Perusahaan', 30],
      ['Industri Pengolahan', 24],
    ],
    GRADUATE,
    ['Akuntansi', 'Microsoft Excel', 'Perpajakan'],
    6.1,
  ),
  job(
    'Teknologi Informasi',
    4,
    'Profesional',
    [
      ['Informasi dan Komunikasi', 70],
      ['Jasa Keuangan dan Asuransi', 30],
    ],
    GRADUATE,
    ['Pemrograman Web', 'Analisis Data', 'Bahasa Inggris'],
    8.6,
  ),
  job(
    'Pekerja Konstruksi',
    4,
    'Pekerja Pengolahan dan Kerajinan',
    [['Konstruksi', 100]],
    MANUAL,
    ['Pertukangan', 'Keselamatan Kerja (K3)', 'Pengelasan'],
    4,
  ),
  job(
    'Pekerja Perkebunan',
    4,
    'Pekerja Terampil Pertanian, Kehutanan, dan Perikanan',
    [['Pertanian, Kehutanan, dan Perikanan', 100]],
    MANUAL,
    ['Budi Daya Tanaman', 'Operasi Alat Pertanian'],
    3,
  ),
  job(
    'Petugas Keamanan',
    3,
    'Tenaga Usaha Jasa dan Penjualan',
    [['Jasa Perusahaan', 100]],
    MIDDLE,
    ['Pengamanan', 'Komunikasi', 'Ketelitian'],
    3.9,
  ),
  job(
    'Tenaga Kesehatan',
    3,
    'Profesional',
    [['Kesehatan dan Kegiatan Sosial', 100]],
    GRADUATE,
    ['Perawatan Pasien', 'Komunikasi', 'Ketelitian'],
    5.2,
  ),
  job(
    'Juru Masak',
    3,
    'Tenaga Usaha Jasa dan Penjualan',
    [['Penyediaan Akomodasi dan Makan Minum', 100]],
    MIDDLE,
    ['Memasak', 'Kebersihan Pangan', 'Kerja Sama Tim'],
    3.7,
  ),
  job(
    'Tenaga Pengajar',
    2.5,
    'Profesional',
    [['Pendidikan', 100]],
    GRADUATE,
    ['Mengajar', 'Komunikasi', 'Bahasa Inggris'],
    4,
  ),
  job(
    'Desain dan Media',
    2,
    'Teknisi dan Asisten Profesional',
    [
      ['Informasi dan Komunikasi', 60],
      ['Jasa Perusahaan', 40],
    ],
    OFFICE,
    ['Desain Grafis', 'Penyuntingan Video', 'Pemasaran Digital'],
    5,
  ),
]

/** Four kinds of detail job seekers fill in. The schools do not exist. */
export const SEEKER_DETAILS: Record<string, Weighted<string>> = {
  'Asal Sekolah': [
    ['SMK Contoh Nusantara 1', 15],
    ['SMA Contoh Bangsa 2', 13],
    ['SMK Contoh Karya 3', 12],
    ['Universitas Contoh Merdeka', 11],
    ['SMA Contoh Cendekia 4', 9],
    ['SMK Contoh Bahari 5', 8],
    ['Politeknik Contoh Maju', 7],
    ['Universitas Contoh Sejahtera', 7],
    ['SMK Contoh Pertiwi 6', 6],
    ['SMA Contoh Harapan 7', 5],
    ['Akademi Contoh Mandiri', 4],
    ['Universitas Contoh Khatulistiwa', 3],
  ],
  Keterampilan: [
    ['Microsoft Office', 18],
    ['Komunikasi', 15],
    ['Pelayanan Pelanggan', 12],
    ['Mengemudi', 10],
    ['Administrasi Perkantoran', 9],
    ['Penjualan', 8],
    ['Desain Grafis', 6],
    ['Bahasa Inggris', 6],
    ['Perbaikan Mesin', 5],
    ['Akuntansi', 5],
    ['Menjahit', 3],
    ['Memasak', 3],
  ],
  Jurusan: [
    ['Akuntansi', 14],
    ['Teknik Komputer dan Jaringan', 13],
    ['Manajemen', 12],
    ['Administrasi Perkantoran', 11],
    ['Teknik Kendaraan Ringan', 9],
    ['IPS', 9],
    ['IPA', 8],
    ['Teknik Mesin', 7],
    ['Teknik Informatika', 6],
    ['Bisnis dan Pemasaran', 5],
    ['Tata Boga', 3],
    ['Keperawatan', 3],
  ],
  'Program Pelatihan': [
    ['Operator Komputer', 15],
    ['Barista', 13],
    ['Menjahit', 12],
    ['Pengelasan', 11],
    ['Pemasaran Digital', 10],
    ['Servis Sepeda Motor', 9],
    ['Teknisi AC', 8],
    ['Desain Grafis', 7],
    ['Tata Boga', 6],
    ['Bahasa Jepang', 5],
    ['Tata Rias', 4],
  ],
}

export interface GreenJob {
  name: string
  weight: number
  category: string
  group: string
  sector: string
  schooling: Weighted<RequiredSchooling>
  skills: string[]
  pay: number
}

const green = (
  name: string,
  weight: number,
  category: string,
  group: string,
  sector: string,
  schooling: Weighted<RequiredSchooling>,
  skills: string[],
  pay: number,
): GreenJob => ({ name, weight, category, group, sector, schooling, skills, pay })

const ENERGY = 'Energi Terbarukan'
const WASTE = 'Pengelolaan Limbah'
const FARM = 'Pertanian Berkelanjutan'
const FOREST = 'Kehutanan dan Konservasi'
const MOVE = 'Transportasi Rendah Emisi'
const BUILD = 'Bangunan Hijau'
const FACTORY = 'Industri Ramah Lingkungan'

const TECHNICIAN = 'Teknisi dan Asisten Profesional'
const PROFESSIONAL = 'Profesional'
const CRAFT = 'Pekerja Pengolahan dan Kerajinan'
const FARMER = 'Pekerja Terampil Pertanian, Kehutanan, dan Perikanan'
const OPERATOR = 'Operator dan Perakit Mesin'
const LABOUR = 'Pekerja Kasar'
const MANAGER = 'Manajer'

const SAFETY = 'Keselamatan Kerja (K3)'
const POWER = 'Kelistrikan'

export const GREEN_JOBS: readonly GreenJob[] = [
  green(
    'Teknisi Panel Surya',
    14,
    ENERGY,
    TECHNICIAN,
    'Pengadaan Listrik dan Gas',
    MIDDLE,
    ['Pemasangan Panel Surya', POWER, SAFETY, 'Membaca Gambar Teknik'],
    5.2,
  ),
  green(
    'Insinyur Energi Terbarukan',
    6,
    ENERGY,
    PROFESSIONAL,
    'Pengadaan Listrik dan Gas',
    GRADUATE,
    ['Perancangan Energi', 'Analisis Data', 'Manajemen Proyek', 'Bahasa Inggris'],
    9.4,
  ),
  green(
    'Operator Pembangkit Biomassa',
    6,
    ENERGY,
    OPERATOR,
    'Pengadaan Listrik dan Gas',
    MIDDLE,
    ['Operasi Mesin Produksi', SAFETY, POWER],
    5,
  ),
  green(
    'Petugas Pemilahan Sampah',
    11,
    WASTE,
    LABOUR,
    'Pengelolaan Air dan Limbah',
    MANUAL,
    ['Pemilahan Sampah', SAFETY, 'Kerja Sama Tim'],
    2.9,
  ),
  green(
    'Operator Pengolahan Air Limbah',
    7,
    WASTE,
    OPERATOR,
    'Pengelolaan Air dan Limbah',
    MIDDLE,
    ['Pengolahan Air Limbah', SAFETY, 'Uji Laboratorium'],
    4.5,
  ),
  green(
    'Pengawas Bank Sampah',
    4,
    WASTE,
    MANAGER,
    'Pengelolaan Air dan Limbah',
    OFFICE,
    ['Manajemen Proyek', 'Komunikasi', 'Pemilahan Sampah'],
    5.4,
  ),
  green(
    'Petani Organik',
    10,
    FARM,
    FARMER,
    'Pertanian, Kehutanan, dan Perikanan',
    MANUAL,
    ['Budi Daya Organik', 'Pembuatan Kompos', 'Operasi Alat Pertanian'],
    2.8,
  ),
  green(
    'Penyuluh Pertanian',
    5,
    FARM,
    PROFESSIONAL,
    'Pertanian, Kehutanan, dan Perikanan',
    GRADUATE,
    ['Penyuluhan', 'Komunikasi', 'Budi Daya Organik'],
    4.4,
  ),
  green(
    'Petugas Pembibitan Mangrove',
    6,
    FOREST,
    FARMER,
    'Pertanian, Kehutanan, dan Perikanan',
    MANUAL,
    ['Pembibitan', 'Pemetaan Lahan', 'Kerja Sama Tim'],
    3,
  ),
  green(
    'Pemantau Kawasan Hutan',
    4,
    FOREST,
    TECHNICIAN,
    'Pertanian, Kehutanan, dan Perikanan',
    MIDDLE,
    ['Pemetaan Lahan', 'Analisis Data', SAFETY],
    4.1,
  ),
  green(
    'Teknisi Kendaraan Listrik',
    8,
    MOVE,
    TECHNICIAN,
    'Pengangkutan dan Pergudangan',
    MIDDLE,
    ['Perbaikan Kendaraan Listrik', POWER, SAFETY],
    5.1,
  ),
  green(
    'Pengemudi Bus Listrik',
    5,
    MOVE,
    OPERATOR,
    'Pengangkutan dan Pergudangan',
    MIDDLE,
    ['Mengemudi', 'Pelayanan Pelanggan', SAFETY],
    4.9,
  ),
  green(
    'Arsitek Bangunan Hijau',
    3,
    BUILD,
    PROFESSIONAL,
    'Konstruksi',
    GRADUATE,
    ['Desain Bangunan', 'Membaca Gambar Teknik', 'Manajemen Proyek'],
    8.2,
  ),
  green(
    'Tukang Isolasi dan Ventilasi',
    5,
    BUILD,
    CRAFT,
    'Konstruksi',
    MANUAL,
    ['Pertukangan', 'Membaca Gambar Teknik', SAFETY],
    4,
  ),
  green(
    'Auditor Energi Industri',
    3,
    FACTORY,
    PROFESSIONAL,
    'Industri Pengolahan',
    GRADUATE,
    ['Audit Energi', 'Analisis Data', 'Bahasa Inggris'],
    8.8,
  ),
  green(
    'Operator Daur Ulang Plastik',
    7,
    FACTORY,
    CRAFT,
    'Industri Pengolahan',
    MANUAL,
    ['Operasi Mesin Produksi', 'Pemilahan Sampah', SAFETY],
    3.6,
  ),
]
