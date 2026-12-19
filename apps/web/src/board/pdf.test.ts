import { describe, expect, it } from 'vitest'
import { buildPdf, pageBox } from './pdf'

const text = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('')

describe('buildPdf', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
  const bytes = buildPdf(
    [
      { jpeg, width: 2880, height: 1800 },
      { jpeg, width: 2880, height: 5000 },
    ],
    { title: 'Kinerja “Pasar Kerja”', locale: 'id', created: new Date('2026-12-19T01:02:03Z') },
  )
  const file = text(bytes)

  it('starts every object exactly where the table says', () => {
    const table = Number(/startxref\n(\d+)\n%%EOF/.exec(file)?.[1])
    expect(file.slice(table, table + 4)).toBe('xref')
    const entries = [...file.slice(table).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]))
    expect(entries).toHaveLength(9)
    entries.forEach((at, i) => expect(file.slice(at).startsWith(`${i + 1} 0 obj\n`)).toBe(true))
  })

  it('says how many bytes each picture has', () => {
    const picture = /\/Width 2880 \/Height 1800 .*?\/Length (\d+) >>\nstream\n/s.exec(file)
    expect(Number(picture?.[1])).toBe(jpeg.length)
    const at = (picture?.index ?? 0) + (picture?.[0].length ?? 0)
    expect([...bytes.slice(at, at + 4)]).toEqual([...jpeg])
  })

  it('keeps the title readable for every alphabet', () => {
    expect(file).toContain('/Title <FEFF004B0069006E0065')
    expect(file).toContain('/CreationDate (D:20261219010203Z)')
  })
})

describe('pageBox', () => {
  it('lies down for a wide picture and stands up for a long one', () => {
    expect(pageBox(1600, 900).width).toBeGreaterThan(pageBox(1600, 900).height)
    expect(pageBox(1600, 3000).height).toBeGreaterThan(pageBox(1600, 3000).width)
  })

  it('keeps the picture inside the page', () => {
    for (const [w, h] of [
      [1440, 400],
      [1440, 1500],
      [1440, 9000],
    ] as const) {
      const { width, height, picture } = pageBox(w, h)
      expect(picture.x).toBeGreaterThanOrEqual(0)
      expect(picture.y).toBeGreaterThanOrEqual(0)
      expect(picture.x + picture.width).toBeLessThanOrEqual(width)
      expect(picture.y + picture.height).toBeLessThanOrEqual(height)
    }
  })
})
