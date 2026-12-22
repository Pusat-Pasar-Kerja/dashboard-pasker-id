import { echarts } from './echarts'
import type { MapShapes } from './geo'

export const MAP_NAME = 'dashboard-provinsi'

let registered: MapShapes | null = null

/** Gives ECharts the borders once; every map on the page, and every file, draws from them. */
export function registerShapes(shapes: MapShapes): string {
  if (registered !== shapes) {
    echarts.registerMap(MAP_NAME, shapes.collection)
    registered = shapes
  }
  return MAP_NAME
}
