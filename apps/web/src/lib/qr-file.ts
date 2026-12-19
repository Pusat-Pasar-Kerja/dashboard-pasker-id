import { encode } from 'uqr'

/** Pixels per square: about 1.000 px wide, sharp enough for a printed poster. */
const CELL = 32

/** The QR code as a PNG file, for posters and slides. */
export async function qrPng(value: string): Promise<Blob> {
  const qr = encode(value, { ecc: 'M', border: 2 })
  const canvas = document.createElement('canvas')
  canvas.width = qr.size * CELL
  canvas.height = qr.size * CELL
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('Canvas is not available')
  pen.fillStyle = '#ffffff'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.fillStyle = '#111827'
  qr.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) pen.fillRect(x * CELL, y * CELL, CELL, CELL)
    })
  })
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No picture was made'))),
      'image/png',
    )
  })
}
