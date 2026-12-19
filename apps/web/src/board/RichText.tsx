import { Fragment, type ReactNode } from 'react'
import { blocksOf, MARK } from './rich-text'

function inline(text: string): ReactNode[] {
  return text.split(MARK).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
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
          {link[1]}
        </a>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={i}>{part.slice(1, -1)}</em>
    }
    return <Fragment key={i}>{part}</Fragment>
  })
}

export function RichText({ text, onBrand = false }: { text: string; onBrand?: boolean }) {
  const heading = onBrand ? 'text-white' : 'text-brand-800'
  return (
    <div className={`space-y-2 break-words ${onBrand ? '[&_a]:text-white' : ''}`}>
      {blocksOf(text).map((block, i) =>
        block.kind === 'list' ? (
          <ul key={i} className="list-disc space-y-0.5 pl-5 text-left">
            {block.items.map((item, at) => (
              <li key={at}>{inline(item)}</li>
            ))}
          </ul>
        ) : block.kind === 'paragraph' ? (
          <p key={i} className="whitespace-pre-line">
            {inline(block.text)}
          </p>
        ) : (
          <h3
            key={i}
            className={`leading-snug font-bold ${heading} ${
              block.kind === 'heading' ? 'text-lg' : 'text-base'
            }`}
          >
            {inline(block.text)}
          </h3>
        ),
      )}
    </div>
  )
}
