/** What embed.js keeps a frame between when its code names no limits. */
const LEAST = 160
const MOST = 20_000

function sameSiteFrame(): Element | null {
  try {
    return window.frameElement
  } catch {
    return null
  }
}

/**
 * On the same website a frame can be given its height from inside, so a page whose editor
 * left out the embed.js line still shows the whole dashboard. On another website the browser
 * keeps the frame out of reach, and embed.js does it.
 */
export function sizeOwnFrame(height: number, frame: Element | null = sameSiteFrame()): void {
  // The frame belongs to the page around this one, where instanceof answers false.
  if (frame?.localName !== 'iframe' || !frame.hasAttribute('data-dashboard-pasker')) return
  const least = Number(frame.getAttribute('data-min')) || LEAST
  const most = Number(frame.getAttribute('data-maks')) || MOST
  ;(frame as HTMLElement).style.height = `${Math.min(most, Math.max(least, Math.ceil(height)))}px`
}
