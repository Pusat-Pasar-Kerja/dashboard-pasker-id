import { describe, expect, it } from 'vitest'
import { sizeOwnFrame } from './own-frame'

/** A dashboard framed on its own website, by a page that left out the embed.js line. */
describe('the height of a frame on the same website', () => {
  const frameOf = (attributes: Record<string, string>) => {
    const frame = document.createElement('iframe')
    for (const [name, value] of Object.entries(attributes)) frame.setAttribute(name, value)
    frame.style.height = '640px'
    return frame
  }

  it('follows the dashboard, within the limits of its code', () => {
    const frame = frameOf({ 'data-dashboard-pasker': '', 'data-min': '427', 'data-maks': '900' })
    sizeOwnFrame(512.4, frame)
    expect(frame.style.height).toBe('513px')
    sizeOwnFrame(300, frame)
    expect(frame.style.height).toBe('427px')
    sizeOwnFrame(2400, frame)
    expect(frame.style.height).toBe('900px')
  })

  it('keeps the limits of embed.js when the code names none', () => {
    const frame = frameOf({ 'data-dashboard-pasker': '' })
    sizeOwnFrame(90, frame)
    expect(frame.style.height).toBe('160px')
    sizeOwnFrame(25_000, frame)
    expect(frame.style.height).toBe('20000px')
  })

  it('leaves a frame of a fixed height alone, and a page that is not in a frame', () => {
    const fixed = frameOf({})
    sizeOwnFrame(512, fixed)
    expect(fixed.style.height).toBe('640px')
    expect(() => sizeOwnFrame(512, null)).not.toThrow()
    expect(() => sizeOwnFrame(512)).not.toThrow()
  })
})
