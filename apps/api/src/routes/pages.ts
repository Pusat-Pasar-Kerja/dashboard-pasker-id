import { shortCodeOf } from '@dashboard/shared'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { OpenShare, PublicShares } from '../content/shares.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'

/**
 * The pages of shared dashboards. They are the ordinary website, with two things only the
 * server can add: the title and text a link preview shows, and the list of websites that may
 * put the page in an iframe. Apache sends /lihat/…, /embed/… and short links here.
 */

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch,
  )

export interface Preview {
  title: string
  description: string | null
  url: string
  /** Search engines may list the page. */
  index: boolean
}

const meta = (attribute: 'name' | 'property', key: string) =>
  new RegExp(`(<meta\\s+${attribute}="${key}"\\s+content=")[^"]*(")`)

/** index.html with the title and preview of one page. Pure, so a test can hold it to the file. */
export function withPreview(html: string, preview: Preview): string {
  const title = escapeHtml(preview.title)
  const url = escapeHtml(preview.url)
  const put = (pattern: RegExp, value: string) => {
    out = out.replace(pattern, (_all, before: string, after: string) => before + value + after)
  }
  let out = html
  put(/(<title>)[^<]*(<\/title>)/, title)
  put(meta('property', 'og:title'), title)
  put(meta('name', 'robots'), preview.index ? 'index, follow' : 'noindex, nofollow')
  if (preview.description) {
    const description = escapeHtml(preview.description.replace(/\s+/g, ' ').trim().slice(0, 300))
    put(meta('name', 'description'), description)
    put(meta('property', 'og:description'), description)
  }
  return out.replace(
    '</head>',
    `  <link rel="canonical" href="${url}" />\n    <meta property="og:url" content="${url}" />\n  </head>`,
  )
}

/** Same policy as the website's own .htaccess, except for who may frame the page. */
export const pagePolicy = (frameAncestors: string) =>
  [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    `frame-ancestors ${frameAncestors}`,
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ')

function headOf({ row, bundle }: OpenShare): { title: string; description: string | null } {
  const english = row.locale === 'en'
  if (bundle.kind === 'WORKSHEET') {
    const { title, title_en, subtitle, subtitle_en } = bundle.worksheet
    return {
      title: (english && title_en) || title,
      description: (english && subtitle_en) || subtitle,
    }
  }
  return {
    title: (english && bundle.title_en) || bundle.title,
    description: (english && bundle.description_en) || bundle.description,
  }
}

export function pageRoutes(services: Services, shares: PublicShares) {
  const { config, settings } = services
  const routes = new Hono<AppEnv>()
  let shell: { at: number; html: string } | null = null

  /** The built index.html, read again after every release. */
  async function loadShell(): Promise<string | null> {
    const path = join(config.webDist, 'index.html')
    const info = await stat(path).catch(() => null)
    if (!info) return null
    if (shell?.at !== info.mtimeMs) {
      shell = { at: info.mtimeMs, html: await readFile(path, 'utf8') }
    }
    return shell.html
  }

  const address = (view: string, slug: string) =>
    `${config.siteUrl}${view}/${encodeURIComponent(slug)}`

  async function page(c: Context<AppEnv>, view: 'lihat' | 'embed') {
    const html = await loadShell()
    if (!html) return c.text('The website has not been built yet.', 503)
    const slug = (c.req.param('slug') ?? '').toLowerCase()
    const site = await settings.get()
    const share = await shares.open(slug)
    const name = site['site.name']

    // A page that is gone may be framed by nobody in particular, but still has to explain
    // itself inside the iframes that already show it.
    const origins = share?.row.allowed_origins_json
      ? (toOrigins(share.row.allowed_origins_json) ?? site['embed.allowed_origins'])
      : site['embed.allowed_origins']
    const ancestors = view === 'embed' ? ["'self'", ...origins].join(' ') : "'none'"

    c.header('Content-Security-Policy', pagePolicy(ancestors))
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
    c.header('Cache-Control', 'no-cache')
    if (view === 'lihat') {
      c.header('X-Frame-Options', 'DENY')
      c.header('Cross-Origin-Opener-Policy', 'same-origin')
    }
    if (!share || view === 'embed') c.header('X-Robots-Tag', 'noindex, nofollow')
    if (!share) {
      return c.html(
        withPreview(html, { title: name, description: null, url: config.siteUrl, index: false }),
        404,
      )
    }
    const { title, description } = headOf(share)
    return c.html(
      withPreview(html, {
        title: `${title} · ${name}`,
        description,
        url: address('lihat', share.row.slug),
        index: view === 'lihat' && Number(share.row.is_listed) === 1,
      }),
    )
  }

  routes.get('/lihat/:slug', (c) => page(c, 'lihat'))
  routes.get('/embed/:slug', (c) => page(c, 'embed'))

  /** A short link: straight on to the page it stands for. */
  routes.get('/s/:code', async (c) => {
    const code = shortCodeOf(c.req.param('code'))
    const slug = code ? await shares.slugOfCode(code) : null
    c.header('Cache-Control', 'no-store')
    if (slug) return c.redirect(address('lihat', slug), 302)
    const html = await loadShell()
    if (!html) return c.text('The website has not been built yet.', 503)
    c.header('Content-Security-Policy', pagePolicy("'none'"))
    c.header('X-Robots-Tag', 'noindex, nofollow')
    return c.html(html, 404)
  })

  /** Every page in the gallery, for search engines. */
  routes.get('/sitemap.xml', async (c) => {
    const items = await shares.gallery()
    const entry = (url: string, day: string | null) =>
      `  <url><loc>${escapeHtml(url)}</loc>${day ? `<lastmod>${day.slice(0, 10)}</lastmod>` : ''}</url>`
    const lines = [
      entry(config.siteUrl, null),
      ...items.map((item) => entry(address('lihat', item.slug), item.published_at)),
    ]
    c.header('Content-Type', 'application/xml; charset=utf-8')
    c.header('Cache-Control', 'public, max-age=3600')
    return c.body(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join('\n')}\n</urlset>\n`,
    )
  })

  return routes
}

function toOrigins(stored: unknown): string[] | null {
  try {
    const value: unknown = typeof stored === 'string' ? JSON.parse(stored) : stored
    return Array.isArray(value) && value.length > 0 ? value.map(String) : null
  } catch {
    return null
  }
}
