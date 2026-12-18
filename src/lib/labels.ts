import type { Part } from './db'

/** Avery 5160 / 8160 / 5260: US Letter, 3 × 10 labels, 2⅝" × 1". All values in inches. */
export const SHEET = {
  pageW: 8.5,
  pageH: 11,
  cols: 3,
  rows: 10,
  labelW: 2.625,
  labelH: 1,
  left: 0.1875,
  top: 0.5,
  pitchX: 2.75,
  pitchY: 1,
} as const
export const PER_SHEET = SHEET.cols * SHEET.rows

/** What the QR holds: a link straight to the part. Any phone camera can open it. */
export function partUrl(id: string): string {
  return new URL(`#/part/${encodeURIComponent(id)}`, location.origin + import.meta.env.BASE_URL).href
}

export interface LabelItem {
  part: Part
  cageLabel: string
}

/**
 * Builds the label PDF. `skip` leaves that many positions empty at the start of the
 * first sheet, so a part-used sheet can go back through the printer.
 */
export async function buildLabelPdf(items: LabelItem[], skip = 0): Promise<Blob> {
  const [{ jsPDF }, QR] = await Promise.all([import('jspdf'), import('qrcode')])
  const doc = new jsPDF({ unit: 'in', format: 'letter', orientation: 'portrait', compress: true })
  doc.setProperties({ title: 'Part labels (Avery 5160)' })

  const pad = 0.07
  const qrSize = SHEET.labelH - pad * 2
  const textX = pad + qrSize + 0.08
  const textW = SHEET.labelW - textX - pad

  items.forEach((item, i) => {
    const pos = i + skip
    if (pos > 0 && pos % PER_SHEET === 0) doc.addPage()
    const slot = pos % PER_SHEET
    const x0 = SHEET.left + (slot % SHEET.cols) * SHEET.pitchX
    const y0 = SHEET.top + Math.floor(slot / SHEET.cols) * SHEET.pitchY
    const { part, cageLabel } = item

    // QR code as vector squares: sharp at any printer resolution.
    const qr = QR.create(partUrl(part.id), { errorCorrectionLevel: 'M' })
    const n = qr.modules.size
    const quiet = 1 // small quiet zone; the label edge adds the rest
    const cell = qrSize / (n + quiet * 2)
    doc.setFillColor(0, 0, 0)
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (qr.modules.get(r, c)) doc.rect(x0 + pad + (c + quiet) * cell, y0 + pad + (r + quiet) * cell, cell + 0.0005, cell + 0.0005, 'F')

    let y = y0 + pad + 0.02
    // Part number: bold, shrinks to fit one line.
    const pn = part.partNumber || part.description || part.id
    doc.setFont('helvetica', 'bold')
    let size = 13
    doc.setFontSize(size)
    while (size > 7 && doc.getTextWidth(pn) > textW) doc.setFontSize(--size)
    y += size / 72
    doc.text(fitLine(doc, pn, textW), x0 + textX, y)

    // Description: up to 2 lines.
    if (part.description && part.partNumber) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      const lines: string[] = doc.splitTextToSize(part.description, textW)
      const shown = lines.slice(0, 2)
      if (lines.length > 2) shown[1] = fitLine(doc, shown[1] + '…', textW)
      shown.forEach((ln) => {
        y += 0.115
        doc.text(ln, x0 + textX, y)
      })
    }

    // Location along the bottom.
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    const loc = [cageLabel, part.location].filter(Boolean).join('  ·  ')
    doc.text(fitLine(doc, loc, textW), x0 + textX, y0 + SHEET.labelH - pad - 0.03)
  })

  return doc.output('blob')
}

type Doc = { getTextWidth(t: string): number }
function fitLine(doc: Doc, text: string, w: number): string {
  if (doc.getTextWidth(text) <= w) return text
  let t = text.replace(/…$/, '')
  while (t.length > 1 && doc.getTextWidth(t + '…') > w) t = t.slice(0, -1)
  return t + '…'
}
