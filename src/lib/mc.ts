/**
 * Maintenance Connection (MC) import template: the Inventory and InventoryStockrooms tabs.
 * Reading: an MC sheet's Inventory tab becomes parts. Writing: an .xlsx with both tabs, headers exactly as the template.
 *
 * Mapping (chosen by the user):
 *   ItemID = Part # · ManufacturerID = Vendor, else Manufacturer · Model = Mfr part #, else Part #
 *   StockRoomID = the cage's MC stockroom ID from Settings (defaults to the cage name) · Bin = location
 */
import { db, type Cage, type Part, newId, withReason, emptyPart } from './db'
import { cageName, type Settings } from './settings'
import { readZip, ZipWriter } from './zip'
import { guessCategory } from './categories'

export const INV_COLS = ['ItemID', 'ItemName', 'Description', 'ClassificationID', 'Model', 'CategoryID', 'ManufacturerID', 'ShelfLife', 'ShippingWeight', 'InternalPartNum', 'Active', 'Hazardous', 'AveragePrice', 'LastOrderPrice', 'Photo', 'UDF1', 'UDF2', 'UDF3', 'UDF4', 'UDF5', 'UDFDate1', 'UDFDate2', 'UDFCheckbox1', 'UDFCheckbox2', 'Cost', 'Charge Price', 'Apply to all Stock Rooms'] as const
export const STK_COLS = ['ItemID', 'StockRoomID', 'Stocked', 'Bin', 'Lot', 'OrderUnits', 'ConversionToIssueUnits', 'IssueUnits', 'MinimumPointIssueUnits', 'MaximumPointIssueUnits', 'ReorderQty OrderUnits', 'OnHand', 'Reserved', 'Available', 'OnOrder', 'AccountID', 'ABCCode', 'CountCycle', 'LastCounted', 'CostRule', 'AverageCostOrderUnit', 'LastCostOrderUnit', 'CostperIssueUnit', 'ChargePriceperIssueUnit', 'ChargePercentageIssueUnit', 'LastOrdered', 'LastIssued', 'Comments'] as const
/** Headers the template shows in blue: must not be blank. */
const REQUIRED = new Set(['ItemID', 'ItemName', 'StockRoomID', 'OrderUnits', 'ConversionToIssueUnits', 'IssueUnits', 'MinimumPointIssueUnits', 'MaximumPointIssueUnits', 'ReorderQty OrderUnits', 'OnHand', 'Reserved', 'Available'])
/** Inventory columns the app fills from its own fields; every other filled column is kept in part.mc. */
const MAPPED = new Set(['ItemID', 'Description', 'Model', 'ManufacturerID'])

/** Kept-from-MC columns written back as numbers, not text. */
const NUMERIC = ['ShelfLife', 'ShippingWeight', 'AveragePrice', 'LastOrderPrice', 'Cost', 'Charge Price']

export const stockroomId = (s: Settings, c: Cage) => s.mcStockrooms?.[c]?.trim() || cageName(s, c)
const key = (pn: string) => pn.trim().toUpperCase()

// ---------- Reading an .xlsx / .xlsm ----------

const xml = async (b: Blob | undefined) => (b ? new DOMParser().parseFromString(await b.text(), 'application/xml') : undefined)
const colIndex = (ref: string) => [...ref.replace(/\d+$/, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1

/** One sheet of a workbook as rows of text (row 1 = headers). Undefined if the workbook has no such tab. */
export async function readSheet(file: Blob, name: string): Promise<string[][] | undefined> {
  const zip = await readZip(file).catch(() => { throw new Error('Not an Excel file (.xlsx or .xlsm).') })
  const wb = await xml(zip.get('xl/workbook.xml'))
  if (!wb) throw new Error('Not an Excel file (.xlsx or .xlsm).')
  const sheet = [...wb.getElementsByTagName('sheet')].find((s) => s.getAttribute('name')?.trim().toLowerCase() === name.toLowerCase())
  if (!sheet) return undefined
  const rid = sheet.getAttribute('r:id') ?? sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
  const rels = await xml(zip.get('xl/_rels/workbook.xml.rels'))
  const target = [...(rels?.getElementsByTagName('Relationship') ?? [])].find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target')
  if (!target) return undefined
  const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '')
  // Text of a string item, without phonetic (furigana) runs.
  const text = (el: Element) => [...el.getElementsByTagName('t')].filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join('')
  const shared = [...((await xml(zip.get('xl/sharedStrings.xml')))?.getElementsByTagName('si') ?? [])].map(text)
  const doc = await xml(zip.get(path))
  if (!doc) return undefined
  const rows: string[][] = []
  for (const r of doc.getElementsByTagName('row')) {
    const out: string[] = []
    let col = 0
    for (const c of r.getElementsByTagName('c')) {
      const t = c.getAttribute('t')
      const v = c.getElementsByTagName('v')[0]?.textContent ?? ''
      // Some writers leave out the cell reference: then cells simply follow one another.
      const ref = c.getAttribute('r')
      if (ref) col = colIndex(ref)
      out[col++] = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? text(c) : v
    }
    rows[Number(r.getAttribute('r') ?? rows.length + 1) - 1] = Array.from(out, (x) => (x ?? '').trim())
  }
  return Array.from(rows, (r) => r ?? [])
}

// ---------- Importing the Inventory tab ----------

export interface McPlan { add: Part[]; update: { before: Part; after: Part }[]; same: number; skipped: { line: number; why: string }[] }

export async function planMcImport(rows: string[][], cage: Cage): Promise<McPlan> {
  const header = (rows[0] ?? []).map((h) => h.trim())
  const at = (name: string) => header.findIndex((h) => h.toLowerCase() === name.toLowerCase())
  if (at('ItemID') < 0) throw new Error('This Inventory tab has no ItemID column.')
  const existing = new Map<string, Part>()
  for (const p of await db.parts.toArray()) if (p.partNumber.trim() && !existing.has(key(p.partNumber))) existing.set(key(p.partNumber), p)
  const plan: McPlan = { add: [], update: [], same: 0, skipped: [] }
  const seen = new Set<string>()
  rows.slice(1).forEach((cells, i) => {
    const line = i + 2
    const get = (n: string) => (at(n) < 0 ? '' : (cells[at(n)] ?? '').trim())
    const id = get('ItemID')
    if (!cells.some(Boolean)) return
    if (!id) return plan.skipped.push({ line, why: 'No ItemID' })
    if (seen.has(key(id))) return plan.skipped.push({ line, why: `ItemID ${id} appears twice` })
    seen.add(key(id))
    const mc: Record<string, string> = {}
    header.forEach((h, j) => { if (h && !MAPPED.has(h) && (cells[j] ?? '').trim()) mc[h] = cells[j].trim() })
    const model = get('Model')
    const fields = {
      partNumber: id,
      description: get('Description') || get('ItemName'),
      mfrPartNumber: model && key(model) !== key(id) ? model : '',
      vendor: get('ManufacturerID'),
      // MC's own CategoryID (WHEEL, SEAL…) stays in part.mc and goes back out unchanged; the app files the part under its own categories.
      category: guessCategory({ description: `${get('ItemName')} ${get('Description')} ${get('CategoryID')}`, partNumber: id, mfrPartNumber: model, manufacturer: '', altNumbers: '' }),
    }
    const cur = existing.get(key(id))
    if (!cur) {
      plan.add.push({ ...emptyPart(cage), id: newId(), ...fields, mc })
      return
    }
    // Already on the phone: fill only what's empty there; the phone's own values win.
    const after: Part = { ...cur, mc: { ...(cur.mc ?? {}), ...mc } }
    for (const [k, v] of Object.entries(fields) as [keyof typeof fields, string][]) if (v && !String(cur[k] ?? '').trim()) (after as unknown as Record<string, unknown>)[k] = v
    if (JSON.stringify(after) === JSON.stringify(cur)) plan.same++
    else plan.update.push({ before: cur, after })
  })
  return plan
}

/** Takes an MC import back: new parts removed, filled-in parts restored. */
export async function undoMcImport(plan: McPlan): Promise<void> {
  await withReason('Undone', () => db.transaction('rw', db.parts, db.history, async () => {
    const ids = plan.add.map((p) => p.id)
    await db.parts.bulkDelete(ids)
    await db.history.where('partId').anyOf(ids).delete()
    if (plan.update.length) await db.parts.bulkPut(plan.update.map((u) => u.before))
  }))
}

export async function applyMcImport(plan: McPlan): Promise<void> {
  const now = Date.now()
  await withReason('MC import', () => db.transaction('rw', db.parts, async () => {
    if (plan.add.length) await db.parts.bulkAdd(plan.add.map((p) => ({ ...p, createdAt: now, updatedAt: now })))
    if (plan.update.length) await db.parts.bulkPut(plan.update.map((u) => ({ ...u.after, updatedAt: now })))
  }))
}

// ---------- Export ----------

/** MC's short item name: the noun before the first comma ("BEARING, BALL, 6205" → BEARING), else the category, else the first plain words. */
export function itemName(p: Pick<Part, 'description' | 'category' | 'partNumber'>): string {
  const d = p.description.trim()
  // Leading plain words only ("Hose -8 x 36 in" → HOSE), at most three.
  const words: string[] = []
  for (const w of d.split(/\s+/)) { if (!/^[a-z][a-z'-]*$/i.test(w) || words.length === 3) break; words.push(w) }
  const head = d.includes(',') ? d.split(',')[0] : p.category?.trim() || words.join(' ') || d
  return (head.trim() || p.partNumber).toUpperCase().slice(0, 50)
}

type Cell = string | number | { date: Date } | { serial: number } | undefined
export interface McExport { blob: Blob; items: number; rows: number; noPartNumber: number; obsolete: number }

/** Part # groups with anything added, edited or counted after `since`. */
export function changedItems(parts: Part[], since: number): number {
  return new Set(parts.filter((p) => !p.obsolete && p.partNumber.trim() && Math.max(p.updatedAt, p.createdAt) > since).map((p) => key(p.partNumber))).size
}

/** Parts grouped into MC items (one per Part #), sorted; `since` keeps only items changed after it. */
function itemGroups(all: Part[], since?: number): Part[][] {
  const groups = new Map<string, Part[]>()
  for (const p of all) if (!p.obsolete && p.partNumber.trim()) groups.set(key(p.partNumber), [...(groups.get(key(p.partNumber)) ?? []), p])
  return [...groups.values()].filter((ps) => since === undefined || ps.some((p) => Math.max(p.updatedAt, p.createdAt) > since)).sort((a, b) => a[0].partNumber.localeCompare(b[0].partNumber, undefined, { numeric: true }))
}

/** Photo file name per item (ItemID made safe for a file name; clashes get -2, -3…). Only items with a photo. */
function photoNames(items: Part[][]): Map<string, { file: string; partId: string }> {
  const out = new Map<string, { file: string; partId: string }>()
  const used = new Set<string>()
  for (const ps of items) {
    const withPhoto = ps.find((p) => p.hasPhoto)
    if (!withPhoto) continue
    const base = ps[0].partNumber.trim().replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^\.+/, '').slice(0, 80) || 'item'
    let file = `${base}.jpg`
    for (let n = 2; used.has(file.toLowerCase()); n++) file = `${base}-${n}.jpg`
    used.add(file.toLowerCase())
    out.set(key(ps[0].partNumber), { file, partId: withPhoto.id })
  }
  return out
}

/** `since`: only items with a change after this time (the whole item, every stockroom). */
export async function exportMc(s: Settings, since?: number): Promise<McExport> {
  const all = await db.parts.toArray()
  const last = new Map<string, number>()
  await db.counts.each((c) => { if ((last.get(c.partId) ?? 0) < c.at) last.set(c.partId, c.at) })
  const live = all.filter((p) => !p.obsolete)
  const withPn = live.filter((p) => p.partNumber.trim())
  const items = itemGroups(all, since)
  const photos = photoNames(itemGroups(all)) // named over every item, so names match the photos zip

  const inv: Cell[][] = []
  const stk: Cell[][] = []
  for (const ps of items) {
    const p = ps.find((x) => x.mc) ?? ps[0]
    const mc = p.mc ?? {}
    const name = mc.ItemName || itemName(p)
    const cat = mc.CategoryID || p.category?.trim().toUpperCase() || name
    const row: Record<string, Cell> = {
      ...mc,
      ItemID: p.partNumber.trim(),
      ItemName: name,
      Description: p.description.trim(),
      ClassificationID: mc.ClassificationID || cat,
      Model: p.mfrPartNumber.trim() || p.partNumber.trim(),
      CategoryID: cat,
      ManufacturerID: (p.vendor?.trim() || p.manufacturer.trim()).toUpperCase(),
      Photo: mc.Photo || photos.get(key(p.partNumber))?.file,
    }
    for (const c of NUMERIC) if (typeof row[c] === 'string' && /^-?\d+(\.\d+)?$/.test(row[c] as string)) row[c] = Number(row[c])
    // MC date columns come in as Excel day numbers: write them back as dates, not text.
    for (const c of ['UDFDate1', 'UDFDate2']) if (typeof row[c] === 'string' && /^\d+(\.\d+)?$/.test(row[c] as string)) row[c] = { serial: Number(row[c]) }
    inv.push(INV_COLS.map((c) => row[c]))
    // One row per MC stockroom (two cages given the same StockRoomID share a row).
    const byRoom = new Map<string, Part[]>()
    for (const x of [...ps].sort((a, b) => a.cage.localeCompare(b.cage))) byRoom.set(stockroomId(s, x.cage).toUpperCase(), [...(byRoom.get(stockroomId(s, x.cage).toUpperCase()) ?? []), x])
    for (const xs of byRoom.values()) {
      const cage = xs[0].cage
      const qty = xs.reduce((n, x) => n + x.quantity, 0)
      const uom = xs[0].uom || 'EA'
      const counted = Math.max(0, ...xs.map((x) => last.get(x.id) ?? 0))
      const r: Record<string, Cell> = {
        ItemID: p.partNumber.trim(), StockRoomID: stockroomId(s, cage),
        Bin: [...new Set(xs.map((x) => x.location.trim()).filter(Boolean))].join(', '),
        OrderUnits: uom, ConversionToIssueUnits: 1, IssueUnits: uom,
        MinimumPointIssueUnits: 0, MaximumPointIssueUnits: 0, 'ReorderQty OrderUnits': 0,
        OnHand: qty, Reserved: 0, Available: qty,
        LastCounted: counted ? { date: new Date(counted) } : undefined,
      }
      stk.push(STK_COLS.map((c) => r[c]))
    }
  }
  const blob = await writeXlsx([['Inventory', [...INV_COLS], inv], ['InventoryStockrooms', [...STK_COLS], stk]])
  return { blob, items: inv.length, rows: stk.length, noPartNumber: live.length - withPn.length, obsolete: all.length - live.length }
}

/** Each item's main photo, named as in the MC file's Photo column. */
export async function exportMcPhotos(since?: number, onProgress?: (done: number, total: number) => void): Promise<{ blob: Blob; photos: number }> {
  const all = await db.parts.toArray()
  const keep = new Set(itemGroups(all, since).map((ps) => key(ps[0].partNumber)))
  const names = [...photoNames(itemGroups(all))].filter(([k]) => keep.has(k)).map(([, v]) => v)
  const zip = new ZipWriter()
  let n = 0
  for (const [i, { file, partId }] of names.entries()) {
    const ph = await db.photos.get(partId) // one at a time keeps memory flat
    if (ph) { await zip.add(file, ph.full); n++ }
    onProgress?.(i + 1, names.length)
  }
  return { blob: new Blob([zip.finish()], { type: 'application/zip' }), photos: n }
}

// ---------- Minimal .xlsx writer (text kept as text, so 0042 and 1-8 survive Excel) ----------

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
const colName = (i: number): string => (i >= 26 ? colName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
const serial = (d: Date) => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 86400000

function sheetXml(headers: string[], rows: Cell[][]): string {
  const cell = (v: Cell, ref: string, style = 0): string => {
    if (v === undefined || v === '') return ''
    if (typeof v === 'number') return `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${v}</v></c>`
    if (typeof v === 'object') return `<c r="${ref}" s="3"><v>${'serial' in v ? v.serial : serial(v.date)}</v></c>`
    return `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${esc(v)}</t></is></c>`
  }
  const widths = headers.map((h, i) => Math.min(60, Math.max(h.length + 2, ...rows.slice(0, 500).map((r) => (typeof r[i] === 'string' ? (r[i] as string).length + 1 : 12)))))
  const out = [`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>`]
  widths.forEach((w, i) => out.push(`<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`))
  out.push('</cols><sheetData>')
  out.push(`<row r="1">${headers.map((h, i) => cell(h, colName(i) + 1, REQUIRED.has(h) ? 2 : 1)).join('')}</row>`)
  rows.forEach((r, j) => out.push(`<row r="${j + 2}">${r.map((v, i) => cell(v, colName(i) + (j + 2))).join('')}</row>`))
  out.push('</sheetData></worksheet>')
  return out.join('')
}

export async function writeXlsx(sheets: [string, string[], Cell[][]][]): Promise<Blob> {
  const z = new ZipWriter()
  await z.add('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`)
  await z.add('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
  await z.add('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map(([n], i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`)
  await z.add('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`)
  // Styles: 0 normal · 1 bold header · 2 bold blue header (must not be blank) · 3 date
  await z.add('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts><fonts count="3"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FF0000FF"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`)
  for (const [i, [, headers, rows]] of sheets.entries()) await z.add(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(headers, rows))
  return new Blob([z.finish()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

// ---------- Readiness: what MC would reject or get wrong ----------

export interface McIssue { key: string; title: string; why: string; groups: Part[][] }

export function mcIssues(parts: Part[]): McIssue[] {
  const live = parts.filter((p) => !p.obsolete)
  const byPn = new Map<string, Part[]>()
  for (const p of live) if (p.partNumber.trim()) byPn.set(key(p.partNumber), [...(byPn.get(key(p.partNumber)) ?? []), p])
  const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ')
  const multi = [...byPn.values()].filter((g) => g.length > 1)
  const out: McIssue[] = [
    { key: 'nopn', title: 'No Part #', why: 'Left out of the MC file: ItemID can’t be blank.', groups: live.filter((p) => !p.partNumber.trim()).map((p) => [p]) },
    { key: 'desc', title: 'Same Part #, different descriptions', why: 'MC keeps one description per item: the first one wins. Make them match or give one a different Part #.', groups: multi.filter((g) => new Set(g.map((p) => norm(p.description))).size > 1) },
    { key: 'unit', title: 'Same Part #, different units', why: 'One item, one unit in MC (e.g. FT in one cage, EA in another).', groups: multi.filter((g) => new Set(g.map((p) => p.uom.trim().toUpperCase())).size > 1) },
    { key: 'noname', title: 'No description', why: 'ItemName would just repeat the Part #.', groups: live.filter((p) => p.partNumber.trim() && !p.description.trim() && !p.mc?.ItemName).map((p) => [p]) },
    { key: 'nomfr', title: 'No vendor or manufacturer', why: 'ManufacturerID will be blank.', groups: live.filter((p) => p.partNumber.trim() && !p.vendor?.trim() && !p.manufacturer.trim()).map((p) => [p]) },
  ]
  return out
}

// ---------- On-hand check: MC's InventoryStockrooms against the app ----------

export interface OnHandRow { itemId: string; room: string; mc?: number; app?: number; partId?: string }
export interface OnHandCheck { differ: OnHandRow[]; onlyMc: OnHandRow[]; onlyApp: OnHandRow[]; same: number }

export async function compareOnHand(rows: string[][], s: Settings): Promise<OnHandCheck> {
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase())
  const col = (n: string) => header.indexOf(n.toLowerCase())
  const [ci, cr, co] = [col('ItemID'), col('StockRoomID'), col('OnHand')]
  if (ci < 0 || co < 0) throw new Error('This InventoryStockrooms tab needs ItemID and OnHand columns.')
  const mc = new Map<string, OnHandRow>()
  for (const cells of rows.slice(1)) {
    const itemId = (cells[ci] ?? '').trim()
    if (!itemId) continue
    const room = cr < 0 ? '' : (cells[cr] ?? '').trim()
    const k = `${key(itemId)}|${room.toUpperCase()}`
    const n = Number((cells[co] ?? '').replace(/,/g, '')) || 0
    const cur = mc.get(k)
    mc.set(k, { itemId, room, mc: (cur?.mc ?? 0) + n })
  }
  const app = new Map<string, OnHandRow>()
  for (const ps of itemGroups(await db.parts.toArray())) {
    for (const p of ps) {
      const room = cr < 0 ? '' : stockroomId(s, p.cage) // no StockRoomID column: compare item totals
      const k = `${key(p.partNumber)}|${room.toUpperCase()}`
      const cur = app.get(k)
      app.set(k, { itemId: p.partNumber.trim(), room, app: (cur?.app ?? 0) + p.quantity, partId: cur?.partId ?? p.id })
    }
  }
  const out: OnHandCheck = { differ: [], onlyMc: [], onlyApp: [], same: 0 }
  for (const [k, m] of mc) {
    const a = app.get(k)
    if (!a) out.onlyMc.push(m)
    else if (Math.abs((a.app ?? 0) - (m.mc ?? 0)) > 1e-9) out.differ.push({ ...a, mc: m.mc })
    else out.same++
  }
  for (const [k, a] of app) if (!mc.has(k)) out.onlyApp.push(a)
  const by = (x: OnHandRow, y: OnHandRow) => x.itemId.localeCompare(y.itemId, undefined, { numeric: true }) || x.room.localeCompare(y.room)
  out.differ.sort((x, y) => Math.abs((y.app ?? 0) - (y.mc ?? 0)) - Math.abs((x.app ?? 0) - (x.mc ?? 0)) || by(x, y))
  out.onlyMc.sort(by)
  out.onlyApp.sort(by)
  return out
}
