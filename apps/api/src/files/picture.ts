import sharp from 'sharp'
import { AppError } from '../lib/errors.js'
import { sniff } from './sniff.js'

const MAX_PIXELS = 50_000_000
const MAX_SIDE = 2400

/**
 * A picture drawn anew as WebP, so nothing else that was in the file comes along. Only PNG,
 * JPEG and WebP are read; anything else is refused before it is opened.
 */
export async function redrawPicture(input: Buffer): Promise<Buffer> {
  if (!['png', 'jpeg', 'webp'].includes(sniff(input.subarray(0, 4096)))) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'This is not a picture.')
  }
  return sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88 })
    .toBuffer()
    .catch(() => {
      throw new AppError(422, 'VALIDATION_ERROR', 'The picture cannot be read.', [
        { field: 'file', message: 'UNREADABLE_PICTURE' },
      ])
    })
}
