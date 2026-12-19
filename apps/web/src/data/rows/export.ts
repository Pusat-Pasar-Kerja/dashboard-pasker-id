import { buildXlsx, XLSX_MIME, type RowsPage, type TabularValue } from '@dashboard/shared'
import { isNumber } from '../fields'

/** The server's own limit for a download, and what a browser can turn into a workbook. */
export const CSV_ROWS = 200_000
export const EXCEL_ROWS = 50_000

/** Read CSV as the server writes it: commas, doubled quotes, lines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i += 1) {
    const c = text[i] as string
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') {
        cell += '"'
        i += 1
      } else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (c !== '\r') cell += c
  }
  if (cell !== '' || row.length > 0) rows.push([...row, cell])
  return rows
}

/** The mark that keeps a CSV cell from running as a formula is not needed in a workbook. */
const plain = (text: string) => (/^'[=+\-@\t]/.test(text) ? text.slice(1) : text)

/**
 * A workbook made from the server's CSV: Excel in Indonesia opens a comma file as one column,
 * and here numbers stay numbers. The second sheet says where the figures come from.
 */
export function workbookOf(
  csv: string,
  columns: RowsPage['columns'],
  names: { data: string; about: string },
  about: [string, string][],
): Blob {
  const [header = [], ...lines] = parseCsv(csv)
  const numeric = columns.map((column) => isNumber(column.type))
  const rows = lines.map((line) =>
    line.map((cell, i): TabularValue =>
      cell === '' ? null : numeric[i] && Number.isFinite(Number(cell)) ? Number(cell) : plain(cell),
    ),
  )
  const [first = ['', ''], ...rest] = about
  return new Blob(
    [
      buildXlsx([
        { name: names.data, header, rows },
        { name: names.about, header: first, rows: rest, widths: [24, 80] },
      ]),
    ],
    { type: XLSX_MIME },
  )
}

/** A name every operating system accepts. */
export const fileName = (name: string, extension: string) =>
  `${name.replace(/[\\/:*?"<>|]+/g, '-').trim()}.${extension}`
