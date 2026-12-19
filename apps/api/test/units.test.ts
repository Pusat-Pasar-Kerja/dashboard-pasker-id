import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { slugify } from '../src/content/publish.js'
import { decodeText, findDelimiter } from '../src/data/csv.js'
import { following, nextRefresh } from '../src/data/jobs.js'
import { bareSql, sqlProblem } from '../src/data/mariadb.js'
import { readDataFile } from '../src/data/raw.js'
import { readDay } from '../src/engine/build.js'
import { cleanFilename, disposition } from '../src/files/receive.js'
import { pagePolicy, withPreview } from '../src/routes/pages.js'

describe('what may be sent to a source database', () => {
  it('lets one question through', () => {
    for (const sql of [
      'SELECT 1',
      'select provinsi, count(*) from lowongan group by provinsi;',
      'WITH x AS (SELECT 1 AS a) SELECT a FROM x',
      "SELECT 'hapus; DROP TABLE x' AS kalimat",
      'SELECT `delete` FROM t -- sleep(5)',
      '(SELECT 1) UNION (SELECT 2)',
      // One text: the session reads a backslash the same way.
      "SELECT 'a\\' ; DROP TABLE t -- ' AS kalimat",
    ])
      expect(sqlProblem(sql), sql).toBeNull()
  })

  it('stops everything else', () => {
    const problems: [string, string][] = [
      ['UPDATE t SET a = 1', 'NOT_SELECT'],
      ['SHOW TABLES', 'NOT_SELECT'],
      ['SELECT 1; DROP TABLE t', 'MANY_STATEMENTS'],
      ["SELECT * FROM t INTO OUTFILE '/tmp/a'", 'FORBIDDEN'],
      ['SELECT * FROM t FOR UPDATE', 'FORBIDDEN'],
      ['SELECT SLEEP (10)', 'FORBIDDEN'],
      ["SELECT LOAD_FILE('/etc/passwd')", 'FORBIDDEN'],
      ['SELECT /*!50000 SLEEP(5) */ 1', 'FORBIDDEN'],
      ['SELECT 1 INTO @a', 'FORBIDDEN'],
      // A quote inside a comment opens nothing, so the rest is still read.
      ["SELECT 1 /* ' */ INTO OUTFILE '/tmp/a' -- '", 'FORBIDDEN'],
      ["SELECT 1 -- it's\n; DROP TABLE t -- '", 'MANY_STATEMENTS'],
      ["SELECT 1 # '\n INTO @a # '", 'FORBIDDEN'],
      ["SELECT 'a", 'UNCLOSED'],
      ['SELECT 1 /* a', 'UNCLOSED'],
      ['SELECT `a FROM t', 'UNCLOSED'],
    ]
    for (const [sql, problem] of problems) expect(sqlProblem(sql), sql).toBe(problem)
  })

  it('never reads the database of this website', () => {
    const own = (sql: string) => sqlProblem(sql, 'dashboard')
    for (const sql of [
      'SELECT * FROM dashboard.users',
      'SELECT * FROM `dashboard` . `users`',
      'SELECT * FROM lowongan, Dashboard/**/.users',
      'SELECT (SELECT COUNT(*) FROM "dashboard".users)',
    ])
      expect(own(sql), sql).toBe('OWN_DATABASE')
    for (const sql of [
      'SELECT dashboard FROM lowongan',
      "SELECT 'dashboard.users' AS teks FROM lowongan -- dashboard.users",
      'SELECT l.dashboard.x FROM l',
      'SELECT * FROM data_dashboard.lowongan',
    ])
      expect(own(sql), sql).toBeNull()
  })

  it('looks past comments and quoted text', () => {
    expect(bareSql("SELECT 'a''b; c' /* x; */ FROM t # ; akhir")).not.toContain(';')
  })
})

describe('files people bring', () => {
  it('finds the separator and the encoding', () => {
    expect(findDelimiter('a;b;c\n1,5;2,5;3\n')).toBe(';')
    expect(findDelimiter('a\tb\n1\t2\n')).toBe('\t')
    expect(decodeText(Buffer.from([0x52, 0xe9, 0x73]))).toBe('Rés')
  })

  it('skips a title above the headings', () => {
    const { raw, headerRow } = readDataFile(
      Buffer.from('Laporan Lowongan 2026,,\n,,\nProvinsi,Bulan,Jumlah\nBali,Jan,3\n'),
      'csv',
      {},
    )
    expect(headerRow).toBe(3)
    expect(raw.headings).toEqual(['Provinsi', 'Bulan', 'Jumlah'])
    expect(raw.rows).toBe(1)
  })

  it('reads days the way they are written here', () => {
    const day = (text: string) => {
      const n = readDay(text)
      return n === null ? null : new Date(n * 86_400_000).toISOString().slice(0, 10)
    }
    expect(day('17/08/2026')).toBe('2026-08-17')
    expect(day('17 Agustus 2026')).toBe('2026-08-17')
    expect(day('2026-08-17 10:00:00')).toBe('2026-08-17')
    expect(day('Agustus 2026')).toBe('2026-08-01')
    expect(day('31/02/2026')).toBeNull()
    expect(day('32 orang')).toBeNull()
  })

  it('keeps file names harmless', () => {
    const name = cleanFilename('../../etc/pass\u0000wd.csv')
    for (const bad of ['/', '\\', '\u0000']) expect(name.includes(bad)).toBe(false)
    expect(disposition('attachment', 'Data "é".csv')).toMatch(/^attachment; filename="[^"é]*"/)
  })
})

describe('schedules', () => {
  const at = (iso: string) => Date.parse(iso)
  it('keeps the time of day in Jakarta', () => {
    const now = at('2026-12-19T21:00:00Z') // 04.00 WIB on the 20th
    expect(nextRefresh(1440, '05:00', now)?.toISOString()).toBe('2026-12-19T22:00:00.000Z')
    expect(nextRefresh(1440, '03:00', now)?.toISOString()).toBe('2026-12-20T20:00:00.000Z')
    expect(nextRefresh(60, '05:00', now)?.toISOString()).toBe('2026-12-19T22:00:00.000Z')
    expect(nextRefresh(null, undefined, now)).toBeNull()
  })

  it('does not catch up on runs a sleeping server missed', () => {
    const planned = at('2026-12-01T22:00:00Z')
    const next = following(planned, 1440, at('2026-12-19T08:00:00Z'))
    expect(next.toISOString()).toBe('2026-12-19T22:00:00.000Z')
  })
})

describe('addresses and pages', () => {
  it('turns titles into addresses', () => {
    expect(slugify('Kebutuhan Tenaga Kerja 2026')).toBe('kebutuhan-tenaga-kerja-2026')
    expect(slugify('  Café & Résumé!  ')).toBe('cafe-resume')
    expect(slugify('2026')).toBe('data-2026')
    expect(slugify('!!!')).toBe('data-publik')
  })

  it('fills in every part of the real index.html', () => {
    const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8')
    const out = withPreview(html, {
      title: 'Judul $1 "Uji"',
      description: 'Penjelasan uji.',
      url: 'https://contoh.id/dashboard/lihat/uji',
      index: false,
    })
    expect(out).toContain('<title>Judul $1 &quot;Uji&quot;</title>')
    expect(out).toMatch(/property="og:title"\s+content="Judul \$1 &quot;Uji&quot;"/)
    expect(out.match(/content="Penjelasan uji\."/g)).toHaveLength(2)
    expect(out).toMatch(/name="robots"\s+content="noindex, nofollow"/)
    expect(out).toContain('<link rel="canonical" href="https://contoh.id/dashboard/lihat/uji" />')
  })

  it('keeps the policy of shared pages equal to the one of the website', () => {
    const htaccess = readFileSync(new URL('../../web/public/.htaccess', import.meta.url), 'utf8')
    expect(htaccess).toContain(pagePolicy("'none'"))
  })
})
