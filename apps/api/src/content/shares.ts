import type {
  ContentBundle,
  DashboardTheme,
  DataStamp,
  GalleryItem,
  PublicShareDto,
} from '@dashboard/shared'
import { EMPTY_STAMP } from '@dashboard/shared'
import { iso, select, selectOne } from '../db/tx.js'
import type { Services } from '../services.js'
import { bundleDatasets, publicBundle, withoutFormulas } from './bundle.js'
import { blockedBy, shortUrlOf } from './publish.js'
import {
  revisionBundle,
  SHARE_SELECT,
  sketchOf,
  toolbarOf,
  toShareDto,
  type ShareRow,
} from './repository.js'

export interface OpenShare {
  row: ShareRow
  bundle: ContentBundle
}

/** A link is open while its content is public, switched on, and not past its end date. */
const OPEN = `c.visibility_code = 'PUBLIC' AND c.published_version IS NOT NULL
  AND l.is_active = 1 AND (l.expires_at IS NULL OR l.expires_at > UTC_TIMESTAMP(3))`

const CACHE_MS = 20_000

/**
 * What the public may open. Kept in memory for a few seconds, so a busy hour costs the
 * database next to nothing. What closes a page does not wait for that: a change by an
 * administrator empties it at once, the end date is read every time, and so is the
 * classification of the data behind it.
 */
export class PublicShares {
  private readonly known = new Map<string, { at: number; value: Promise<OpenShare | null> }>()
  private list: { at: number; value: Promise<OpenShare[]> } | null = null

  constructor(private readonly services: Services) {}

  forget(): void {
    this.known.clear()
    this.list = null
  }

  async enabled(): Promise<boolean> {
    return (await this.services.settings.get())['public.enabled']
  }

  private async stillOpen({ row, bundle }: OpenShare): Promise<boolean> {
    if (row.expires_at && row.expires_at.getTime() <= Date.now()) return false
    return (await blockedBy(this.services.data, bundle)).length === 0
  }

  async open(slug: string): Promise<OpenShare | null> {
    if (!(await this.enabled())) return null
    const share = await this.find(slug.toLowerCase())
    return share && (await this.stillOpen(share)) ? share : null
  }

  private find(key: string): Promise<OpenShare | null> {
    const cached = this.known.get(key)
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.value
    const value = this.load(key)
    // Unknown addresses are remembered too, but never without end.
    if (this.known.size > 500) this.known.clear()
    this.known.set(key, { at: Date.now(), value })
    value.catch(() => this.known.delete(key))
    return value
  }

  private async load(slug: string): Promise<OpenShare | null> {
    const { pool } = this.services
    const row = await selectOne<ShareRow>(pool, `${SHARE_SELECT} WHERE l.slug = ? AND ${OPEN}`, [
      slug,
    ])
    return row && this.withBundle(row)
  }

  private async withBundle(row: ShareRow): Promise<OpenShare | null> {
    const bundle = await revisionBundle(
      this.services.pool,
      row.kind,
      String(row.content_id),
      Number(row.published_version),
    )
    return bundle && { row, bundle: publicBundle(bundle) }
  }

  async slugOfCode(code: string): Promise<string | null> {
    if (!(await this.enabled())) return null
    const row = await selectOne<{ slug: string }>(
      this.services.pool,
      `${SHARE_SELECT} WHERE l.short_code = ? AND ${OPEN}`,
      [code],
    )
    return row && (await this.open(row.slug)) ? row.slug : null
  }

  /** Newest "data per" of every dataset behind a bundle. */
  private async stamps(bundle: ContentBundle): Promise<Record<string, DataStamp>> {
    const out: Record<string, DataStamp> = {}
    for (const id of Object.keys(bundleDatasets(bundle))) {
      out[id] = await this.services.data.stampOf(id, true)
    }
    return out
  }

  async dto({ row, bundle }: OpenShare): Promise<PublicShareDto> {
    const share = toShareDto(row)
    return {
      slug: share.slug,
      short_code: share.short_code,
      kind: row.kind,
      bundle: withoutFormulas(bundle),
      toolbar: toolbarOf(row.toolbar_json),
      sizing: {
        code: share.sizing_code,
        ratio:
          share.ratio_width && share.ratio_height ? [share.ratio_width, share.ratio_height] : null,
        height: share.height_px,
        min: share.min_height_px,
        max: share.max_height_px,
        fit: share.fit_code,
      },
      locale: share.locale,
      color_mode: share.color_mode,
      published_at: iso(row.published_at),
      stamps: await this.stamps(bundle),
      short_url: await shortUrlOf(this.services, share.short_code),
    }
  }

  async gallery(): Promise<GalleryItem[]> {
    if (!(await this.enabled())) return []
    if (!this.list || Date.now() - this.list.at >= CACHE_MS) {
      const value = this.loadGallery()
      this.list = { at: Date.now(), value }
      value.catch(() => {
        this.list = null
      })
    }
    const out: GalleryItem[] = []
    for (const share of await this.list.value) {
      if (await this.stillOpen(share)) out.push(await this.galleryItem(share))
    }
    return out
  }

  private async loadGallery(): Promise<OpenShare[]> {
    const rows = await select<ShareRow>(
      this.services.pool,
      `${SHARE_SELECT} WHERE l.is_listed = 1 AND ${OPEN} ORDER BY c.published_at DESC, l.id DESC
       LIMIT 300`,
    )
    const out: OpenShare[] = []
    for (const row of rows) {
      const share = await this.withBundle(row)
      if (share) out.push(share)
    }
    return out
  }

  private async galleryItem({ row, bundle }: OpenShare): Promise<GalleryItem> {
    const datasets = Object.values(bundleDatasets(bundle))
    const newest = Object.values(await this.stamps(bundle)).reduce<DataStamp>(
      (best, stamp) => ((stamp.as_of ?? '') > (best.as_of ?? '') ? stamp : best),
      EMPTY_STAMP,
    )
    const head =
      bundle.kind === 'WORKSHEET'
        ? { description: bundle.worksheet.subtitle, description_en: bundle.worksheet.subtitle_en }
        : { description: bundle.description, description_en: bundle.description_en }
    const theme: DashboardTheme = bundle.kind === 'WORKSHEET' ? {} : bundle.theme
    return {
      slug: row.slug,
      short_code: row.short_code ?? '',
      kind: row.kind,
      title: bundle.kind === 'WORKSHEET' ? bundle.worksheet.title : bundle.title,
      title_en: bundle.kind === 'WORKSHEET' ? bundle.worksheet.title_en : bundle.title_en,
      ...head,
      sources: [...new Set(datasets.map((d) => d.source_label))],
      stamp: newest,
      published_at: iso(row.published_at),
      views: Number(row.views),
      palette: theme.palette ?? null,
      sketch: sketchOf(bundle),
    }
  }
}
