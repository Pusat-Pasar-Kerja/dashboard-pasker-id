const DRAWING = new Set([
  'arc',
  'arcTo',
  'beginPath',
  'bezierCurveTo',
  'clearRect',
  'clip',
  'closePath',
  'ellipse',
  'fill',
  'fillRect',
  'lineTo',
  'moveTo',
  'quadraticCurveTo',
  'rect',
  'resetTransform',
  'restore',
  'rotate',
  'roundRect',
  'save',
  'scale',
  'setLineDash',
  'setTransform',
  'stroke',
  'strokeRect',
  'strokeText',
  'transform',
  'translate',
])

/**
 * jsdom draws nothing, so this stand-in for a canvas writes down what would be drawn: every text
 * and how many pictures.
 */
export function recorder() {
  const texts: string[] = []
  let pictures = 0
  const contextOf = (canvas: HTMLCanvasElement) => {
    const methods: Record<string, unknown> = {
      fillText: (text: string) => {
        texts.push(text)
      },
      drawImage: () => {
        pictures += 1
      },
      measureText: (text: string) => ({ width: text.length * 6 }),
      getLineDash: () => [],
      createLinearGradient: () => ({ addColorStop: () => undefined }),
      createRadialGradient: () => ({ addColorStop: () => undefined }),
      createPattern: () => null,
    }
    return new Proxy<Record<string, unknown>>(
      { canvas },
      {
        get: (state, key) => {
          if (typeof key !== 'string') return undefined
          if (Object.hasOwn(methods, key)) return methods[key]
          if (DRAWING.has(key)) return () => undefined
          return state[key]
        },
        set: (state, key, value) => {
          if (typeof key === 'string') state[key] = value
          return true
        },
      },
    )
  }
  return { texts, pictures: () => pictures, contextOf }
}
