import {
  BarChart,
  CustomChart,
  HeatmapChart,
  LineChart,
  MapChart,
  PieChart,
  ScatterChart,
} from 'echarts/charts'
import {
  AriaComponent,
  GridComponent,
  LegendScrollComponent,
  MarkLineComponent,
  TooltipComponent,
  VisualMapContinuousComponent,
} from 'echarts/components'
import * as echarts from 'echarts/core'
import { LabelLayout } from 'echarts/features'
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers'

/** Only the parts this site draws with; the rest of ECharts never reaches the browser. */
echarts.use([
  BarChart,
  LineChart,
  PieChart,
  HeatmapChart,
  ScatterChart,
  CustomChart,
  // The province map; it brings its own geo layout.
  MapChart,
  GridComponent,
  TooltipComponent,
  LegendScrollComponent,
  MarkLineComponent,
  VisualMapContinuousComponent,
  AriaComponent,
  LabelLayout,
  SVGRenderer,
  CanvasRenderer,
])

export { echarts }
export type { EChartsCoreOption, EChartsType } from 'echarts/core'
