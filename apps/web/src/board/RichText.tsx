import { Fragment, type ReactNode } from 'react'
import { blocksOf, MARK } from './rich-text'
import { FIGURE_SPLIT, markOf } from './text-figures'

/** Draws the figure of a mark `{angka-1}`; null leaves the mark as it was typed. */
export type FigureOf = (id: number) => ReactNode | null

/** Words, with the figures of a text at their marks. */
function words(text: string, figure: FigureOf | undefined): ReactNode {
  if (!figure) return text
  const parts = text.split(FIGURE_SPLIT)
  if (parts.length === 1) return text
  return parts.map((part, i) => {
    const id = markOf(part)
    const shown = id === null ? null : figure(id)
    return <Fragment key={i}>{shown ?? part}</Fragment>
  })
}

function inline(text: string, figure: FigureOf | undefined): ReactNode[] {
  return text.split(MARK).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{words(part.slice(2, -2), figure)}</strong>
    }
    const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part)
    if (link) {
      return (
        <a
          key={i}
          href={link[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-brand-700 underline underline-offset-2"
        >
          {words(link[1] ?? '', figure)}
        </a>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={i}>{words(part.slice(1, -1), figure)}</em>
    }
    return <Fragment key={i}>{words(part, figure)}</Fragment>
  })
}

/**
 * `onFill`: the text stands on a solid fill ("Pekat"), so titles and links take the letters'
 * colour of that fill, white or dark, instead of the palette's. `figure`: the text holds
 * figures of charts at their marks.
 */
export function RichText({
  text,
  onFill = false,
  figure,
}: {
  text: string
  onFill?: boolean
  figure?: FigureOf
}) {
  const heading = onFill ? 'text-inherit' : 'text-brand-800'
  return (
    <div className={`space-y-2 break-words ${onFill ? '[&_a]:text-inherit' : ''}`}>
      {blocksOf(text).map((block, i) =>
        block.kind === 'list' ? (
          <ul key={i} className="list-disc space-y-0.5 pl-5 text-left">
            {block.items.map((item, at) => (
              <li key={at}>{inline(item, figure)}</li>
            ))}
          </ul>
        ) : block.kind === 'paragraph' ? (
          <p key={i} className="whitespace-pre-line">
            {inline(block.text, figure)}
          </p>
        ) : (
          <h3
            key={i}
            className={`leading-snug font-bold ${heading} ${
              block.kind === 'heading' ? 'text-lg' : 'text-base'
            }`}
          >
            {inline(block.text, figure)}
          </h3>
        ),
      )}
    </div>
  )
}
