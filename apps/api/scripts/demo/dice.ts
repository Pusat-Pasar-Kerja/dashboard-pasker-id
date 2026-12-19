export type Weighted<T> = readonly (readonly [T, number])[]

/** Repeatable chance: the same name gives the same figures on every computer. */
export class Dice {
  private state: number

  constructor(name: string) {
    let hash = 0x811c9dc5
    for (const letter of name) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193)
    this.state = hash >>> 0
  }

  /** From 0 up to, but not including, 1. */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  between(low: number, high: number): number {
    return low + this.next() * (high - low)
  }

  /** A whole number, both ends included. */
  whole(low: number, high: number): number {
    return Math.floor(this.between(low, high + 1))
  }

  /** Mostly small, sometimes large: how sizes of companies and requests really spread. */
  skewed(low: number, high: number): number {
    return Math.round(low + this.next() ** 2.4 * (high - low))
  }

  chance(share: number): boolean {
    return this.next() < share
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)] as T
  }

  weighted<T>(choices: Weighted<T>): T {
    const sum = choices.reduce((all, [, weight]) => all + weight, 0)
    let left = this.next() * sum
    for (const [choice, weight] of choices) {
      left -= weight
      if (left < 0) return choice
    }
    return (choices[choices.length - 1] as readonly [T, number])[0]
  }
}

/** Divide a whole number by weights; the parts always add up to it exactly. */
export function split(total: number, weights: readonly number[], step = 1): number[] {
  const sum = weights.reduce((all, weight) => all + weight, 0)
  const parts = weights.map((weight) => Math.round((total * weight) / sum / step) * step)
  const rest = total - parts.reduce((all, part) => all + part, 0)
  const largest = weights.indexOf(Math.max(...weights))
  parts[largest] = (parts[largest] as number) + rest
  return parts
}

/** Months as "YYYY-MM-01", both included. */
export function months(from: string, to: string): string[] {
  const out: string[] = []
  let [year, month] = from.split('-').map(Number) as [number, number]
  while (out[out.length - 1] !== `${to}-01`) {
    out.push(`${year}-${String(month).padStart(2, '0')}-01`)
    month += 1
    if (month > 12) [year, month] = [year + 1, 1]
  }
  return out
}
