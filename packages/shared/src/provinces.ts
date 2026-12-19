/**
 * The 38 provinces with their codes (Kemendagri) and a place in a tile map: one equal square
 * per province, roughly where it lies. Small provinces stay as readable as large ones.
 */
export interface Province {
  code: string
  name: string
  /** Text inside the tile. */
  short: string
  col: number
  row: number
  /** Other spellings found in real data, already simplified by `provinceKey`. */
  aliases?: string[]
}

export const PROVINCE_COLUMNS = 14
export const PROVINCE_ROWS = 8

export const PROVINCES: Province[] = [
  {
    code: '11',
    name: 'Aceh',
    short: 'ACEH',
    col: 0,
    row: 0,
    aliases: ['NANGGROE ACEH DARUSSALAM', 'NAD'],
  },
  {
    code: '12',
    name: 'Sumatera Utara',
    short: 'SUMUT',
    col: 0,
    row: 1,
    aliases: ['SUMATRA UTARA'],
  },
  {
    code: '13',
    name: 'Sumatera Barat',
    short: 'SUMBAR',
    col: 0,
    row: 2,
    aliases: ['SUMATRA BARAT'],
  },
  { code: '14', name: 'Riau', short: 'RIAU', col: 1, row: 1 },
  { code: '15', name: 'Jambi', short: 'JAMBI', col: 1, row: 2 },
  {
    code: '16',
    name: 'Sumatera Selatan',
    short: 'SUMSEL',
    col: 2,
    row: 3,
    aliases: ['SUMATRA SELATAN'],
  },
  { code: '17', name: 'Bengkulu', short: 'BKL', col: 1, row: 3 },
  { code: '18', name: 'Lampung', short: 'LPG', col: 2, row: 4 },
  {
    code: '19',
    name: 'Kepulauan Bangka Belitung',
    short: 'BABEL',
    col: 3,
    row: 3,
    aliases: ['BANGKA BELITUNG', 'KEP BANGKA BELITUNG'],
  },
  { code: '21', name: 'Kepulauan Riau', short: 'KEPRI', col: 2, row: 1, aliases: ['KEP RIAU'] },
  {
    code: '31',
    name: 'DKI Jakarta',
    short: 'DKI',
    col: 4,
    row: 5,
    aliases: ['JAKARTA', 'DAERAH KHUSUS IBUKOTA JAKARTA', 'DAERAH KHUSUS JAKARTA', 'JAKARTA RAYA'],
  },
  { code: '32', name: 'Jawa Barat', short: 'JABAR', col: 4, row: 6 },
  { code: '33', name: 'Jawa Tengah', short: 'JATENG', col: 5, row: 6 },
  {
    code: '34',
    name: 'DI Yogyakarta',
    short: 'DIY',
    col: 5,
    row: 7,
    aliases: ['YOGYAKARTA', 'DAERAH ISTIMEWA YOGYAKARTA'],
  },
  { code: '35', name: 'Jawa Timur', short: 'JATIM', col: 6, row: 6 },
  { code: '36', name: 'Banten', short: 'BTN', col: 3, row: 5 },
  { code: '51', name: 'Bali', short: 'BALI', col: 7, row: 6 },
  { code: '52', name: 'Nusa Tenggara Barat', short: 'NTB', col: 8, row: 6 },
  { code: '53', name: 'Nusa Tenggara Timur', short: 'NTT', col: 9, row: 6 },
  { code: '61', name: 'Kalimantan Barat', short: 'KALBAR', col: 5, row: 2 },
  { code: '62', name: 'Kalimantan Tengah', short: 'KALTENG', col: 5, row: 3 },
  { code: '63', name: 'Kalimantan Selatan', short: 'KALSEL', col: 6, row: 3 },
  { code: '64', name: 'Kalimantan Timur', short: 'KALTIM', col: 6, row: 2 },
  { code: '65', name: 'Kalimantan Utara', short: 'KALTARA', col: 6, row: 1 },
  { code: '71', name: 'Sulawesi Utara', short: 'SULUT', col: 9, row: 1 },
  { code: '72', name: 'Sulawesi Tengah', short: 'SULTENG', col: 8, row: 2 },
  { code: '73', name: 'Sulawesi Selatan', short: 'SULSEL', col: 8, row: 4 },
  { code: '74', name: 'Sulawesi Tenggara', short: 'SULTRA', col: 9, row: 3 },
  { code: '75', name: 'Gorontalo', short: 'GTO', col: 8, row: 1 },
  { code: '76', name: 'Sulawesi Barat', short: 'SULBAR', col: 8, row: 3 },
  { code: '81', name: 'Maluku', short: 'MALUKU', col: 10, row: 3 },
  { code: '82', name: 'Maluku Utara', short: 'MALUT', col: 10, row: 2 },
  { code: '91', name: 'Papua', short: 'PAPUA', col: 13, row: 2 },
  { code: '92', name: 'Papua Barat', short: 'PB', col: 12, row: 2 },
  { code: '93', name: 'Papua Selatan', short: 'PS', col: 13, row: 4 },
  { code: '94', name: 'Papua Tengah', short: 'PT', col: 12, row: 3 },
  { code: '95', name: 'Papua Pegunungan', short: 'PP', col: 13, row: 3 },
  { code: '96', name: 'Papua Barat Daya', short: 'PBD', col: 11, row: 2 },
]

/** "Prov. Jawa  Barat" -> "JAWA BARAT" */
export const provinceKey = (text: string) =>
  text
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/^\s*(PROVINSI|PROV|PROPINSI)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()

const byKey = new Map<string, Province>()
for (const province of PROVINCES) {
  byKey.set(province.code, province)
  byKey.set(provinceKey(province.name), province)
  for (const alias of province.aliases ?? []) byKey.set(alias, province)
}

/** The province a name or code in the data means, or null (abroad, unknown, misspelt). */
export const findProvince = (text: string | null | undefined): Province | null =>
  text ? (byKey.get(provinceKey(text)) ?? null) : null
