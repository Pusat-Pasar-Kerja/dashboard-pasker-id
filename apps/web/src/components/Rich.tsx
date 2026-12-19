import { Fragment } from 'react'

/** A sentence from the locale files in which **words** are names of buttons and pages. */
export function Rich({ text }: { text: string }) {
  return text
    .split('**')
    .map((part, index) => (
      <Fragment key={index}>
        {index % 2 === 1 ? <strong className="font-semibold">{part}</strong> : part}
      </Fragment>
    ))
}
