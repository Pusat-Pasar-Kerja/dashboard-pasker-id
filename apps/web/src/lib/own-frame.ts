/** What embed.js keeps a frame between when its code names no limits. */
const LEAST = 160
const MOST = 20_000

/**
 * The heights a link has in the app. They count over the numbers written in a code that is
 * already installed: the minimum always has one, the maximum only when it was filled in.
 */
export interface FrameLimits {
  min?: number | null
  maks?: number | null
}

function sameSiteFrame(): Element | null {
  try {
    return window.frameElement
  } catch {
    return null
  }
}

/** The limits of one frame: the link's own where it has them, else those of its code. */
export function limitsOf(frame: Element, link: FrameLimits = {}): { least: number; most: number } {
  const least = link.min || Number(frame.getAttribute('data-min')) || LEAST
  const most = link.maks || Number(frame.getAttribute('data-maks')) || MOST
  // A minimum above the maximum of an old code wins, as it does when a code is made.
  return { least, most: Math.max(least, most) }
}

/**
 * On the same website a frame can be given its height from inside, so a page whose editor
 * left out the embed.js line still shows the whole dashboard. On another website the browser
 * keeps the frame out of reach, and embed.js does it.
 */
export function sizeOwnFrame(
  height: number,
  frame: Element | null = sameSiteFrame(),
  link: FrameLimits = {},
): void {
  // The frame belongs to the page around this one, where instanceof answers false.
  if (frame?.localName !== 'iframe' || !frame.hasAttribute('data-dashboard-pasker')) return
  const { least, most } = limitsOf(frame, link)
  ;(frame as HTMLElement).style.height = `${Math.min(most, Math.max(least, Math.ceil(height)))}px`
}
