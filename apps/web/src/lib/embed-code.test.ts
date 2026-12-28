import { describe, expect, it } from 'vitest'
import { embedCode, sizingOf, type FrameSizing } from './embed-code'

const auto: FrameSizing = {
  code: 'AUTO',
  ratio: null,
  height: null,
  min: 200,
  max: 4000,
  fit: 'SCROLL',
}
const base = {
  siteUrl: 'https://contoh.test/dashboard/',
  slug: 'pasar-kerja',
  title: 'Pasar Kerja',
}

/** The tags as a browser reads them. */
function parse(html: string) {
  const box = document.createElement('div')
  box.innerHTML = html
  return { frame: box.querySelector('iframe'), script: box.querySelector('script') }
}

describe('embedCode', () => {
  it('follows the content: the frame names its limits and the script comes along', () => {
    const { frame, script } = parse(embedCode({ ...base, sizing: auto }))
    expect(frame?.hasAttribute('data-dashboard-pasker')).toBe(true)
    expect(frame?.getAttribute('data-min')).toBe('200')
    expect(frame?.getAttribute('data-maks')).toBe('4000')
    expect(frame?.src).toBe('https://contoh.test/dashboard/embed/pasar-kerja')
    expect(frame?.title).toBe('Pasar Kerja')
    expect(frame?.getAttribute('loading')).toBe('lazy')
    expect(frame?.getAttribute('allow')).toContain('fullscreen')
    expect(frame?.style.width).toBe('100%')
    expect(frame?.style.height).toBe('640px')
    expect(script?.getAttribute('src')).toBe('https://contoh.test/dashboard/embed.js')
  })

  it('keeps the first height within the limits of the link', () => {
    const low = parse(embedCode({ ...base, sizing: { ...auto, max: 400 } }))
    expect(low.frame?.style.height).toBe('400px')
    const high = parse(embedCode({ ...base, sizing: { ...auto, min: 900, max: null } }))
    expect(high.frame?.style.height).toBe('900px')
    expect(high.frame?.getAttribute('data-maks')).toBe('20000')
  })

  it('needs no script for a fixed ratio or a fixed height', () => {
    const ratio = embedCode({ ...base, sizing: { ...auto, code: 'RATIO', ratio: [4, 3] } })
    expect(ratio).toContain('aspect-ratio:4/3')
    expect(ratio).not.toContain('<script')
    expect(ratio).not.toContain('data-dashboard-pasker')
    const fixed = embedCode({ ...base, sizing: { ...auto, code: 'FIXED', height: 720 } })
    expect(fixed).toContain('height:720px')
    expect(fixed).not.toContain('<script')
  })

  it('cannot be broken by a title, and accepts an address without a slash at the end', () => {
    const title = 'Lowongan "baru" <b>& lama</b>'
    const code = embedCode({
      ...base,
      siteUrl: 'https://contoh.test/dashboard',
      title,
      sizing: auto,
    })
    expect(parse(code).frame?.title).toBe(title)
    expect(parse(code).frame?.src).toBe('https://contoh.test/dashboard/embed/pasar-kerja')
  })
})

describe('sizingOf', () => {
  it('reads the settings of a link', () => {
    const share = {
      id: '1',
      slug: 'pasar-kerja',
      short_code: 'K7QM',
      content: { kind: 'DASHBOARD' as const, id: '1', title: 'Pasar Kerja' },
      workspace_code: 'PASKER',
      sizing_code: 'RATIO' as const,
      ratio_width: 16,
      ratio_height: 9,
      height_px: null,
      min_height_px: 320,
      max_height_px: null,
      fit_code: 'FIT' as const,
      toolbar: [],
      allowed_origins: null,
      locale: null,
      color_mode: 'LIGHT' as const,
      is_listed: true,
      is_active: true,
      expires_at: null,
      views_30_days: 0,
      downloads_30_days: 0,
    }
    expect(sizingOf(share)).toEqual({
      code: 'RATIO',
      ratio: [16, 9],
      height: null,
      min: 320,
      max: null,
      fit: 'FIT',
    })
  })
})
