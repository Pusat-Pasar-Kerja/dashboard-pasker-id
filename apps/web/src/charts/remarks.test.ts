import type { QueryResult } from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { missingFigure, noFigures, noRows, withheldNotes } from './remarks'

const t = ((key: string, values?: { count?: number }) =>
  values?.count === undefined ? key : `${key}:${values.count}`) as unknown as TFunction

const answer = (more: Partial<QueryResult>, people = false) =>
  ({
    dims: [],
    measures: [{ label: 'Jumlah' }],
    rows: [{ d: ['Bali'], m: [12] }],
    masked: 0,
    source_rows: 12,
    stamp: { as_of: null, refreshed_at: null, people: people ? { min: 10, rounded: true } : null },
    ...more,
  }) as unknown as QueryResult

describe('what a chart says when figures are missing', () => {
  it('does not promise "nobody" when it may be "too few"', () => {
    const none = { rows: [], source_rows: 0 }
    expect(noRows(answer(none), t)?.body).toBe('chart.emptyBody')
    expect(noRows(answer(none, true), t)?.body).toBe('chart.emptyPeople:10')
    expect(missingFigure(answer({}, true), t)).toBe('chart.noValuePeople')
    expect(noRows(answer({}), t)).toBeNull()
  })

  it('tells withheld figures from figures that were never filled in', () => {
    const blank = { rows: [{ d: ['Bali'], m: [null] }] }
    expect(noFigures(answer(blank), t)).toMatchObject({ withheld: false })
    expect(noFigures(answer({ rows: [{ d: ['Bali'], m: [null], x: 1 }] }), t)).toMatchObject({
      title: 'chart.allMasked',
      withheld: true,
    })
    expect(noFigures(answer({ rows: [], masked: 3 }, true), t)?.withheld).toBe(true)
    expect(noFigures(answer({}), t)).toBeNull()
    // A list of names has no figures to miss.
    expect(noFigures(answer({ measures: [], rows: [{ d: ['Bali'], m: [] }] }), t)).toBeNull()
    expect(noFigures(answer({ measures: [], rows: [], masked: 2 }, true), t)?.withheld).toBe(true)
  })

  it('names both kinds of protection under the chart', () => {
    const rows: QueryResult['rows'] = [
      { d: ['Bali'], m: [12] },
      { d: ['Papua'], m: [null], x: 1 },
    ]
    expect(withheldNotes(answer({ rows, masked: 2 }, true), t)).toEqual([
      'chart.masked:2',
      'chart.maskedSome',
    ])
    expect(withheldNotes(answer({}, true), t)).toEqual([])
    expect(withheldNotes(answer({ rows: [], source_rows: 0 }, true), t)).toEqual([])
  })
})
