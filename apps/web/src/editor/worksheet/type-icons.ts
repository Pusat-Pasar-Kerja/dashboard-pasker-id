import type { ChartType } from '@dashboard/shared'
import {
  AreaChart,
  ChartBarBig,
  ChartColumn,
  ChartColumnIncreasing,
  ChartLine,
  ChartPie,
  ChartScatter,
  Grid3x3,
  Hash,
  LayoutGrid,
  MapPinned,
  Table2,
  type LucideIcon,
} from 'lucide-react'

export const TYPE_ICONS: Record<ChartType, LucideIcon> = {
  KPI: Hash,
  BAR: ChartColumn,
  BAR_HORIZONTAL: ChartBarBig,
  LINE: ChartLine,
  AREA: AreaChart,
  COMBO: ChartColumnIncreasing,
  DONUT: ChartPie,
  TABLE: Table2,
  HEATMAP: Grid3x3,
  TREEMAP: LayoutGrid,
  SCATTER: ChartScatter,
  MAP: MapPinned,
}
