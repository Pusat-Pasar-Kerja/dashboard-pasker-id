/**
 * A PDF with one picture per page, for sending or printing a dashboard. The pictures are
 * JPEG files, which the PDF format carries as they are, so no library is needed.
 */
export interface PdfPage {
  jpeg: Uint8Array
  /** Size of the picture in px. */
  width: number
  height: number
}

const A4 = { short: 595.28, long: 841.89 }
const MARGIN = 20

/** A4, turned the way that shows the picture largest. */
export function pageBox(width: number, height: number) {
  const fit = (w: number, h: number) =>
    Math.min((w - 2 * MARGIN) / width, (h - 2 * MARGIN) / height)
  const upright = fit(A4.short, A4.long)
  const lying = fit(A4.long, A4.short)
  const [w, h, scale] = lying >= upright ? [A4.long, A4.short, lying] : [A4.short, A4.long, upright]
  return {
    width: w,
    height: h,
    picture: {
      x: (w - width * scale) / 2,
      // Under the top margin, not in the middle: short pages then read like a letter.
      y: h - MARGIN - height * scale,
      width: width * scale,
      height: height * scale,
    },
  }
}

const encoder = new TextEncoder()
/** Text in a PDF: UTF-16 with a mark, written as hexadecimal digits. */
const pdfText = (text: string) =>
  `<FEFF${Array.from({ length: text.length }, (_, i) =>
    text.charCodeAt(i).toString(16).padStart(4, '0'),
  ).join('')}>`.toUpperCase()

const pdfDate = (at: Date) => `(D:${at.toISOString().replace(/\D/g, '').slice(0, 14)}Z)`
const number = (value: number) => String(Math.round(value * 100) / 100)

export function buildPdf(
  pages: PdfPage[],
  info: { title: string; locale: string; created?: Date },
): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = []
  const starts: number[] = []
  let length = 0
  const add = (data: string | Uint8Array) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data
    parts.push(bytes)
    length += bytes.length
  }
  const object = (id: number, body: () => void) => {
    starts[id] = length
    add(`${id} 0 obj\n`)
    body()
    add('\nendobj\n')
  }
  // Objects 1-3 are the document; every page then takes three more.
  const idOf = (page: number, part: number) => 4 + page * 3 + part

  add('%PDF-1.4\n%\u00e2\u00e3\n')
  object(1, () =>
    add(
      `<< /Type /Catalog /Pages 2 0 R /Lang (${info.locale}) /ViewerPreferences << /DisplayDocTitle true >> >>`,
    ),
  )
  object(2, () =>
    add(
      `<< /Type /Pages /Count ${pages.length} /Kids [${pages
        .map((_, i) => `${idOf(i, 0)} 0 R`)
        .join(' ')}] >>`,
    ),
  )
  object(3, () =>
    add(
      `<< /Title ${pdfText(info.title)} /Creator (DashBoard oleh Pasker ID) /CreationDate ${pdfDate(
        info.created ?? new Date(),
      )} >>`,
    ),
  )
  pages.forEach((page, i) => {
    const box = pageBox(page.width, page.height)
    const { x, y, width, height } = box.picture
    const draw = `q ${number(width)} 0 0 ${number(height)} ${number(x)} ${number(y)} cm /P Do Q`
    object(idOf(i, 0), () =>
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${number(box.width)} ${number(
          box.height,
        )}] /Resources << /XObject << /P ${idOf(i, 2)} 0 R >> >> /Contents ${idOf(i, 1)} 0 R >>`,
      ),
    )
    object(idOf(i, 1), () => add(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`))
    object(idOf(i, 2), () => {
      add(
        `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
      )
      add(page.jpeg)
      add('\nendstream')
    })
  })
  const table = length
  const count = 4 + pages.length * 3
  add(`xref\n0 ${count}\n0000000000 65535 f \n`)
  for (let id = 1; id < count; id += 1) {
    add(`${String(starts[id]).padStart(10, '0')} 00000 n \n`)
  }
  add(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`)

  const out = new Uint8Array(length)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}
