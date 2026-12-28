import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { AppError, createErrorHandler } from '../src/lib/errors.js'
import type { AppEnv } from '../src/types.js'

describe('a question that is asked to wait', () => {
  it('tells the page how many seconds to wait, so it can ask again by itself', async () => {
    const app = new Hono<AppEnv>()
    app.get('/sibuk', (c) => {
      c.header('Retry-After', '17')
      throw new AppError(429, 'RATE_LIMITED', 'Too many new questions. Please wait a moment.')
    })
    app.onError(createErrorHandler(() => undefined))
    const res = await app.request('/sibuk')
    expect(res.status).toBe(429)
    expect(res.headers.get('retry-after')).toBe('17')
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('RATE_LIMITED')
  })
})
