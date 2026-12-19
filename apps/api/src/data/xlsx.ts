import { posix } from 'node:path'
import { checkOfficePackage, extractZipEntry, readZipEntries } from '../files/zip.js'

/**
 * Reads the values of an Excel file: shared and inline text, numbers, dates and the saved
 * results of formulas (formulas themselves are never run). It scans the sheet instead of
 * building a document tree, so a large sheet does not fill the memory.
 */
export class WorkbookError extends Error {}

export interface SheetInfo {
  name: string
  rows: number
}

/** Numbers stay numbers, so 1.234 is never mistaken for Indonesian 1.234. */
export type SheetCell = string | number

/**
 * A row of a sheet. Of cells merged downwards only the first holds the value, but "Aceh" beside
 * three rows belongs to all three: texts are repeated. Numbers are only handed over in `held`,
 * by column, since an amount merged over three rows may not be counted three times.
 */
type OnSheetRow = (cells: SheetCell[], row: number, held: [number, number][]) => boolean | void

export interface Workbook {
  sheets: SheetInfo[]
  /** Calls back with every row, empty ones included, until it answers false. */
  read(sheet: string, onRow: OnSheetRow): void
}

const MAX_COLUMNS = 300
const MAX_MERGES = 200_000
const BUILTIN_DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57])

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (text: string) =>
  text.includes('&')
    ? text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name: string) => {
        if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? all
        const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1))
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
      })
    : text

const attribute = (tag: string, name: string): string | null => {
  const match = new RegExp(`(?:^|\\s)(?:\\w+:)?${name}="([^"]*)"`).exec(tag)
  return match ? decode(match[1] as string) : null
}

interface Element {
  name: string
  attributes: string
  /** What is inside; only for elements that hold a value. */
  body: string
}

/**
 * Every element with one of these names, in order. `holding` names the ones to read up to
 * their end. One that never ends stops the search: looking for its end again and again would
 * take minutes in a file made for that.
 */
function* elements(xml: string, names: string, holding = names, from = 0): Generator<Element> {
  const opening = new RegExp(`<((?:\\w{1,20}:)?)(${names})(?=[\\s/>])([^<>]*)>`, 'g')
  const holds = new Set(holding.split('|'))
  opening.lastIndex = from
  for (let match = opening.exec(xml); match; match = opening.exec(xml)) {
    const [, prefix = '', name = '', attributes = ''] = match
    if (!holds.has(name) || attributes.endsWith('/')) {
      yield { name, attributes, body: '' }
      continue
    }
    const closing = `</${prefix}${name}>`
    const start = opening.lastIndex
    const end = xml.indexOf(closing, start)
    if (end < 0) return
    opening.lastIndex = end + closing.length
    yield { name, attributes, body: xml.slice(start, end) }
  }
}

/** All <t> texts inside a string item, joined (rich text has several), without phonetics. */
function plainText(xml: string): string {
  let out = ''
  for (const { name, body } of elements(xml, 'rPh|t')) if (name === 't') out += body
  return decode(out)
}

const isDateFormat = (code: string) => {
  const bare = code.slice(0, 300).replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')
  return /[dmy]/i.test(bare) && !/0\.0|#/.test(bare)
}

function columnIndex(ref: string): number {
  let col = 0
  for (let i = 0; i < ref.length; i += 1) {
    const c = ref.charCodeAt(i)
    if (c < 65 || c > 90) break
    col = col * 26 + c - 64
  }
  return col - 1
}

/** Cells merged downwards, by their first row. */
function mergedDown(xml: string): Map<number, { column: number; last: number }[]> {
  const found = new Map<number, { column: number; last: number }[]>()
  const from = Math.max(0, xml.lastIndexOf('sheetData>'))
  let count = 0
  for (const { attributes } of elements(xml, 'mergeCell', '', from)) {
    count += 1
    if (count > MAX_MERGES) break
    const ref = /^([A-Z]{1,3})(\d+):[A-Z]{1,3}(\d+)$/.exec(attribute(attributes, 'ref') ?? '')
    if (!ref) continue
    const column = columnIndex(ref[1] as string)
    const first = Number(ref[2])
    const last = Number(ref[3])
    if (last <= first || column >= MAX_COLUMNS) continue
    const same = found.get(first)
    if (same) same.push({ column, last })
    else found.set(first, [{ column, last }])
  }
  return found
}

export function openWorkbook(bytes: Buffer): Workbook {
  const check = checkOfficePackage(bytes, 'xlsx')
  if (check !== 'OK') throw new WorkbookError(check)
  const entries = new Map((readZipEntries(bytes) ?? []).map((e) => [e.name, e]))
  const part = (name: string): string | null => {
    const entry = entries.get(name)
    return entry ? extractZipEntry(bytes, entry).toString('utf8') : null
  }

  const workbook = part('xl/workbook.xml')
  if (!workbook) throw new WorkbookError('CORRUPT')
  const epoch = /date1904="(1|true)"/.test(workbook) ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)

  const targets = new Map<string, string>()
  for (const tag of elements(part('xl/_rels/workbook.xml.rels') ?? '', 'Relationship', '')) {
    const target = attribute(tag.attributes, 'Target') ?? ''
    targets.set(
      attribute(tag.attributes, 'Id') ?? '',
      target.startsWith('/') ? target.slice(1) : posix.normalize(posix.join('xl', target)),
    )
  }

  const shared: string[] = []
  for (const item of elements(part('xl/sharedStrings.xml') ?? '', 'si')) {
    shared.push(plainText(item.body))
  }

  const styles = part('xl/styles.xml') ?? ''
  const custom = new Map<number, string>()
  for (const { attributes } of elements(styles, 'numFmt', '')) {
    custom.set(Number(attribute(attributes, 'numFmtId')), attribute(attributes, 'formatCode') ?? '')
  }
  const dateStyles = new Set<string>()
  const formats = elements(styles, 'cellXfs').next().value?.body ?? ''
  ;[...elements(formats, 'xf', '')].forEach(({ attributes }, i) => {
    const id = Number(attribute(attributes, 'numFmtId') ?? 0)
    if (BUILTIN_DATES.has(id) || isDateFormat(custom.get(id) ?? '')) dateStyles.add(String(i))
  })

  const asDate = (serial: number) => {
    const text = new Date(epoch + Math.round(serial * 86_400) * 1000).toISOString()
    return serial % 1 === 0 ? text.slice(0, 10) : text.slice(0, 19).replace('T', ' ')
  }

  const paths = new Map<string, string>()
  for (const { attributes } of elements(workbook, 'sheet', '')) {
    const name = attribute(attributes, 'name') ?? ''
    const id = /(?:^|\s)\w+:id="([^"]*)"/.exec(attributes)?.[1] ?? ''
    const path = targets.get(id)
    const hidden = /state="(hidden|veryHidden)"/.test(attributes)
    if (path && !hidden && entries.has(path)) paths.set(name, path)
  }
  if (paths.size === 0) throw new WorkbookError('NO_SHEETS')

  function read(sheet: string, onRow: OnSheetRow) {
    const path = paths.get(sheet)
    const xml = path ? part(path) : null
    if (!xml) throw new WorkbookError('SHEET_NOT_FOUND')
    const start = Math.max(0, xml.search(/<(?:\w+:)?sheetData/))
    let row = 0
    let cells: SheetCell[] = []
    let open = false
    let column = -1
    let type: string | null = null
    let style = '0'
    const merges = mergedDown(xml)
    /** What still covers the rows below, one for each column. */
    const covers = new Map<number, { last: number; value: SheetCell }>()
    const flush = () => {
      if (!open) return true
      const held: [number, number][] = []
      // A merged cell may also run over a line that was left empty.
      const isEmpty = cells.every((value) => value === '')
      for (const [at, { last, value }] of covers) {
        if (row > last) covers.delete(at)
        else if (isEmpty || (cells[at] ?? '') !== '') continue
        else if (typeof value === 'number') held.push([at, value])
        else cells[at] = value
      }
      for (const { column: at, last } of merges.get(row) ?? []) {
        const value = cells[at] ?? ''
        if (value !== '') covers.set(at, { last, value })
      }
      return (
        onRow(
          Array.from(cells, (v) => v ?? ''),
          row,
          held,
        ) !== false
      )
    }
    for (const { name, attributes, body } of elements(xml, 'row|c|v|is', 'v|is', start)) {
      if (name === 'row') {
        if (!flush()) return
        const next = Number(attribute(attributes, 'r') ?? row + 1)
        // Excel leaves empty rows out; they still count for the heading row number.
        for (let gap = row + 1; gap < next && next - row < 1000; gap += 1) onRow([], gap, [])
        row = next
        cells = []
        open = true
        column = -1
      } else if (name === 'c') {
        const ref = /(?:^|\s)r="([A-Z]+)/.exec(attributes)?.[1]
        column = ref ? columnIndex(ref) : column + 1
        type = /(?:^|\s)t="(\w+)"/.exec(attributes)?.[1] ?? null
        style = /(?:^|\s)s="(\d+)"/.exec(attributes)?.[1] ?? '0'
      } else if (column >= 0 && column < MAX_COLUMNS && body !== '') {
        if (name === 'is') cells[column] = plainText(body)
        else if (type === 's') cells[column] = shared[Number(body)] ?? ''
        else if (type === 'b') cells[column] = body === '1' ? 'TRUE' : 'FALSE'
        else if (type === 'e') cells[column] = ''
        else if (type === 'str' || type === 'd') cells[column] = decode(body)
        else {
          const number = Number(body)
          cells[column] = !Number.isFinite(number)
            ? decode(body)
            : dateStyles.has(style)
              ? asDate(number)
              : number
        }
      }
    }
    flush()
  }

  return {
    sheets: [...paths].map(([name, path]) => {
      const head = /<(?:\w+:)?dimension[^>]*ref="[A-Z]+\d+:[A-Z]+(\d+)"/.exec(
        (part(path) ?? '').slice(0, 5000),
      )
      return { name, rows: head ? Number(head[1]) : 0 }
    }),
    read,
  }
}
