import type { MapLevel } from './content.js'
import { nameKey, nameWords } from './names.js'
import { findProvince } from './provinces.js'

/**
 * Regencies and cities (kabupaten/kota) on the map. Their list of 514 comes with the borders,
 * so pages without such a map never load it; this module knows how their names are written.
 */
export interface Regency {
  /** Kemendagri code: "32.01". */
  code: string
  /** As Badan Informasi Geospasial writes it: "Bogor" is the regency, "Kota Bogor" the city. */
  name: string
  /** Code of the province: "32". */
  province: string
}

export type RegencyKind = 'REGENCY' | 'CITY'

/** In the border file every city starts with "Kota"; "Kotabaru" is a regency. */
export const regencyKind = (regency: Pick<Regency, 'name'>): RegencyKind =>
  /^kota\s/i.test(regency.name.trim()) ? 'CITY' : 'REGENCY'

/** "Bogor" -> "Kabupaten Bogor"; a city keeps its name. "Kep." is written out in full. */
export function regencyName(regency: Pick<Regency, 'name'>): string {
  const name = regency.name
    .trim()
    .replace(/\bKep\.\s*/g, 'Kepulauan ')
    // A conjunction inside a name stays small, as in "Pangkajene dan Kepulauan".
    .replace(/\sDan\s/g, ' dan ')
  return regencyKind(regency) === 'CITY' ? name : `Kabupaten ${name}`
}

/** "32.01", "3201" or "32 01" -> "32.01"; null for any other text. */
export function regencyCode(text: string): string | null {
  const found = /^\s*(\d{2})[.\s]?(\d{2})\s*$/.exec(text)
  return found ? `${found[1]}.${found[2]}` : null
}

/** Words in front of a name that say what it is, the longest first. */
const PREFIXES: { words: string[]; kind: RegencyKind }[] = [
  // "Kota Adm." and "Kota Administrasi", as the cities of Jakarta are called.
  { words: ['kota', 'adm'], kind: 'CITY' },
  // "Kab. Adm." and "Kabupaten Administrasi": Kepulauan Seribu.
  { words: ['kab', 'adm'], kind: 'REGENCY' },
  // Older words for a city, still found in older data.
  { words: ['kotamadya'], kind: 'CITY' },
  { words: ['kodya'], kind: 'CITY' },
  { words: ['kota'], kind: 'CITY' },
  // "Kab." and "Kabupaten" are one word for `nameWords`.
  { words: ['kab'], kind: 'REGENCY' },
  // "Administrasi Kepulauan Seribu", as the border file writes it.
  { words: ['adm'], kind: 'REGENCY' },
]

interface Parsed {
  /** Null when the name has no word in front: then a regency comes first. */
  kind: RegencyKind | null
  /** The name without the words in front: "kotabogor" -> "bogor". */
  key: string
  /** The whole name: "Kota Baru" may be the regency Kotabaru. */
  whole: string
}

function parse(text: string): Parsed {
  // "(Kab.)" or "(Sitaro)" after a name says nothing the name itself does not.
  const words = nameWords(text.replace(/\([^)]*\)/g, ' '))
  const whole = nameKey(words.join(' '))
  for (const prefix of PREFIXES) {
    if (prefix.words.every((word, i) => words[i] === word) && words.length > prefix.words.length) {
      return { kind: prefix.kind, key: nameKey(words.slice(prefix.words.length).join(' ')), whole }
    }
  }
  return { kind: null, key: whole, whole }
}

/**
 * True for a value written as a regency or a city: "Kab. Bogor", "KOTA BANDUNG", "Kota Adm.
 * Jakarta Pusat", or a code such as "32.01". A name alone ("Bogor") needs the list to be known.
 */
export function looksLikeRegency(text: string | null | undefined): boolean {
  if (!text) return false
  return regencyCode(text) !== null || parse(text).kind !== null
}

/**
 * Provinces or regencies, decided by the values of a column: regencies when more of them are
 * written as a regency or city than name a province. Values that are neither do not count.
 */
export function guessMapLevel(values: Iterable<string | null | undefined>): MapLevel {
  let provinces = 0
  let regencies = 0
  for (const value of values) {
    if (looksLikeRegency(value)) regencies += 1
    else if (findProvince(value)) provinces += 1
  }
  return regencies > provinces ? 'REGENCY' : 'PROVINCE'
}

/**
 * Other names of some units: renamed in recent years, or written another way often enough to
 * be in data. Spaces, capitals and "Kab."/"Kabupaten" need no entry, as `nameKey` ignores them:
 * "Pangkal Pinang" is "Pangkalpinang", "Toli-Toli" is "Tolitoli".
 */
const ALIASES: Record<string, string[]> = {
  // Renamed from Toba Samosir in 2020.
  '12.12': ['Toba Samosir'],
  // Another spelling of the city.
  '12.77': ['Kota Padang Sidempuan'],
  // Another spelling, with Muara for Muaro.
  '15.05': ['Muara Jambi'],
  // The short name everyone uses.
  '16.12': ['PALI'],
  // Solo is the everyday name of Surakarta.
  '33.72': ['Kota Solo'],
  // Renamed from Kabupaten Pontianak in 2014; "Pontianak" alone stays the city.
  '61.02': ['Kabupaten Pontianak'],
  // Renamed from Pasir in 2007.
  '64.01': ['Pasir'],
  // Often written without "Kepulauan".
  '71.03': ['Sangihe'],
  '71.04': ['Talaud'],
  '71.09': ['Siau Tagulandang Biaro', 'Sitaro'],
  '73.01': ['Selayar'],
  // The short name everyone uses, and the name without "dan".
  '73.10': ['Pangkep', 'Pangkajene Kepulauan'],
  // The short name everyone uses.
  '73.14': ['Sidrap'],
  // Renamed from Mamuju Utara in 2017.
  '76.01': ['Mamuju Utara'],
  // Renamed from Maluku Tenggara Barat in 2019.
  '81.03': ['Maluku Tenggara Barat'],
  // Often written without "Kepulauan".
  '82.72': ['Kota Tidore'],
}

/** Finds the unit a value means: by code, by name, then by an older or other name. */
export type RegencyFinder = (text: string | null | undefined) => Regency | null

/**
 * A finder for the units of the border file. A name without "Kab." or "Kota" is the regency
 * when both exist ("Bogor"), and the city when only the city does ("Pontianak").
 */
export function regencyFinder(regencies: readonly Regency[]): RegencyFinder {
  const byCode = new Map<string, Regency>()
  const names = new Map<string, Regency>()
  const aliases = new Map<string, Regency>()
  const slot = (kind: RegencyKind, key: string) => `${kind}:${key}`
  for (const regency of regencies) {
    byCode.set(regency.code, regency)
    const kind = regencyKind(regency)
    names.set(slot(kind, parse(regency.name).key), regency)
  }
  for (const [code, list] of Object.entries(ALIASES)) {
    const regency = byCode.get(code)
    if (!regency) continue
    for (const alias of list) {
      const parsed = parse(alias)
      aliases.set(slot(parsed.kind ?? regencyKind(regency), parsed.key), regency)
    }
  }
  return (text) => {
    if (!text) return null
    const code = regencyCode(text)
    if (code) return byCode.get(code) ?? null
    const { kind, key, whole } = parse(text)
    if (!key) return null
    const tries =
      kind === 'CITY'
        ? [slot('CITY', key), slot('CITY', whole), slot('REGENCY', whole)]
        : kind === 'REGENCY'
          ? [slot('REGENCY', key)]
          : [slot('REGENCY', key), slot('CITY', key)]
    // Today's names before older ones: "Pontianak" is the city, not the old regency.
    for (const list of [names, aliases]) {
      for (const at of tries) {
        const found = list.get(at)
        if (found) return found
      }
    }
    return null
  }
}
