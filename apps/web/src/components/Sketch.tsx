import type { ContentListItem, PaletteName } from '@dashboard/shared'
import { paletteColors } from '../charts/palette'
import { useChartTheme } from '../charts/theme'

type Item = ContentListItem['sketch'][number]

const WIDTH = 240
const HEIGHT = 135
const COLUMN = WIDTH / 12
const BARS = [0.55, 0.8, 0.45, 1, 0.7, 0.9, 0.6, 0.85]

/** Small drawing of one thing on the canvas: its kind, not its figures. */
function Mark({
  item,
  x,
  y,
  w,
  h,
  colors,
}: {
  item: Item
  x: number
  y: number
  w: number
  h: number
  colors: string[]
}) {
  const first = colors[0]
  const second = colors[1]
  const left = x + 5
  const top = y + 9
  const width = w - 10
  const height = h - 14
  const soft = { fill: 'currentColor', opacity: 0.16 }
  if (width < 4 || height < 3) return null
  switch (item.chart) {
    case 'KPI': {
      // The figure, and its small line where there is room for one.
      const large = height > 30
      return (
        <>
          <rect
            x={left}
            y={top}
            width={Math.min(width, large ? 72 : 26)}
            height={Math.min(large ? 20 : 8, height)}
            rx={large ? 4 : 2}
            fill={first}
          />
          {large && (
            <polyline
              points={[0.9, 0.6, 0.75, 0.4, 0.5, 0.1]
                .map(
                  (s, i, all) =>
                    `${left + (width * i) / (all.length - 1)},${top + 28 + (height - 28) * s}`,
                )
                .join(' ')}
              fill="none"
              stroke={first}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </>
      )
    }
    case 'BAR':
    case 'COMBO': {
      const count = Math.max(3, Math.min(8, Math.floor(width / 9)))
      const step = width / count
      return (
        <>
          {BARS.slice(0, count).map((share, i) => (
            <rect
              key={i}
              x={left + i * step}
              y={top + height * (1 - share)}
              width={Math.max(2, step - 3)}
              height={height * share}
              rx={1}
              fill={first}
            />
          ))}
          {item.chart === 'COMBO' && (
            <polyline
              points={BARS.slice(0, count)
                .map((s, i) => `${left + i * step + step / 2},${top + height * (1 - s * 0.7)}`)
                .join(' ')}
              fill="none"
              stroke={second}
              strokeWidth={2}
            />
          )}
        </>
      )
    }
    case 'BAR_HORIZONTAL': {
      const count = Math.max(2, Math.min(6, Math.floor(height / 8)))
      const step = height / count
      return (
        <>
          {Array.from({ length: count }, (_, i) => (
            <rect
              key={i}
              x={left}
              y={top + i * step}
              width={width * (1 - (i * 0.75) / count)}
              height={Math.max(2, step - 3)}
              rx={1}
              fill={first}
            />
          ))}
        </>
      )
    }
    case 'LINE':
    case 'AREA': {
      const points = [0.75, 0.55, 0.65, 0.35, 0.45, 0.15].map(
        (s, i, all) => `${left + (width * i) / (all.length - 1)},${top + height * s}`,
      )
      return (
        <>
          {item.chart === 'AREA' && (
            <polygon
              points={`${left},${top + height} ${points.join(' ')} ${left + width},${top + height}`}
              fill={first}
              opacity={0.25}
            />
          )}
          <polyline
            points={points.join(' ')}
            fill="none"
            stroke={first}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )
    }
    case 'DONUT': {
      // The ring is as thick as 0.55 r, half of it outside the circle.
      const r = (Math.min(width, height) / 2 - 1) / 1.275
      const around = 2 * Math.PI * r
      const middle = { cx: x + w / 2, cy: top + height / 2, r, fill: 'none', strokeWidth: r * 0.55 }
      return r > 3 ? (
        <>
          <circle {...middle} stroke={first} />
          <circle
            {...middle}
            stroke={second}
            strokeDasharray={`${around * 0.35} ${around}`}
            transform={`rotate(-90 ${middle.cx} ${middle.cy})`}
          />
        </>
      ) : null
    }
    case 'MAP':
    case 'HEATMAP':
    case 'TREEMAP': {
      const size = Math.max(8, Math.sqrt((width * height) / 72))
      const columns = Math.max(2, Math.floor(width / size))
      const rows = Math.max(1, Math.floor(height / size))
      return (
        <>
          {Array.from({ length: Math.min(80, columns * rows) }, (_, i) => {
            const col = i % columns
            const row = Math.floor(i / columns)
            if (item.chart === 'MAP' && (col * 7 + row * 5) % 4 === 0) return null
            return (
              <rect
                key={i}
                x={left + col * size}
                y={top + row * size}
                width={size - 1.5}
                height={size - 1.5}
                rx={1}
                fill={first}
                opacity={0.3 + ((col * 3 + row * 5) % 7) / 10}
              />
            )
          })}
        </>
      )
    }
    case 'SCATTER':
      return (
        <>
          {BARS.map((s, i) => (
            <circle
              key={i}
              cx={left + (width * (i + 0.5)) / BARS.length}
              cy={top + height * (1 - s * 0.85)}
              r={2.5}
              fill={i % 3 === 0 ? second : first}
            />
          ))}
        </>
      )
    case 'TABLE': {
      const count = Math.max(2, Math.min(8, Math.floor(height / 6)))
      const step = Math.max(6, height / count)
      return (
        <>
          {Array.from({ length: count }, (_, i) => (
            <rect
              key={i}
              x={left}
              y={top + i * step}
              width={width}
              height={i === 0 ? 3.5 : 1.5}
              {...(i === 0 ? { fill: first } : soft)}
            />
          ))}
        </>
      )
    }
    default:
      return (
        <>
          <rect x={left} y={y + 6} width={width * 0.8} height={2.5} rx={1} {...soft} />
          {height > 12 && (
            <rect x={left} y={y + 12} width={width * 0.55} height={2.5} rx={1} {...soft} />
          )}
        </>
      )
  }
}

/**
 * The layout of a dashboard in small, for lists and the gallery. Drawn from its own
 * composition, so nobody has to make or refresh a thumbnail.
 */
export function Sketch({
  items,
  palette,
  className = '',
}: {
  items: Item[]
  palette?: PaletteName | null
  className?: string
}) {
  const theme = useChartTheme()
  const colors = paletteColors(palette ?? 'PASKER', theme.dark)
  const rows = items.reduce((max, item) => Math.max(max, item.y + item.h), 0)
  // Rows as high as on a real page, squeezed a little when the page is long. One chart on its
  // own fills the picture.
  const row = items.length === 1 ? HEIGHT / rows : Math.max(6, Math.min(11, HEIGHT / rows))
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
      className={`block w-full text-ink ${className}`}
    >
      {items.map((item, i) => {
        const box = {
          x: item.x * COLUMN + 2,
          y: item.y * row + 2,
          w: item.w * COLUMN - 4,
          h: item.h * row - 4,
        }
        if (box.y > HEIGHT || box.h <= 0) return null
        const plain = item.type === 'TEXT' || item.type === 'IMAGE'
        return (
          <g key={i}>
            {!plain && (
              <rect
                x={box.x}
                y={box.y}
                width={box.w}
                height={box.h}
                rx={3}
                className="fill-surface stroke-line"
              />
            )}
            <Mark item={item} {...box} colors={colors} />
          </g>
        )
      })}
    </svg>
  )
}
