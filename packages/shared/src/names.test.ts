import { describe, expect, it } from 'vitest'
import { fieldKey, fieldLabel, tidyName } from './names.js'

describe('names of columns', () => {
  it('become stable keys, each used once', () => {
    const taken = new Set<string>()
    const keys = ['Jumlah Orang (Laki-laki)', 'Jumlah Orang (Laki laki)', '2026', 'Année', '***']
    expect(keys.map((name) => fieldKey(name, taken))).toEqual([
      'jumlah_orang_laki_laki',
      'jumlah_orang_laki_laki_2',
      'kolom_2026',
      'annee',
      'kolom',
    ])
  })

  it('become labels people can read', () => {
    expect(
      ['jumlah_orang', 'kode_kbji', 'tanggalTutup', 'LOWONGAN', 'lowongan_per_provinsi'].map(
        fieldLabel,
      ),
    ).toEqual(['Jumlah Orang', 'Kode KBJI', 'Tanggal Tutup', 'Lowongan', 'Lowongan per Provinsi'])
  })

  it('keep headings that people typed', () => {
    expect(fieldLabel('  Jumlah   lowongan (orang) ')).toBe('Jumlah lowongan (orang)')
    expect(fieldLabel('Jenis Kelamin')).toBe('Jenis Kelamin')
  })
})

describe('values in capitals', () => {
  it('become names, with abbreviations and small words as they should be', () => {
    const values = {
      'DKI JAKARTA': 'DKI Jakarta',
      'DI YOGYAKARTA': 'DI Yogyakarta',
      'PROV. JAWA BARAT': 'Jawa Barat',
      'KEPULAUAN BANGKA BELITUNG': 'Kepulauan Bangka Belitung',
      'KAB. BOGOR': 'Kab. Bogor',
      'LAKI-LAKI': 'Laki-Laki',
      'SMA/SMK SEDERAJAT': 'SMA/SMK Sederajat',
      'DIPLOMA III (D3)': 'Diploma III (D3)',
      'PT. MAJU DAN JAYA': 'PT. Maju dan Jaya',
      'jawa barat': 'Jawa Barat',
      // Initials with full stops used to come out small ("d.i. Yogyakarta").
      'D.I. Yogyakarta': 'DI Yogyakarta',
      'D.K.I. JAKARTA': 'DKI Jakarta',
      'P.T. MAJU JAYA': 'P.T. Maju Jaya',
      'IR. BUDI, S.KOM.': 'Ir. Budi, S.Kom.',
      '2026': '2026',
      '': '',
    }
    for (const [from, to] of Object.entries(values)) expect(tidyName(from), from).toBe(to)
  })
})
