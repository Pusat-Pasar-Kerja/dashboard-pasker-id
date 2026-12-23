import { TWO_FACTOR_DIGITS, TWO_FACTOR_ISSUER, TWO_FACTOR_PERIOD_SECONDS } from '@dashboard/shared'
import { createHmac, randomBytes } from 'node:crypto'
import { safeEqual } from '../lib/crypto.js'

/**
 * Codes of authenticator apps: HOTP (RFC 4226) on the time step of TOTP (RFC 6238), with
 * HMAC-SHA1, 6 digits and 30-second steps, the settings every app understands. Only
 * node:crypto, so nothing outside the runtime touches the keys.
 */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
/** 160 bits, the size RFC 4226 recommends for HMAC-SHA1. */
const KEY_BYTES = 20
/** One step before and after: phones whose clock is up to half a minute off still work. */
const WINDOW = 1

/** RFC 4648 base32 without padding, the form the apps read. */
export function base32Encode(bytes: Uint8Array): string {
  let out = ''
  let value = 0
  let bits = 0
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += BASE32.charAt((value >>> (bits - 5)) & 31)
      bits -= 5
    }
    // Only the bits not written yet are kept, so the number never grows past 12 bits.
    value &= (1 << bits) - 1
  }
  if (bits > 0) out += BASE32.charAt((value << (5 - bits)) & 31)
  return out
}

/** Bytes of a base32 text (any case, spaces and padding ignored), or null. */
export function base32Decode(text: string): Buffer | null {
  const clean = text.toUpperCase().replace(/[\s=]/g, '')
  if (!/^[A-Z2-7]*$/.test(clean)) return null
  const out: number[] = []
  let value = 0
  let bits = 0
  for (const char of clean) {
    value = (value << 5) | BASE32.indexOf(char)
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
    value &= (1 << bits) - 1
  }
  return Buffer.from(out)
}

/** A new key for an authenticator app, in base32. */
export function newTotpKey(): string {
  return base32Encode(randomBytes(KEY_BYTES))
}

/** RFC 4226: the code of one counter value. */
export function hotp(key: Uint8Array, counter: number, digits = TWO_FACTOR_DIGITS): string {
  const message = Buffer.alloc(8)
  message.writeBigUInt64BE(BigInt(counter))
  const mac = createHmac('sha1', key).update(message).digest()
  const offset = mac.readUInt8(mac.length - 1) & 0x0f
  const binary = mac.readUInt32BE(offset) & 0x7fffffff
  return String(binary % 10 ** digits).padStart(digits, '0')
}

/** RFC 6238: the time step of a moment (milliseconds since 1970). */
export function timeStep(nowMs: number): number {
  return Math.floor(nowMs / 1000 / TWO_FACTOR_PERIOD_SECONDS)
}

/** RFC 6238: the code an app shows at a moment. */
export function totp(key: Uint8Array, nowMs: number, digits = TWO_FACTOR_DIGITS): string {
  return hotp(key, timeStep(nowMs), digits)
}

/**
 * The time step whose code was typed: the current one or one either side, and only steps after
 * `after` (the last code that was used), so a code never works twice. null = not a code of this
 * key right now. Every step is compared, so the answer takes as long whatever was typed.
 */
export function matchStep(key: Uint8Array, code: string, nowMs: number, after = -1): number | null {
  const now = timeStep(nowMs)
  let found: number | null = null
  for (let step = now - WINDOW; step <= now + WINDOW; step += 1) {
    const fits = safeEqual(hotp(key, step), code)
    if (fits && step > after && found === null) found = step
  }
  return found
}

/**
 * The address inside the QR code (Key Uri Format): the app shows the website's name and the
 * e-mail of the account above the codes.
 */
export function otpauthUri(key: string, account: string): string {
  const issuer = encodeURIComponent(TWO_FACTOR_ISSUER)
  const params = new URLSearchParams({
    secret: key,
    issuer: TWO_FACTOR_ISSUER,
    algorithm: 'SHA1',
    digits: String(TWO_FACTOR_DIGITS),
    period: String(TWO_FACTOR_PERIOD_SECONDS),
  })
  // URLSearchParams writes spaces as "+", which some apps show as is.
  return `otpauth://totp/${issuer}:${encodeURIComponent(account)}?${params.toString().replace(/\+/g, '%20')}`
}
