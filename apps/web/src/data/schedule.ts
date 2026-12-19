import { REFRESH_CHOICES } from '@dashboard/shared'
import { DISPLAY_TIME_ZONE } from '../lib/format'

const DAY = 1440

/** Schedules with a time of day; shorter ones simply repeat. */
export const hasTime = (minutes: number | null) => minutes !== null && minutes >= DAY

/** Before office hours, so the figures are fresh when people start. */
export const FIRST_TIME = '06:00'

/** "06:30" in Jakarta, the way a time field wants it. */
export function wibTime(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: DISPLAY_TIME_ZONE,
  }).formatToParts(new Date(iso))
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return `${part('hour')}:${part('minute')}`
}

export type RefreshChoice = (typeof REFRESH_CHOICES)[number]
export const isRefreshChoice = (minutes: number | null): minutes is RefreshChoice =>
  (REFRESH_CHOICES as readonly (number | null)[]).includes(minutes)
