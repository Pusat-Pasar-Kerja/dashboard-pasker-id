/**
 * The box under the pointer. Built from elements and textContent, never from HTML text:
 * names come from uploaded data and may hold anything.
 */
export interface TipRow {
  color?: string
  value: string
  label: string
}

export function tipElement(title: string, rows: TipRow[]): HTMLElement {
  const box = document.createElement('div')
  box.className = 'chart-tip'
  if (title) {
    const head = document.createElement('p')
    head.className = 'chart-tip-title'
    head.textContent = title
    box.append(head)
  }
  for (const row of rows) {
    const line = document.createElement('p')
    line.className = 'chart-tip-row'
    if (row.color) {
      const dot = document.createElement('span')
      dot.className = 'chart-tip-dot'
      dot.style.backgroundColor = row.color
      line.append(dot)
    }
    const value = document.createElement('strong')
    value.textContent = row.value
    const label = document.createElement('span')
    label.textContent = row.label
    line.append(value, label)
    box.append(line)
  }
  return box
}
