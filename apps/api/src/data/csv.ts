/** Text of a file: UTF-8, or the Windows encoding older Excel versions write. */
export function decodeText(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

const DELIMITERS = [',', ';', '\t', '|']

/** The separator that splits the first lines into the same, largest number of cells. */
export function findDelimiter(text: string): string {
  const sample = text.slice(0, 20_000)
  let best = ','
  let score = 0
  for (const delimiter of DELIMITERS) {
    const counts: number[] = []
    readCsv(sample, delimiter, (cells) => {
      if (cells.length > 1 || cells[0] !== '') counts.push(cells.length)
      return counts.length < 12
    })
    const width = counts[0] ?? 1
    if (width < 2) continue
    const steady = counts.filter((n) => n === width).length / counts.length
    const value = steady * 100 + Math.min(width, 60)
    if (value > score) {
      score = value
      best = delimiter
    }
  }
  return best
}

/**
 * Read CSV text row by row (quotes, doubled quotes, line breaks inside quotes), empty lines
 * included, so that rows have the number people see. Stops when `onRow` answers false.
 */
export function readCsv(
  text: string,
  delimiter: string,
  onRow: (cells: string[]) => boolean | void,
): void {
  const separator = delimiter.charCodeAt(0)
  const end = text.length
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0
  let row: string[] = []
  while (i < end) {
    let cell: string
    if (text.charCodeAt(i) === 34) {
      cell = ''
      let start = i + 1
      for (;;) {
        const close = text.indexOf('"', start)
        if (close < 0) {
          cell += text.slice(start)
          i = end
          break
        }
        cell += text.slice(start, close)
        if (text.charCodeAt(close + 1) === 34) {
          cell += '"'
          start = close + 2
          continue
        }
        i = close + 1
        break
      }
      // Anything between the closing quote and the separator belongs to the cell.
      const from = i
      while (i < end) {
        const c = text.charCodeAt(i)
        if (c === separator || c === 10 || c === 13) break
        i += 1
      }
      cell += text.slice(from, i)
    } else {
      const from = i
      while (i < end) {
        const c = text.charCodeAt(i)
        if (c === separator || c === 10 || c === 13) break
        i += 1
      }
      cell = text.slice(from, i)
    }
    row.push(cell)
    if (i < end && text.charCodeAt(i) === separator) {
      i += 1
      if (i === end) row.push('')
      continue
    }
    if (text.charCodeAt(i) === 13) i += 1
    if (text.charCodeAt(i) === 10) i += 1
    if (onRow(row) === false) return
    row = []
  }
  if (row.length > 1 || (row.length === 1 && row[0] !== '')) onRow(row)
}
