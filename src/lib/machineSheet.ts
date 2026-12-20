import { db, natural, type Part } from './db'
import { standInsOf } from './standins'
import { machineUrl, pdfSafe } from './labels'
import { cageName, type Settings } from './settings'

/**
 * One page (more if needed) per machine: its spare parts with where they are in the stockroom and how many
 * are on hand, and a QR to the live list. Tape it inside the cabinet or hand it to whoever works on the machine.
 */
export async function machineSheetPdf(s: Settings, machineId: string): Promise<{ blob: Blob; parts: number; name: string }> {
  const m = await db.machines.get(machineId)
  if (!m) throw new Error('Machine not found.')
  const links = await db.partMachines.where('machineId').equals(machineId).toArray()
  const parts = await db.parts.bulkGet(links.map((l) => l.partId))
  const rows = links.flatMap((l, i) => (parts[i] && !parts[i]!.obsolete ? [{ l, p: parts[i]! }] : []))
  rows.sort((a, b) => natural(a.p.partNumber, b.p.partNumber))
  // A part with none left: the in-stock part that can be used instead, printed under its shelf.
  const subIds = [...new Set(rows.flatMap(({ p }) => (p.quantity <= 0 ? p.standIns ?? [] : [])))]
  const subs = new Map((await db.parts.bulkGet(subIds)).filter((x): x is Part => !!x).map((x) => [x.id, x]))
  const standIn = (p: Part) => standInsOf(p, subs).filter((x) => x.quantity > 0 && !x.obsolete).sort((a, b) => b.quantity - a.quantity)[0]
  const [{ jsPDF }, QR] = await Promise.all([import('jspdf'), import('qrcode')])
  const doc = new jsPDF({ unit: 'in', format: 'letter', orientation: 'portrait', compress: true })
  const t = (x: string) => pdfSafe(x)
  const L = 0.5, R = 8.0, BOTTOM = 10.4, ROW = 0.42
  const X = { pn: L, desc: L + 1.55, note: 4.55, use: 5.75, where: 6.25, oh: R }
  const date = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  const fit = (s: string, w: number) => {
    let x = t(s)
    if (doc.getTextWidth(x) <= w) return x
    while (x.length > 1 && doc.getTextWidth(x + '...') > w) x = x.slice(0, -1)
    return x + '...'
  }
  const qr = (text: string, x: number, y: number, size: number) => {
    const q = QR.create(text, { errorCorrectionLevel: 'M' })
    const n = q.modules.size, cell = size / (n + 2)
    doc.setFillColor(0, 0, 0)
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.modules.get(r, c)) doc.rect(x + (c + 1) * cell, y + (r + 1) * cell, cell + 0.0005, cell + 0.0005, 'F')
  }
  let y = 0
  const head = (first: boolean) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(first ? 18 : 12)
    doc.text(fit(m.name || 'Machine', first ? 5.6 : 6), L, first ? 0.75 : 0.6)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5)
    if (first) {
      const facts = [m.area, m.assetNo && `Asset ${m.assetNo}`, [m.make, m.model].filter(Boolean).join(' '), m.serial && `S/N ${m.serial}`].filter(Boolean).join('  ·  ')
      if (facts) doc.text(fit(facts, 5.6), L, 1.02)
      doc.text(t(`Spare parts: ${rows.length}  ·  printed ${date}`), L, 1.27)
      doc.setFontSize(8); doc.setTextColor(90)
      doc.text(t('Scan for the live list (stock changes after printing).'), L, 1.5)
      doc.setTextColor(0)
      qr(machineUrl(m.id), R - 1.25, 0.35, 1.25)
    }
    const top = first ? 1.95 : 0.95
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9)
    doc.text('Part #', X.pn, top); doc.text('Description', X.desc, top); doc.text('Where on machine', X.note, top)
    doc.text('Uses', X.use, top); doc.text('Stockroom', X.where, top); doc.text('On hand', X.oh, top, { align: 'right' })
    doc.setLineWidth(0.012); doc.line(L, top + 0.08, R, top + 0.08)
    doc.setFont('helvetica', 'normal')
    y = top + 0.36
  }
  head(true)
  for (const { l, p } of rows) {
    if (y > BOTTOM) { doc.addPage(); head(false) }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
    doc.text(fit(p.partNumber || '-', X.desc - X.pn - 0.1), X.pn, y)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
    const d = doc.splitTextToSize(t(p.description || p.manufacturer || ''), X.note - X.desc - 0.12) as string[]
    doc.text(d[0] ?? '', X.desc, y)
    if (d[1]) { doc.setFontSize(8); doc.setTextColor(80); doc.text(fit(d.slice(1).join(' '), X.note - X.desc - 0.12), X.desc, y + 0.15); doc.setTextColor(0); doc.setFontSize(9) }
    doc.text(fit(l.note || '', X.use - X.note - 0.1), X.note, y)
    doc.text(fit(l.qty || '', X.where - X.use - 0.08), X.use, y)
    doc.text(fit(`${cageName(s, p.cage)} · ${p.location.trim() || 'no shelf'}`, X.oh - X.where - 0.55), X.where, y)
    const sub = p.quantity <= 0 ? standIn(p) : undefined
    if (sub) { doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.text(fit(`Use ${sub.partNumber || sub.description} · ${sub.location.trim() || cageName(s, sub.cage)} (${sub.quantity})`, X.oh - X.where), X.where, y + 0.15); doc.setFont('helvetica', 'normal'); doc.setFontSize(9) }
    doc.setFont('helvetica', p.quantity <= 0 ? 'bold' : 'normal')
    doc.text(p.quantity <= 0 ? 'OUT' : `${p.quantity} ${p.uom || ''}`.trim(), X.oh, y, { align: 'right' })
    doc.setFont('helvetica', 'normal')
    doc.setDrawColor(210); doc.line(L, y + 0.22, R, y + 0.22); doc.setDrawColor(0)
    y += ROW
  }
  if (!rows.length) doc.text(t('No spare parts linked to this machine yet.'), L, y)
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120)
    doc.text(t(`${m.name} · page ${i} of ${pages}`), 4.25, 10.75, { align: 'center' })
    doc.setTextColor(0)
  }
  return { blob: doc.output('blob'), parts: rows.length, name: m.name }
}
