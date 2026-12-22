import { findProvince, provinceKey } from './provinces.js'
import { titleCase } from './title-case.js'

/** As long as a label may be. */
const LONGEST = 150
/** Abbreviations that keep their capitals; words with a figure (D3, S1) do so as well. */
const ABBREVIATION =
  /^(id|kbji|kbli|bps|bpjs|ump|umk|sd|smp|smk|sma|nib|ptn|pts|lpk|blk|tpt|tpak|pt|cv|bumn|bumd|umkm|dki|ntt|ntb|tni|pns|asn|it|ii|iii|iv|vi|vii|viii|ix)$/i

/** One word as it should look before the small words of a title are decided. */
const plainWord = (word: string) =>
  ABBREVIATION.test(word) || /\d/.test(word) ? word.toUpperCase() : word.toLowerCase()

/** Column types of a source table that never become a field: bytes and shapes. */
export const UNREADABLE_SQL_TYPE =
  /^(tinyblob|blob|mediumblob|longblob|binary|varbinary|bit|geometry|point|linestring|polygon)/i

/**
 * "Jumlah Orang (Laki-laki)" -> "jumlah_orang_laki_laki". Charts remember columns by this key,
 * so the rule may never change for columns that exist.
 */
export function fieldKey(name: string, taken: Set<string>): string {
  let base = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56)
  if (!/^[a-z]/.test(base)) base = `kolom_${base}`.replace(/_+$/, '')
  let key = base
  for (let n = 2; taken.has(key); n += 1) key = `${base}_${n}`
  taken.add(key)
  return key
}

/** "jumlah_orang" -> "Jumlah Orang"; headings people typed stay as they are. */
export function fieldLabel(name: string): string {
  const text = name.replace(/\s+/g, ' ').trim()
  if (/\s/.test(text) || !/^[a-z0-9_]+$/i.test(text)) return text.slice(0, LONGEST)
  const words = text
    // "tanggalTutup" is two words too.
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .split('_')
    .filter(Boolean)
    .map(plainWord)
  return titleCase(words.join(' '), 'id').slice(0, LONGEST)
}

/**
 * "D.I.", "P.T.", "S.KOM.": title case leaves words with full stops alone (they may be file
 * names), so every piece between the stops gets its capital here: "D.I.", "P.T.", "S.Kom.".
 */
const dotted = (token: string) =>
  token.replace(/\p{L}[\p{L}\p{N}]*/gu, (piece) =>
    ABBREVIATION.test(piece) || /\d/.test(piece) || piece.length === 1
      ? piece.toUpperCase()
      : piece.charAt(0).toUpperCase() + piece.slice(1).toLowerCase(),
  )

/**
 * A value from administrative data, which often arrives in capitals: "KAB. BOGOR" ->
 * "Kab. Bogor", "DKI JAKARTA" -> "DKI Jakarta", "SMA/SMK SEDERAJAT" -> "SMA/SMK Sederajat".
 */
export function tidyName(text: string): string {
  const province = findProvince(text)
  if (province && provinceKey(province.name) === provinceKey(text)) return province.name
  return text
    .split(/(\s+)/)
    .map((token) =>
      /\p{L}\.\p{L}/u.test(token) && !/@|:\/\//.test(token)
        ? dotted(token)
        : token.replace(/[\p{L}\p{N}]+/gu, plainWord),
    )
    .join('')
    .split('/')
    .map((part) => titleCase(part, 'id'))
    .join('/')
}

/** Short forms that stand for the same word in Indonesian names: "Kab." is "Kabupaten". */
const SAME_WORD: Record<string, string> = {
  kabupaten: 'kab',
  kecamatan: 'kec',
  kelurahan: 'kel',
  kepulauan: 'kep',
  provinsi: 'prov',
  propinsi: 'prov',
  administrasi: 'adm',
}

/**
 * The words of a name as they are compared: no capitals, accents or punctuation. A minus sign
 * before a figure stays, as the word "minus", so "-5" never becomes "5".
 */
export function nameWords(text: string): string[] {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/(^|[^\p{L}\p{N}])-(?=\p{N})/gu, '$1 minus ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => SAME_WORD[word] ?? word)
}

/**
 * One key for one name however it is written: "JAWA  TENGAH", "Jawa-Tengah" and "jawa tengah."
 * all give "jawatengah", and "Kab. Bogor" is "Kabupaten Bogor". Figures written apart stay
 * apart, so the codes "1.11" and "11.1" never become one. '' for a text without letters or
 * figures.
 */
export function nameKey(text: string): string {
  let key = ''
  for (const word of nameWords(text)) {
    if (/\d$/.test(key) && /^\d/.test(word)) key += '|'
    key += word
  }
  return key
}
