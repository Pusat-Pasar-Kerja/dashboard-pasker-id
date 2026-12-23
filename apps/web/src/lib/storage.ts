/**
 * Small per-device preferences. Inside an iframe on another website the browser may refuse
 * storage altogether (it throws), so every access is guarded: the preference is then simply
 * not remembered.
 */
export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // Not remembered; nothing else changes.
  }
}
