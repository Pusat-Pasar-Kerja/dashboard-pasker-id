import { ApiClientError } from './api-client'

/**
 * The server asked to wait and said how long: a very busy moment, or one network's share of new
 * questions used up for this minute. Such a question is asked again by itself, without an error.
 */
export const asksToWait = (error: unknown): error is ApiClientError =>
  error instanceof ApiClientError &&
  (error.status === 429 || error.status === 503) &&
  error.retryAfter !== null

/** Waits at most, about three minutes in all: the share of time comes back within a minute. */
const MOST_WAITS = 6
/** The longest single wait, in seconds. */
const LONGEST_WAIT = 60

/** Whether a failed question is asked again: once for most failures, a few times when told to wait. */
export function retryQuestion(failures: number, error: unknown): boolean {
  return failures < (asksToWait(error) ? MOST_WAITS : 1)
}

/** How long to wait before asking again: as long as the server said, otherwise growing. */
export function retryDelay(failures: number, error: unknown, spread = Math.random): number {
  if (asksToWait(error)) {
    const seconds = Math.min(LONGEST_WAIT, Math.max(1, error.retryAfter ?? 1))
    // A little apart, so the cards of one page do not all ask again at the same moment.
    return seconds * 1000 + Math.floor(spread() * 500)
  }
  return Math.min(1000 * 2 ** failures, 30_000)
}
