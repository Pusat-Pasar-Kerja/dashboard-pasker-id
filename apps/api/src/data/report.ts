import type { LeftOut } from '@dashboard/shared'
import { numberReader } from '../engine/build.js'
import { cellValue, type Column } from '../engine/table.js'

/**
 * Tables made to be printed hold rows that are no data: a total, "(1) (2) (3)" under the
 * headings, the source and a signature below. Stored as data, a total counts everything twice
 * and a signature turns a column of numbers into text.
 *
 * A row is only left out when that is certain, so a total has to add up. Rows that merely look
 * like one stay, and whoever brings the file is told about them.
 */

export type Cell = string | number | null

type Kind = 'TOTAL' | 'GROUP' | 'WHOLE' | 'NAMED' | 'AVERAGE' | 'ORDER' | 'NOTE'

/** A row that was set apart until the whole table is known. */
export interface Aside {
  kind: Kind
  label: string
  /** The group it may be the total of: "aceh" for "Jumlah Aceh" and "Aceh Total". */
  of?: string
  /** The line of the file it stands on. */
  line: number
  /** Data rows above it. */
  at: number
  cells: Cell[]
}

/** More than this is no longer a report with some totals. */
export const MOST_ASIDE = 100_000
/** A signature or a list of notes is never longer. */
export const LONGEST_FOOTER = 30

const WORD = 't\\s?o\\s?t\\s?a\\s?l|j\\s?u\\s?m\\s?l\\s?a\\s?h'
const AREA = '(?:provinsi|kabupaten|kota|wilayah|daerah)'
const MORE =
  'total|jumlah|besar|umum|akhir|keseluruhan|nasional|indonesia|' +
  `(?:seluruh|semua)(?:nya)?(?:[\\s/]+${AREA})*`
/** "Jumlah", "J U M L A H", "Grand Total", "Total Keseluruhan", "Jumlah (3+4)", "Subtotal Jawa". */
const TOTAL = new RegExp(
  `^(?:grand[\\s-]*)?(?:${WORD})(?:[\\s/&-]+(?:${MORE}))*(?:\\s*\\([^)]*\\))?\\s*[:.=]?$` +
    `|^sub[\\s-]*(?:${WORD})(?![a-z])`,
  'i',
)
/** "Jumlah Jawa" adds up provinces, "Jumlah Angkatan Kerja" is a figure of its own. */
const NAMED = /^(?:total|jumlah)(?![a-z])/i
/** "Jumlah Aceh" or "Sub Total Aceh". */
const TOTAL_OF = /^(?:sub[\s-]*)?(?:total|jumlah)\s+(.+)$/i
/** "Aceh Total", the way pivot tables write it. */
const OWN_TOTAL = /^(.+?)[\s-]+(?:sub[\s-]*)?(?:total|jumlah)$/i
const AREA_FIRST = new RegExp(`^${AREA}\\s+`)
const AVERAGE = /^(?:rata\s?-?\s?rata|rerata|average)\s*[:.=]?$/i
const WHOLE = /^(?:indonesia|nasional)$/i
const NOTE = /^(?:\*|[¹²³]|(?:sumber(?: data)?|catatan|keterangan|ket|nb|notes?|source)\s*[:.=])/i
const FIGURE = /^(?:Rp\.?|IDR)?[\d\s.,%()+-]+$/i
const NOTHING = /^(?:[-–—.0]|n\/a|null)$/i

export const isFilled = (cell: Cell | undefined): boolean =>
  typeof cell === 'number' || (typeof cell === 'string' && cell.trim() !== '')
const isFigure = (cell: Cell) => typeof cell === 'number' || FIGURE.test((cell ?? '').trim())

export const countFilled = (cells: Cell[]): number => {
  let filled = 0
  for (const cell of cells) if (isFilled(cell)) filled += 1
  return filled
}

/** What a group is called, with or without "Provinsi" before it. */
const nameOf = (cell: Cell | undefined): string =>
  String(cell ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(AREA_FIRST, '')

/** Does it end the way "total" and "jumlah" do? */
const endsLikeTotal = (text: string) => {
  const last = text.charCodeAt(text.length - 1) | 32
  const before = text.charCodeAt(text.length - 4) | 32
  return (last === 108 && before === 111) || (last === 104 && before === 109)
}

const groupIn = (text: string): string => {
  const found = TOTAL_OF.exec(text) ?? (endsLikeTotal(text) ? OWN_TOTAL.exec(text) : null)
  return found ? nameOf(found[1]) : ''
}

/** Is this row called a total, or something like it? `above` is the row of data before it. */
export function summaryOf(
  cells: Cell[],
  above: Cell[],
): Pick<Aside, 'kind' | 'label' | 'of'> | null {
  let first = ''
  let texts = 0
  let label = ''
  let of = ''
  for (const cell of cells) {
    if (typeof cell !== 'string') continue
    // This runs for every cell of a file, and only T, J, G and S start any of the words.
    const start = cell.charCodeAt(cell.charCodeAt(0) === 32 ? cell.search(/\S|$/) : 0) | 32
    const starts = start === 116 || start === 106 || start === 103 || start === 115
    const maybe = starts || endsLikeTotal(cell)
    const text = maybe || texts < 2 ? cell.trim() : ''
    if (text === '') continue
    if (maybe && text.length <= 80) {
      if (TOTAL.test(text)) return { kind: 'TOTAL', label: text, of: groupIn(text) }
      if (of === '') {
        of = groupIn(text)
        label = text
      }
    }
    if (texts < 2 && !FIGURE.test(text)) {
      if (texts === 0) first = text
      texts += 1
    }
  }
  if (of !== '') {
    // Next to another text it only counts when a group is called like this.
    const isGroup = (cell: Cell) => typeof cell === 'string' && nameOf(cell) === of
    if (texts === 1 || cells.some(isGroup) || above.some(isGroup)) {
      return { kind: 'NAMED', label, of }
    }
  }
  // The other words also name ordinary things, as they do next to another text.
  if (texts !== 1 || first.length > 80) return null
  if (NAMED.test(first)) return { kind: 'NAMED', label: first }
  if (AVERAGE.test(first)) return { kind: 'AVERAGE', label: first }
  return WHOLE.test(first) ? { kind: 'WHOLE', label: first } : null
}

/** The first line below a table: a note, or words that stand alone after an empty line. */
export function startsFooter(cells: Cell[], afterEmpty: boolean): boolean {
  const filled = cells.filter(isFilled)
  return NOTE.test(String(filled[0]).trim()) || (afterEmpty && !filled.some(isFigure))
}

/** A column of numbers, added up as far as every place where a total may stand. */
interface Run {
  sums: number[]
  counts: number[]
  read: (cell: Cell | undefined) => number | null
}

function addUp(column: Column, cuts: number[]): Run | null {
  let valueAt: (row: number) => number
  let parse: ((text: string) => number | null) | null = null
  if (column.kind === 'number') valueAt = (row) => column.values[row] as number
  else if (column.kind === 'text') {
    const { dict, codes } = column
    // A look at the start is enough to pass over a long column of words.
    const reader = numberReader(dict.slice(0, 100)) && numberReader(dict)
    if (!reader) return null
    const known = dict.map((text) => reader(text) ?? NaN)
    valueAt = (row) => {
      const code = codes[row] as number
      return code === 0 ? NaN : (known[code - 1] as number)
    }
    // "87" and "120" do not tell how the "1.968" below them is written; it tells so itself.
    if (dict.some((text) => /[.,]/.test(text))) parse = reader
  } else return null
  const sums: number[] = []
  const counts: number[] = []
  let sum = 0
  let count = 0
  let row = 0
  for (const cut of cuts) {
    for (; row < cut; row += 1) {
      const value = valueAt(row)
      if (Number.isNaN(value)) continue
      sum += value
      count += 1
    }
    sums.push(sum)
    counts.push(count)
  }
  return {
    sums,
    counts,
    read: (cell) => {
      if (typeof cell === 'number') return cell
      const text = cell?.trim()
      if (!text) return null
      return (parse ?? numberReader([text]))?.(text) ?? null
    },
  }
}

/** Fewest rows a row of this kind has to sum up before that proves anything. */
const FEWEST: Partial<Record<Kind, number>> = { WHOLE: 5, NAMED: 2, AVERAGE: 2 }
/** How many earlier totals one total may reach over (regencies, provinces, islands). */
const NESTED = 50
/** Levels a pivot table may have below each other. */
const MOST_LEVELS = 6

/** The figures of a row other than zero, with what stands in the same columns. */
function figuresOf(row: Aside, runs: (Run | null)[]): [number, Run][] {
  const figures: [number, Run][] = []
  runs.forEach((run, i) => {
    const value = run?.read(row.cells[i])
    if (run && value) figures.push([value, run])
  })
  return figures
}

/**
 * Does the row equal the sum (or the average) of the rows above or below it? One figure is
 * enough, since shares and averages never add up. A row without a word is judged more strictly:
 * every figure has to equal the sum of what stands above. Null when there is nothing to compare.
 * `from` is where the rows of its group start, as far as that is known.
 */
function proven(row: Aside, at: number, runs: (Run | null)[], from = at - 1): boolean | null {
  const silent = row.label === ''
  const average = row.kind === 'AVERAGE'
  const fewest = FEWEST[row.kind] ?? 1
  const figures = figuresOf(row, runs)
  if (figures.length === 0) return null
  const equals = (from: number, to: number, tolerance: number) => {
    const agrees = ([value, { sums, counts }]: [number, Run]) => {
      const count = (counts[to] as number) - (counts[from] as number)
      const sum = (sums[to] as number) - (sums[from] as number)
      if (count < fewest || sum === 0) return false
      const wanted = average ? sum / count : sum
      const rounding = average ? (Number.isInteger(value) ? 0.5 : 0.05) : 0
      return Math.abs(value - wanted) <= Math.max(Math.abs(wanted) * tolerance, rounding)
    }
    return silent ? figures.every(agrees) : figures.some(agrees)
  }
  // Published figures are rounded, so their total may be a little off.
  const near = 0.001
  const last = (figures[0]?.[1].sums.length ?? 1) - 1
  for (const start of [from, at - 1, 0]) if (equals(Math.max(0, start), at, near)) return true
  if (!silent && (equals(at, Math.min(last, at + 1), near) || equals(at, last, near))) return true
  if (row.kind === 'WHOLE') return false
  for (let start = at - 2; start > 0 && start >= at - NESTED; start -= 1) {
    if (equals(start, at, 1e-6)) return true
  }
  return false
}

/**
 * How often the rows above hold a total: twice when the total of every province stands among
 * its regencies without a word beside it, as it does in the usual layout of a pivot table.
 */
function timesHeld(row: Aside, at: number, runs: (Run | null)[]): number {
  const figures = figuresOf(row, runs)
  for (let times = 2; times <= MOST_LEVELS; times += 1) {
    const agree = figures.filter(
      ([value, { sums }]) =>
        Math.abs((sums[at] as number) - value * times) <= Math.abs(value) * 1e-6,
    )
    if (agree.length * 2 > figures.length) return times
  }
  return 1
}

/** The latest name in a column above every place where a total may stand. */
function namesAbove(column: Column, cuts: number[]): string[] {
  let row = 0
  let latest: Cell = null
  return cuts.map((cut) => {
    let found = -1
    for (; row < cut; row += 1) {
      if (column.kind === 'text' ? column.codes[row] !== 0 : cellValue(column, row) !== null) {
        found = row
      }
    }
    if (found >= 0) latest = cellValue(column, found)
    return nameOf(latest)
  })
}

/** A name without a single figure beside it. */
const isBare = (row: Aside) =>
  row.cells.every((cell) => {
    const text = String(cell ?? '').trim()
    return text === '' || text === row.label || NOTHING.test(text)
  })

/** Rows that turned out to be data count for every total below them. */
function include(rows: Aside[], data: Set<number>, runs: (Run | null)[]): void {
  runs.forEach((run, i) => {
    if (!run) return
    let sum = 0
    let count = 0
    for (let cut = 2; cut < run.sums.length; cut += 1) {
      const value = data.has(cut - 2) ? run.read((rows[cut - 2] as Aside).cells[i]) : null
      if (value !== null) {
        sum += value
        count += 1
      }
      run.sums[cut] = (run.sums[cut] as number) + sum
      run.counts[cut] = (run.counts[cut] as number) + count
    }
  })
}

const hasGaps = (column: Column) =>
  column.kind === 'text'
    ? column.codes.includes(0)
    : column.kind === 'number' && column.values.some(Number.isNaN)

const MOST_LABELS = 6

/** What the rows are called, each name once and in one piece; "…" stands for the rest. */
function named(rows: Pick<Aside, 'label'>[]): LeftOut {
  const tidy = (label: string) =>
    label
      .replace(/\s+/g, ' ')
      .replace(/^(?:[a-z] ){3,}[a-z]$/i, (spaced) => spaced.replace(/ /g, ''))
      .slice(0, 60)
  const labels = [...new Set(rows.map((row) => tidy(row.label)))]
  return {
    rows: rows.length,
    labels: labels.length > MOST_LABELS ? [...labels.slice(0, MOST_LABELS), '…'] : labels,
  }
}

export interface Verdict {
  /** Lines of the file that are no data. */
  drop: Set<number>
  /**
   * Those among them that close a group, with the column of its name. The rows of the group add
   * up to it, also the ones that leave the name out because it stands above them.
   */
  groups: Map<number, number>
  skipped: LeftOut
  /** Rows that stay although they may only sum up others. */
  summaries: LeftOut
  /** How often the rows hold the total that stands with them; more than once is a mistake. */
  times: number
}

/** Totals that are called the same, or that close the groups of one column. */
interface Family {
  members: number[]
  column: number
  proofs: number
  misses: number
}

/** The outcome for the totals; those in neither list are data after all. */
type Weighed = { out: Aside[]; doubtful: Aside[] } & Pick<Verdict, 'groups' | 'times'>

/** Which of the totals are no data, and which of them a person has to look at. */
function weigh(
  columns: Column[],
  rows: number,
  totals: Aside[],
  cuts: number[],
  runs: (Run | null)[],
): Weighed {
  const out: Aside[] = []
  const doubtful: Aside[] = []
  const groups = new Map<number, number>()
  let times = 1
  const names: string[][] = []
  /** The column where the group of a total has its name, or -1. */
  const columnOf = (row: Aside, at: number): number => {
    if (!row.of) return -1
    const holds = (i: number) => {
      names[i] ??= namesAbove(columns[i] as Column, cuts)
      return (names[i] as string[])[at] === row.of
    }
    const own = row.cells.findIndex((cell) => String(cell ?? '').trim() === row.label)
    if (own < columns.length && holds(own)) return own
    return columns.findIndex((column, i) => column.kind === 'text' && holds(i))
  }
  const namedIn = totals.map((row, i) => {
    const column = columnOf(row, i + 1)
    if (column >= 0) row.kind = 'GROUP'
    return column
  })
  // A word on most of the rows does not call them a total of the others.
  const others = totals.filter((row) => row.kind !== 'GROUP')
  const isCommon = others.length > Math.max(rows, 3)
  const data = new Set<number>()
  const sure: number[] = []
  totals.forEach((row, i) => {
    if (row.kind === 'GROUP') sure.push(i)
    else if (isCommon) data.add(i)
    else if (row.kind === 'TOTAL' || row.kind === 'AVERAGE') sure.push(i)
    else if (!proven(row, i + 1, runs)) data.add(i)
    else if (row.kind === 'WHOLE') out.push(row)
    else doubtful.push(row)
  })
  if (data.size > 0) include(totals, data, runs)
  // One "Jumlah" that was typed wrong among many is still a total, and one that fits by
  // chance among many that do not is none: rows with the same name get the same answer.
  const families = new Map<string, Family>()
  for (const i of sure) {
    const row = totals[i] as Aside
    const column = namedIn[i] as number
    if (isBare(row)) {
      out.push(row)
      continue
    }
    const name = row.kind === 'GROUP' ? `\n${column}` : row.label.toLowerCase()
    const family = families.get(name) ?? { members: [], column, proofs: 0, misses: 0 }
    // Its rows start below the total of the group before.
    const isProven = proven(row, i + 1, runs, (family.members.at(-1) ?? -1) + 1)
    if (isProven) family.proofs += 1
    else if (isProven === false) family.misses += 1
    family.members.push(i)
    families.set(name, family)
  }
  for (const { members, column, proofs, misses } of families.values()) {
    // The name of a group says half of it already.
    const isTotal = proofs > misses || (column >= 0 && proofs > 0 && proofs === misses)
    // Without a single figure nothing is counted twice either.
    if (!isTotal && misses === 0) continue
    const skipsNames = column >= 0 && hasGaps(columns[column] as Column)
    for (const i of members) {
      const row = totals[i] as Aside
      if (!isTotal) {
        doubtful.push(row)
        if (row.kind === 'TOTAL') times = Math.max(times, timesHeld(row, i + 1, runs))
      } else {
        out.push(row)
        if (skipsNames) groups.set(row.line, column)
      }
    }
  }
  return { out, doubtful, groups, times }
}

/** Decide about the rows that were set apart, now that all the others are known. */
export function judge(
  table: { columns: Column[]; rows: number; last: { line: number; cells: Cell[] } | null },
  aside: Aside[],
): Verdict {
  const footer = aside.filter((row) => row.kind === 'NOTE')
  const order = aside.filter((row) => row.kind === 'ORDER')
  const totals = aside.filter((row) => row.kind !== 'NOTE' && row.kind !== 'ORDER')
  const end = table.last?.cells ?? []
  // The very last row may be a sum without a word beside it.
  const silent =
    table.rows > 2 &&
    countFilled(end) < table.columns.length &&
    end.every((cell) => !isFilled(cell) || isFigure(cell))

  // The row with index n stands at cut n + 1.
  const cuts = [0, ...totals.map((row) => row.at), ...(silent ? [table.rows - 1] : []), table.rows]
  let runs: (Run | null)[] = []
  // Adding up a large file takes time, and most files give no reason to.
  if (totals.length > 0 || order.length > 0 || silent) {
    runs = table.columns.map((column) => addUp(column, cuts))
  }
  const hasWords = table.columns.some((c, i) => c.kind === 'text' && c.dict.length > 0 && !runs[i])

  const { out, doubtful, groups, times }: Weighed =
    aside.length >= MOST_ASIDE
      ? {
          out: [],
          doubtful: totals.filter((row) => row.kind === 'TOTAL'),
          groups: new Map(),
          times: 1,
        }
      : weigh(table.columns, table.rows, totals, cuts, runs)
  // Under "Provinsi" a 2 can only be the number of the column.
  out.unshift(...order.filter((row) => /[(=]|-\d/.test(row.label) || hasWords))
  if (silent && table.last && hasWords) {
    const row: Aside = { ...table.last, kind: 'TOTAL', label: '', at: table.rows - 1 }
    if (proven(row, totals.length + 1, runs)) out.push(row)
  }

  return {
    drop: new Set([...out, ...footer].map((row) => row.line)),
    groups,
    skipped: {
      // Of a signature only the first line is repeated, never the name and number below it.
      ...named([...out, ...footer.slice(0, 1)]),
      rows: out.length + footer.length,
    },
    summaries: named(doubtful),
    times,
  }
}
