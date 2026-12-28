import { mariadbConfigSchema, type LiveRows } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { liveId, LiveRowsReader, type LiveColumn, type RunQuery } from '../src/data/live-rows.js'
import type { Meter } from '../src/data/service.js'

/** A table read straight from a made-up source, and what one visitor is charged for it. */
const access = {
  config: mariadbConfigSchema.parse({ host: 'sumber.test', database: 'uji', user: 'pembaca' }),
  password: '',
}
const live: LiveRows = { table: 'lowongan', key: 'no_baris', identity: [] }
const jabatan: LiveColumn = {
  name: 'jabatan',
  key: 'jabatan',
  label: 'Jabatan',
  type: 'TEXT',
  id: liveId(1),
  identity: false,
}
const all = { sql: '', values: [], ignored: [] }
const active = { sql: '`status` = ?', values: ['Aktif'], ignored: [] }

/** A source that answers after `ms` of the clock, and remembers what it was asked. */
function source(ms: number) {
  let time = 0
  const asked: string[] = []
  const run: RunQuery = async (_access, sql, _values, _timeout, onRow) => {
    asked.push(sql)
    await Promise.resolve()
    time += ms
    if (sql.startsWith('SELECT COUNT(*)')) await onRow([1234])
    else for (let i = 0; i < 3; i += 1) await onRow([`Jabatan ${i + 1}`])
  }
  return { run, asked, now: () => time }
}

/** One visitor's meter: refuses once `limit` ms are spent, and counts every check. */
function meter(limit = Infinity) {
  const seen = { checks: 0, spent: 0 }
  const visitor: Meter = {
    check: () => {
      seen.checks += 1
      if (seen.spent >= limit) throw new Error('RATE_LIMITED')
    },
    spend: (ms) => {
      seen.spent += ms
    },
  }
  return { visitor, seen }
}

describe('a table read straight from its source, for one visitor', () => {
  it('charges a count once, and nothing for the count it already knows', async () => {
    const db = source(15_000)
    const reader = new LiveRowsReader(db.now, db.run)
    const first = meter()
    expect(await reader.count(access, live, all, first.visitor)).toBe(1234)
    expect(first.seen).toEqual({ checks: 1, spent: 15_000 })

    const second = meter()
    expect(await reader.count(access, live, all, second.visitor)).toBe(1234)
    expect(second.seen).toEqual({ checks: 0, spent: 0 })
    expect(db.asked).toHaveLength(1)
  })

  it('lets visitors who ask at the same moment share one count', async () => {
    const db = source(5_000)
    const reader = new LiveRowsReader(db.now, db.run)
    const one = meter()
    const two = meter()
    const answers = await Promise.all([
      reader.count(access, live, active, one.visitor),
      reader.count(access, live, active, two.visitor),
    ])
    expect(answers).toEqual([1234, 1234])
    expect(db.asked).toHaveLength(1)
    expect(two.seen).toEqual({ checks: 0, spent: 0 })
  })

  it('refuses a visitor whose time is used up before asking the source, and keeps nothing', async () => {
    const db = source(1_000)
    const reader = new LiveRowsReader(db.now, db.run)
    const tired = meter(0)
    tired.seen.spent = 1
    await expect(reader.count(access, live, active, tired.visitor)).rejects.toThrow('RATE_LIMITED')
    expect(db.asked).toHaveLength(0)

    // Another visitor is not handed the refusal: the count is asked afresh.
    const fresh = meter()
    expect(await reader.count(access, live, active, fresh.visitor)).toBe(1234)
    expect(fresh.seen.checks).toBe(1)
  })

  it('keeps pages in the order of the key, so the first page of a filter is read once', async () => {
    const db = source(2_000)
    const reader = new LiveRowsReader(db.now, db.run)
    const first = meter()
    const at = { offset: 0, count: 20 }
    const rows = await reader.page(access, live, [jabatan], active, at, null, first.visitor)
    expect(rows).toEqual([['Jabatan 1'], ['Jabatan 2'], ['Jabatan 3']])
    expect(first.seen.spent).toBe(2_000)

    const again = meter()
    expect(await reader.page(access, live, [jabatan], active, at, null, again.visitor)).toEqual(
      rows,
    )
    expect(again.seen).toEqual({ checks: 0, spent: 0 })
    // Another page or another filter is a new question.
    await reader.page(
      access,
      live,
      [jabatan],
      active,
      { offset: 20, count: 20 },
      null,
      again.visitor,
    )
    await reader.page(access, live, [jabatan], all, at, null, again.visitor)
    expect(again.seen.checks).toBe(2)
    expect(db.asked).toHaveLength(3)
  })

  it('charges an ordered window once for every page it serves', async () => {
    const db = source(3_000)
    const reader = new LiveRowsReader(db.now, db.run)
    const order = { column: jabatan, dir: 'DESC' as const }
    const first = meter()
    await reader.page(access, live, [jabatan], all, { offset: 0, count: 20 }, order, first.visitor)
    const next = meter()
    await reader.page(access, live, [jabatan], all, { offset: 20, count: 20 }, order, next.visitor)
    expect(first.seen.spent).toBe(3_000)
    expect(next.seen).toEqual({ checks: 0, spent: 0 })
    expect(db.asked).toHaveLength(1)
  })

  it('asks the source again once a kept answer is ten minutes old', async () => {
    let time = 0
    const asked: string[] = []
    const run: RunQuery = async (_access, sql, _values, _timeout, onRow) => {
      asked.push(sql)
      await onRow([7])
    }
    const reader = new LiveRowsReader(() => time, run)
    await reader.count(access, live, all)
    time += 9 * 60_000
    await reader.count(access, live, all)
    time += 2 * 60_000
    await reader.count(access, live, all)
    expect(asked).toHaveLength(2)
  })
})
