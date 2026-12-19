/**
 * Working time per address. Answers that are already known cost nothing, so a page that
 * everybody opens never counts; whoever keeps inventing new questions has to wait.
 */
export class Budget {
  private readonly spent = new Map<string, { until: number; ms: number }>()

  constructor(
    private readonly limitMs: number,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** Seconds until this address may ask again; 0 = now. */
  wait(who: string): number {
    const entry = this.spent.get(who)
    if (!entry || entry.until <= this.now() || entry.ms < this.limitMs) return 0
    return Math.max(1, Math.ceil((entry.until - this.now()) / 1000))
  }

  spend(who: string, ms: number): void {
    const now = this.now()
    const entry = this.spent.get(who)
    if (entry && entry.until > now) entry.ms += ms
    else this.spent.set(who, { until: now + this.windowMs, ms })
    if (this.spent.size > 5000) {
      for (const [key, { until }] of this.spent) if (until <= now) this.spent.delete(key)
    }
  }
}
