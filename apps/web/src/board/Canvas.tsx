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
import { useChartTheme } from '../charts/theme'
import { boxStyle, canvasHeight, growToFit, rowHeightFor } from './place'
import { isKpiIn, NeedsContext, useNeeds, useWidth } from './measure'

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
  const row = rowHeightFor(useChartTheme().size)
  const size = canvasSize(width)
  const columns = CANVAS[size].columns
  const columnWidth = (width - GAP * (columns - 1)) / columns
  const { needs, report } = useNeeds()

  const placed = useMemo(
    () => growToFit(layoutFor(items, size, isKpiIn(bundle)), needs, row),
    [items, size, bundle, needs, row],
  )
  const rows = canvasRows(placed.map((p) => p.box))

  return (
    <NeedsContext value={report}>
      <div ref={ref} className="relative" style={{ height: canvasHeight(rows, row) || undefined }}>
        {width > 0 &&
          placed.map(({ item, box }) => (
            <div key={item.config.key} className="absolute" style={boxStyle(box, columnWidth, row)}>
              {children(item, size)}
            </div>
          ))}
      </div>
    </NeedsContext>
  )
}
