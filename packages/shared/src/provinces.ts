/**
 * The 38 provinces with their codes (Kemendagri) and a place in a tile map: one equal square
 * per province, roughly where it lies. Small provinces stay as readable as large ones.
 */
export interface Province {
  code: string
  name: string
  /** Text inside the tile: the usual short name, or capitals where only initials are used. */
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
    short: 'Aceh',
    col: 0,
    row: 0,
    aliases: ['NANGGROE ACEH DARUSSALAM', 'NAD', 'DAERAH ISTIMEWA ACEH', 'DI ACEH'],
  },
  {
    code: '12',
    name: 'Sumatera Utara',
    short: 'Sumut',
    col: 0,
    row: 1,
    aliases: ['SUMATRA UTARA', 'SUMUT'],
  },
  {
    code: '13',
    name: 'Sumatera Barat',
    short: 'Sumbar',
    col: 0,
    row: 2,
    aliases: ['SUMATRA BARAT', 'SUMBAR'],
  },
  { code: '14', name: 'Riau', short: 'Riau', col: 1, row: 1 },
  { code: '15', name: 'Jambi', short: 'Jambi', col: 1, row: 2 },
  {
    code: '16',
    name: 'Sumatera Selatan',
    short: 'Sumsel',
    col: 2,
    row: 3,
    aliases: ['SUMATRA SELATAN', 'SUMSEL'],
  },
  { code: '17', name: 'Bengkulu', short: 'BKL', col: 1, row: 3 },
  { code: '18', name: 'Lampung', short: 'LPG', col: 2, row: 4 },
  {
    code: '19',
    name: 'Kepulauan Bangka Belitung',
    short: 'Babel',
    col: 3,
    row: 3,
    aliases: ['BANGKA BELITUNG', 'KEP BANGKA BELITUNG', 'BABEL', 'KEP BABEL'],
  },
  {
    code: '21',
    name: 'Kepulauan Riau',
    short: 'Kepri',
    col: 2,
    row: 1,
    aliases: ['KEP RIAU', 'KEPRI'],
  },
  {
    code: '31',
    name: 'DKI Jakarta',
    short: 'DKI',
    col: 4,
    row: 5,
    aliases: [
      'JAKARTA',
      'DKI',
      'DAERAH KHUSUS IBUKOTA JAKARTA',
      'DAERAH KHUSUS JAKARTA',
      'JAKARTA RAYA',
    ],
  },
  { code: '32', name: 'Jawa Barat', short: 'Jabar', col: 4, row: 6, aliases: ['JABAR'] },
  { code: '33', name: 'Jawa Tengah', short: 'Jateng', col: 5, row: 6, aliases: ['JATENG'] },
  {
    code: '34',
    name: 'DI Yogyakarta',
    short: 'DIY',
    col: 5,
    row: 7,
    aliases: [
      'YOGYAKARTA',
      'DIY',
      'DAERAH ISTIMEWA YOGYAKARTA',
      'JOGJAKARTA',
      'DI JOGJAKARTA',
      'JOGJA',
      'YOGYA',
    ],
  },
  { code: '35', name: 'Jawa Timur', short: 'Jatim', col: 6, row: 6, aliases: ['JATIM'] },
  { code: '36', name: 'Banten', short: 'Banten', col: 3, row: 5 },
  { code: '51', name: 'Bali', short: 'Bali', col: 7, row: 6 },
  {
    code: '52',
    name: 'Nusa Tenggara Barat',
    short: 'NTB',
    col: 8,
    row: 6,
    aliases: ['NTB', 'NUSATENGGARA BARAT'],
  },
  {
    code: '53',
    name: 'Nusa Tenggara Timur',
    short: 'NTT',
    col: 9,
    row: 6,
    aliases: ['NTT', 'NUSATENGGARA TIMUR'],
  },
  { code: '61', name: 'Kalimantan Barat', short: 'Kalbar', col: 5, row: 2, aliases: ['KALBAR'] },
  {
    code: '62',
    name: 'Kalimantan Tengah',
    short: 'Kalteng',
    col: 5,
    row: 3,
    aliases: ['KALTENG'],
  },
  {
    code: '63',
    name: 'Kalimantan Selatan',
    short: 'Kalsel',
    col: 6,
    row: 3,
    aliases: ['KALSEL'],
  },
  { code: '64', name: 'Kalimantan Timur', short: 'Kaltim', col: 6, row: 2, aliases: ['KALTIM'] },
  {
    code: '65',
    name: 'Kalimantan Utara',
    short: 'Kaltara',
    col: 6,
    row: 1,
    aliases: ['KALTARA'],
  },
  { code: '71', name: 'Sulawesi Utara', short: 'Sulut', col: 9, row: 1, aliases: ['SULUT'] },
  {
    code: '72',
    name: 'Sulawesi Tengah',
    short: 'Sulteng',
    col: 8,
    row: 2,
    aliases: ['SULTENG'],
  },
  {
    code: '73',
    name: 'Sulawesi Selatan',
    short: 'Sulsel',
    col: 8,
    row: 4,
    aliases: ['SULSEL'],
  },
  {
    code: '74',
    name: 'Sulawesi Tenggara',
    short: 'Sultra',
    col: 9,
    row: 3,
    aliases: ['SULTRA'],
  },
  { code: '75', name: 'Gorontalo', short: 'GTO', col: 8, row: 1 },
  { code: '76', name: 'Sulawesi Barat', short: 'Sulbar', col: 8, row: 3, aliases: ['SULBAR'] },
  { code: '81', name: 'Maluku', short: 'Maluku', col: 10, row: 3 },
  { code: '82', name: 'Maluku Utara', short: 'Malut', col: 10, row: 2, aliases: ['MALUT'] },
  // Irian Jaya is the name these provinces had until 2002; older files still use it.
  { code: '91', name: 'Papua', short: 'Papua', col: 13, row: 2, aliases: ['IRIAN JAYA'] },
  {
    code: '92',
    name: 'Papua Barat',
    short: 'Pabar',
    col: 12,
    row: 2,
    aliases: ['PABAR', 'IRIAN JAYA BARAT'],
  },
  { code: '93', name: 'Papua Selatan', short: 'Pasel', col: 13, row: 4 },
  { code: '94', name: 'Papua Tengah', short: 'Papteng', col: 12, row: 3 },
  { code: '95', name: 'Papua Pegunungan', short: 'Papeg', col: 13, row: 3 },
  { code: '96', name: 'Papua Barat Daya', short: 'PBD', col: 11, row: 2, aliases: ['PBD'] },
]

/** "Prov. Jawa  Barat" -> "JAWA BARAT" */
export const provinceKey = (text: string) =>
  text
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/^\s*(PROVINSI|PROV|PROPINSI)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    // "D.I. Yogyakarta" and "D.K.I. Jakarta": initials written apart are one word.
    .replace(/\b([A-Z]) (?=[A-Z]\b)/g, '$1')

const byKey = new Map<string, Province>()
for (const province of PROVINCES) {
  byKey.set(province.code, province)
  byKey.set(provinceKey(province.name), province)
  for (const alias of province.aliases ?? []) byKey.set(alias, province)
}

/** The province a name or code in the data means, or null (abroad, unknown, misspelt). */
export const findProvince = (text: string | null | undefined): Province | null =>
  text ? (byKey.get(provinceKey(text)) ?? null) : null
