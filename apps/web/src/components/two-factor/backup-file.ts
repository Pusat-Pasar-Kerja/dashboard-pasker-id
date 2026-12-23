import { wibDay } from '@dashboard/shared'

/** What a saved or printed sheet of backup codes says, in the reader's language. */
export interface CodeSheet {
  title: string
  account: string
  made: string
  rule: string
  codes: string[]
}

/** The text file: who it is for, when it was made, the codes, and the one rule. */
export function sheetText({ title, account, made, rule, codes }: CodeSheet): string {
  const numbered = codes.map((code, index) => `${String(index + 1).padStart(2, ' ')}. ${code}`)
  // CRLF so that Notepad on older Windows shows one code per line as well.
  return [title, account, made, '', ...numbered, '', rule, ''].join('\r\n')
}

/** "Kode Cadangan Dashboard Pasker ID 2026-12-23.txt", like the other downloads. */
export function sheetFileName(name: string, now = Date.now()): string {
  return `${name} ${wibDay(now)}.txt`
}

const PRINT_STYLE = `
  body { font: 14px/1.5 system-ui, sans-serif; color: #111827; margin: 24px; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  p { margin: 0 0 4px; }
  ol { margin: 16px 0; padding-left: 28px; columns: 2; column-gap: 32px; }
  li { font: 16px/2 ui-monospace, Consolas, monospace; letter-spacing: 0.06em; }
`

/**
 * Prints the codes alone, without the page around them: a sheet is built in a hidden frame,
 * printed, and taken away again. Text only (textContent), so nothing in it can run.
 */
export function printSheet(sheet: CodeSheet): void {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none'
  document.body.append(frame)
  const doc = frame.contentDocument
  const view = frame.contentWindow
  if (!doc || !view) {
    frame.remove()
    return
  }
  doc.title = sheet.title
  const style = doc.createElement('style')
  style.textContent = PRINT_STYLE
  doc.head.append(style)
  const add = (tag: string, text: string, parent: HTMLElement = doc.body) => {
    const element = doc.createElement(tag)
    element.textContent = text
    parent.append(element)
    return element
  }
  add('h1', sheet.title)
  add('p', sheet.account)
  add('p', sheet.made)
  const list = doc.createElement('ol')
  for (const code of sheet.codes) add('li', code, list)
  doc.body.append(list)
  add('p', sheet.rule)
  // The frame goes once the print dialog is closed; a minute later in any case.
  const remove = () => frame.remove()
  view.addEventListener('afterprint', remove, { once: true })
  window.setTimeout(remove, 60_000)
  view.focus()
  view.print()
}
