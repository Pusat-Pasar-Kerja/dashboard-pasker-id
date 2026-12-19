import { type Locale, formatDay, formatWib } from '@dashboard/shared'
import type { Board } from './board-context'

/**
 * The small writing style of text boxes: "# Judul", "- butir", **tebal**, *miring* and
 * [tulisan](https://alamat). Turned into elements, never into HTML text, so nothing an
 * editor types can run as code on a public page.
 */
export const MARK = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g

export type TextBlock =
  | { kind: 'heading' | 'small-heading' | 'paragraph'; text: string }
  | { kind: 'list'; items: string[] }

export function blocksOf(text: string): TextBlock[] {
  const blocks: TextBlock[] = []
  for (const chunk of text.replace(/\r/g, '').split(/\n{2,}/)) {
    let lines: string[] = []
    let list: string[] = []
    const close = () => {
      if (lines.length > 0) blocks.push({ kind: 'paragraph', text: lines.join('\n') })
      if (list.length > 0) blocks.push({ kind: 'list', items: list })
      lines = []
      list = []
    }
    for (const line of chunk.split('\n')) {
      const heading = /^(#{1,2})\s+(.+)$/.exec(line)
      const bullet = /^\s*[-•]\s+(.+)$/.exec(line)
      if (heading) {
        close()
        blocks.push({
          kind: heading[1] === '#' ? 'heading' : 'small-heading',
          text: heading[2] ?? '',
        })
      } else if (bullet) {
        if (lines.length > 0) close()
        list.push(bullet[1] ?? '')
      } else if (line.trim()) {
        if (list.length > 0) close()
        lines.push(line)
      }
    }
    close()
  }
  return blocks
}

/** Without the marks: for pictures, files and descriptions. */
export const plainText = (text: string) =>
  text.replace(MARK, (part) => {
    const link = /^\[([^\]]+)\]/.exec(part)
    return link ? (link[1] ?? '') : part.replace(/^\*+|\*+$/g, '')
  })

/** What a text box is called in lists: its heading, or how it begins. */
export function firstLine(text: string): string {
  const first = blocksOf(text)[0]
  if (!first) return ''
  const words = first.kind === 'list' ? (first.items[0] ?? '') : first.text
  return plainText(words.split('\n')[0] ?? '').trim()
}

/** "{data_per}" and "{diperbarui}" in a text follow the data by themselves. */
export function fillDates(text: string, stamps: Board['stamps'], locale: Locale): string {
  const list = Object.values(stamps)
  const newest = (values: (string | null)[]) =>
    values
      .filter((v): v is string => Boolean(v))
      .sort()
      .at(-1) ?? null
  return text
    .replaceAll('{data_per}', formatDay(newest(list.map((s) => s.as_of)), locale, true))
    .replaceAll('{diperbarui}', formatWib(newest(list.map((s) => s.refreshed_at)), locale))
}
