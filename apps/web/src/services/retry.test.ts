import { describe, expect, it } from 'vitest'
import { ApiClientError, secondsOf } from './api-client'
import { asksToWait, retryDelay, retryQuestion } from './retry'

const busy = (status: number, seconds: number | null) =>
  new ApiClientError(status, 'RATE_LIMITED', 'Too many new questions.', null, [], seconds)

describe('a question the server asked to wait for', () => {
  it('is asked again a few times, without showing an error first', () => {
    const waiting = busy(429, 12)
    expect(asksToWait(waiting)).toBe(true)
    expect(retryQuestion(0, waiting)).toBe(true)
    expect(retryQuestion(5, waiting)).toBe(true)
    expect(retryQuestion(6, waiting)).toBe(false)
    expect(asksToWait(busy(503, 3))).toBe(true)
  })

  it('waits as long as the server said, a little apart, and never more than a minute', () => {
    expect(retryDelay(0, busy(429, 12), () => 0)).toBe(12_000)
    expect(retryDelay(0, busy(429, 12), () => 0.999)).toBe(12_499)
    expect(retryDelay(3, busy(429, 600), () => 0)).toBe(60_000)
    expect(retryDelay(0, busy(503, 0), () => 0)).toBe(1_000)
  })

  it('leaves other failures as they were: asked again once, then shown', () => {
    const gone = new ApiClientError(404, 'NOT_FOUND', 'Gone.', null)
    expect(asksToWait(gone)).toBe(false)
    expect(asksToWait(busy(429, null))).toBe(false)
    expect(retryQuestion(0, gone)).toBe(true)
    expect(retryQuestion(1, gone)).toBe(false)
    expect(retryDelay(0, gone)).toBe(1_000)
    expect(retryDelay(9, new Error('network'))).toBe(30_000)
  })

  it('reads the wait in whole seconds only', () => {
    expect(secondsOf('17')).toBe(17)
    expect(secondsOf(' 3 ')).toBe(3)
    expect(secondsOf(null)).toBeNull()
    expect(secondsOf('Wed, 21 Oct 2026 07:28:00 GMT')).toBeNull()
    expect(secondsOf('-5')).toBeNull()
  })
})
