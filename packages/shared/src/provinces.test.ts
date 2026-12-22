import { describe, expect, it } from 'vitest'
import { findProvince, PROVINCES, provinceKey } from './provinces.js'

describe('provinces', () => {
  it('write every other spelling the way it is looked up', () => {
    for (const province of PROVINCES) {
      for (const alias of province.aliases ?? []) expect(provinceKey(alias), alias).toBe(alias)
    }
  })

  it('give every spelling to one province only', () => {
    const owner = new Map<string, string>()
    for (const province of PROVINCES) {
      const keys = [province.code, provinceKey(province.name), ...(province.aliases ?? [])]
      for (const key of keys) {
        expect(owner.get(key) ?? province.code, key).toBe(province.code)
        owner.set(key, province.code)
      }
    }
  })

  it('know the usual short names', () => {
    const names: Record<string, string> = {
      Jateng: 'Jawa Tengah',
      JATIM: 'Jawa Timur',
      'jabar ': 'Jawa Barat',
      DKI: 'DKI Jakarta',
      Jakarta: 'DKI Jakarta',
      'D.K.I. Jakarta': 'DKI Jakarta',
      DIY: 'DI Yogyakarta',
      'D.I. Yogyakarta': 'DI Yogyakarta',
      'Daerah Istimewa Yogyakarta': 'DI Yogyakarta',
      Jogja: 'DI Yogyakarta',
      Babel: 'Kepulauan Bangka Belitung',
      'Bangka Belitung': 'Kepulauan Bangka Belitung',
      'Kep. Bangka Belitung': 'Kepulauan Bangka Belitung',
      Kepri: 'Kepulauan Riau',
      NTB: 'Nusa Tenggara Barat',
      NTT: 'Nusa Tenggara Timur',
      Kaltim: 'Kalimantan Timur',
      Kaltara: 'Kalimantan Utara',
      Sulsel: 'Sulawesi Selatan',
      Sultra: 'Sulawesi Tenggara',
      Sumut: 'Sumatera Utara',
      'Prov. Jawa Tengah': 'Jawa Tengah',
      'Provinsi Sumatra Barat': 'Sumatera Barat',
      'Irian Jaya': 'Papua',
      PBD: 'Papua Barat Daya',
      'Nanggroe Aceh Darussalam': 'Aceh',
      '33': 'Jawa Tengah',
    }
    for (const [text, name] of Object.entries(names))
      expect(findProvince(text)?.name, text).toBe(name)
  })

  it('leave other names alone', () => {
    for (const text of ['Bogor', 'Kota Yogyakarta', 'Luar Negeri', 'Jawa', 'BKL', 'GTO', '']) {
      expect(findProvince(text), text).toBeNull()
    }
  })
})
