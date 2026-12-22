import { describe, expect, it } from 'vitest'
import type { FieldValue } from './dto.js'
import { nameKey } from './names.js'
import { editDistance, sameLetters, similarSpelling, suggestMerges } from './similar.js'

const list = (rows: Record<string, number>): FieldValue[] =>
  Object.entries(rows).map(([value, n]) => ({ value, rows: n }))

const groups = (rows: Record<string, number>) =>
  suggestMerges(list(rows)).map((s) => s.values.map((v) => v.value))

describe('edits between two texts', () => {
  it('counts a letter changed, added, left out or swapped as one', () => {
    expect(editDistance('tengah', 'tengah')).toBe(0)
    expect(editDistance('tengah', 'tenggah')).toBe(1)
    expect(editDistance('tengah', 'tngah')).toBe(1)
    expect(editDistance('tengah', 'tenagh')).toBe(1)
    expect(editDistance('banten', 'bantem')).toBe(1)
    expect(editDistance('', 'abc')).toBe(3)
    expect(editDistance('abc', '')).toBe(3)
    expect(editDistance('penuh', 'paruh')).toBe(2)
  })

  it('stops counting beyond the limit', () => {
    expect(editDistance('jawabarat', 'jawatimur', 2)).toBe(3)
    expect(editDistance('a', 'abcdef', 2)).toBe(3)
    expect(editDistance('sulawesiutara', 'sulawesiutra', 2)).toBe(1)
  })
})

describe('one key for one name', () => {
  it('leaves out capitals, spaces, punctuation and accents', () => {
    const key = nameKey('Jawa Tengah')
    expect(key).toBe('jawatengah')
    for (const text of [
      'JAWA TENGAH',
      'Jawa  Tengah',
      'jawa-tengah',
      'Jawa Tengah.',
      ' JAWA_TENGAH ',
    ]) {
      expect(nameKey(text), text).toBe(key)
    }
    expect(nameKey('Bekasí')).toBe(nameKey('Bekasi'))
  })

  it('writes short forms in full', () => {
    expect(nameKey('Kab. Bogor')).toBe(nameKey('Kabupaten Bogor'))
    expect(nameKey('Kec. Cibinong')).toBe(nameKey('KECAMATAN CIBINONG'))
    expect(nameKey('Kep. Riau')).toBe(nameKey('Kepulauan Riau'))
    expect(nameKey('Kota Adm. Jakarta Pusat')).toBe(nameKey('Kota Administrasi Jakarta Pusat'))
    expect(nameKey('Kab. Bogor')).not.toBe(nameKey('Kota Bogor'))
  })

  it('keeps figures apart and their signs', () => {
    expect(nameKey('1.11')).not.toBe(nameKey('11.1'))
    expect(nameKey('1.000')).not.toBe(nameKey('1000'))
    expect(nameKey('-5')).not.toBe(nameKey('5'))
    expect(nameKey('Usia 15 - 19')).toBe(nameKey('Usia 15-19'))
    expect(nameKey('SMA 1')).not.toBe(nameKey('SMA 11'))
  })

  it('is empty without letters or figures', () => {
    expect(nameKey('-')).toBe('')
    expect(nameKey('  ')).toBe('')
    expect(sameLetters('-', '--')).toBe(false)
    expect(sameLetters('JAWA TENGAH', 'Jawa Tengah')).toBe(true)
  })
})

describe('close spellings', () => {
  it('are found for slips inside long enough words', () => {
    const pairs = [
      ['Jawa Tengah', 'Jawa Tenggah'],
      ['Banten', 'Bantem'],
      ['Perempuan', 'Prempuan'],
      ['Kalimantan Timur', 'Kalimantan Tmur'],
      ['Sulawesi Selatan', 'Sulawesi Selatn'],
      ['SMA Negeri 1', 'SMA Negri 1'],
      ['Operator Produksi', 'Operatr Produksi'],
      ['Jawa Tenggah', 'JawaTengah'],
    ]
    for (const [a = '', b = ''] of pairs) expect(similarSpelling(a, b), `${a} / ${b}`).toBe(true)
  })

  it('are never found between names that mean something else', () => {
    const pairs = [
      ['SMA 1', 'SMA 2'],
      ['SMA Negeri 1', 'SMA Negeri 2'],
      ['Kelas II', 'Kelas III'],
      ['Golongan IV', 'Golongan V'],
      ['Kab. Bogor', 'Kota Bogor'],
      ['Kabupaten Malang', 'Kota Malang'],
      ['NTB', 'NTT'],
      ['Nusa Tenggara Barat', 'Nusa Tenggara Timur'],
      ['Aceh Tengah', 'Aceh Tenggara'],
      ['Lombok Barat', 'Lombok Utara'],
      ['Papua Barat', 'Papua Barat Daya'],
      ['Kab. Bandung', 'Kab. Bandung Barat'],
      ['Bogor', 'Kab. Bogor'],
      ['SMA', 'SMK'],
      ['Lulusan SMA', 'Lulusan SMK'],
      ['Kelompok A', 'Kelompok B'],
      ['Penuh Waktu', 'Paruh Waktu'],
      ['PT Maju Jaya', 'PT Maju Raya'],
      ['Kota Batu', 'Kota Baru'],
      ['Jawa Barat', 'Jawa Timur'],
      ['Bekerja', 'Tidak Bekerja'],
      ['Usia 15-19', 'Usia 15-29'],
      ['-5', '5'],
    ]
    for (const [a = '', b = ''] of pairs) expect(similarSpelling(a, b), `${a} / ${b}`).toBe(false)
  })
})

describe('suggestions', () => {
  it('bring together one name in capitals and in ordinary letters', () => {
    const found = suggestMerges(
      list({ 'JAWA BARAT': 200, 'JAWA TIMUR': 150, 'JAWA TENGAH': 120, 'Jawa Tengah': 30 }),
    )
    expect(found).toEqual([
      {
        values: [
          { value: 'JAWA TENGAH', rows: 120 },
          { value: 'Jawa Tengah', rows: 30 },
        ],
        into: 'JAWA TENGAH',
        reason: 'SAME_LETTERS',
        rows: 150,
      },
    ])
  })

  it('know the provinces by their short names in a column of provinces', () => {
    const found = suggestMerges(
      list({
        'Jawa Barat': 60,
        Jabar: 5,
        'Jawa Tengah': 50,
        Jateng: 10,
        'DKI Jakarta': 40,
        DKI: 5,
        Jakarta: 3,
        'Jawa Timur': 30,
        Jatim: 4,
        'DI Yogyakarta': 20,
        DIY: 4,
        'Daerah Istimewa Yogyakarta': 2,
        'Sulawesi Selatan': 12,
        Sulsel: 3,
        'Kalimantan Timur': 11,
        Kaltim: 2,
        'Nusa Tenggara Barat': 8,
        NTB: 7,
        NTT: 9,
        'Kep. Bangka Belitung': 6,
        Babel: 1,
        Bali: 25,
      }),
    )
    const by = new Map(found.map((s) => [s.into, s]))
    expect([...by.keys()].sort()).toEqual(
      [
        'DI Yogyakarta',
        'DKI Jakarta',
        'Jawa Barat',
        'Jawa Tengah',
        'Jawa Timur',
        'Kalimantan Timur',
        'Kepulauan Bangka Belitung',
        'Nusa Tenggara Barat',
        'Sulawesi Selatan',
      ].sort(),
    )
    expect(by.get('DKI Jakarta')?.values.map((v) => v.value)).toEqual([
      'DKI Jakarta',
      'DKI',
      'Jakarta',
    ])
    expect(by.get('DKI Jakarta')?.rows).toBe(48)
    expect(by.get('Nusa Tenggara Barat')?.values.map((v) => v.value)).toEqual([
      'Nusa Tenggara Barat',
      'NTB',
    ])
    expect(found.every((s) => s.reason === 'PROVINCE')).toBe(true)
    // Largest first.
    expect(found[0]?.into).toBe('Jawa Barat')
  })

  it('give the province its full name in the style of the column', () => {
    expect(suggestMerges(list({ 'JAWA TENGAH': 9, JATENG: 3, BALI: 4, RIAU: 2 }))[0]?.into).toBe(
      'JAWA TENGAH',
    )
    expect(suggestMerges(list({ JATENG: 9, 'Jawa Tengah': 3, BALI: 4, RIAU: 2 }))[0]?.into).toBe(
      'JAWA TENGAH',
    )
    // One spelling alone is nothing to merge.
    expect(suggestMerges(list({ JATENG: 9, 'JAWA TIMUR': 3, BALI: 4 }))).toEqual([])
    expect(
      suggestMerges(list({ 'JAWA TENGAH': 9, 'jawa tengah': 3, Bali: 4, Riau: 2 }))[0]?.into,
    ).toBe('Jawa Tengah')
  })

  it('leave short names of provinces alone outside a column of provinces', () => {
    expect(
      groups({
        'Kota Bandung': 10,
        'Kab. Bogor': 9,
        'Kota Bogor': 8,
        'Kota Malang': 5,
        'Kab. Malang': 4,
        Jogja: 3,
        Yogyakarta: 2,
      }),
    ).toEqual([])
  })

  it('bring close spellings to the name with the most rows', () => {
    const found = suggestMerges(
      list({
        'Operator Produksi': 50,
        'Operator Mesin': 30,
        'Teknisi Listrik': 20,
        'Operator Produksii': 2,
        'Teknisi Listrk': 2,
        'Operatr Produksi': 1,
      }),
    )
    expect(found.map((s) => [s.into, s.reason, s.values.map((v) => v.value)])).toEqual([
      [
        'Operator Produksi',
        'CLOSE',
        ['Operator Produksi', 'Operator Produksii', 'Operatr Produksi'],
      ],
      ['Teknisi Listrik', 'CLOSE', ['Teknisi Listrik', 'Teknisi Listrk']],
    ])
  })

  it('never chain one slip onto another', () => {
    // "Sentosi" is close to both, "Santosi" only to "Sentosi": it stays out.
    expect(groups({ Sentosa: 100, Sentosi: 10, Santosi: 5 })).toEqual([['Sentosa', 'Sentosi']])
    expect(groups({ Sentosa: 100, Santosi: 20, Sentosi: 10 })).toEqual([['Sentosa', 'Sentosi']])
  })

  it('keep numbered names and regencies and cities apart', () => {
    expect(groups({ 'SMA Negeri 1': 10, 'SMA Negeri 2': 8, 'SMA Negri 1': 2 })).toEqual([
      ['SMA Negeri 1', 'SMA Negri 1'],
    ])
    expect(groups({ 'Kab. Bogor': 10, 'Kota Bogor': 9, 'Kabupaten Bogor': 3 })).toEqual([
      ['Kab. Bogor', 'Kabupaten Bogor'],
    ])
    expect(groups({ 'Kelas I': 5, 'Kelas II': 5, 'Kelas III': 5, 'Kelas IV': 5 })).toEqual([])
  })

  it('propose a neat name in a column written normally', () => {
    expect(suggestMerges(list({ 'PT MAJU JAYA': 9, 'PT. Maju Jaya': 3 }))[0]?.into).toBe(
      'PT. Maju Jaya',
    )
    expect(
      suggestMerges(list({ 'pt maju jaya': 9, 'PT MAJU JAYA': 3, 'Lain Lain': 1 }))[0]?.into,
    ).toBe('PT Maju Jaya')
  })

  it('skip values without letters or figures and single values', () => {
    expect(groups({ '-': 5, '--': 3, '?': 2 })).toEqual([])
    expect(groups({ Bali: 5 })).toEqual([])
    expect(groups({})).toEqual([])
  })

  it('finish quickly for a few thousand values', () => {
    let seed = 7
    const next = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
      return seed
    }
    const word = () =>
      Array.from({ length: 4 + (next() % 7) }, () => String.fromCharCode(97 + (next() % 26))).join(
        '',
      )
    const many: FieldValue[] = Array.from({ length: 5000 }, (_, i) => ({
      value: `${word()} ${word()}`,
      rows: 1 + (i % 50),
    }))
    const started = performance.now()
    suggestMerges(many)
    expect(performance.now() - started).toBeLessThan(3000)
  })
})
