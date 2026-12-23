import { describe, expect, it } from 'vitest'
import { formatDate, formatDateTime, formatShortDateTime } from './format'

// 23 December 2026, 16.05.09 UTC: 23.05.09 in Jakarta.
const AT = '2026-12-23T16:05:09.000Z'

describe('times', () => {
  it('names the zone WIB in both languages', () => {
    expect(formatDateTime(AT, 'id')).toMatch(/23\.05\.09 WIB$/)
    expect(formatDateTime(AT, 'en')).toMatch(/23:05:09 WIB$/)
    expect(formatDateTime(AT, 'en')).not.toMatch(/GMT/)
  })

  it('shows the Jakarta day, also just after midnight there', () => {
    // 17.30 UTC is 00.30 the next day in Jakarta.
    expect(formatDateTime('2026-12-23T17:30:00.000Z', 'en')).toMatch(/^24 Dec 2026/)
    expect(formatDate('2026-12-23T17:30:00.000Z', 'id')).toBe('24 Des 2026')
    expect(formatShortDateTime(AT, 'en')).toBe('23 Dec, 23:05')
  })

  it('gives back a value that is not a time as it came', () => {
    expect(formatDateTime('bukan-waktu', 'en')).toBe('bukan-waktu')
  })
})
