import type { PublicShareDto, ShareLinkDto } from '@dashboard/shared'

/** How a frame gets its height, as the public page of a link answers it. */
export type FrameSizing = PublicShareDto['sizing']

/** The same answer, read from a link in the administration. */
export const sizingOf = (share: ShareLinkDto): FrameSizing => ({
  code: share.sizing_code,
  ratio: share.ratio_width && share.ratio_height ? [share.ratio_width, share.ratio_height] : null,
  height: share.height_px,
  min: share.min_height_px,
  max: share.max_height_px,
  fit: share.fit_code,
})

/** Height of the frame until the dashboard inside has told its own. */
const START_HEIGHT = 640
/** The highest frame embed.js makes when a link sets no limit. */
const HIGHEST = 20_000

const withSlash = (address: string) => (address.endsWith('/') ? address : `${address}/`)

const attribute = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\s+/g, ' ')
    .trim()

/** Where the frame loads its page from. */
export const embedUrl = (siteUrl: string, slug: string) => `${withSlash(siteUrl)}embed/${slug}`

/**
 * The lines someone pastes into another website. A browser never lets an iframe grow by
 * itself, so AUTO comes with embed.js, which gives the frame the height of its content; the
 * height written in the tag stays in use where scripts are not allowed. One line per tag,
 * because some editors turn line breaks inside a tag into empty paragraphs.
 */
export function embedCode({
  siteUrl,
  slug,
  title,
  sizing,
}: {
  siteUrl: string
  slug: string
  title: string
  sizing: FrameSizing
}): string {
  const highest = Math.max(sizing.max ?? HIGHEST, sizing.min)
  const [width, height] = sizing.ratio ?? [16, 9]
  const size = {
    AUTO: `height:${Math.min(highest, Math.max(sizing.min, START_HEIGHT))}px`,
    RATIO: `aspect-ratio:${width}/${height}`,
    FIXED: `height:${sizing.height ?? START_HEIGHT}px`,
  }[sizing.code]
  const auto = sizing.code === 'AUTO'
  const frame = [
    '<iframe',
    ...(auto ? [`data-dashboard-pasker data-min="${sizing.min}" data-maks="${highest}"`] : []),
    `src="${attribute(embedUrl(siteUrl, slug))}"`,
    `title="${attribute(title)}"`,
    'loading="lazy"',
    // Full screen and the copy buttons of the dashboard need a permission inside a frame.
    'allow="fullscreen; clipboard-write"',
    `style="width:100%;${size};border:0"></iframe>`,
  ].join(' ')
  return auto
    ? `${frame}\n<script src="${attribute(withSlash(siteUrl))}embed.js" async></script>`
    : frame
}
