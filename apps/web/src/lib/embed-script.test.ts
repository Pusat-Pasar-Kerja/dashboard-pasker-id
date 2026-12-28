import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'

/** embed.js as another website loads it, with a frame whose code was installed earlier. */
const here = path.dirname(fileURLToPath(import.meta.url))
const script = readFileSync(path.join(here, '../../public/embed.js'), 'utf8')

describe('embed.js on another website', () => {
  let frame: HTMLIFrameElement

  beforeAll(() => {
    frame = document.createElement('iframe')
    frame.setAttribute('data-dashboard-pasker', '')
    frame.setAttribute('data-min', '427')
    frame.setAttribute('data-maks', '900')
    document.body.append(frame)
    // The file runs as it is: no module, no build step.
    new Function(script)()
  })

  const say = (data: Record<string, unknown>) =>
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { jenis: 'pasker-tinggi', ...data },
        source: frame.contentWindow,
      }),
    )

  it('keeps the numbers of the installed code when the app sends none', () => {
    say({ tinggi: 300 })
    expect(frame.style.height).toBe('427px')
    say({ tinggi: 1200 })
    expect(frame.style.height).toBe('900px')
  })

  it('follows the heights the link has in the app over those of the code', () => {
    say({ tinggi: 300, min: 240, maks: 1400 })
    expect(frame.style.height).toBe('300px')
    say({ tinggi: 1200, min: 240, maks: 1400 })
    expect(frame.style.height).toBe('1200px')
    // A link without a maximum keeps the one in the code.
    say({ tinggi: 1200, min: 240 })
    expect(frame.style.height).toBe('900px')
    say({ tinggi: 300, min: 1000 })
    expect(frame.style.height).toBe('1000px')
  })

  it('ignores messages that are not about a height', () => {
    frame.style.height = '640px'
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { jenis: 'lain', tinggi: 50 },
        source: frame.contentWindow,
      }),
    )
    say({ tinggi: -5, min: 240 })
    expect(frame.style.height).toBe('640px')
  })
})
