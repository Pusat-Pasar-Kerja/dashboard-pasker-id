import busboy from 'busboy'
import type { Context } from 'hono'
import { createWriteStream } from 'node:fs'
import { rm } from 'node:fs/promises'
import { extname } from 'node:path'
import { pipeline, Readable } from 'node:stream'
import type { ReadableStream as NodeReadableStream } from 'node:stream/web'
import { AppError } from '../lib/errors.js'
import type { AppEnv } from '../types.js'

/** Name safe to show and store: no folders, no control characters, bounded. */
export function cleanFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const cleaned = [...base]
    .filter((ch) => {
      const code = ch.codePointAt(0) ?? 0
      return code >= 0x20 && code !== 0x7f
    })
    .join('')
    .trim()
  return (cleaned || 'berkas').slice(0, 200)
}

export interface Received {
  filename: string
  ext: string
  size: number
  fields: Record<string, string>
}

/**
 * Stream one uploaded file to `path` without holding it in memory. `limits` says which
 * extensions are welcome and how large each may be; anything else is refused and removed.
 */
export async function receiveFile(
  c: Context<AppEnv>,
  path: string,
  limits: Record<string, number>,
): Promise<Received> {
  const contentType = c.req.header('Content-Type') ?? ''
  const body = c.req.raw.body
  if (!/^multipart\/form-data/i.test(contentType) || !body) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Use multipart/form-data with one "file".')
  }
  const largest = Math.max(...Object.values(limits))
  if (Number(c.req.header('Content-Length') ?? '0') > largest + 64 * 1024) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'The file is larger than allowed.')
  }
  const fields: Record<string, string> = {}
  try {
    const received = await new Promise<Received>((resolve, reject) => {
      const parser = busboy({
        headers: { 'content-type': contentType },
        defParamCharset: 'utf8',
        limits: { files: 1, fileSize: largest + 1, fields: 10, fieldSize: 1024, parts: 12 },
      })
      let work: Promise<Received> | null = null
      const keep = (promise: Promise<Received>) => {
        // Waited for when the form ends. Without this, a failure before that moment counts as
        // unhandled and would stop the whole API.
        promise.catch(() => undefined)
        work = promise
      }
      parser.on('field', (name, value) => {
        fields[name] = value
      })
      parser.on('file', (_name, stream, info) => {
        const filename = cleanFilename(info.filename ?? '')
        const ext = extname(filename).slice(1).toLowerCase()
        const limit = limits[ext]
        if (limit === undefined) {
          stream.resume()
          keep(
            Promise.reject(
              new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'This kind of file is not accepted.'),
            ),
          )
          return
        }
        keep(
          new Promise<Received>((done, fail) => {
            let size = 0
            stream.on('data', (chunk: Buffer) => {
              size += chunk.length
            })
            // Closes both ends as well when the visitor leaves halfway.
            pipeline(stream, createWriteStream(path, { flags: 'wx' }), (error) => {
              if (error) fail(error)
              else if (stream.truncated || size > limit) {
                fail(new AppError(413, 'PAYLOAD_TOO_LARGE', 'The file is larger than allowed.'))
              } else if (size === 0) {
                fail(new AppError(422, 'VALIDATION_ERROR', 'The file is empty.'))
              } else done({ filename, ext, size, fields })
            })
          }),
        )
      })
      const interrupted = () => {
        reject(new AppError(400, 'VALIDATION_ERROR', 'The upload was interrupted.'))
        parser.destroy()
      }
      parser.on('error', interrupted)
      parser.on('close', () => {
        if (work) work.then(resolve, reject)
        else reject(new AppError(400, 'VALIDATION_ERROR', 'No file was sent.'))
      })
      const source = Readable.fromWeb(body as unknown as NodeReadableStream)
      source.on('error', interrupted)
      source.pipe(parser)
    })
    return received
  } catch (error) {
    await rm(path, { force: true })
    throw error
  }
}

/** RFC 6266 Content-Disposition with an ASCII fallback and a UTF-8 name. */
export function disposition(kind: 'inline' | 'attachment', filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}
