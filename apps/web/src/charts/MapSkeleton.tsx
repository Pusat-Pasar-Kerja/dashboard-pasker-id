import { useTranslation } from 'react-i18next'
import { mapLook } from './map-colors'
import { mapBox } from './region-map'
import type { ChartTheme } from './theme'

/** The sea of the map, softly pulsing, while the borders or the drawing are on their way. */
export function MapSkeleton({
  width,
  height,
  theme,
}: {
  width: number
  height: number
  theme: ChartTheme
}) {
  const { t } = useTranslation()
  const box = mapBox(width, height)
  return (
    <div role="status" className="flex h-full items-center justify-center">
      <span className="sr-only">{t('chart.map.loading')}</span>
      <span
        aria-hidden="true"
        className="block animate-soft-pulse rounded-xl"
        style={{ width: box.width, height: box.height, backgroundColor: mapLook(theme).sea }}
      />
    </div>
  )
}
