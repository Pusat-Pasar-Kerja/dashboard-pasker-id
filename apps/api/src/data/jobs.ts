import { execute, select, selectOne, type Db } from '../db/tx.js'
import type { Services } from '../services.js'

const MINUTE = 60_000
const DAY = 1440
const WIB = 7 * 60 * MINUTE

/**
 * When a schedule runs next. Daily or rarer schedules keep their time of day (WIB), so a
 * refresh planned for 05.00 stays at 05.00.
 */
export function nextRefresh(
  minutes: number | null,
  time: string | undefined,
  now: number,
): Date | null {
  if (minutes === null) return null
  if (minutes < DAY || !time) return new Date(now + minutes * MINUTE)
  const midnight = Math.floor((now + WIB) / (DAY * MINUTE)) * DAY * MINUTE - WIB
  const [hour = 0, minute = 0] = time.split(':').map(Number)
  let at = midnight + (hour * 60 + minute) * MINUTE
  if (at <= now) at += DAY * MINUTE
  return new Date(at)
}

/** The run after `planned`, skipping the ones a switched-off server has missed. */
export function following(planned: number, minutes: number, now: number): Date {
  const step = minutes * MINUTE
  const missed = Math.max(0, Math.floor((now - planned) / step))
  return new Date(planned + (missed + 1) * step)
}

/**
 * A dataset back from the trash continues its schedule at its next planned time, never at
 * once: a heavy source keeps the hour chosen for it. Datasets deleted before 0.4.1 lost the
 * planned time, so theirs is one interval away.
 */
export async function resumeSchedule(db: Db, datasetId: string, now = Date.now()): Promise<void> {
  const row = await selectOne<{ minutes: number | null; next_refresh_at: Date | null }>(
    db,
    'SELECT refresh_interval_minutes AS minutes, next_refresh_at FROM datasets WHERE id = ?',
    [datasetId],
  )
  if (!row || row.minutes === null) return
  const minutes = Number(row.minutes)
  const planned = row.next_refresh_at?.getTime()
  if (planned !== undefined && planned > now) return
  const next =
    planned === undefined ? nextRefresh(minutes, undefined, now) : following(planned, minutes, now)
  await execute(
    db,
    'UPDATE datasets SET next_refresh_at = ?, updated_at = updated_at WHERE id = ?',
    [next, datasetId],
  )
}

/** Start every refresh whose time has come. */
export async function runDueRefreshes(services: Services, now = Date.now()): Promise<number> {
  const { pool, refresher } = services
  const due = await select<{ id: string; minutes: number; next_refresh_at: Date }>(
    pool,
    `SELECT d.id, d.refresh_interval_minutes AS minutes, d.next_refresh_at
       FROM datasets d JOIN workspaces w ON w.id = d.workspace_id AND w.is_archived = 0
      WHERE d.deleted_at IS NULL AND d.refresh_interval_minutes IS NOT NULL
        AND d.source_kind <> 'FILE' AND d.next_refresh_at <= ?
      ORDER BY d.next_refresh_at LIMIT 50`,
    [new Date(now)],
  )
  for (const row of due) {
    // The next time is set first: a refresh that fails or hangs is not tried every minute.
    await execute(
      pool,
      'UPDATE datasets SET next_refresh_at = ?, updated_at = updated_at WHERE id = ?',
      [following(row.next_refresh_at.getTime(), Number(row.minutes), now), row.id],
    )
    if (refresher.isRunning(String(row.id))) continue
    await refresher.start(String(row.id), { trigger: 'SCHEDULE', userId: null })
  }
  return due.length
}

/** Refreshes that were busy when the server stopped never finish by themselves. */
export async function failInterrupted(services: Services): Promise<number> {
  const result = await execute(
    services.pool,
    `UPDATE dataset_snapshots SET status_code = 'FAILED', error_message = 'INTERRUPTED',
            finished_at = UTC_TIMESTAMP(3) WHERE status_code = 'RUNNING'`,
  )
  return result.affectedRows
}

/** Look every minute. Answers the function that stops it. */
export function startJobs(services: Services, daily: () => Promise<unknown>): () => void {
  let busy = false
  const guard = (work: () => Promise<unknown>) => () => {
    void work().catch(services.logError)
  }
  const tick = async () => {
    if (busy) return
    busy = true
    try {
      await runDueRefreshes(services)
    } finally {
      busy = false
    }
  }
  const timers = [
    setInterval(guard(tick), MINUTE),
    setTimeout(guard(tick), 5_000),
    setTimeout(guard(daily), 5 * MINUTE),
    setInterval(guard(daily), DAY * MINUTE),
  ]
  for (const timer of timers) timer.unref()
  return () => timers.forEach((timer) => clearTimeout(timer))
}
