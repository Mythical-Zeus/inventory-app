import { byLocation, db, isActive, locKey, natural, NO_LOCATION, type Cage } from './db'
import { cageName, type Settings } from './settings'

/** Paper count sheet for one cage: shelf by shelf, with an empty "Counted" column to write in. */
export async function countSheetPdf(s: Settings, cage: Cage, showOnHand: boolean): Promise<{ blob: Blob; parts: number }> {
  const parts = (await db.parts.where('cage').equals(cage).toArray()).filter(isActive)
  parts.sort((a, b) => byLocation(locKey(a), locKey(b)) || natural(a.partNumber, b.partNumber))
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'in', format: 'letter', orientation: 'portrait', compress: true })
  const L = 0.5, R = 8.0, TOP = 0.95, BOTTOM = 10.5, ROW = 0.3
  // Column x positions: Part #, Description, Unit, On hand, Counted
  const X = { pn: L, desc: L + 1.75, unit: showOnHand ? 5.6 : 6.2, oh: 6.05, cnt: 6.9 }
  const title = `${cageName(s, cage)} — count sheet`
  const date = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  const fit = (t: string, w: number) => {
    if (doc.getTextWidth(t) <= w) return t
    while (t.length > 1 && doc.getTextWidth(t + '…') > w) t = t.slice(0, -1)
    return t + '…'
  }
  let y = TOP
  const head = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13)
    doc.text(title, L, 0.6)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
    doc.text(`Printed ${date}${showOnHand ? '' : ' · blind count'}`, R, 0.6, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.text('Part #', X.pn, TOP); doc.text('Description', X.desc, TOP); doc.text('Unit', X.unit, TOP)
    if (showOnHand) doc.text('On hand', X.oh, TOP)
    doc.text('Counted', X.cnt, TOP)
    doc.setLineWidth(0.01); doc.line(L, TOP + 0.07, R, TOP + 0.07)
    doc.setFont('helvetica', 'normal')
    y = TOP + 0.32
  }
  head()
  let shelf: string | undefined
  for (const p of parts) {
    const loc = locKey(p)
    const newShelf = loc !== shelf
    if (y + ROW * (newShelf ? 2 : 1) > BOTTOM) { doc.addPage(); head(); shelf = undefined }
    if (loc !== shelf) {
      shelf = loc
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
      doc.text(loc === NO_LOCATION ? 'No shelf' : `Shelf ${loc}`, L, y)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
      y += ROW
    }
    doc.text(fit(p.partNumber || '—', X.desc - X.pn - 0.1), X.pn, y)
    doc.text(fit(p.description, X.unit - X.desc - 0.1), X.desc, y)
    doc.text(fit(p.uom || 'EA', 0.4), X.unit, y)
    if (showOnHand) doc.text(String(p.quantity), X.oh + 0.45, y, { align: 'right' })
    doc.setDrawColor(150); doc.line(X.cnt, y + 0.05, R, y + 0.05); doc.setDrawColor(0)
    y += ROW
  }
  if (!parts.length) doc.text('No parts in this cage.', L, y)
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120)
    doc.text(`Page ${i} of ${pages} · enter counts in the app: Count > ${cageName(s, cage)}`, 4.25, 10.75, { align: 'center' })
    doc.setTextColor(0)
  }
  return { blob: doc.output('blob'), parts: parts.length }
}
