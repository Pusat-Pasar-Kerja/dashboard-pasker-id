import { countFilled, isFilled, type Aside, type Cell } from './report.js'

export const headingText = (cell: Cell | undefined): string =>
  String(cell ?? '')
    .replace(/\s+/g, ' ')
    .trim()

const YEAR = /^(?:19|20)\d{2}$/
const isAmount = (text: string) =>
  /\d/.test(text) && /^[\d\s.,%()+-]+$/.test(text) && !YEAR.test(text)

/**
 * The headings of official tables often take two lines: "Pencari Kerja" above "Laki-laki" and
 * "Perempuan", beside a "Provinsi" that spans both. Every column then gets what stands above it
 * in either line. Null when these are not two such lines, but a title or the first data.
 */
export function joinHeadings(upper: Cell[], lower: Cell[]): string[] | null {
  const high = upper.map(headingText)
  const low = lower.map(headingText)
  const width = Math.max(high.length, low.length)
  const isBelowGroup = (i: number) => i < width && !high[i] && Boolean(low[i])
  const joined: string[] = []
  let group = ''
  let groups = 0
  let spanning = 0
  for (let i = 0; i < width; i += 1) {
    const top = high[i] ?? ''
    const bottom = low[i] ?? ''
    if (isAmount(top) || isAmount(bottom)) return null
    if (top && (!bottom || bottom === top)) {
      group = ''
      spanning += 1
      joined.push(top)
    } else if (top) {
      // A group holds at least two columns; a heading above a single text is just a table.
      if (!isBelowGroup(i + 1)) return null
      group = top
      groups += 1
      joined.push(`${group} ${bottom}`)
    } else {
      if (!bottom) group = ''
      joined.push(group ? `${group} ${bottom}` : bottom)
    }
  }
  return groups > 0 && spanning > 0 ? joined : null
}

/** "(1) (2) (3)" or "1 2 3 4=2+3": the numbers official tables print under their headings. */
export function orderOf(cells: Cell[]): Pick<Aside, 'kind' | 'label'> | null {
  const filled = cells.filter(isFilled)
  if (filled.length < 3) return null
  const inOrder = filled.every((cell, i) => {
    // Excel turns a typed (1) into -1.
    if (typeof cell === 'number') return Math.abs(cell) === i + 1
    const number = /^\(?\s*(\d{1,3})\s*(?:[=:(].*)?\)?$/.exec(String(cell).trim())?.[1]
    return Number(number) === i + 1
  })
  return inOrder ? { kind: 'ORDER', label: `${filled.slice(0, 3).join(' ')} …` } : null
}

/**
 * Official tables often start with a title and an empty line. The heading row is the first one
 * that is about as wide as the widest of the first rows; of two lines of headings the lower one.
 */
export function findHeaderRow(rows: Cell[][]): number {
  const filled = rows.map(countFilled)
  const enough = Math.max(1, Math.ceil(Math.max(1, ...filled) * 0.7))
  for (const [i, row] of rows.entries()) {
    const next = rows[i + 1]
    const joined = next ? joinHeadings(row, next) : null
    if (joined && joined.filter((heading) => heading !== '').length >= enough) return i + 2
    // The numbers of the columns stand below the headings, not in their place.
    if ((filled[i] as number) >= enough) return i > 0 && orderOf(row) ? i : i + 1
  }
  return 1
}
