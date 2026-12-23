import { describe, expect, it } from 'vitest'
import {
  guessMapLevel,
  looksLikeRegency,
  regencyCode,
  regencyFinder,
  regencyKind,
  regencyName,
  type Regency,
} from './regencies.js'

/** A few units as the border file names them; the whole list comes with the map. */
const UNITS: Regency[] = [
  { code: '12.12', name: 'Toba', province: '12' },
  { code: '16.12', name: 'Penukal Abab Lematang Ilir', province: '16' },
  { code: '19.71', name: 'Kota Pangkal Pinang', province: '19' },
  { code: '31.01', name: 'Administrasi Kepulauan Seribu', province: '31' },
  { code: '31.71', name: 'Kota Administrasi Jakarta Pusat', province: '31' },
  { code: '32.01', name: 'Bogor', province: '32' },
  { code: '32.04', name: 'Bandung', province: '32' },
  { code: '32.71', name: 'Kota Bogor', province: '32' },
  { code: '32.73', name: 'Kota Bandung', province: '32' },
  { code: '33.72', name: 'Kota Surakarta', province: '33' },
  { code: '61.02', name: 'Mempawah', province: '61' },
  { code: '61.71', name: 'Kota Pontianak', province: '61' },
  { code: '62.71', name: 'Kota Palangkaraya', province: '62' },
  { code: '63.02', name: 'Kotabaru', province: '63' },
  { code: '71.09', name: 'Kep. Siau Tagulandang Biaro', province: '71' },
  { code: '71.74', name: 'Kota Kotamobagu', province: '71' },
  { code: '72.04', name: 'Toli-Toli', province: '72' },
  { code: '73.10', name: 'Pangkajene Dan Kepulauan', province: '73' },
  { code: '74.72', name: 'Kota Bau Bau', province: '74' },
  { code: '75.01', name: 'Gorontalo', province: '75' },
  { code: '75.71', name: 'Kota Gorontalo', province: '75' },
  { code: '81.03', name: 'Kepulauan Tanimbar', province: '81' },
]
const find = regencyFinder(UNITS)
const codeOf = (text: string | null) => find(text)?.code ?? null

describe('finding a regency or city', () => {
  it('reads every way of writing a regency', () => {
    for (const text of [
      'Bogor',
      'BOGOR',
      'Kab. Bogor',
      'KAB BOGOR',
      'KAB.BOGOR',
      'Kabupaten Bogor',
      '  kabupaten   bogor. ',
      'Kab. Bogor (Kab.)',
    ]) {
      expect(codeOf(text), text).toBe('32.01')
    }
  })

  it('reads every way of writing a city', () => {
    for (const text of [
      'Kota Bogor',
      'KOTA BOGOR',
      'kota  bogor',
      'Kotamadya Bogor',
      'Kodya Bogor',
    ]) {
      expect(codeOf(text), text).toBe('32.71')
    }
  })

  it('reads the administrative cities and regency of Jakarta', () => {
    for (const text of [
      'Kota Adm. Jakarta Pusat',
      'KOTA ADMINISTRASI JAKARTA PUSAT',
      'Kota Jakarta Pusat',
      'Jakarta Pusat',
    ]) {
      expect(codeOf(text), text).toBe('31.71')
    }
    for (const text of [
      'Kab. Adm. Kepulauan Seribu',
      'Kabupaten Administrasi Kepulauan Seribu',
      'Kab. Kep. Seribu',
      'Kepulauan Seribu',
    ]) {
      expect(codeOf(text), text).toBe('31.01')
    }
  })

  it('takes a name without Kab. or Kota as the regency, and as the city when only that exists', () => {
    expect(codeOf('Bandung')).toBe('32.04')
    expect(codeOf('Kota Bandung')).toBe('32.73')
    expect(codeOf('Gorontalo')).toBe('75.01')
    expect(codeOf('Kota Gorontalo')).toBe('75.71')
    expect(codeOf('Pontianak')).toBe('61.71')
    expect(codeOf('Surakarta')).toBe('33.72')
  })

  it('tells "Kota" in front from a name that starts with Kota', () => {
    expect(codeOf('Kotabaru')).toBe('63.02')
    expect(codeOf('Kab. Kotabaru')).toBe('63.02')
    // Written apart, it is still the regency, as no city is called "Baru".
    expect(codeOf('Kota Baru')).toBe('63.02')
    expect(codeOf('Kota Kotamobagu')).toBe('71.74')
    expect(codeOf('Kotamobagu')).toBe('71.74')
  })

  it('ignores spaces, hyphens and dots inside names', () => {
    expect(codeOf('Kota Pangkalpinang')).toBe('19.71')
    expect(codeOf('Kota Palangka Raya')).toBe('62.71')
    expect(codeOf('Kab. Tolitoli')).toBe('72.04')
    expect(codeOf('Kota Baubau')).toBe('74.72')
    expect(codeOf('Kota Bau-Bau')).toBe('74.72')
    expect(codeOf('Kabupaten Kepulauan Siau Tagulandang Biaro')).toBe('71.09')
    expect(codeOf('Kab. Pangkajene dan Kepulauan')).toBe('73.10')
  })

  it('knows older names and the usual short names', () => {
    expect(codeOf('Kab. Toba Samosir')).toBe('12.12')
    expect(codeOf('Toba Samosir')).toBe('12.12')
    expect(codeOf('Maluku Tenggara Barat')).toBe('81.03')
    expect(codeOf('Kab. PALI')).toBe('16.12')
    expect(codeOf('Sitaro')).toBe('71.09')
    expect(codeOf('Kab. Pangkep')).toBe('73.10')
    expect(codeOf('Kota Solo')).toBe('33.72')
    // The old regency of Pontianak is Mempawah now; Pontianak alone is the city.
    expect(codeOf('Kabupaten Pontianak')).toBe('61.02')
    expect(codeOf('Pontianak')).toBe('61.71')
  })

  it('reads the Kemendagri code with or without its dot', () => {
    expect(codeOf('32.01')).toBe('32.01')
    expect(codeOf('3201')).toBe('32.01')
    expect(codeOf(' 32.71 ')).toBe('32.71')
    expect(codeOf('32.99')).toBeNull()
    expect(codeOf('32')).toBeNull()
    expect(codeOf('32.01.01')).toBeNull()
  })

  it('finds nothing for other names, empty values and the wrong kind', () => {
    for (const text of ['Jakarta', 'Bogor Raya', 'Kab.', 'Kota', '', null, 'Kab. Jakarta Pusat']) {
      expect(codeOf(text), String(text)).toBeNull()
    }
  })
})

describe('names and codes of regencies', () => {
  it('writes "Kabupaten" before a regency and leaves a city as it is', () => {
    expect(regencyName({ name: 'Bogor' })).toBe('Kabupaten Bogor')
    expect(regencyName({ name: 'Kota Bogor' })).toBe('Kota Bogor')
    expect(regencyName({ name: 'Kotabaru' })).toBe('Kabupaten Kotabaru')
    expect(regencyName({ name: 'Administrasi Kepulauan Seribu' })).toBe(
      'Kabupaten Administrasi Kepulauan Seribu',
    )
    expect(regencyName({ name: 'Kota Administrasi Jakarta Pusat' })).toBe(
      'Kota Administrasi Jakarta Pusat',
    )
    expect(regencyName({ name: 'Kep. Siau Tagulandang Biaro' })).toBe(
      'Kabupaten Kepulauan Siau Tagulandang Biaro',
    )
    expect(regencyName({ name: 'Pangkajene Dan Kepulauan' })).toBe(
      'Kabupaten Pangkajene dan Kepulauan',
    )
  })

  it('tells a city by "Kota" in front', () => {
    expect(regencyKind({ name: 'Kota Bogor' })).toBe('CITY')
    expect(regencyKind({ name: 'Kotabaru' })).toBe('REGENCY')
    expect(regencyKind({ name: 'Kotawaringin Barat' })).toBe('REGENCY')
  })

  it('reads a code', () => {
    expect(regencyCode('3201')).toBe('32.01')
    expect(regencyCode('32 01')).toBe('32.01')
    expect(regencyCode('320')).toBeNull()
    expect(regencyCode('Bogor')).toBeNull()
  })
})

describe('provinces or regencies', () => {
  it('sees regencies and cities by Kab., Kota or a code', () => {
    for (const text of ['Kab. Bogor', 'KOTA BANDUNG', 'Kota Adm. Jakarta Pusat', '32.01', '3273']) {
      expect(looksLikeRegency(text), text).toBe(true)
    }
    for (const text of ['Bogor', 'Jawa Barat', '32', 'Kotabaru', 'Kab.', '', null]) {
      expect(looksLikeRegency(text), String(text)).toBe(false)
    }
  })

  it('chooses regencies when more values are written as one than name a province', () => {
    expect(guessMapLevel(['Kab. Bogor', 'Kota Bandung', 'Jawa Barat'])).toBe('REGENCY')
    expect(guessMapLevel(['3201', '3273', null])).toBe('REGENCY')
    expect(guessMapLevel(['Jawa Barat', 'DKI Jakarta', 'Kota Bogor'])).toBe('PROVINCE')
    expect(guessMapLevel(['Jawa Barat', 'Kab. Bogor'])).toBe('PROVINCE')
  })

  it('stays with provinces for names it cannot tell, and for no values at all', () => {
    expect(guessMapLevel(['Bogor', 'Bandung'])).toBe('PROVINCE')
    expect(guessMapLevel([])).toBe('PROVINCE')
    expect(guessMapLevel(['Gorontalo', 'Aceh'])).toBe('PROVINCE')
  })
})
