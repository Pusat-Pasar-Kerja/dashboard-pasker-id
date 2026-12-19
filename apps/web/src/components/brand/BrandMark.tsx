import { MARK_DOT, MARK_PATH, MARK_STROKE_WIDTH, MARK_VIEWBOX } from './mark-geometry'

/** The symbol alone. The bars take the brand colour (currentColor), the dot is teal. */
export function BrandMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      fill="none"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title && <title>{title}</title>}
      <path
        d={MARK_PATH}
        stroke="currentColor"
        strokeWidth={MARK_STROKE_WIDTH}
        strokeLinecap="round"
      />
      <circle {...MARK_DOT} className="fill-brand-accent" />
    </svg>
  )
}
