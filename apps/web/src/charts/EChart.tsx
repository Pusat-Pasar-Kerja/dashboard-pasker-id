import { useEffect, useMemo, useRef } from 'react'
import { echarts, type EChartsType } from './echarts'
import { drawChart, type ChartInput } from './option'
import type { Member } from './shape'

/**
 * One ECharts drawing. SVG on screen, so it stays sharp at every zoom and follows the colour
 * filters of the accessibility menu. The element is decoration for screen readers: the card
 * around it carries the description and the table view.
 */
export default function EChart({
  input,
  onPick,
}: {
  input: ChartInput
  onPick?: (member: Member) => void
}) {
  const holder = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsType | null>(null)
  const drawing = useMemo(() => drawChart(input), [input])
  const { width, height } = input

  useEffect(() => {
    if (!holder.current) return
    const instance = echarts.init(holder.current, undefined, { renderer: 'svg' })
    chart.current = instance
    return () => {
      chart.current = null
      instance.dispose()
    }
  }, [])

  useEffect(() => {
    if (!chart.current || !drawing) return
    chart.current.resize({ width, height, silent: true })
    chart.current.setOption(drawing.option, { replaceMerge: ['series', 'xAxis', 'yAxis'] })
  }, [drawing, width, height])

  useEffect(() => {
    const instance = chart.current
    if (!instance || !drawing?.pick || !onPick) return
    const { pick, members } = drawing
    const choose = (member: Member | undefined) => {
      if (member && !member.other) onPick(member)
    }
    if (pick === 'item') {
      const onItem = (event: unknown) => {
        const { dataIndex, data, name, seriesType } = event as {
          dataIndex: number
          data?: { row?: number }
          name: string
          seriesType: string
        }
        choose(
          seriesType === 'treemap'
            ? members.find((m) => m.label === name)
            : members[data?.row ?? dataIndex],
        )
      }
      instance.on('click', onItem)
      return () => {
        if (!instance.isDisposed()) instance.off('click', onItem)
      }
    }
    // The whole band of a category reacts, not only the (possibly tiny) bar in it.
    const surface = instance.getZr()
    const onBand = (event: { offsetX: number; offsetY: number }) => {
      const point: [number, number] = [event.offsetX, event.offsetY]
      if (!instance.containPixel({ gridIndex: 0 }, point)) return
      const [x, y] = instance.convertFromPixel({ gridIndex: 0 }, point) as [number, number]
      choose(members[Math.round(pick === 'x' ? x : y)])
    }
    surface.on('click', onBand)
    return () => {
      if (!instance.isDisposed()) surface.off('click', onBand)
    }
  }, [drawing, onPick])

  return (
    <div
      ref={holder}
      aria-hidden="true"
      className={onPick && drawing?.pick ? 'cursor-pointer' : undefined}
      style={{ width, height }}
    />
  )
}
