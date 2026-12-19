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

export interface Workbook {
  sheets: SheetInfo[]
  /** Calls back with every row, empty ones included, until it answers false. */
  read(sheet: string, onRow: (cells: SheetCell[], row: number) => boolean | void): void
}

const MAX_COLUMNS = 300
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

/** All <t> texts inside a string item, joined (rich text has several), without phonetics. */
function plainText(xml: string): string {
  const body = xml.includes('rPh')
    ? xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '')
    : xml
  let out = ''
  for (const match of body.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)) {
    out += match[1]
  }
  return decode(out)
}

const isDateFormat = (code: string) => {
  const bare = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')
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
  for (const tag of (part('xl/_rels/workbook.xml.rels') ?? '').matchAll(
    /<(?:\w+:)?Relationship\s([^>]*)>/g,
  )) {
    const target = attribute(tag[1] as string, 'Target') ?? ''
    targets.set(
      attribute(tag[1] as string, 'Id') ?? '',
      target.startsWith('/') ? target.slice(1) : posix.normalize(posix.join('xl', target)),
    )
  }

  const shared: string[] = []
  for (const item of (part('xl/sharedStrings.xml') ?? '').matchAll(
    /<(?:\w+:)?si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g,
  )) {
    shared.push(item[1] ? plainText(item[1]) : '')
  }

  const styles = part('xl/styles.xml') ?? ''
  const custom = new Map<number, string>()
  for (const tag of styles.matchAll(/<(?:\w+:)?numFmt\s([^>]*)>/g)) {
    custom.set(
      Number(attribute(tag[1] as string, 'numFmtId')),
      attribute(tag[1] as string, 'formatCode') ?? '',
    )
  }
  const dateStyles = new Set<string>()
  const formats = /<(?:\w+:)?cellXfs[\s\S]*?<\/(?:\w+:)?cellXfs>/.exec(styles)?.[0] ?? ''
  ;[...formats.matchAll(/<(?:\w+:)?xf\s([^>]*)>/g)].forEach((tag, i) => {
    const id = Number(attribute(tag[1] as string, 'numFmtId') ?? 0)
    if (BUILTIN_DATES.has(id) || isDateFormat(custom.get(id) ?? '')) dateStyles.add(String(i))
  })

  const asDate = (serial: number) => {
    const text = new Date(epoch + Math.round(serial * 86_400) * 1000).toISOString()
    return serial % 1 === 0 ? text.slice(0, 10) : text.slice(0, 19).replace('T', ' ')
  }

  const paths = new Map<string, string>()
  for (const tag of workbook.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
    const name = attribute(tag[1] as string, 'name') ?? ''
    const id = /(?:^|\s)\w+:id="([^"]*)"/.exec(tag[1] as string)?.[1] ?? ''
    const path = targets.get(id)
    const hidden = /state="(hidden|veryHidden)"/.test(tag[1] as string)
    if (path && !hidden && entries.has(path)) paths.set(name, path)
  }
  if (paths.size === 0) throw new WorkbookError('NO_SHEETS')

  function read(sheet: string, onRow: (cells: SheetCell[], row: number) => boolean | void) {
    const path = paths.get(sheet)
    const xml = path ? part(path) : null
    if (!xml) throw new WorkbookError('SHEET_NOT_FOUND')
    const cell =
      /<(?:\w+:)?(row|c)\b([^>]*?)(\/)?>|<(?:\w+:)?(v|is)(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?\4>/g
    const start = Math.max(0, xml.search(/<(?:\w+:)?sheetData/))
    cell.lastIndex = start
    let row = 0
    let cells: SheetCell[] = []
    let open = false
    let column = -1
    let type: string | null = null
    let style = '0'
    const flush = () =>
      !open ||
      onRow(
        Array.from(cells, (v) => v ?? ''),
        row,
      ) !== false
    for (let match = cell.exec(xml); match; match = cell.exec(xml)) {
      const tag = match[2] ?? ''
      if (match[1] === 'row') {
        if (!flush()) return
        const next = Number(attribute(tag, 'r') ?? row + 1)
        // Excel leaves empty rows out; they still count for the heading row number.
        for (let gap = row + 1; gap < next && next - row < 1000; gap += 1) onRow([], gap)
        row = next
        cells = []
        open = true
        column = -1
      } else if (match[1] === 'c') {
        const ref = /(?:^|\s)r="([A-Z]+)/.exec(tag)?.[1]
        column = ref ? columnIndex(ref) : column + 1
        type = /(?:^|\s)t="(\w+)"/.exec(tag)?.[1] ?? null
        style = /(?:^|\s)s="(\d+)"/.exec(tag)?.[1] ?? '0'
      } else if (column >= 0 && column < MAX_COLUMNS) {
        const raw = match[5] as string
        if (match[4] === 'is') cells[column] = plainText(raw)
        else if (type === 's') cells[column] = shared[Number(raw)] ?? ''
        else if (type === 'b') cells[column] = raw === '1' ? 'TRUE' : 'FALSE'
        else if (type === 'e') cells[column] = ''
        else if (type === 'str' || type === 'd') cells[column] = decode(raw)
        else {
          const number = Number(raw)
          cells[column] = !Number.isFinite(number)
            ? decode(raw)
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
