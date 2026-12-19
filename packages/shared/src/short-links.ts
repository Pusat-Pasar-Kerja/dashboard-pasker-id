/**
 * Short links of public dashboards: <site>/dashboard/K7QM. Four characters from an alphabet
 * without look-alikes (no I, L, O, 0, 1) and always with a digit, so a code is never a word
 * and never one of the website's own pages. Lower case works too. Password reset links use
 * ten characters after "#", which browsers never send to the server.
 */
export const SHORT_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const SHORT_CODE_LENGTH = 4
export const SECRET_CODE_LENGTH = 10

const CHAR = '[A-HJ-KM-NP-Z2-9]'
const SHORT_CODE = new RegExp(`^(?=[A-HJ-KM-NP-Z]*[2-9])${CHAR}{${SHORT_CODE_LENGTH}}$`)
const SECRET_CODE = new RegExp(`^${CHAR}{${SECRET_CODE_LENGTH}}$`)

/** "k7qm" -> "K7QM", or null when it cannot be a short code. */
export function shortCodeOf(text: string | null | undefined): string | null {
  const code = (text ?? '').trim().toUpperCase()
  return SHORT_CODE.test(code) ? code : null
}

/** A secret code (activation, reset), upper case, or null. */
export function secretCodeOf(text: string | null | undefined): string | null {
  const code = (text ?? '').trim().toUpperCase()
  return SECRET_CODE.test(code) ? code : null
}

/** A random code made with the given random-integer source (crypto on the server). */
export function makeShortCode(randomIndex: (max: number) => number, length = SHORT_CODE_LENGTH) {
  for (;;) {
    let code = ''
    for (let i = 0; i < length; i += 1)
      code += SHORT_CODE_ALPHABET[randomIndex(SHORT_CODE_ALPHABET.length)]
    if (length !== SHORT_CODE_LENGTH || SHORT_CODE.test(code)) return code
  }
}

/** The short link's address: the base always ends with "/". */
export const shortLinkUrl = (base: string, code: string) =>
  `${base.endsWith('/') ? base : `${base}/`}${code}`

/** The short code at the end of an address (…/dashboard/K7QM), or null. */
export function shortCodeInUrl(text: string | null | undefined): string | null {
  const match = /(?:^|\/)([A-Za-z0-9]{4})\/?(?:[?#].*)?$/.exec((text ?? '').trim())
  return match ? shortCodeOf(match[1]) : null
}
