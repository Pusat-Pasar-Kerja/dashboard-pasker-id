/** Hands a file made in the browser (or fetched) to the browser's own download. */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  // Give the browser a moment to start the download before the address is released.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** The website's own address, always ending in "/" (with /dashboard/ on the server). */
export function siteBase(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`
}
