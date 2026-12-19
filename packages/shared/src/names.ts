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
 * A value from administrative data, which often arrives in capitals: "KAB. BOGOR" ->
 * "Kab. Bogor", "DKI JAKARTA" -> "DKI Jakarta", "SMA/SMK SEDERAJAT" -> "SMA/SMK Sederajat".
 */
export function tidyName(text: string): string {
  const province = findProvince(text)
  if (province && provinceKey(province.name) === provinceKey(text)) return province.name
  return text
    .replace(/[\p{L}\p{N}]+/gu, plainWord)
    .split('/')
    .map((part) => titleCase(part, 'id'))
    .join('/')
}
