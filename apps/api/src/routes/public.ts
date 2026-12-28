import {
  itemListSchema,
  itemsQuerySchema,
  publicColumnsOf,
  publicLimitOf,
  publicRowsSchema,
  publicSearchOf,
  shortCodeOf,
  usageEventSchema,
  wibDay,
  type GalleryItem,
  type ListAnswer,
  type RowsPage,
  type ShareInside,
} from '@dashboard/shared'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { requireAuth } from '../auth/middleware.js'
import { clientIp } from '../auth/sessions.js'
import { answerItems, listItem, rowsPageFilters } from '../content/answer.js'
import { bundleFiles } from '../content/bundle.js'
import type { PublicShares } from '../content/shares.js'
import { detailRows } from '../data/detail-rows.js'
import type { Meter } from '../data/service.js'
import { execute, parseJson, selectOne } from '../db/tx.js'
import { sendFile } from '../files/send.js'
import { Budget } from '../lib/budget.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'
import { rowsError } from './datasets.js'
import { listWorkspaces } from './workspaces.js'

/** Questions being worked on for visitors. More than this, and new ones are asked to wait. */
const MAX_BUSY = 60
/** Working time for one address per minute: hundreds of new questions, a third of the server. */
const WORK_MS = 20_000
/**
 * The same for tables read straight from a source, kept apart: one count of millions of rows can
 * take as long as all the charts of a page, and must not leave those charts waiting.
 */
const ROWS_WORK_MS = 20_000
/** Counted visits and downloads for one address per minute. */
const MAX_EVENTS = 600
const MAX_HOSTS = 50
const OTHER_HOSTS = 'lainnya'

/** Is this website on the list of places that may show our iframes? */
export function isListedHost(host: string, origins: string[]): boolean {
  return origins.some((origin) => {
    const name = origin.replace(/^https?:\/\//, '').replace(/[:/].*$/, '')
    return name.startsWith('*.') ? host.endsWith(name.slice(1)) : host === name
  })
}

/** Everything people reach without an account: gallery, shared pages and iframes. */
export function publicRoutes(services: Services, shares: PublicShares) {
  const { pool, data, config, settings } = services
  const routes = new Hono<AppEnv>()
  const work = new Budget(WORK_MS)
  const rowsWork = new Budget(ROWS_WORK_MS)
  const events = new Budget(MAX_EVENTS)
  let busy = 0

  const open = async (c: Context<AppEnv>) => {
    const share = await shares.open(c.req.param('slug') ?? '')
    if (!share) throw new AppError(404, 'NOT_FOUND', 'This page is not public.')
    return share
  }

  routes.get('/gallery', async (c) => c.json((await shares.gallery()) satisfies GalleryItem[]))

  routes.get('/short/:code', async (c) => {
    const code = shortCodeOf(c.req.param('code'))
    const slug = code ? await shares.slugOfCode(code) : null
    if (!slug) throw new AppError(404, 'NOT_FOUND', 'Unknown short link.')
    return c.json({ slug })
  })

  routes.get('/shares/:slug', async (c) => c.json(await shares.dto(await open(c))))

  /** The working time of one address in one budget; the page is told how long to wait. */
  const meterOf = (c: Context<AppEnv>, budget: Budget): Meter => {
    const address = clientIp(c) ?? ''
    return {
      check: () => {
        const wait = budget.wait(address)
        if (wait === 0) return
        c.header('Retry-After', String(wait))
        throw new AppError(429, 'RATE_LIMITED', 'Too many new questions. Please wait a moment.')
      },
      spend: (ms: number) => budget.spend(address, ms),
    }
  }

  /** Work for one visitor: refused while the server is very busy, metered per address. */
  const asVisitor = async <T>(
    c: Context<AppEnv>,
    ask: (visitor: Meter) => Promise<T>,
    budget: Budget = work,
  ) => {
    if (busy >= MAX_BUSY) {
      c.header('Retry-After', '3')
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Very busy. Please try again shortly.')
    }
    busy += 1
    try {
      return await ask(meterOf(c, budget))
    } finally {
      busy -= 1
    }
  }

  routes.post('/shares/:slug/query', async (c) => {
    const { bundle } = await open(c)
    const body = await parseBody(c, itemsQuerySchema)
    return c.json(await asVisitor(c, (visitor) => answerItems(data, bundle, body, { visitor })))
  })

  /**
   * "Lihat Semua" under a chart of an approved public page: the whole list, only where that
   * chart offers it, of open data, and with small groups of people hidden as in the chart.
   */
  routes.post('/shares/:slug/list', async (c) => {
    const { bundle } = await open(c)
    const body = await parseBody(c, itemListSchema)
    return c.json(
      (await asVisitor(c, (visitor) =>
        listItem(data, bundle, body, { visitor }),
      )) satisfies ListAnswer,
    )
  })

  /**
   * A table of detail rows that was switched on for the public, with its page's filters. Only
   * open data that is not about people, page by page, without contacts and without a file.
   */
  routes.post('/shares/:slug/rows', async (c) => {
    const { bundle } = await open(c)
    const body = await parseBody(c, publicRowsSchema)
    const bound = await rowsPageFilters(data, bundle, body, true)
    if (!bound || bound.item.config.public_rows !== true) {
      throw new AppError(404, 'NOT_FOUND', 'Table not found.')
    }
    const meta = await data.meta(bound.datasetId)
    // Open data whose rows every member of the workspace may read, never rows about people.
    if (
      !meta ||
      meta.deleted ||
      meta.is_people ||
      meta.classification !== 'TERBUKA' ||
      meta.row_access !== 'MEMBERS'
    ) {
      throw new AppError(403, 'FORBIDDEN', 'These rows are not open.')
    }
    // What the editor opened to visitors, held here and not only on the screen.
    const table = bound.item.config
    const columns = publicColumnsOf(table)
    if (columns === null) throw new AppError(403, 'FORBIDDEN', 'These rows are not open.')
    const limit = publicLimitOf(table)
    if ((body.page - 1) * body.page_size >= limit) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Visitors read only the first rows.', [
        { field: 'page', message: `BEYOND_PUBLIC_ROWS|${limit}` },
      ])
    }
    const searchable = publicSearchOf(table)
    if (!searchable && (body.filters.length > 0 || body.sort)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'This table cannot be searched here.', [
        { field: 'filters', message: 'SEARCH_OFF' },
      ])
    }
    // Charged only for what the source is asked; a kept count or page costs nothing.
    const page = await asVisitor(
      c,
      async (meter) => {
        try {
          return await detailRows(
            { pool, config, data, live: services.live, meter },
            meta,
            { level: 'MASKED', userId: null },
            {
              search: body.filters,
              sort: body.sort ?? null,
              pageFilters: bound.filters,
              reference: bound.reference,
              page: body.page,
              pageSize: body.page_size,
              reveal: false,
              columns,
              order: table.order,
              limit,
              link: table.link_column,
            },
          )
        } catch (error) {
          throw rowsError(error)
        }
      },
      rowsWork,
    )
    return c.json({
      ...page,
      sortable: page.sortable && searchable,
      page_filters: bound.filters,
    } satisfies RowsPage)
  })

  /**
   * Where somebody who signed in reads the whole of a public page: the same page in its
   * workspace, with every row. Only for members of that workspace.
   */
  routes.get('/shares/:slug/inside', async (c) => {
    const auth = requireAuth(c)
    const { row } = await open(c)
    const [space] = await listWorkspaces(pool, auth, row.workspace_id)
    if (!space) {
      throw new AppError(403, 'FORBIDDEN', 'Not a member of this workspace.', [
        { field: 'workspace', message: 'NOT_A_MEMBER' },
      ])
    }
    const kind = row.kind.toLowerCase()
    return c.json({
      path: `/ruang/${encodeURIComponent(space.workspace_code)}/${kind}/${row.content_id}`,
    } satisfies ShareInside)
  })

  routes.get('/shares/:slug/files/:id', async (c) => {
    const { bundle } = await open(c)
    const id = idParam(c, 'id')
    if (!bundleFiles(bundle).has(id)) throw new AppError(404, 'NOT_FOUND', 'Picture not found.')
    return sendFile(c, services, id, { public: true })
  })

  /** Counts per day and website. No address, no cookie, nothing about the visitor. */
  routes.post('/shares/:slug/event', async (c) => {
    const { row } = await open(c)
    const { event, host: sent } = await parseBody(c, usageEventSchema)
    const address = clientIp(c) ?? ''
    if (events.wait(address) > 0) return c.body(null, 204)
    events.spend(address, 1)

    const column = event === 'VIEW' ? 'view_count' : 'download_count'
    const today = wibDay(Date.now())
    let host = sent.toLowerCase()
    if (host) {
      const origins =
        parseJson<string[]>(row.allowed_origins_json) ??
        (await settings.get())['embed.allowed_origins']
      const others = await selectOne<{ n: number }>(
        pool,
        `SELECT COUNT(*) AS n FROM usage_daily
          WHERE usage_date = ? AND share_link_id = ? AND origin_host <> ?`,
        [today, row.id, host],
      )
      // Anybody can send a made-up name; those are counted together.
      const listed = isListedHost(host, [config.siteUrl, ...origins])
      if (!listed || Number(others?.n ?? 0) >= MAX_HOSTS) host = OTHER_HOSTS
    }
    await execute(
      pool,
      `INSERT INTO usage_daily (usage_date, share_link_id, origin_host, ${column})
       VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE ${column} = ${column} + 1`,
      [today, row.id, host],
    )
    return c.body(null, 204)
  })

  return routes
}
