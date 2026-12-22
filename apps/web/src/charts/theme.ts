import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import { onTint } from './tint'

/** What a chart needs to know about the page around it. */
export interface ChartTheme {
  dark: boolean
  contrast: boolean
  /** The colour of the card the chart sits on. */
  surface: string
  /** The plain card's colour, when the card is tinted and `surface` is its tint. */
  plain?: string
  ink: string
  muted: string
  grid: string
  axis: string
  font: string
  /** Size of ordinary chart text in px; follows "Ukuran Teks". */
  size: number
  motion: boolean
}

const LIGHT = {
  surface: '#ffffff',
  ink: '#1d2939',
  muted: '#556273',
  grid: '#e6edf5',
  axis: '#c3d0df',
}
const DARK = {
  surface: '#122136',
  ink: '#e6edf6',
  muted: '#a9b8ca',
  grid: '#1f324b',
  axis: '#34506f',
}
const CONTRAST = {
  surface: '#ffffff',
  ink: '#000000',
  muted: '#1f2a37',
  grid: '#c8d3e0',
  axis: '#111a26',
}

export const PLAIN_FONT = "'Inter Variable', Inter, 'Segoe UI', Roboto, Arial, sans-serif"
const READABLE_FONT = `'Atkinson Hyperlegible', ${PLAIN_FONT}`

export function chartTheme(
  name: string | null,
  options: { size?: number; readable?: boolean; motion?: boolean } = {},
): ChartTheme {
  const dark = name === 'dark'
  const contrast = name === 'contrast'
  return {
    dark,
    contrast,
    ...(dark ? DARK : contrast ? CONTRAST : LIGHT),
    font: options.readable ? READABLE_FONT : PLAIN_FONT,
    size: options.size ?? 12,
    motion: options.motion ?? true,
  }
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

let current: { key: string; theme: ChartTheme } | null = null

/** Read from <html>, where the accessibility menu and embedded pages put their choices. */
function readTheme(): ChartTheme {
  const root = document.documentElement
  const scale = parseFloat(root.style.fontSize || '100') / 100 || 1
  const name = root.getAttribute('data-theme')
  const readable = root.getAttribute('data-readable') === 'on'
  const motion = root.getAttribute('data-reduce-motion') !== 'on' && !reduced()
  const key = [name, scale, readable, motion].join('|')
  if (current?.key !== key) {
    current = { key, theme: chartTheme(name, { size: Math.round(12 * scale), readable, motion }) }
  }
  return current.theme
}

function subscribe(notify: () => void) {
  const observer = new MutationObserver(notify)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-readable', 'data-reduce-motion', 'style'],
  })
  return () => observer.disconnect()
}

export const useChartTheme = () => useSyncExternalStore(subscribe, readTheme)

/** The tint of the card a chart is drawn in (its light step); null on a plain card. */
export const CardTint = createContext<string | null>(null)

/** The page's theme, on the surface of the card around the chart. */
export function useCardTheme(): ChartTheme {
  const theme = useChartTheme()
  const tint = useContext(CardTint)
  return useMemo(() => (tint ? onTint(theme, tint) : theme), [theme, tint])
}
