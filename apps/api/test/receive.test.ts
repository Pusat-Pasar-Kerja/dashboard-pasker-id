import type { Context } from 'hono'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { receiveFile } from '../src/files/receive.js'
import type { AppEnv } from '../src/types.js'

const folder = mkdtempSync(join(tmpdir(), 'dashboard-receive-'))
afterAll(() => rmSync(folder, { recursive: true, force: true }))

const pause = () => new Promise((done) => setTimeout(done, 20))
const LINE = 'batas-uji'

/** A form that arrives in pieces, as it does over a slow connection. */
function form(filename: string, pieces: string[], end: 'done' | 'gone' = 'done') {
  const text = new TextEncoder()
  const head = `--${LINE}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: text/csv\r\n\r\n`
  const body = new ReadableStream<Uint8Array>({
    async start(stream) {
      for (const piece of [head, ...pieces]) {
        stream.enqueue(text.encode(piece))
        await pause()
      }
      if (end === 'gone') return stream.error(new Error('the visitor left'))
      stream.enqueue(text.encode(`\r\n--${LINE}--\r\n`))
      stream.close()
    },
  })
  const header = (name: string) =>
    name === 'Content-Type' ? `multipart/form-data; boundary=${LINE}` : undefined
  return { req: { header, raw: { body } } } as unknown as Context<AppEnv>
}

describe('receiving a file', () => {
  it('stores a file that arrives in pieces', async () => {
    const path = join(folder, 'utuh.csv')
    const received = await receiveFile(form('data.csv', ['a,b\n', '1,2\n']), path, { csv: 100 })
    expect(received).toMatchObject({ filename: 'data.csv', ext: 'csv', size: 8 })
    expect(readFileSync(path, 'utf8')).toBe('a,b\n1,2\n')
  })

  it('refuses the wrong kind of file long before the form ends', async () => {
    const path = join(folder, 'salah.csv')
    const request = receiveFile(form('program.exe', ['MZ', 'isi', 'isi']), path, { csv: 100 })
    await expect(request).rejects.toMatchObject({ status: 415 })
    expect(existsSync(path)).toBe(false)
  })

  it('keeps nothing of a file that is too large, empty or cut off', async () => {
    const path = join(folder, 'gagal.csv')
    const large = receiveFile(form('data.csv', ['x'.repeat(80), 'x'.repeat(80)]), path, {
      csv: 100,
    })
    await expect(large).rejects.toMatchObject({ status: 413 })
    const empty = receiveFile(form('data.csv', []), path, { csv: 100 })
    await expect(empty).rejects.toMatchObject({ status: 422 })
    const cut = receiveFile(form('data.csv', ['a,b\n', '1,'], 'gone'), path, { csv: 100 })
    await expect(cut).rejects.toMatchObject({ status: 400 })
    expect(existsSync(path)).toBe(false)
  })
})
