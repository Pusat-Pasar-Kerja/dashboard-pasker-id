import { echarts } from './echarts'
import type { GeoCollection, MapShapes, RegencyShapes } from './geo'

export const MAP_NAME = 'dashboard-provinsi'
export const REGENCY_MAP_NAME = 'dashboard-kabupaten-kota'

const registered = new Map<string, { collection: GeoCollection }>()

function register(name: string, shapes: { collection: GeoCollection }): string {
  if (registered.get(name) !== shapes) {
    echarts.registerMap(name, shapes.collection)
    registered.set(name, shapes)
  }
  return name
}

/** Gives ECharts the borders once; every map on the page, and every file, draws from them. */
export const registerShapes = (shapes: MapShapes): string => register(MAP_NAME, shapes)

/** The same for the regencies and cities, under a name of their own. */
export const registerRegencies = (shapes: RegencyShapes): string =>
  register(REGENCY_MAP_NAME, shapes)
