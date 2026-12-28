import { describe, expect, it } from 'vitest'
import { datesIn, FUNCTION_ALIASES, parseFormula, withDays, type FormulaNode } from './formula.js'

const resolve = (key: string) =>
  key === 'tanggal_berakhir'
    ? { id: '1', type: 'date' as const }
    : key === 'status'
      ? { id: '2', type: 'text' as const }
      : null
const read = (text: string) => parseFormula(text, resolve)
const nodeOf = (text: string): FormulaNode => {
  const parsed = read(text)
  if (!parsed.ok) throw new Error(`${parsed.error} at ${parsed.at}`)
  return parsed.node
}

describe('the day functions', () => {
  it('know the Indonesian and the English names, in any letters', () => {
    for (const text of ['HARI_INI()', 'TODAY()', 'hari_ini()', 'Today()']) {
      const parsed = read(text)
      expect(parsed.ok && parsed.type).toBe('date')
      expect(parsed.ok && parsed.node).toEqual({ t: 'call', fn: 'TODAY', args: [] })
    }
    for (const text of ['TANGGAL_ACUAN()', 'REFERENCE_DATE()', 'tanggal_acuan()']) {
      const parsed = read(text)
      expect(parsed.ok && parsed.node).toEqual({ t: 'call', fn: 'REFERENCE_DATE', args: [] })
    }
    expect(FUNCTION_ALIASES).toEqual({ HARI_INI: 'TODAY', TANGGAL_ACUAN: 'REFERENCE_DATE' })
  })

  it('take nothing between the brackets, and count as dates', () => {
    const refused = read('HARI_INI(1)')
    expect(refused.ok ? null : refused.error).toBe('ARGUMENTS')
    const status = read(
      "IF(COALESCE([tanggal_berakhir], HARI_INI()) >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')",
    )
    expect(status.ok && status.type).toBe('text')
    expect(read('DAYS_BETWEEN([tanggal_berakhir], HARI_INI())').ok).toBe(true)
    expect(read('YEAR(TANGGAL_ACUAN())').ok).toBe(true)
    const wrong = read("CONCAT(HARI_INI(), 'x') + 1")
    expect(wrong.ok).toBe(false)
  })

  it('say which of them a formula uses', () => {
    expect([...datesIn(nodeOf('[tanggal_berakhir] >= TANGGAL_ACUAN()'))]).toEqual([
      'REFERENCE_DATE',
    ])
    expect(datesIn(nodeOf('DAYS_BETWEEN(HARI_INI(), TANGGAL_ACUAN())')).size).toBe(2)
    expect(datesIn(nodeOf("IF([status] = 'Aktif', 1, 0)")).size).toBe(0)
    expect(datesIn(nodeOf('NOT ([tanggal_berakhir] < HARI_INI())')).size).toBe(1)
  })

  it('are written out as the days of the question, everywhere in the formula', () => {
    const node = nodeOf('IF([tanggal_berakhir] >= TANGGAL_ACUAN(), HARI_INI(), [tanggal_berakhir])')
    const days = { TODAY: '2026-12-28', REFERENCE_DATE: '2026-12-22' }
    const text = JSON.stringify(withDays(node, days))
    expect(text).toContain('{"t":"day","v":"2026-12-22"}')
    expect(text).toContain('{"t":"day","v":"2026-12-28"}')
    expect(text).not.toContain('REFERENCE_DATE')
    expect(text).not.toContain('"TODAY"')
    // The formula itself stays as it was saved.
    expect(JSON.stringify(node)).toContain('REFERENCE_DATE')
    // Another day is another formula, so what is kept of it is kept apart.
    const tomorrow = JSON.stringify(withDays(node, { ...days, TODAY: '2026-12-29' }))
    expect(tomorrow).not.toBe(text)
  })
})
