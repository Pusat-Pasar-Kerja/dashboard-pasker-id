import {
  CANVAS,
  canvasRows,
  canvasSize,
  GAP,
  layoutFor,
  type CanvasItem,
  type CanvasSize,
  type DashboardBundle,
} from '@dashboard/shared'
import { useMemo, type ReactNode } from 'react'
import { drawsRegions } from '../charts/geo'
import { useChartTheme } from '../charts/theme'
import {
  boxStyle,
  canvasHeight,
  dropEmptyRows,
  fitKpiRows,
  fitRowsCards,
  growToFit,
  heldNeeds,
  mapRows,
  rowHeightFor,
  withRows,
} from './place'
import { CanvasSizeContext, isKpiIn, LEAVE_OUT, NeedsContext, useNeeds, useWidth } from './measure'

/** The page, laid out for the width of its container (a phone, a laptop, or an iframe). */
export function Canvas({
  bundle,
  items,
  children,
}: {
  bundle: DashboardBundle
  items: CanvasItem[]
  children: (item: CanvasItem, size: CanvasSize) => ReactNode
}) {
  const { ref, width } = useWidth()
  const textSize = useChartTheme().size
  const row = rowHeightFor(textSize)
  const room = (width * 12) / textSize
  const size = canvasSize(room)
  const columns = CANVAS[size].columns
  const columnWidth = (width - GAP * (columns - 1)) / columns
  const { needs, report } = useNeeds()

  const placed = useMemo(() => {
    const tallest = (item: CanvasItem) => {
      const chart = item.worksheet_id ? bundle.worksheets[item.worksheet_id] : undefined
      return size === 'sm' && chart?.chart_type === 'MAP'
        ? mapRows(width, row, Boolean(chart.note), drawsRegions(chart.chart_type, chart.style))
        : Infinity
    }
    const rules = { isKpi: isKpiIn(bundle), tallest, width: room }
    // A table of detail rows this reader may not open is left out, and the rows it stood in close.
    const shown = items.filter((item) => needs[item.config.key] !== LEAVE_OUT)
    const laid = layoutFor(shown, size, rules)
    const kept = shown.length < items.length ? dropEmptyRows(laid) : laid
    // A phone shows key figures as tall as their content, not as tall as on a laptop.
    const figures = size === 'sm' ? fitKpiRows(kept, needs, row, rules.isKpi) : kept
    // A table's card as tall as its rows, on every screen.
    const base = fitRowsCards(figures, needs, row)
    const held = heldNeeds(needs)
    return growToFit(base, size === 'lg' ? held : withRows(base, held, row), row)
  }, [items, size, width, room, bundle, needs, row])
  const rows = canvasRows(placed.map((p) => p.box))

  return (
    <NeedsContext value={report}>
      <CanvasSizeContext value={size}>
        <div
          ref={ref}
          className="relative"
          style={{ height: canvasHeight(rows, row) || undefined }}
        >
          {width > 0 &&
            placed.map(({ item, box }) => (
              <div
                key={item.config.key}
                className="absolute"
                style={boxStyle(box, columnWidth, row)}
              >
                {children(item, size)}
              </div>
            ))}
        </div>
      </CanvasSizeContext>
    </NeedsContext>
  )
}
