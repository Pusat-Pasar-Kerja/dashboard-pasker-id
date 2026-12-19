import { makeShortCode, SECRET_CODE_LENGTH } from '@dashboard/shared'
import { randomInt } from 'node:crypto'

export const newShortCode = () => makeShortCode(randomInt)

/** Ten characters for password reset links: about 2^49 possibilities. */
export const newSecretCode = () => makeShortCode(randomInt, SECRET_CODE_LENGTH)
