/**
 * Pictures of the guide's steps, one per step and language, made from the made-up sample by
 * scripts/make-guide-pictures.mjs. The build gives every file a hashed name, so a new picture
 * never hides behind an old one in a browser's store.
 */
const FILES = import.meta.glob<string>('./pictures/*/*.webp', { eager: true, import: 'default' })

/** Steps that show the same screen as another step share its picture. */
export const SAME_AS: Readonly<Record<string, string>> = {
  'update-1': 'templates-1',
  // Importing as a new dashboard; updating has pictures of its own in the next topic.
  'templates-3': 'kit-4',
  'kit-6': 'publish-3',
  'update-6': 'publish-3',
}

/** The size the pictures are made at, so the page keeps its place while they load. */
export const PICTURE_SIZE = { width: 1440, height: 900 } as const

/** The picture of a step (`open-2`) or of a topic without steps (`buttons`), if there is one. */
export function pictureOf(language: string, name: string): string | undefined {
  const lng = language.startsWith('en') ? 'en' : 'id'
  return FILES[`./pictures/${lng}/${SAME_AS[name] ?? name}.webp`]
}
