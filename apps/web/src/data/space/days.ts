const DAY_MS = 86_400_000

/** Whole days until something is gone for good; 0 = the next cleaning takes it. */
export const daysLeft = (until: string, now: number): number =>
  Math.max(0, Math.ceil((Date.parse(until) - now) / DAY_MS))
