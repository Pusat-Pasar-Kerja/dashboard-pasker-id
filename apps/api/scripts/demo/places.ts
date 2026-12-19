import type { Weighted } from './dice.js'

/**
 * Real names of places, so the map recognises them. The weights are rough guesses that only
 * make large provinces larger than small ones; they are not statistics.
 */
export interface Place {
  province: string
  people: number
  jobs: number
  /** Wage level compared with the middle. */
  pay: number
  /** Unemployment compared with the whole country. */
  idle: number
  districts: string[]
}

const place = (
  province: string,
  people: number,
  jobs: number,
  pay: number,
  idle: number,
  districts: string[],
): Place => ({ province, people, jobs, pay, idle, districts })

export const PLACES: readonly Place[] = [
  place('Aceh', 5.5, 2, 0.92, 1.18, [
    'Kota Banda Aceh',
    'Kabupaten Aceh Besar',
    'Kota Lhokseumawe',
  ]),
  place('Sumatera Utara', 15.5, 9, 0.95, 1.16, [
    'Kota Medan',
    'Kabupaten Deli Serdang',
    'Kota Binjai',
    'Kabupaten Simalungun',
  ]),
  place('Sumatera Barat', 5.8, 3, 0.92, 1.2, ['Kota Padang', 'Kota Bukittinggi', 'Kabupaten Agam']),
  place('Riau', 6.7, 5, 1.02, 0.88, ['Kota Pekanbaru', 'Kabupaten Kampar', 'Kota Dumai']),
  place('Jambi', 3.7, 2, 0.93, 0.92, ['Kota Jambi', 'Kabupaten Muaro Jambi']),
  place('Sumatera Selatan', 8.8, 5, 0.99, 0.86, [
    'Kota Palembang',
    'Kabupaten Banyuasin',
    'Kota Prabumulih',
  ]),
  place('Bengkulu', 2.1, 1, 0.86, 0.68, ['Kota Bengkulu', 'Kabupaten Rejang Lebong']),
  place('Lampung', 9.4, 4, 0.87, 0.87, [
    'Kota Bandar Lampung',
    'Kabupaten Lampung Selatan',
    'Kota Metro',
  ]),
  place('Kepulauan Bangka Belitung', 1.5, 1, 1.04, 0.93, [
    'Kota Pangkalpinang',
    'Kabupaten Bangka',
  ]),
  place('Kepulauan Riau', 2.2, 8, 1.18, 1.34, ['Kota Batam', 'Kota Tanjungpinang']),
  place('DKI Jakarta', 10.7, 42, 1.42, 1.28, [
    'Kota Jakarta Selatan',
    'Kota Jakarta Timur',
    'Kota Jakarta Barat',
    'Kota Jakarta Pusat',
    'Kota Jakarta Utara',
  ]),
  place('Jawa Barat', 50, 46, 1.12, 1.39, [
    'Kabupaten Bekasi',
    'Kota Bandung',
    'Kabupaten Karawang',
    'Kabupaten Bogor',
    'Kota Depok',
    'Kota Cirebon',
  ]),
  place('Jawa Tengah', 37.5, 27, 0.84, 0.98, [
    'Kota Semarang',
    'Kota Surakarta',
    'Kabupaten Kendal',
    'Kabupaten Banyumas',
    'Kabupaten Jepara',
  ]),
  place('DI Yogyakarta', 3.7, 5, 0.85, 0.72, ['Kota Yogyakarta', 'Kabupaten Sleman']),
  place('Jawa Timur', 41.5, 31, 0.98, 0.87, [
    'Kota Surabaya',
    'Kabupaten Sidoarjo',
    'Kota Malang',
    'Kabupaten Gresik',
    'Kabupaten Pasuruan',
  ]),
  place('Banten', 12.4, 17, 1.2, 1.37, [
    'Kota Tangerang',
    'Kabupaten Tangerang',
    'Kota Tangerang Selatan',
    'Kota Cilegon',
  ]),
  place('Bali', 4.4, 9, 0.97, 0.38, ['Kabupaten Badung', 'Kota Denpasar', 'Kabupaten Gianyar']),
  place('Nusa Tenggara Barat', 5.6, 3, 0.84, 0.6, ['Kota Mataram', 'Kabupaten Lombok Barat']),
  place('Nusa Tenggara Timur', 5.6, 1.6, 0.78, 0.65, ['Kota Kupang', 'Kabupaten Manggarai Barat']),
  place('Kalimantan Barat', 5.6, 3, 0.91, 1.02, ['Kota Pontianak', 'Kabupaten Kubu Raya']),
  place('Kalimantan Tengah', 2.8, 2, 1.0, 0.84, [
    'Kota Palangka Raya',
    'Kabupaten Kotawaringin Timur',
  ]),
  place('Kalimantan Selatan', 4.2, 3, 0.99, 0.89, ['Kota Banjarmasin', 'Kota Banjarbaru']),
  place('Kalimantan Timur', 4, 6, 1.16, 1.1, [
    'Kota Balikpapan',
    'Kota Samarinda',
    'Kabupaten Kutai Kartanegara',
  ]),
  place('Kalimantan Utara', 0.7, 0.7, 1.05, 0.83, ['Kota Tarakan', 'Kabupaten Bulungan']),
  place('Sulawesi Utara', 2.7, 2.4, 1.08, 1.25, ['Kota Manado', 'Kota Bitung']),
  place('Sulawesi Tengah', 3.1, 3, 1.03, 0.64, ['Kota Palu', 'Kabupaten Morowali']),
  place('Sulawesi Selatan', 9.4, 6, 1.02, 0.9, [
    'Kota Makassar',
    'Kabupaten Gowa',
    'Kabupaten Maros',
  ]),
  place('Sulawesi Tenggara', 2.7, 1.8, 0.95, 0.66, ['Kota Kendari', 'Kabupaten Konawe']),
  place('Gorontalo', 1.2, 0.7, 0.9, 0.63, ['Kota Gorontalo', 'Kabupaten Gorontalo']),
  place('Sulawesi Barat', 1.5, 0.6, 0.87, 0.56, ['Kabupaten Mamuju', 'Kabupaten Polewali Mandar']),
  place('Maluku', 1.9, 0.8, 0.92, 1.28, ['Kota Ambon', 'Kabupaten Maluku Tengah']),
  place('Maluku Utara', 1.3, 1.4, 1.04, 0.86, ['Kota Ternate', 'Kabupaten Halmahera Tengah']),
  place('Papua', 1.05, 0.7, 1.1, 1.27, ['Kota Jayapura', 'Kabupaten Jayapura']),
  place('Papua Barat', 0.57, 0.5, 1.07, 0.98, ['Kabupaten Manokwari', 'Kabupaten Teluk Bintuni']),
  place('Papua Selatan', 0.53, 0.4, 1.06, 0.94, ['Kabupaten Merauke', 'Kabupaten Boven Digoel']),
  place('Papua Tengah', 1.45, 0.7, 1.15, 0.62, ['Kabupaten Nabire', 'Kabupaten Mimika']),
  place('Papua Pegunungan', 1.45, 0.3, 1.02, 0.34, ['Kabupaten Jayawijaya']),
  place('Papua Barat Daya', 0.62, 0.6, 1.06, 1.31, ['Kota Sorong', 'Kabupaten Sorong']),
]

/** The first districts of a list get the larger share. */
export const districtsOf = (place: Place): Weighted<string> =>
  place.districts.map((name, i) => [name, 1 / (i + 1.4)] as const)
