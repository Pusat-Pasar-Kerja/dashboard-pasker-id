import { buildXlsx, buildZip } from '@dashboard/shared'
import type { Context } from 'hono'
import { describe, expect, it } from 'vitest'
import { clientIp } from '../src/auth/sessions.js'
import { readDataFile } from '../src/data/raw.js'
import { shape } from '../src/data/refresh.js'
import { openWorkbook, type SheetCell } from '../src/data/xlsx.js'
import { TableStore } from '../src/engine/store.js'
import type { PrivateStorage } from '../src/files/storage.js'
import { Budget } from '../src/lib/budget.js'
import { isListedHost } from '../src/routes/public.js'
import type { AppEnv } from '../src/types.js'

/** What keeps one visitor, one file or one question from taking the whole server. */
describe('working time per address', () => {
  it('lets an address go on until its time is used, and again a minute later', () => {
    let now = 1_000_000
    const budget = new Budget(1000, 60_000, () => now)
    budget.spend('a', 600)
    expect(budget.wait('a')).toBe(0)
    budget.spend('a', 600)
    expect(budget.wait('a')).toBe(60)
    now += 45_000
    expect(budget.wait('a')).toBe(15)
    // Nobody else has to wait for it.
    expect(budget.wait('b')).toBe(0)
    now += 15_000
    expect(budget.wait('a')).toBe(0)
    budget.spend('a', 100)
    expect(budget.wait('a')).toBe(0)
  })

  it('forgets addresses that are long gone', () => {
    let now = 0
    const budget = new Budget(10, 60_000, () => now)
    for (let i = 0; i < 5000; i += 1) budget.spend(`lama ${i}`, 20)
    now = 70_000
    budget.spend('baru', 20)
    expect((budget as unknown as { spent: Map<string, unknown> }).spent.size).toBe(1)
  })
})

describe('answers kept in memory', () => {
  const store = (maxBytes: number) => new TableStore({} as PrivateStorage, 1000, maxBytes)

  it('works a question out once, also for those who ask at the same moment', async () => {
    const answers = store(10_000)
    let times = 0
    const make = async () => {
      times += 1
      await new Promise((done) => setTimeout(done, 5))
      return times
    }
    const both = [answers.answer('a', make), answers.answer('a', make)]
    expect(answers.knows('a')).toBe(true)
    expect(await Promise.all(both)).toEqual([1, 1])
    expect(await answers.answer('a', make)).toBe(1)
    answers.forgetDerived()
    expect(answers.knows('a')).toBe(false)
    expect(await answers.answer('a', make)).toBe(2)
  })

  it('counts size, not number, and lets the oldest go first', async () => {
    const answers = store(1000)
    const keep = (key: string, bytes: number) =>
      answers.answer(
        key,
        () => Promise.resolve(key),
        () => bytes,
      )
    await keep('a', 400)
    await keep('b', 400)
    await keep('a', 400) // used again, so b is the oldest now
    await keep('c', 400)
    expect(['a', 'b', 'c'].map((key) => answers.knows(key))).toEqual([true, false, true])
    await keep('d', 5000)
    expect(answers.knows('d')).toBe(false)
    expect(answers.usedBytes).toBe(0)
  })

  it('does not remember a failure', async () => {
    const answers = store(1000)
    await expect(answers.answer('a', () => Promise.reject(new Error('rusak')))).rejects.toThrow()
    expect(await answers.answer('a', () => Promise.resolve(1))).toBe(1)
  })
})

describe('websites that show our iframes', () => {
  it('recognises the ones on the list', () => {
    const origins = ['https://contoh.go.id', 'https://*.contoh.id', 'http://127.0.0.1:5183/x']
    expect(isListedHost('contoh.go.id', origins)).toBe(true)
    expect(isListedHost('berita.contoh.id', origins)).toBe(true)
    expect(isListedHost('127.0.0.1', origins)).toBe(true)
    for (const host of ['contoh.id', 'jahatcontoh.id', 'contoh.go.id.jahat.test', '']) {
      expect(isListedHost(host, origins), host).toBe(false)
    }
  })
})

describe('the address of a visitor', () => {
  const from = (header: string | undefined, hops?: number) =>
    clientIp({
      req: { header: () => header },
      get: () => hops,
      env: {},
    } as unknown as Context<AppEnv>)

  it('is what the last trusted proxy saw, never what the visitor claims', () => {
    expect(from('203.0.113.9')).toBe('203.0.113.9')
    expect(from('10.9.9.9, 203.0.113.9')).toBe('203.0.113.9')
    expect(from('10.9.9.9, 203.0.113.9, 198.51.100.1', 2)).toBe('203.0.113.9')
    // Fewer entries than proxies: the first one is the best there is.
    expect(from('203.0.113.9', 2)).toBe('203.0.113.9')
  })
})

describe('Excel files', () => {
  const read = (bytes: Uint8Array, sheet: string) => {
    const rows: SheetCell[][] = []
    openWorkbook(Buffer.from(bytes)).read(sheet, (cells) => {
      rows.push([...cells])
    })
    return rows
  }
  /** A workbook written by hand: one sheet, and texts that cells point at. */
  const handmade = (sheet: string, strings = '', styles = '') => {
    const text = new TextEncoder()
    const file = (name: string, content: string) => ({ name, data: text.encode(content) })
    return buildZip([
      file('[Content_Types].xml', '<Types/>'),
      file(
        'xl/workbook.xml',
        '<workbook><sheets><sheet name="Data" sheetId="1" r:id="r1"/></sheets></workbook>',
      ),
      file(
        'xl/_rels/workbook.xml.rels',
        '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
      ),
      file('xl/sharedStrings.xml', strings),
      file('xl/styles.xml', styles),
      file('xl/worksheets/sheet1.xml', sheet),
    ])
  }

  it('reads what the website writes itself', () => {
    const book = buildXlsx([
      { name: 'Data', header: ['Kota', 'Jumlah'], rows: [['Bandung & Cimahi', 12.5]] },
    ])
    expect(read(book, 'Data')).toEqual([
      ['Kota', 'Jumlah'],
      ['Bandung & Cimahi', 12.5],
    ])
  })

  it('reads shared, rich and inline texts, dates, prefixes and gaps', () => {
    const book = handmade(
      `<x:worksheet><x:sheetData>
        <x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="C1" t="s"><x:v>1</x:v></x:c></x:row>
        <x:row r="3"><x:c r="A3" s="1"><x:v>46000</x:v></x:c>
          <x:c r="B3" t="inlineStr"><x:is><x:t>tiga &lt; empat</x:t></x:is></x:c>
          <x:c r="C3" t="b"><x:v>1</x:v></x:c><x:c r="D3"/></x:row>
      </x:sheetData></x:worksheet>`,
      '<sst><si><t xml:space="preserve">Tanggal</t></si><si><r><t>Catatan</t></r><r><t> Uji</t></r><rPh><t>x</t></rPh></si><si/></sst>',
      '<styleSheet><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"><alignment/></xf></cellXfs></styleSheet>',
    )
    const rows = read(book, 'Data')
    expect(rows[0]?.[0]).toBe('Tanggal')
    expect(rows[0]?.[2]).toBe('Catatan Uji')
    expect(rows[2]).toEqual(['2025-12-09', 'tiga < empat', 'TRUE'])
  })

  it('is done quickly with a file made to keep it busy', () => {
    const many = (text: string) => text.repeat(Math.ceil(3_000_000 / text.length))
    const started = performance.now()
    for (const [sheet, strings, styles] of [
      ['<sheetData/>', many('<si>'), ''],
      ['<sheetData/>', `<si>${many('<t>')}</si>`, ''],
      ['<sheetData/>', `<si>${many('<rPh>')}</si>`, ''],
      ['<sheetData/>', many('<si '), many('<cellXfs>')],
      [`<sheetData><row><c>${many('<v>')}`, '', ''],
      [`<sheetData><row>${many('<c ')}`, '', ''],
    ] as const) {
      read(handmade(sheet, strings, styles), 'Data')
    }
    expect(performance.now() - started).toBeLessThan(4000)
  })
})

describe('very long cells', () => {
  it('are read at once, also without spaces', () => {
    const long = 'a'.repeat(160_000)
    const csv = Buffer.from(`Isi;Jumlah\n${long};1\n${long}@${long};2\n`, 'utf8')
    const started = performance.now()
    const { raw } = readDataFile(csv, 'csv', {})
    const { table } = shape(
      { fields: new Map(), prep_steps: [], is_people: false, people_field_key: null },
      raw,
    )
    expect(table.rows).toBe(2)
    expect(performance.now() - started).toBeLessThan(2000)
  })
})
