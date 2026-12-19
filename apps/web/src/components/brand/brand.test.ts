import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  MARK_ACCENT,
  MARK_COLOR,
  MARK_DOT,
  MARK_PATH,
  MARK_STROKE_WIDTH,
  MARK_VIEWBOX,
} from './mark-geometry'

const here = path.dirname(fileURLToPath(import.meta.url))
// The symbol exists in three places; guard against them drifting apart.
const files = ['../../../public/favicon.svg', '../../../../../docs/brand/dashboard-mark.svg']

describe('the Dashboard symbol is the same everywhere', () => {
  it.each(files)('%s', (relative) => {
    const svg = readFileSync(path.join(here, relative), 'utf8')
    expect(svg).toContain(`viewBox="${MARK_VIEWBOX}"`)
    expect(svg).toContain(`d="${MARK_PATH}"`)
    expect(svg).toContain(`stroke-width="${MARK_STROKE_WIDTH}"`)
    expect(svg).toContain(`cx="${MARK_DOT.cx}" cy="${MARK_DOT.cy}" r="${MARK_DOT.r}"`)
    expect(svg).toContain(MARK_COLOR)
    expect(svg).toContain(MARK_ACCENT)
  })
})
