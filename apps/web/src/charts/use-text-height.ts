import { useLayoutEffect, useRef, useState } from 'react'

/** Height of the words in a card, also told to a card that can grow (`onNeed`). */
export function useTextHeight(onNeed?: (height: number) => void) {
  const ref = useRef<HTMLDivElement>(null)
  const [used, setUsed] = useState(0)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => {
      setUsed(box.offsetHeight)
      if (box.offsetHeight > 0) onNeed?.(box.offsetHeight)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    // Its surroundings too: the title above may have taken another line.
    if (box.parentElement) observer.observe(box.parentElement)
    return () => observer.disconnect()
  }, [onNeed])
  return { ref, used }
}
