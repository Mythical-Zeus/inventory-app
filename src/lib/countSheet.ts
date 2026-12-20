import { byLocation, db, isActive, locKey, natural, NO_LOCATION, type Cage } from './db'
import { cageName, type Settings } from './settings'

/** What a printed sheet held, so a photo of it can be read back: page by page, each row's part and its height on the page (inches). */
export interface SheetRecord {
  id: string
  cage: Cage
  at: number
  pages: { partId: string; y: number }[][]
  /** Left edge of the Part # column and of the first digit box (inches); box width; how many boxes. */
  pnX: number
  boxX: number
  boxW: number
  boxes: number
}

// Letters and digits that OCR doesn't mix up (no 0/O, 1/I/L, 5/S, 8/B, 2/Z).
const CODE_CHARS = '3479ACDEFHJKMNPRTUVWXY'
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
export const SHEET_RE = /SHEET\s*([3479ACDEFHJKMNPRTUVWXY]{4})/
export const PAGE_RE = /PAGE\s*(\d{1,2})\s*OF\s*(\d{1,2})/

export async function getSheet(id: string): Promise<SheetRecord | undefined> {
  return (await db.kv.get(`sheet:${id}`))?.value as SheetRecord | undefined
}

/** Paper count sheet for one cage: shelf by shelf, with a box per digit to write the count in (reads back well from a photo). */
export async function countSheetPdf(s: Settings, cage: Cage, showOnHand: boolean): Promise<{ blob: Blob; parts: number; id: string }> {
  const parts = (await db.parts.where('cage').equals(cage).toArray()).filter(isActive)
  parts.sort((a, b) => byLocation(locKey(a), locKey(b)) || natural(a.partNumber, b.partNumber))
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'in', format: 'letter', orientation: 'portrait', compress: true })
  const L = 0.5, R = 8.0, TOP = 1.05, BOTTOM = 10.35, ROW = 0.36
  const BOXES = 5, BOX_W = 0.36, BOX_H = 0.28
  const X = { pn: L, desc: L + 1.7, unit: showOnHand ? 4.85 : 5.3, oh: 5.25, box: R - BOXES * BOX_W }
  const id = newCode()
  const rec: SheetRecord = { id, cage, at: Date.now(), pages: [[]], pnX: X.pn, boxX: X.box, boxW: BOX_W, boxes: BOXES }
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
    doc.text(title, L, 0.55)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
    doc.text(`Printed ${date}${showOnHand ? '' : ' · blind count'}`, L, 0.75)
    doc.setFont('helvetica', 'bold')
    doc.text('Part #', X.pn, TOP); doc.text('Description', X.desc, TOP); doc.text('Unit', X.unit, TOP)
    if (showOnHand) doc.text('On hand', X.oh, TOP)
    doc.text('Counted', X.box, TOP)
    doc.setLineWidth(0.01); doc.line(L, TOP + 0.07, R, TOP + 0.07)
    doc.setFont('helvetica', 'normal')
    y = TOP + 0.4
  }
  head()
  let shelf: string | undefined
  for (const p of parts) {
    const loc = locKey(p)
    const newShelf = loc !== shelf
    if (y + ROW * (newShelf ? 2 : 1) > BOTTOM) { doc.addPage(); rec.pages.push([]); head(); shelf = undefined }
    if (loc !== shelf) {
      shelf = loc
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
      doc.text(loc === NO_LOCATION ? 'No shelf' : `Shelf ${loc}`, L, y)
      doc.setFont('helvetica', 'normal')
      y += ROW
    }
    doc.setFontSize(10)
    doc.text(fit(p.partNumber || '—', X.desc - X.pn - 0.1), X.pn, y)
    doc.setFontSize(9)
    doc.text(fit(p.description, X.unit - X.desc - 0.1), X.desc, y)
    doc.text(fit(p.uom || 'EA', 0.4), X.unit, y)
    if (showOnHand) doc.text(String(p.quantity), X.oh + 0.5, y, { align: 'right' })
    // Light grey boxes: they guide the writing and drop out when the photo is read (pen is much darker).
    doc.setDrawColor(185); doc.setLineWidth(0.012)
    for (let i = 0; i < BOXES; i++) doc.rect(X.box + i * BOX_W, y - BOX_H + 0.06, BOX_W, BOX_H)
    doc.setDrawColor(0)
    rec.pages[rec.pages.length - 1].push({ partId: p.id, y })
    y += ROW
  }
  if (!parts.length) doc.text('No parts in this cage.', L, y)
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    // The sheet's code and page, large and plain, so the app knows which parts each photo holds.
    doc.setFont('courier', 'bold'); doc.setFontSize(13)
    doc.text(`SHEET ${id}  PAGE ${i} OF ${pages}`, R, 0.55, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(110)
    doc.text('One digit per box, from the left. Leave the boxes empty if not counted.', R, 0.75, { align: 'right' })
    doc.text(`Page ${i} of ${pages} · read it back: Cycle count > ${cageName(s, cage)} > Read a filled sheet`, 4.25, 10.75, { align: 'center' })
    doc.setTextColor(0)
  }
  // Keep the layout for reading the sheet back (old ones are dropped after six months).
  const old = (await db.kv.where('key').startsWith('sheet:').toArray()).filter((k) => (k.value as SheetRecord).at < Date.now() - 183 * 864e5)
  await db.kv.bulkDelete(old.map((k) => k.key))
  await db.kv.put({ key: `sheet:${id}`, value: rec })
  return { blob: doc.output('blob'), parts: parts.length, id }
}
