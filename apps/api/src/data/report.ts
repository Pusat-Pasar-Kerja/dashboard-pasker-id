import type { LeftOut } from '@dashboard/shared'
import { numberReader } from '../engine/build.js'
import type { Column } from '../engine/table.js'

/**
 * Tables made to be printed hold rows that are no data: a total, "(1) (2) (3)" under the
 * headings, the source and a signature below. Stored as data, a total counts everything twice
 * and a signature turns a column of numbers into text.
 *
 * A row is only left out when that is certain, so a total has to add up. Rows that merely look
 * like one stay, and whoever brings the file is told about them.
 */

export type Cell = string | number | null

type Kind = 'TOTAL' | 'WHOLE' | 'NAMED' | 'AVERAGE' | 'ORDER' | 'NOTE'

/** A row that was set apart until the whole table is known. */
export interface Aside {
  kind: Kind
  label: string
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

/** Is this row called a total, or something like it? */
export function summaryOf(cells: Cell[]): Pick<Aside, 'kind' | 'label'> | null {
  let first = ''
  let texts = 0
  for (const cell of cells) {
    if (typeof cell !== 'string') continue
    // This runs for every cell of a file, and only T, J, G and S start any of the words.
    const start = cell.charCodeAt(cell.charCodeAt(0) === 32 ? cell.search(/\S|$/) : 0) | 32
    const maybe = start === 116 || start === 106 || start === 103 || start === 115
    const text = maybe || texts < 2 ? cell.trim() : ''
    if (text === '') continue
    if (maybe && text.length <= 80 && TOTAL.test(text)) return { kind: 'TOTAL', label: text }
    if (texts < 2 && !FIGURE.test(text)) {
      if (texts === 0) first = text
      texts += 1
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

/**
 * Does the row equal the sum (or the average) of the rows above or below it? One figure is
 * enough, since shares and averages never add up. A row without a word is judged more strictly:
 * every figure has to equal the sum of what stands above.
 */
function proven(row: Pick<Aside, 'kind' | 'label' | 'cells'>, at: number, runs: (Run | null)[]) {
  const silent = row.label === ''
  const average = row.kind === 'AVERAGE'
  const fewest = FEWEST[row.kind] ?? 1
  const figures: [number, Run][] = []
  runs.forEach((run, i) => {
    const value = run?.read(row.cells[i])
    if (run && value) figures.push([value, run])
  })
  const equals = (from: number, to: number, tolerance: number) => {
    const agrees = ([value, { sums, counts }]: [number, Run]) => {
      const count = (counts[to] as number) - (counts[from] as number)
      const sum = (sums[to] as number) - (sums[from] as number)
      if (count < fewest || sum === 0) return false
      const wanted = average ? sum / count : sum
      const rounding = average ? (Number.isInteger(value) ? 0.5 : 0.05) : 0
      return Math.abs(value - wanted) <= Math.max(Math.abs(wanted) * tolerance, rounding)
    }
    return silent ? figures.length > 0 && figures.every(agrees) : figures.some(agrees)
  }
  // Published figures are rounded, so their total may be a little off.
  const near = 0.001
  const last = (figures[0]?.[1].sums.length ?? 1) - 1
  if (equals(Math.max(0, at - 1), at, near) || equals(0, at, near)) return true
  if (!silent && (equals(at, Math.min(last, at + 1), near) || equals(at, last, near))) return true
  if (row.kind === 'WHOLE') return false
  for (let from = at - 2; from > 0 && from >= at - NESTED; from -= 1) {
    if (equals(from, at, 1e-6)) return true
  }
  return false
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
  skipped: LeftOut
  /** Rows that stay although they may only sum up others. */
  summaries: LeftOut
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

  let runs: (Run | null)[] = []
  // Adding up a large file takes time, and most files give no reason to.
  if (totals.length > 0 || order.length > 0 || silent) {
    // The row with index n stands at cut n + 1.
    const cuts = [
      0,
      ...totals.map((row) => row.at),
      ...(silent ? [table.rows - 1] : []),
      table.rows,
    ]
    runs = table.columns.map((column) => addUp(column, cuts))
  }
  const hasWords = table.columns.some((c, i) => c.kind === 'text' && c.dict.length > 0 && !runs[i])

  // Under "Provinsi" a 2 can only be the number of the column.
  const out = order.filter((row) => /[(=]|-\d/.test(row.label) || hasWords)
  let doubtful: Aside[] = []
  if (aside.length >= MOST_ASIDE) doubtful = totals.filter((row) => row.kind === 'TOTAL')
  // A word on most of the rows does not call them a total of the others.
  else if (totals.length <= Math.max(table.rows, 3)) {
    const sure = (row: Aside) => row.kind === 'TOTAL' || row.kind === 'AVERAGE'
    const data = new Set<number>()
    totals.forEach((row, i) => {
      if (sure(row)) return
      if (!proven(row, i + 1, runs)) data.add(i)
      else if (row.kind === 'WHOLE') out.push(row)
      else doubtful.push(row)
    })
    if (data.size > 0) include(totals, data, runs)
    // One "Jumlah" that was typed wrong among many is still a total, and one that fits by
    // chance among many that do not is none: rows with the same name get the same answer.
    const byName = new Map<string, { rows: Aside[]; proofs: number }>()
    totals.forEach((row, i) => {
      if (!sure(row)) return
      if (isBare(row)) return void out.push(row)
      const name = row.label.toLowerCase()
      const same = byName.get(name) ?? { rows: [], proofs: 0 }
      same.rows.push(row)
      if (proven(row, i + 1, runs)) same.proofs += 1
      byName.set(name, same)
    })
    for (const { rows, proofs } of byName.values()) {
      const kind = proofs * 2 > rows.length ? out : doubtful
      for (const row of rows) kind.push(row)
    }
  }
  if (silent && table.last && hasWords) {
    const row: Aside = { ...table.last, kind: 'TOTAL', label: '', at: table.rows - 1 }
    if (proven(row, totals.length + 1, runs)) out.push(row)
  }

  return {
    drop: new Set([...out, ...footer].map((row) => row.line)),
    skipped: {
      // Of a signature only the first line is repeated, never the name and number below it.
      ...named([...out, ...footer.slice(0, 1)]),
      rows: out.length + footer.length,
    },
    summaries: named(doubtful),
  }
}
