import {
  originSchema,
  slugSchema,
  type ColorMode,
  type FitCode,
  type Locale,
  type shareLinkUpdateSchema,
  type ShareLinkDto,
  type SizingCode,
  type ToolbarButton,
} from '@dashboard/shared'
import { DISPLAY_TIME_ZONE } from '../../lib/format'

/** What the dialog holds while someone types: text for numbers, one website per line. */
export interface ShareDraft {
  sizing: SizingCode
  /** Content taller than the frame: scrolled inside it, or shrunk until all of it shows. */
  fit: FitCode
  ratioWidth: string
  ratioHeight: string
  height: string
  min: string
  max: string
  toolbar: ToolbarButton[]
  locale: Locale | ''
  color: ColorMode
  active: boolean
  listed: boolean
  /** Last day (WIB), or empty for no end. */
  expires: string
  slug: string
  ownSites: boolean
  sites: string
}

export type ShareChanges = (typeof shareLinkUpdateSchema)['_zod']['input']
export type ShareField = 'ratio' | 'height' | 'min' | 'max' | 'slug' | 'sites' | 'expires'

/** The tab that holds a field, to show a problem that is not on screen. */
export const TAB_OF: Record<ShareField, 'frame' | 'access'> = {
  ratio: 'frame',
  height: 'frame',
  min: 'frame',
  max: 'frame',
  slug: 'access',
  sites: 'access',
  expires: 'access',
}

const text = (value: number | null) => (value === null ? '' : String(value))
const number = (value: string) => (value.trim() === '' ? null : Number(value))
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** The calendar day in Indonesia (WIB) of a stored moment. */
export const dayOf = (iso: string | null): string =>
  iso ? new Intl.DateTimeFormat('en-CA', { timeZone: DISPLAY_TIME_ZONE }).format(new Date(iso)) : ''

export const draftOf = (share: ShareLinkDto): ShareDraft => ({
  sizing: share.sizing_code,
  fit: share.fit_code,
  ratioWidth: text(share.ratio_width ?? 16),
  ratioHeight: text(share.ratio_height ?? 9),
  height: text(share.height_px ?? 800),
  min: text(share.min_height_px),
  max: text(share.max_height_px),
  toolbar: share.toolbar,
  locale: share.locale ?? '',
  color: share.color_mode,
  active: share.is_active,
  listed: share.is_listed,
  expires: dayOf(share.expires_at),
  slug: share.slug,
  ownSites: share.allowed_origins !== null && share.allowed_origins.length > 0,
  sites: (share.allowed_origins ?? []).join('\n'),
})

/** One website per line (commas and spaces work too), as the browser will name them. */
export const sitesOf = (value: string): string[] => [
  ...new Set(
    value
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map((line) => line.replace(/\/+$/, '').toLowerCase()),
  ),
]

/** The first line that is not the address of a website. */
export const wrongSite = (value: string): string | undefined =>
  sitesOf(value).find((site) => !originSchema.safeParse(site).success)

const between = (value: string, least: number, most: number) => {
  const n = Number(value)
  return value.trim() !== '' && Number.isInteger(n) && n >= least && n <= most
}

export const todayInJakarta = () => dayOf(new Date().toISOString())

/** Fields that cannot be saved like this; only the ones the chosen kind of frame uses. */
export function problemsOf(
  share: ShareLinkDto,
  draft: ShareDraft,
  asAdmin: boolean,
  today = todayInJakarta(),
): ShareField[] {
  const out: ShareField[] = []
  if (
    draft.sizing === 'RATIO' &&
    !(between(draft.ratioWidth, 1, 100) && between(draft.ratioHeight, 1, 100))
  )
    out.push('ratio')
  if (draft.sizing === 'FIXED' && !between(draft.height, 120, 10_000)) out.push('height')
  if (draft.sizing === 'AUTO') {
    const min = between(draft.min, 120, 10_000)
    if (!min) out.push('min')
    const least = min ? Number(draft.min) : 120
    if (draft.max.trim() && !between(draft.max, least, 20_000)) out.push('max')
  }
  if (asAdmin) {
    if (!slugSchema.safeParse(draft.slug).success) out.push('slug')
    if (draft.ownSites && (sitesOf(draft.sites).length === 0 || wrongSite(draft.sites)))
      out.push('sites')
    // A link that ended long ago may still get other changes.
    if (draft.expires && draft.expires !== dayOf(share.expires_at) && draft.expires < today)
      out.push('expires')
  }
  return out
}

/**
 * Only what really changed is sent: the activity log then tells exactly what someone did, and
 * an editor never sends something that belongs to the administrators.
 */
export function changesOf(share: ShareLinkDto, draft: ShareDraft, asAdmin: boolean): ShareChanges {
  const out: ShareChanges = {}
  if (draft.sizing !== share.sizing_code) out.sizing_code = draft.sizing
  if (draft.fit !== share.fit_code) out.fit_code = draft.fit
  if (draft.sizing === 'RATIO') {
    if (number(draft.ratioWidth) !== share.ratio_width) out.ratio_width = number(draft.ratioWidth)
    if (number(draft.ratioHeight) !== share.ratio_height)
      out.ratio_height = number(draft.ratioHeight)
  }
  if (draft.sizing === 'FIXED' && number(draft.height) !== share.height_px)
    out.height_px = number(draft.height)
  if (draft.sizing === 'AUTO') {
    const min = number(draft.min) ?? share.min_height_px
    if (min !== share.min_height_px) out.min_height_px = min
    if (number(draft.max) !== share.max_height_px) out.max_height_px = number(draft.max)
  }
  if (!same([...draft.toolbar].sort(), [...share.toolbar].sort())) out.toolbar = draft.toolbar
  if ((draft.locale || null) !== share.locale) out.locale = draft.locale || null
  if (draft.color !== share.color_mode) out.color_mode = draft.color
  if (!asAdmin) return out

  if (draft.active !== share.is_active) out.is_active = draft.active
  if (draft.listed !== share.is_listed) out.is_listed = draft.listed
  if (draft.expires !== dayOf(share.expires_at)) out.expires_at = draft.expires || null
  const slug = draft.slug.trim().toLowerCase()
  if (slug !== share.slug) out.slug = slug
  const sites = draft.ownSites ? sitesOf(draft.sites) : []
  if (!same(sites, share.allowed_origins ?? []))
    out.allowed_origins = sites.length > 0 ? sites : null
  return out
}

export type ShareState = 'ON' | 'OFF' | 'EXPIRED'

/** Whether a link opens right now, apart from the main switch of the whole website. */
export function stateOf(
  share: Pick<ShareLinkDto, 'is_active' | 'expires_at'>,
  now = Date.now(),
): ShareState {
  if (!share.is_active) return 'OFF'
  return share.expires_at && Date.parse(share.expires_at) <= now ? 'EXPIRED' : 'ON'
}
