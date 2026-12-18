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

export function shelfUrl(cage: string, loc: string): string {
  return new URL(`#/shelf/${cage}/${encodeURIComponent(loc)}`, location.origin + import.meta.env.BASE_URL).href
}

export function machineUrl(id: string): string {
  return new URL(`#/machine/${encodeURIComponent(id)}`, location.origin + import.meta.env.BASE_URL).href
}

export interface MachineItem { id: string; name: string; sub: string; count: number }

export interface LabelItem {
  part: Part
  cageLabel: string
}

export interface ShelfItem {
  cage: string
  cageLabel: string
  location: string
  count: number
}

export interface Nudge { dx: number; dy: number }

type JsPdf = import('jspdf').jsPDF
type QrLib = typeof import('qrcode')

const PDF_SWAP: [RegExp, string][] = [
  [/[″“”„]/g, '"'], [/[′‘’‚]/g, "'"], [/[–—−‐‑]/g, '-'], [/…/g, '...'], [/≤/g, '<='], [/≥/g, '>='], [/≈/g, '~'], [/→/g, '->'], [/[\u00a0\u2009\u202f]/g, ' '], [/⅛/g, '1/8'], [/⅜/g, '3/8'], [/⅝/g, '5/8'], [/⅞/g, '7/8'],
]
/** The PDF's built-in fonts only print Latin-1: anything else turns the whole line into garbage. */
export function pdfSafe(text: string): string {
  let t = text.normalize('NFC')
  for (const [re, to] of PDF_SWAP) t = t.replace(re, to)
  return t.replace(/[^\x20-\x7e\xa0-\xff]/g, '?')
}

async function newDoc(title: string) {
  const [{ jsPDF }, QR] = await Promise.all([import('jspdf'), import('qrcode')])
  const doc = new jsPDF({ unit: 'in', format: 'letter', orientation: 'portrait', compress: true })
  // Every string drawn or measured goes through pdfSafe, so widths match what prints.
  const d = doc as unknown as Record<string, (...a: unknown[]) => unknown>
  const clean = (t: unknown) => (typeof t === 'string' ? pdfSafe(t) : Array.isArray(t) ? t.map((x) => (typeof x === 'string' ? pdfSafe(x) : x)) : t)
  for (const name of ['text', 'getTextWidth', 'splitTextToSize']) {
    const orig = d[name].bind(doc)
    d[name] = (t: unknown, ...rest: unknown[]) => orig(clean(t), ...rest)
  }
  doc.setProperties({ title })
  return { doc, QR }
}

/** Top-left corner of label slot `pos` (adds pages as needed). */
function slotOrigin(doc: JsPdf, pos: number, n: Nudge): [number, number] {
  if (pos > 0 && pos % PER_SHEET === 0) doc.addPage()
  const slot = pos % PER_SHEET
  return [SHEET.left + (slot % SHEET.cols) * SHEET.pitchX + n.dx, SHEET.top + Math.floor(slot / SHEET.cols) * SHEET.pitchY + n.dy]
}

function drawQr(doc: JsPdf, QR: QrLib, text: string, x: number, y: number, size: number) {
  const qr = QR.create(text, { errorCorrectionLevel: 'M' })
  const n = qr.modules.size
  const cell = size / (n + 2)
  doc.setFillColor(0, 0, 0)
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.modules.get(r, c)) doc.rect(x + (c + 1) * cell, y + (r + 1) * cell, cell + 0.0005, cell + 0.0005, 'F')
}

/**
 * Builds the label PDF. `skip` leaves that many positions empty at the start of the
 * first sheet, so a part-used sheet can go back through the printer.
 */
export async function buildLabelPdf(items: LabelItem[], skip = 0, nudge: Nudge = { dx: 0, dy: 0 }): Promise<Blob> {
  const { doc, QR } = await newDoc('Part labels (Avery 5160)')
  const pad = 0.07
  const qrSize = SHEET.labelH - pad * 2
  const textX = pad + qrSize + 0.08
  const textW = SHEET.labelW - textX - pad

  items.forEach((item, i) => {
    const [x0, y0] = slotOrigin(doc, i + skip, nudge)
    const { part, cageLabel } = item
    drawQr(doc, QR, partUrl(part.id), x0 + pad, y0 + pad, qrSize)

    let y = y0 + pad + 0.02
    const pn = part.partNumber || part.description || part.id
    doc.setFont('helvetica', 'bold')
    let size = 13
    doc.setFontSize(size)
    while (size > 7 && doc.getTextWidth(pn) > textW) doc.setFontSize(--size)
    y += size / 72
    doc.text(fitLine(doc, pn, textW), x0 + textX, y)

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

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    const loc = [cageLabel, part.location].filter(Boolean).join('  ·  ')
    doc.text(fitLine(doc, loc, textW), x0 + textX, y0 + SHEET.labelH - pad - 0.03)
  })
  return doc.output('blob')
}

/** Shelf/bin labels: QR opens the list of what belongs on that shelf. */
export async function buildShelfPdf(items: ShelfItem[], skip = 0, nudge: Nudge = { dx: 0, dy: 0 }): Promise<Blob> {
  const { doc, QR } = await newDoc('Shelf labels (Avery 5160)')
  const pad = 0.07
  const qrSize = SHEET.labelH - pad * 2
  const textX = pad + qrSize + 0.08
  const textW = SHEET.labelW - textX - pad
  items.forEach((it, i) => {
    const [x0, y0] = slotOrigin(doc, i + skip, nudge)
    drawQr(doc, QR, shelfUrl(it.cage, it.location), x0 + pad, y0 + pad, qrSize)
    doc.setFont('helvetica', 'bold')
    let size = 24
    doc.setFontSize(size)
    while (size > 9 && doc.getTextWidth(it.location) > textW) doc.setFontSize(--size)
    doc.text(fitLine(doc, it.location, textW), x0 + textX, y0 + 0.12 + size / 72)
    doc.setFontSize(9)
    doc.text(fitLine(doc, it.cageLabel, textW), x0 + textX, y0 + SHEET.labelH - pad - 0.17)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.text(`${it.count} part${it.count === 1 ? '' : 's'} · scan for list`, x0 + textX, y0 + SHEET.labelH - pad - 0.03)
  })
  return doc.output('blob')
}

/** Machine labels: stick on the machine; the QR opens its spare parts list. */
export async function buildMachinePdf(items: MachineItem[], skip = 0, nudge: Nudge = { dx: 0, dy: 0 }): Promise<Blob> {
  const { doc, QR } = await newDoc('Machine labels (Avery 5160)')
  const pad = 0.07
  const qrSize = SHEET.labelH - pad * 2
  const textX = pad + qrSize + 0.08
  const textW = SHEET.labelW - textX - pad
  items.forEach((it, i) => {
    const [x0, y0] = slotOrigin(doc, i + skip, nudge)
    drawQr(doc, QR, machineUrl(it.id), x0 + pad, y0 + pad, qrSize)
    doc.setFont('helvetica', 'bold')
    let size = 16
    doc.setFontSize(size)
    const lines: string[] = doc.splitTextToSize(it.name, textW)
    while (size > 8 && (lines.length > 2 || doc.getTextWidth(lines[0] ?? '') > textW)) { doc.setFontSize(--size); lines.splice(0, lines.length, ...doc.splitTextToSize(it.name, textW)) }
    lines.slice(0, 2).forEach((ln, k) => doc.text(fitLine(doc, ln, textW), x0 + textX, y0 + 0.06 + (size / 72) * (k + 1)))
    doc.setFontSize(8.5)
    if (it.sub) doc.text(fitLine(doc, it.sub, textW), x0 + textX, y0 + SHEET.labelH - pad - 0.17)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.text(`${it.count} spare part${it.count === 1 ? '' : 's'} · scan for list`, x0 + textX, y0 + SHEET.labelH - pad - 0.03)
  })
  return doc.output('blob')
}

/** Outlines of all 30 labels on plain paper, to hold against a label sheet and check alignment. */
export async function buildAlignmentPdf(nudge: Nudge): Promise<Blob> {
  const { doc } = await newDoc('Label alignment test')
  doc.setLineWidth(0.01)
  doc.setDrawColor(0, 0, 0)
  for (let i = 0; i < PER_SHEET; i++) {
    const [x, y] = slotOrigin(doc, i, nudge)
    doc.roundedRect(x, y, SHEET.labelW, SHEET.labelH, 0.06, 0.06, 'S')
    doc.setFontSize(9)
    doc.text(String(i + 1), x + SHEET.labelW / 2, y + SHEET.labelH / 2 + 0.04, { align: 'center' })
  }
  doc.setFontSize(9)
  const say = (v: number, pos: string, neg: string) => (Math.round(v * 32) === 0 ? `no ${pos}/${neg} shift` : `${Math.abs(Math.round(v * 32))}/32" ${v > 0 ? pos : neg}`)
  doc.text(`Alignment test · ${say(nudge.dx, 'right', 'left')} · ${say(nudge.dy, 'down', 'up')} · print at 100% / Actual size`, 0.5, 0.3)
  return doc.output('blob')
}

type Doc = { getTextWidth(t: string): number }
function fitLine(doc: Doc, text: string, w: number): string {
  if (doc.getTextWidth(text) <= w) return text
  let t = text.replace(/…$/, '')
  while (t.length > 1 && doc.getTextWidth(t + '…') > w) t = t.slice(0, -1)
  return t + '…'
}
