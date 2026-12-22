import { contentFileText, leftOutPictures, type ContentFile } from '@dashboard/shared'
import { saveFile } from '../lib/download'

/** Characters that Windows, macOS or Linux refuse in a file name. */
const REFUSED = new Set(['\\', '/', ':', '*', '?', '"', '<', '>', '|'])

/** The title as a file name every computer accepts: "Pasar Kerja 2026.json". */
export function contentFileName(title: string): string {
  const name = [...title]
    .map((ch) => ((ch.codePointAt(0) ?? 0) < 0x20 || REFUSED.has(ch) ? ' ' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .trim()
  return `${name || 'dashboard'}.json`
}

/** Save the file on this computer; answers how many pictures stayed behind. */
export function saveContentFile(file: ContentFile, title: string): number {
  const blob = new Blob([contentFileText(file)], { type: 'application/json' })
  saveFile(blob, contentFileName(title))
  return leftOutPictures(file).length
}
