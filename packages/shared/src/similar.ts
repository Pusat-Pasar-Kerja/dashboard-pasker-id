import type { FieldValue } from './dto.js'
import { nameKey, nameWords, tidyName } from './names.js'
import { findProvince, provinceKey, type Province } from './provinces.js'

/**
 * Values of one column that probably mean the same thing, for "Gabungkan Nilai". Three rules,
 * from the surest to the least sure:
 *
 * 1. The same letters and figures once capitals, spaces, punctuation and accents are left out,
 *    and short forms written in full: "JAWA TENGAH", "Jawa  Tengah" and "jawa-tengah";
 *    "Kab. Bogor" and "Kabupaten Bogor".
 * 2. In a column of provinces: the same province, also by its usual short name ("Jateng",
 *    "DKI", "DIY", "Babel", "Kaltim"). Only when at least half of the names are provinces:
 *    elsewhere "Jogja" may be the city.
 * 3. Close spellings: a letter typed wrong, left out, added or swapped ("Jawa Tenggah",
 *    "Bantem"). At most one slip in names of six letters or more, two from ten letters, three
 *    in very long names, and only inside words of four letters or more. Never between names
 *    that differ by a figure or a Roman numeral ("SMA 1", "SMA 2"; "Kelas II", "Kelas III"),
 *    between a regency and a city ("Kab. Bogor", "Kota Bogor"), between two provinces ("NTB",
 *    "NTT"), between two directions ("Aceh Tengah", "Aceh Tenggara"), by a whole word more
 *    ("Papua Barat", "Papua Barat Daya"), or inside a short word ("SMA", "SMK"; "Kelompok A",
 *    "Kelompok B"; "Jaya", "Raya").
 *
 * They stay suggestions: a person looks at every one before it is used.
 */

export type MergeReason = 'SAME_LETTERS' | 'PROVINCE' | 'CLOSE'

export interface MergeSuggestion {
  /** The values that would become one, most rows first. */
  values: FieldValue[]
  /** The proposed name for all of them. */
  into: string
  /** The least sure rule that brought them together. */
  reason: MergeReason
  /** Rows of all the values together. */
  rows: number
}

/** As many values as one "Gabungkan Nilai" step may hold. */
const MOST_VALUES = 500

/** The values of one column listed for merging: the most there are, and the longest. */
export const VALUE_LIST_LIMITS = { values: 5000, longest: 300 } as const

/** Words that say what kind of place a name is. */
const MARKERS = new Set(['prov', 'kab', 'kota', 'kec', 'kel', 'desa'])
const DIRECTIONS = new Set([
  ...['utara', 'selatan', 'barat', 'timur', 'tengah', 'tenggara', 'daya', 'laut', 'pusat'],
  ...['hulu', 'hilir', 'ulu', 'ilir'],
])
/** I to XXXIX, as in classes, grades and ranks. */
const ROMAN = /^(?=[ivx])x{0,3}(?:ix|iv|v?i{0,3})$/

/** A name taken apart for comparing. */
interface Name {
  key: string
  words: string[]
  /** Figures and Roman numerals in their order. */
  numbers: string
  markers: string
  province: Province | null
}

/** The province a name means; a bare figure is a code, never taken for a province here. */
const provinceOf = (text: string) => (/\p{L}/u.test(text) ? findProvince(text) : null)

function nameOf(text: string): Name {
  const words = nameWords(text)
  const numbers: string[] = []
  for (const word of words) {
    if (ROMAN.test(word)) numbers.push(word)
    else numbers.push(...(word.match(/\d+/g) ?? []))
  }
  return {
    key: nameKey(text),
    words,
    numbers: numbers.join('|'),
    markers: [...new Set(words.filter((word) => MARKERS.has(word)))].sort().join('|'),
    province: provinceOf(text),
  }
}

/**
 * Edits that turn one text into the other, two neighbours swapped counting as one. Beyond
 * `most` the counting stops and `most + 1` comes back.
 */
export function editDistance(a: string, b: string, most = Number.POSITIVE_INFINITY): number {
  if (a === b) return 0
  if (Math.abs(a.length - b.length) > most) return most + 1
  const width = b.length + 1
  let before = new Int32Array(width)
  let previous = Int32Array.from({ length: width }, (_, j) => j)
  let current = new Int32Array(width)
  let previousLow = 0
  for (let i = 1; i <= a.length; i += 1) {
    const x = a.charCodeAt(i - 1)
    current[0] = i
    let low = i
    for (let j = 1; j < width; j += 1) {
      const y = b.charCodeAt(j - 1)
      let best = Math.min(
        (previous[j] as number) + 1,
        (current[j - 1] as number) + 1,
        (previous[j - 1] as number) + (x === y ? 0 : 1),
      )
      if (i > 1 && j > 1 && x === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === y) {
        best = Math.min(best, (before[j - 2] as number) + 1)
      }
      current[j] = best
      if (best < low) low = best
    }
    // A swap reaches back two rows, so both must be beyond the limit.
    if (low > most && previousLow > most) return most + 1
    previousLow = low
    ;[before, previous, current] = [previous, current, before]
  }
  return Math.min(previous[width - 1] as number, most + 1)
}

/** Slips allowed between two keys of these lengths; 0 = too short to tell slips from names. */
function allowance(short: number, long: number): number {
  if (short >= 10) return Math.min(3, Math.max(2, Math.floor(long / 10)))
  return short >= 6 ? 1 : 0
}

/** Word by word: a slip stays inside a long enough word, and no word is added or changed. */
function wordsAgree(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    // A name with a whole word more is another name: "Papua Barat", "Papua Barat Daya".
    const [few, many] = a.length < b.length ? [a, b] : [b, a]
    const rest = [...many]
    return !few.every((word) => {
      const at = rest.indexOf(word)
      if (at >= 0) rest.splice(at, 1)
      return at >= 0
    })
  }
  return a.every((x, i) => {
    const y = b[i] as string
    if (x === y) return true
    if (DIRECTIONS.has(x) && DIRECTIONS.has(y)) return false
    const shorter = Math.min(x.length, y.length)
    const longer = Math.max(x.length, y.length)
    const edits = editDistance(x, y, 2)
    return edits === 1 ? shorter >= 4 && longer >= 5 : edits === 2 && shorter >= 7
  })
}

/** Rule 3, written out at the top. */
function closeSpelling(a: Name, b: Name): boolean {
  if (!a.key || !b.key || a.key === b.key) return false
  if (a.numbers !== b.numbers) return false
  if (a.markers && b.markers && a.markers !== b.markers) return false
  if (a.province && b.province && a.province.code !== b.province.code) return false
  const most = allowance(Math.min(a.key.length, b.key.length), Math.max(a.key.length, b.key.length))
  if (most === 0 || !wordsAgree(a.words, b.words)) return false
  return editDistance(a.key, b.key, most) <= most
}

/** Rule 1 for two texts. */
export const sameLetters = (a: string, b: string): boolean => {
  const key = nameKey(a)
  return key !== '' && key === nameKey(b)
}

/** Rule 3 for two texts. */
export const similarSpelling = (a: string, b: string): boolean =>
  closeSpelling(nameOf(a), nameOf(b))

const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' })
const byRows = (a: FieldValue, b: FieldValue) =>
  b.rows - a.rows || collator.compare(a.value, b.value) || (a.value < b.value ? -1 : 1)

/** Values with one key (rule 1). */
interface Unit {
  values: FieldValue[]
  rows: number
  name: Name
  province: Province | null
}

/** Units that may become one suggestion. */
interface Cluster {
  units: Unit[]
  rows: number
  /** What rule 3 compares: the official name for a province. */
  name: Name
  /** In a column of provinces: the province all of it means. */
  official: Province | null
  close: boolean
}

/** Letters of a key, counted, for a quick look before the real comparison. */
function lettersOf(key: string): Uint16Array {
  const counts = new Uint16Array(37)
  for (let i = 0; i < key.length; i += 1) {
    const c = key.charCodeAt(i)
    const at = c >= 97 && c <= 122 ? c - 97 : c >= 48 && c <= 57 ? c - 22 : 36
    counts[at] = (counts[at] as number) + 1
  }
  return counts
}

/** Every slip changes the letter counts by two at most, a swap not at all. */
function countsDiffer(a: Uint16Array, b: Uint16Array, most: number): boolean {
  let apart = 0
  for (let i = 0; i < a.length; i += 1) {
    apart += Math.abs((a[i] as number) - (b[i] as number))
    if (apart > 2 * most) return true
  }
  return false
}

/** Pairs of clusters with close spellings (rule 3), as lists of neighbours. */
function closePairs(clusters: Cluster[]): number[][] {
  const near: number[][] = clusters.map(() => [])
  const letters = clusters.map((c) => lettersOf(c.name.key))
  // Only names with the same figures can be close, so they are compared among themselves.
  const groups = new Map<string, number[]>()
  clusters.forEach((cluster, i) => {
    const group = groups.get(cluster.name.numbers)
    if (group) group.push(i)
    else groups.set(cluster.name.numbers, [i])
  })
  const keyOf = (i: number) => (clusters[i] as Cluster).name.key
  for (const group of groups.values()) {
    const sorted = group.sort((a, b) => keyOf(a).length - keyOf(b).length)
    for (let x = 0; x < sorted.length; x += 1) {
      const i = sorted[x] as number
      const a = (clusters[i] as Cluster).name
      for (let y = x + 1; y < sorted.length; y += 1) {
        const j = sorted[y] as number
        const b = (clusters[j] as Cluster).name
        const most = allowance(a.key.length, b.key.length)
        // Sorted by length: once the lengths are too far apart, they only grow further.
        if (b.key.length - a.key.length > most) break
        if (most === 0) continue
        if (countsDiffer(letters[i] as Uint16Array, letters[j] as Uint16Array, most)) continue
        if (closeSpelling(a, b)) {
          ;(near[i] as number[]).push(j)
          ;(near[j] as number[]).push(i)
        }
      }
    }
  }
  return near
}

const inCapitals = (text: string) => /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text)
const inMixedCase = (text: string) => /\p{Lu}/u.test(text) && /\p{Ll}/u.test(text)

/**
 * The name a suggestion proposes, written like the rest of the column: in capitals when most
 * names are, else in ordinary capitals ("Jawa Tengah"). A province gets its full name.
 */
function proposal(values: FieldValue[], official: Province | null, capitals: boolean): string {
  const styled = capitals ? inCapitals : inMixedCase
  if (official) {
    const key = provinceKey(official.name)
    const full = values.find((v) => styled(v.value) && provinceKey(v.value) === key)
    return full?.value ?? (capitals ? official.name.toUpperCase() : official.name)
  }
  const first = (values[0] as FieldValue).value
  const neat = values.find((v) => styled(v.value))?.value
  return neat ?? (capitals ? first.toUpperCase() : tidyName(first))
}

/** Suggestions for one column, the largest first. Values arrive once each, with their rows. */
export function suggestMerges(list: readonly FieldValue[]): MergeSuggestion[] {
  const sorted = [...list].sort(byRows)
  const lettered = sorted.filter((v) => /\p{L}/u.test(v.value))
  const capitals = lettered.filter((v) => inCapitals(v.value)).length * 2 > lettered.length

  const units = new Map<string, Unit>()
  for (const item of sorted) {
    const key = nameKey(item.value)
    if (!key) continue
    const unit = units.get(key)
    if (unit) {
      unit.values.push(item)
      unit.rows += item.rows
      unit.province ??= provinceOf(item.value)
    } else {
      const name = nameOf(item.value)
      units.set(key, { values: [item], rows: item.rows, name, province: name.province })
    }
  }
  const all = [...units.values()]
  const provinces = all.length > 0 && all.filter((u) => u.province).length * 2 >= all.length

  const clusters: Cluster[] = []
  const byProvince = new Map<string, Cluster>()
  for (const unit of all) {
    const province = provinces ? unit.province : null
    const known = province ? byProvince.get(province.code) : undefined
    if (known) {
      known.units.push(unit)
      known.rows += unit.rows
      continue
    }
    const cluster: Cluster = {
      units: [unit],
      rows: unit.rows,
      name: province ? nameOf(province.name) : unit.name,
      official: province,
      close: false,
    }
    clusters.push(cluster)
    if (province) byProvince.set(province.code, cluster)
  }

  const near = closePairs(clusters)
  const at = (i: number) => clusters[i] as Cluster
  const rank = clusters
    .map((_, i) => i)
    .sort(
      (a, b) =>
        at(b).rows - at(a).rows ||
        byRows(at(a).units[0]?.values[0] as FieldValue, at(b).units[0]?.values[0] as FieldValue),
    )
  const place = new Int32Array(clusters.length)
  rank.forEach((cluster, i) => {
    place[cluster] = i
  })
  // A close spelling joins the largest name it is close to, never a name that joined another
  // one: "Jawa Tenggah" may join "Jawa Tengah", but nothing joins "Jawa Tenggah" after that.
  const joined = new Int32Array(clusters.length).fill(-1)
  for (const i of rank) {
    const source = at(i)
    let anchor = -1
    for (const j of near[i] as number[]) {
      if (joined[j] !== -1 || (place[j] as number) > (place[i] as number)) continue
      // Two provinces never meet, not even through a third name close to both.
      const official = at(j).official
      if (official && source.official && official.code !== source.official.code) continue
      if (anchor === -1 || (place[j] as number) < (place[anchor] as number)) anchor = j
    }
    if (anchor === -1) continue
    joined[i] = anchor
    const target = at(anchor)
    target.units.push(...source.units)
    target.rows += source.rows
    target.close = true
    target.official ??= source.official
  }

  const out: MergeSuggestion[] = []
  for (const i of rank) {
    if (joined[i] !== -1) continue
    const cluster = at(i)
    const values = cluster.units.flatMap((u) => u.values).sort(byRows)
    if (values.length < 2) continue
    const shown = values.slice(0, MOST_VALUES)
    out.push({
      values: shown,
      into: proposal(shown, cluster.official, capitals),
      reason: cluster.close ? 'CLOSE' : cluster.units.length > 1 ? 'PROVINCE' : 'SAME_LETTERS',
      rows: shown.reduce((sum, v) => sum + v.rows, 0),
    })
  }
  return out
}
