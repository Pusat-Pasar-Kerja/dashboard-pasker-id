/**
 * Fills the LOCAL database with made-up accounts, data, charts, dashboards and a story, to
 * develop and demonstrate with. Everything goes through the same API as real work.
 *
 *   npm run db:start        start the local database
 *   npm run db:source       optional: a made-up source database for connections and SQL Lab
 *   npm run db:seed         may be repeated: the workspace "Contoh Pasar Kerja" is rebuilt
 *
 * The password of the sample accounts comes from SEED_PASSWORD, or is made once and kept in a
 * local file that git ignores. It is never printed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  toCsv,
  type AdminUserDto,
  type ContentBundle,
  type ContentDetail,
  type ContentKind,
  type ContentListItem,
  type DatasetDetail,
  type ItemsAnswer,
  type PublicShareDto,
  type PublishRequestDto,
  type QueryResult,
  type RefreshAnswer,
  type TrashItem,
  type UploadPreview,
  type WorkspaceDto,
  type WorkspaceMemberDto,
  type WorkspaceRole,
} from '@dashboard/shared'
import { createApp } from '../src/app.js'
import { hashPassword } from '../src/auth/passwords.js'
import { revokeUserSessions } from '../src/auth/sessions.js'
import { turnOffTwoFactor } from '../src/auth/two-factor.js'
import { loadConfig, type AppConfig } from '../src/config/env.js'
import { loadEnvironment } from '../src/config/load-env.js'
import { createPool } from '../src/db/pool.js'
import { execute, insertedId, selectOne, withTransaction, type Db } from '../src/db/tx.js'
import { temporaryPassword } from '../src/lib/crypto.js'
import { createServices } from '../src/services.js'
import { createSettingsService } from '../src/settings/service.js'
import { charts, type FindField } from './demo/charts.js'
import { checkContent, type PageCheck } from './demo/check.js'
import { datasets, RELATIONS, SAMPLE, type DatasetKey } from './demo/datasets.js'
import { dashboards } from './demo/pages.js'
import { story } from './demo/story.js'
import { Visitor } from './demo/visitor.js'

const PASSWORD_FILE = fileURLToPath(new URL('../../../.local-db/akun-contoh.txt', import.meta.url))
const WORKSPACE = {
  workspace_code: 'CONTOH',
  name: 'Contoh Pasar Kerja',
  name_en: 'Labour Market Sample',
  description: 'Data dan dashboard contoh untuk belajar memakai Dashboard. Bukan angka resmi.',
}
const ACCOUNTS = {
  superAdmin: { email: 'admin.utama@example.test', display_name: 'Admin Utama Contoh' },
  admin: { email: 'admin@example.test', display_name: 'Admin Contoh' },
  editor: { email: 'penyunting@example.test', display_name: 'Penyunting Contoh' },
  viewer: { email: 'pembaca@example.test', display_name: 'Pembaca Contoh' },
} as const

const say = (text: string) => console.log(`[seed] ${text}`)

function stop(reason: string): never {
  console.error(`[seed] ${reason}`)
  process.exit(1)
}

/** Sample accounts and figures must never reach a real website. */
function localOnly(config: AppConfig): NonNullable<AppConfig['db']> {
  if (config.nodeEnv === 'production') stop('Refused: this is a production server.')
  if (!config.db) stop('No database settings. Run "npm run db:init" first.')
  if (!['127.0.0.1', 'localhost', '::1'].includes(config.db.host)) {
    stop('Refused: the database is not on this computer.')
  }
  return config.db
}

function samplePassword(): string {
  const wanted = process.env.SEED_PASSWORD
  if (wanted) return wanted
  if (existsSync(PASSWORD_FILE)) {
    const known = /^Kata sandi: (\S+)$/m.exec(readFileSync(PASSWORD_FILE, 'utf8'))?.[1]
    if (known) return known
  }
  const password = temporaryPassword()
  mkdirSync(dirname(PASSWORD_FILE), { recursive: true })
  writeFileSync(
    PASSWORD_FILE,
    [
      'Akun contoh, hanya berlaku di database lokal komputer ini.',
      '',
      ...Object.values(ACCOUNTS).map((a) => `${a.display_name}: ${a.email}`),
      `Kata sandi: ${password}`,
      '',
    ].join('\n'),
    { mode: 0o600 },
  )
  return password
}

/** The first account has nobody to invite it, exactly as on a new server. */
async function firstAccount(db: Db, password: string): Promise<void> {
  const { email, display_name } = ACCOUNTS.superAdmin
  const hash = await hashPassword(password)
  const known = await selectOne<{ id: string }>(db, 'SELECT id FROM users WHERE email = ?', [email])
  const id = known
    ? String(known.id)
    : insertedId(
        await execute(
          db,
          `INSERT INTO users (display_name, email, password_hash, auth_provider)
           VALUES (?, ?, ?, 'LOCAL')`,
          [display_name, email, hash],
        ),
      )
  await execute(
    db,
    `INSERT IGNORE INTO user_system_roles (user_id, role_code) VALUES (?, 'SUPER_ADMIN')`,
    [id],
  )
  await usePassword(db, id, hash)
}

/**
 * Running the script again makes the known password work again, without a second step: the
 * sample accounts have no phone with an authenticator app.
 */
async function usePassword(db: Db, userId: string, hash: string): Promise<void> {
  await execute(db, 'UPDATE users SET password_hash = ?, is_active = 1 WHERE id = ?', [
    hash,
    userId,
  ])
  await turnOffTwoFactor(db, userId)
  await revokeUserSessions(db, userId)
}

// ------------------------------------------------------------------ start

loadEnvironment()
// Administrators need two-step verification once the server key is set. The script signs in
// as the sample administrators without a phone, so here, and only here, it is not asked for.
const config: AppConfig = { ...loadConfig(process.env), requireAdminTwoFactor: false }
const pool = createPool(localOnly(config))
const services = createServices(config, pool, createSettingsService(pool, config), (error) =>
  console.error(error),
)
await services.storage.init()
const app = createApp({ services, logError: (_id, error) => console.error(error) })
const visitor = () => new Visitor(app, config)

try {
  await seed()
} finally {
  await services.refresher.idle()
  await pool.end()
}

async function seed(): Promise<void> {
  const started = Date.now()
  const password = samplePassword()
  await withTransaction(pool, (conn) => firstAccount(conn, password))
  const superAdmin = await visitor().signIn(ACCOUNTS.superAdmin.email, password)

  const workspace =
    (await superAdmin.get<WorkspaceDto[]>('/workspaces')).find(
      (w) => w.workspace_code === WORKSPACE.workspace_code,
    ) ?? (await superAdmin.post<WorkspaceDto>('/admin/workspaces', WORKSPACE))
  const base = `/workspaces/${workspace.workspace_code}`

  const passwordHash = await hashPassword(password)
  const person = async (
    account: (typeof ACCOUNTS)[keyof typeof ACCOUNTS],
    role: WorkspaceRole | 'ADMIN',
  ) => {
    const found = await superAdmin.get<AdminUserDto[]>(
      `/admin/users?q=${encodeURIComponent(account.email)}`,
    )
    let user = found.find((u) => u.email === account.email)
    if (user) {
      const { id } = user
      await withTransaction(pool, (conn) => usePassword(conn, id, passwordHash))
    } else {
      user = (
        await superAdmin.post<{ user: AdminUserDto }>('/admin/users', {
          ...account,
          password,
          system_role: role === 'ADMIN' ? 'ADMIN' : 'NONE',
        })
      ).user
    }
    const { id } = user
    if (role !== 'ADMIN') {
      const members = await superAdmin.get<WorkspaceMemberDto[]>(`${base}/members`)
      if (!members.some((m) => m.user.id === id)) {
        await superAdmin.post(`${base}/members`, { user_id: id, role_code: role })
      }
    }
    return visitor().signIn(account.email, password)
  }
  const admin = await person(ACCOUNTS.admin, 'ADMIN')
  const editor = await person(ACCOUNTS.editor, 'EDITOR')
  const viewer = await person(ACCOUNTS.viewer, 'VIEWER')
  say('Accounts and workspace are ready.')

  await clear(admin, base)
  if (config.sourceSecret('SOURCE_CONTOH')) await connectSource(admin, workspace.id)

  // ------------------------------------------------------------------ data
  const ids = new Map<DatasetKey, string>()
  const fields = new Map<string, string>()
  for (const set of datasets()) {
    const csv = toCsv(set.figures.header, set.figures.rows)
    const upload = await editor.upload<UploadPreview>(`${base}/uploads`, `${set.key}.csv`, csv)
    const made = await editor.post<RefreshAnswer>(`${base}/datasets`, {
      name: set.name,
      source_label: SAMPLE.id,
      source: { kind: 'FILE' },
      upload_id: upload.upload_id,
      is_people: set.people !== null,
      people_field_key: set.people,
      data_as_of: set.as_of,
    })
    if (made.dropped.length > 0) throw new Error(`${set.name}: dropped ${made.dropped.join(', ')}`)
    const path = `${base}/datasets/${made.dataset_id}`
    const { fields: known } = await editor.get<DatasetDetail>(path)
    const named = known.map(({ used_by: _, ...field }) => {
      const label = set.labels[field.field_key]
      if (!label) throw new Error(`${set.name}: no label for ${field.field_key}`)
      return { ...field, label: label[0], label_en: label[1] }
    })
    await admin.patch(path, {
      name_en: set.name_en,
      description: set.description,
      data_producer: 'Dashboard Pasker ID (contoh)',
      source_label_en: SAMPLE.en,
      classification_code: 'TERBUKA',
      row_access_code: set.rows.access,
      ...(set.rows.mask.length > 0 && { mask_order: set.rows.mask }),
      fields: [...named, ...set.calculated],
    })
    const detail = await editor.get<DatasetDetail>(path)
    ids.set(set.key, detail.id)
    for (const field of detail.fields) fields.set(`${set.key}.${field.field_key}`, field.id)
    say(`${set.name}: ${set.figures.rows.length} rows.`)
  }
  for (const { left, right, field } of RELATIONS) {
    await editor.post(`${base}/relations`, {
      left_dataset_id: ids.get(left),
      right_dataset_id: ids.get(right),
      left_field: field,
      right_field: field,
    })
  }

  // ------------------------------------------------------------------ charts and pages
  const lookUp = <K>(map: Map<K, string>, key: K): string => {
    const id = map.get(key)
    if (!id) throw new Error(`The sample has no ${String(key)}.`)
    return id
  }
  const find: FindField = (dataset, column) => lookUp(fields, `${dataset}.${column}`)
  const chartIds = new Map<string, string>()
  for (const { key, dataset, type, ...chart } of charts(find)) {
    const saved = await editor.post<ContentDetail>(`${base}/worksheets`, {
      ...chart,
      dataset_id: lookUp(ids, dataset),
      chart_type: type,
    })
    chartIds.set(key, saved.id)
  }
  const chartId = (key: string) => lookUp(chartIds, key)
  const pageIds = new Map<string, string>()
  const definitions = dashboards(find, (key) => lookUp(ids, key), chartId)
  for (const { key, body } of definitions) {
    pageIds.set(key, (await editor.post<ContentDetail>(`${base}/dashboards`, body)).id)
  }
  const tale = await editor.post<ContentDetail>(
    `${base}/stories`,
    await story(
      async (key) => {
        const { results } = await editor.post<ItemsAnswer>(
          `${base}/worksheets/${chartId(key)}/query`,
          { items: ['grafik'] },
        )
        const answer = results.grafik
        if (!answer || 'error' in answer) throw new Error(`No figures for ${key}.`)
        return answer satisfies QueryResult
      },
      chartId,
      (key) => lookUp(pageIds, key),
    ),
  )
  say(`${chartIds.size} charts, ${pageIds.size} dashboards and 1 story are saved.`)

  // ------------------------------------------------------------------ the way to the public
  const published = [
    ...definitions
      .filter(({ key }) => key !== 'ringkasan')
      .map(({ key, slug, body }) => ({
        path: `dashboards/${lookUp(pageIds, key)}`,
        id: lookUp(pageIds, key),
        kind: 'DASHBOARD' as ContentKind,
        slug,
        title: body.title,
      })),
    {
      path: `stories/${tale.id}`,
      id: tale.id,
      kind: 'STORY' as ContentKind,
      slug: 'membaca-pasar-kerja',
      title: 'Membaca Pasar Kerja dalam Lima Langkah',
    },
  ]
  for (const { path, id, kind, slug, title } of published) {
    await editor.post(`${base}/${path}/request`, {
      request_note: `${title} sudah diperiksa dan siap ditampilkan.`,
    })
    const waiting = (await admin.get<PublishRequestDto[]>('/admin/requests')).find(
      (r) => r.content.kind === kind && r.content.id === id,
    )
    if (!waiting) throw new Error(`The request for ${title} did not arrive.`)
    await admin.post(`/admin/requests/${waiting.id}/decision`, {
      decision: 'APPROVED',
      decision_note: 'Angka dan sumbernya sudah jelas.',
      slug,
    })
  }
  // One thing to decide, so the administrator's page is not empty.
  const summary = `${base}/dashboards/${lookUp(pageIds, 'ringkasan')}`
  await editor.post(`${summary}/visibility`, { visibility: 'USER_ONLY' })
  await editor.post(`${summary}/request`, {
    request_note: 'Ringkasan satu layar untuk ditampilkan di halaman depan. Mohon diperiksa.',
  })

  // ------------------------------------------------------------------ check
  const anyone = visitor()
  const checks: PageCheck[] = []
  for (const { slug } of published) {
    const share = await anyone.get<PublicShareDto>(`/public/shares/${slug}`)
    checks.push(
      ...(await checkContent(share.bundle, (body) =>
        anyone.post<ItemsAnswer>(`/public/shares/${slug}/query`, body),
      )),
    )
  }
  const inside = await viewer.get<ContentDetail<ContentBundle>>(summary)
  checks.push(
    ...(await checkContent(inside.bundle, (body) =>
      viewer.post<ItemsAnswer>(`${summary}/query`, body),
    )),
  )
  console.table(
    checks.map((c) => ({
      Judul: c.title,
      Halaman: c.page,
      Grafik: c.charts,
      Saringan: c.filters,
      Hasil: c.problems.length === 0 ? 'OK' : 'PERIKSA',
    })),
  )
  const problems = checks.flatMap((c) => c.problems.map((p) => `${c.title} > ${c.page}: ${p}`))
  for (const problem of problems) console.error(`[seed] ${problem}`)
  if (problems.length > 0) process.exitCode = 1
  say(`Done in ${Math.round((Date.now() - started) / 1000)} seconds.`)
  say(
    process.env.SEED_PASSWORD
      ? 'Sign in with the addresses in this script and the password in SEED_PASSWORD.'
      : 'Addresses and password are in .local-db/akun-contoh.txt',
  )
  say('Restart the API if it is running, so it forgets the previous sample.')
}

/** The sample source of `npm run db:source`, so that the SQL Lab has something to read. */
async function connectSource(admin: Visitor, workspaceId: string): Promise<void> {
  const name = 'Database Contoh'
  const known = await admin.get<{ name: string }[]>('/admin/connections')
  if (known.some((c) => c.name === name)) return
  await admin.post('/admin/connections', {
    name,
    workspace_id: workspaceId,
    secret_name: 'SOURCE_CONTOH',
    config: {
      host: '127.0.0.1',
      port: config.db?.port ?? 3306,
      database: 'sumber_contoh',
      user: 'sumber_contoh',
      allow_sql: true,
    },
  })
  say('The sample source is connected.')
}

/** Empty the sample workspace through the trash, in the order things depend on each other. */
async function clear(admin: Visitor, base: string): Promise<void> {
  for (const kind of ['stories', 'dashboards', 'worksheets', 'datasets'] as const) {
    const list = await admin.get<Pick<ContentListItem, 'id'>[]>(`${base}/${kind}`)
    if (kind === 'datasets') {
      const links = new Set<string>()
      for (const { id } of list) {
        const { relations } = await admin.get<DatasetDetail>(`${base}/datasets/${id}`)
        for (const relation of relations) links.add(relation.id)
      }
      for (const link of links) await admin.delete(`${base}/relations/${link}`)
    }
    for (const { id } of list) await admin.delete(`${base}/${kind}/${id}`)
  }
  const trash = await admin.get<TrashItem[]>(`${base}/trash`)
  for (const kind of ['STORY', 'DASHBOARD', 'WORKSHEET', 'DATASET'] as const) {
    for (const item of trash.filter((t) => t.kind === kind)) {
      await admin.delete(`${base}/trash/${kind}/${item.id}`)
    }
  }
  if (trash.length > 0) say(`The previous sample (${trash.length} things) is removed.`)
}
