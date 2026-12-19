import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import mysql from 'mysql2/promise'

/**
 * Builds a fresh `dashboard_test` database on the LOCAL instance before integration tests:
 * baseline schema + all migrations, and CRUD-only grants for the dev app user (same shape
 * as production). The developer's `dashboard` database is never touched by tests.
 */
export const TEST_DATABASE = 'dashboard_test'
export const TEST_SOURCE = 'dashboard_test_sumber'
/** Has the same tables as this website under another name, as a mistaken connection would. */
export const TEST_COPY = 'dashboard_test_salinan'

const repoRoot = new URL('../../../../', import.meta.url)

function readCnf(): Record<string, string> {
  const file = new URL('.local-db/root-client.cnf', repoRoot)
  if (!existsSync(file)) throw new Error('Local database not initialised. Run: npm run db:init')
  const values: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([a-z_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (match?.[1] && match[2] !== undefined) values[match[1]] = match[2]
  }
  return values
}

export default async function setup() {
  // Files written by earlier test runs (git-ignored, on the repo drive).
  rmSync(new URL('.private-storage/test/', repoRoot), { recursive: true, force: true })
  mkdirSync(new URL('.private-storage/test/', repoRoot), { recursive: true })
  const cnf = readCnf()
  if (!['127.0.0.1', 'localhost'].includes(cnf.host ?? '')) {
    throw new Error('Integration tests only run against the local database.')
  }
  const conn = await mysql.createConnection({
    host: cnf.host,
    port: Number(cnf.port),
    user: cnf.user,
    password: cnf.password,
    multipleStatements: true,
  })
  try {
    await conn.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE}`)
    await conn.query(
      `CREATE DATABASE ${TEST_DATABASE} CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`,
    )
    await conn.query(`USE ${TEST_DATABASE}`)
    const baseline = readFileSync(new URL('database/01_tabel.sql', repoRoot), 'utf8')
      .replace(/^CREATE DATABASE[\s\S]*?;/im, '')
      .replace(/^USE\s+`?dashboard`?\s*;/im, '')
    await conn.query(baseline)
    const migrations = new URL('database/migrations/', repoRoot)
    const files = existsSync(migrations) ? readdirSync(migrations) : []
    for (const name of files.filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort()) {
      await conn.query(readFileSync(new URL(name, migrations), 'utf8'))
    }
    // Stands in for the source database, which is somebody else's.
    await conn.query(`DROP DATABASE IF EXISTS ${TEST_SOURCE}`)
    await conn.query(`CREATE DATABASE ${TEST_SOURCE} CHARACTER SET utf8mb4`)
    await conn.query(
      `CREATE TABLE ${TEST_SOURCE}.uji_lowongan (
         id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, provinsi VARCHAR(80) NULL,
         status VARCHAR(20) NULL, jumlah INT NULL, tanggal DATE NULL, email_kontak VARCHAR(120) NULL
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    )
    await conn.query(
      `CREATE TABLE ${TEST_SOURCE}.uji_pelamar (kode BIGINT UNSIGNED NULL, provinsi VARCHAR(80) NULL)
         ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    )
    await conn.query(`DROP DATABASE IF EXISTS ${TEST_COPY}`)
    await conn.query(`CREATE DATABASE ${TEST_COPY} CHARACTER SET utf8mb4`)
    for (const name of ['user_sessions', 'content_revisions', 'share_links']) {
      await conn.query(`CREATE TABLE ${TEST_COPY}.${name} (id INT) ENGINE=InnoDB`)
    }
    for (const host of ['127.0.0.1', 'localhost']) {
      await conn.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON ${TEST_DATABASE}.* TO 'dashboard_dev'@'${host}'`,
      )
      await conn.query(
        `GRANT SELECT, INSERT, DELETE ON ${TEST_SOURCE}.* TO 'dashboard_dev'@'${host}'`,
      )
      await conn.query(`GRANT SELECT ON ${TEST_COPY}.* TO 'dashboard_dev'@'${host}'`)
    }
  } finally {
    await conn.end()
  }
}
