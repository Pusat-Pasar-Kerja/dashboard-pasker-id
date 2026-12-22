import type { CanvasItem, DashboardTheme } from '@dashboard/shared'
import type { CSSProperties } from 'react'
import { forTheme, paletteColors } from '../charts/palette'
import { useChartTheme } from '../charts/theme'
import { tintIsReadable } from '../charts/tint'
import { useBoard } from './board-context'

/** Things drawn as a card: a framed chart or key figure, a filter, a table, a soft text. */
export function isFramed(item: Pick<CanvasItem, 'type' | 'config'>): boolean {
  switch (item.type) {
    case 'WORKSHEET':
      return item.config.frame !== false
    case 'FILTER':
    case 'ROWS':
      return true
    case 'TEXT':
      return item.config.tone === 'SOFT'
    default:
      return false
  }
}

/** The tint of a dashboard's cards: the first colour of its palette. */
export const dashboardTint = (theme: DashboardTheme): string =>
  paletteColors(theme.palette ?? 'PASKER', false)[0] as string

/**
 * The tint of one card: its own colour, else the dashboard's when its cards are tinted. A tint
 * that would leave a text below 4.5:1 (only a colour typed into a file can) leaves it plain.
 */
export function cardTint(
  item: Pick<CanvasItem, 'type' | 'config'>,
  theme: DashboardTheme,
): string | null {
  if (!isFramed(item)) return null
  const tint = item.config.tint ?? (theme.cards === 'TINTED' ? dashboardTint(theme) : null)
  return tint && tintIsReadable(tint) ? tint.toLowerCase() : null
}

/** The tint of a card on this page; high contrast keeps every card plain. */
export function useCardTint(item: Pick<CanvasItem, 'type' | 'config'>): string | null {
  const { bundle } = useBoard()
  const { contrast } = useChartTheme()
  return contrast ? null : cardTint(item, bundle.theme)
}

/** The filter bar above the page is tinted with the dashboard's cards, never on its own. */
export function useBarTint(): string | null {
  const { bundle } = useBoard()
  const { contrast } = useChartTheme()
  const tint = bundle.theme.cards === 'TINTED' ? dashboardTint(bundle.theme) : null
  return contrast || !tint || !tintIsReadable(tint) ? null : tint
}

/** The edge and ground of a card, as classes, and its tint for the stylesheet (.card-tinted). */
export function cardFrame(tint: string | null): { className: string; style?: CSSProperties } {
  if (!tint) return { className: 'border border-line bg-surface' }
  return {
    className: 'card-tinted border',
    style: { '--tint': tint, '--tint-night': forTheme(tint, true) } as CSSProperties,
  }
}
