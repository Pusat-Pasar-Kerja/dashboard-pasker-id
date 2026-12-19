import {
  itemsQuerySchema,
  shortCodeOf,
  usageEventSchema,
  wibDay,
  type GalleryItem,
} from '@dashboard/shared'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { clientIp } from '../auth/sessions.js'
import { answerItems } from '../content/answer.js'
import { bundleFiles } from '../content/bundle.js'
import type { PublicShares } from '../content/shares.js'
import { execute, parseJson, selectOne } from '../db/tx.js'
import { sendFile } from '../files/send.js'
import { Budget } from '../lib/budget.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'

/** Questions being worked on for visitors. More than this, and new ones are asked to wait. */
const MAX_BUSY = 60
/** Working time for one address per minute: hundreds of new questions, a third of the server. */
const WORK_MS = 20_000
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

  routes.post('/shares/:slug/query', async (c) => {
    const { bundle } = await open(c)
    const body = await parseBody(c, itemsQuerySchema)
    if (busy >= MAX_BUSY) {
      c.header('Retry-After', '3')
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Very busy. Please try again shortly.')
    }
    const address = clientIp(c) ?? ''
    const visitor = {
      check: () => {
        const wait = work.wait(address)
        if (wait === 0) return
        c.header('Retry-After', String(wait))
        throw new AppError(429, 'RATE_LIMITED', 'Too many new questions. Please wait a moment.')
      },
      spend: (ms: number) => work.spend(address, ms),
    }
    busy += 1
    try {
      return c.json(await answerItems(data, bundle, body, { visitor }))
    } finally {
      busy -= 1
    }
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
