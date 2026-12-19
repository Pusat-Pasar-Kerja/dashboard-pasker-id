import type { AppConfig } from '../../src/config/env.js'
import type { App } from '../../src/app.js'
import { cookieNames } from '../../src/auth/sessions.js'

/**
 * Somebody using the website, without a browser: keeps cookies and sends what a browser
 * would. The demo is made through the same doors as real work, so every check, version,
 * approval and log entry is real.
 */
export class Visitor {
  private readonly cookies = new Map<string, string>()

  constructor(
    private readonly app: App,
    private readonly config: AppConfig,
  ) {}

  async signIn(email: string, password: string): Promise<this> {
    await this.post('/auth/login', { email, password })
    return this
  }

  get<T>(path: string): Promise<T> {
    return this.send<T>('GET', path)
  }
  post<T>(path: string, body: unknown = {}): Promise<T> {
    return this.send<T>('POST', path, body)
  }
  patch<T>(path: string, body: unknown): Promise<T> {
    return this.send<T>('PATCH', path, body)
  }
  delete<T>(path: string): Promise<T> {
    return this.send<T>('DELETE', path)
  }

  /** One file, the way the upload form sends it. */
  upload<T>(path: string, name: string, text: string): Promise<T> {
    const form = new FormData()
    form.append('file', new Blob([text]), name)
    return this.send<T>('POST', path, form)
  }

  private async send<T>(method: string, path: string, body?: unknown): Promise<T> {
    const csrf = this.cookies.get(cookieNames(this.config.cookieSecure).csrf)
    const isForm = body instanceof FormData
    const response = await this.app.request(`/api/v1${path}`, {
      method,
      headers: {
        Origin: this.config.allowedOrigins[0] as string,
        ...(this.cookies.size > 0 && {
          Cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        }),
        ...(csrf && { 'X-CSRF-Token': csrf }),
        ...(body !== undefined && !isForm && { 'Content-Type': 'application/json' }),
      },
      ...(body !== undefined && { body: isForm ? body : JSON.stringify(body) }),
    })
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0] ?? ''
      const at = pair.indexOf('=')
      this.cookies.set(pair.slice(0, at).trim(), pair.slice(at + 1))
    }
    const text = await response.text()
    // The answer says what was wrong; the question may hold a password and stays out of it.
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`)
    return (text ? JSON.parse(text) : null) as T
  }
}
