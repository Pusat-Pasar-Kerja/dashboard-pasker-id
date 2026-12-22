import type { MariadbConfig } from '@dashboard/shared'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

/**
 * Passwords of source databases, typed on the website and kept in data_connections only in
 * encrypted form (AES-256-GCM). The key lives in the server's settings, never in the database
 * or a backup, so a copy of the database alone opens nothing.
 *
 * Stored as `v1.<iv>.<tag>.<ciphertext>` (base64url): a fresh 12-byte IV for every value and
 * the 16-byte authentication tag next to it.
 */
const VERSION = 'v1'
const IV_BYTES = 12
const TAG_BYTES = 16
export const KEY_BYTES = 32

const PART = /^[A-Za-z0-9_-]+$/

/**
 * Where the password may be sent. It is sealed together with the value, so a stored password
 * only opens the server and account it was typed for: pointing the connection elsewhere,
 * through the website or straight in the database, needs the password typed again.
 */
export function passwordBinding(
  config: Pick<MariadbConfig, 'host' | 'port' | 'database' | 'user'>,
): string {
  // Host names ignore case; database and user names on Linux do not.
  return JSON.stringify([
    'data_connections',
    config.host.toLowerCase(),
    config.port,
    config.database,
    config.user,
  ])
}

export function sealPassword(password: string, key: Buffer, binding: string): string {
  // Empty means "keep the one that is stored"; it is never a value of its own.
  if (!password) throw new Error('An empty password is never stored.')
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES })
  cipher.setAAD(Buffer.from(binding, 'utf8'))
  const sealed = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()])
  return [VERSION, iv, cipher.getAuthTag(), sealed].map(encode).join('.')
}

/** The password, or null when the key, the binding or the stored value does not fit. */
export function openPassword(stored: string, key: Buffer, binding: string): string | null {
  const parts = stored.split('.')
  const [version, iv, tag, sealed] = parts
  if (parts.length !== 4 || version !== VERSION || !iv || !tag || !sealed) return null
  if (![iv, tag, sealed].every((part) => PART.test(part))) return null
  const ivBytes = Buffer.from(iv, 'base64url')
  const tagBytes = Buffer.from(tag, 'base64url')
  if (ivBytes.length !== IV_BYTES || tagBytes.length !== TAG_BYTES || key.length !== KEY_BYTES) {
    return null
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, ivBytes, { authTagLength: TAG_BYTES })
    decipher.setAAD(Buffer.from(binding, 'utf8'))
    decipher.setAuthTag(tagBytes)
    const open = Buffer.concat([
      decipher.update(Buffer.from(sealed, 'base64url')),
      decipher.final(),
    ])
    return open.toString('utf8')
  } catch {
    // A wrong key, another binding or a changed value: GCM refuses all three alike.
    return null
  }
}

const encode = (part: string | Buffer) =>
  typeof part === 'string' ? part : part.toString('base64url')
