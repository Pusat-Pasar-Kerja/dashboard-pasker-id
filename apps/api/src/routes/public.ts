import {
  itemsQuerySchema,
  shortCodeOf,
  usageEventSchema,
  wibDay,
  type GalleryItem,
} from '@dashboard/shared'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { answerItems } from '../content/answer.js'
import { bundleFiles } from '../content/bundle.js'
import type { PublicShares } from '../content/shares.js'
import { execute } from '../db/tx.js'
import { sendFile } from '../files/send.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'

/** Questions being worked on for visitors. More than this, and new ones are asked to wait. */
const MAX_BUSY = 60

/** Everything people reach without an account: gallery, shared pages and iframes. */
export function publicRoutes(services: Services, shares: PublicShares) {
  const { pool, data } = services
  const routes = new Hono<AppEnv>()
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
    busy += 1
    try {
      return c.json(await answerItems(data, bundle, body, 'PUBLIC'))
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
    const { event, host } = await parseBody(c, usageEventSchema)
    const column = event === 'VIEW' ? 'view_count' : 'download_count'
    await execute(
      pool,
      `INSERT INTO usage_daily (usage_date, share_link_id, origin_host, ${column})
       VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE ${column} = ${column} + 1`,
      [wibDay(Date.now()), row.id, host.toLowerCase().slice(0, 190)],
    )
    return c.body(null, 204)
  })

  return routes
}
