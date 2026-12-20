/**
 * Maintenance Connection (MC) import template: the Inventory and InventoryStockrooms tabs.
 * Reading: an MC sheet's Inventory tab becomes parts. Writing: an .xlsx with both tabs, headers exactly as the template.
 *
 * Mapping (chosen by the user):
 *   ItemID = Part # · ManufacturerID = Vendor, else Manufacturer · Model = Mfr part #, else Part #
 *   StockRoomID = the cage's MC stockroom ID from Settings (defaults to the cage name) · Bin = location
 */
import { db, type Cage, type CountEntry, type Part, newId, withReason, emptyPart } from './db'
import { cageName, needsRecount, type Settings } from './settings'
import { readZip, ZipWriter } from './zip'
import { toJpeg } from './image'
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

export interface McPlan { add: Part[]; update: { before: Part; after: Part }[]; same: number; skipped: { line: number; why: string }[]; items: string[]; sentAdded?: Sent }
/** For parts already on the phone: 'phone' fills only empty fields; 'mc' takes MC's values where MC has one. */
export type McPrefer = 'phone' | 'mc'

export async function planMcImport(rows: string[][], cage: Cage, prefer: McPrefer = 'phone'): Promise<McPlan> {
  const header = (rows[0] ?? []).map((h) => h.trim())
  const at = (name: string) => header.findIndex((h) => h.toLowerCase() === name.toLowerCase())
  if (at('ItemID') < 0) throw new Error('This Inventory tab has no ItemID column.')
  // Every copy of a Part # (one per cage) gets the same treatment, so they stay alike.
  const existing = new Map<string, Part[]>()
  for (const p of await db.parts.toArray()) if (p.partNumber.trim()) existing.set(key(p.partNumber), [...(existing.get(key(p.partNumber)) ?? []), p])
  const plan: McPlan = { add: [], update: [], same: 0, skipped: [], items: [] }
  const seen = new Set<string>()
  rows.slice(1).forEach((cells, i) => {
    const line = i + 2
    const get = (n: string) => (at(n) < 0 ? '' : (cells[at(n)] ?? '').trim())
    const id = get('ItemID')
    if (!cells.some(Boolean)) return
    if (!id) return plan.skipped.push({ line, why: 'No ItemID' })
    if (seen.has(key(id))) return plan.skipped.push({ line, why: `ItemID ${id} appears twice` })
    seen.add(key(id))
    plan.items.push(id)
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
    const curs = existing.get(key(id))
    if (!curs) {
      plan.add.push({ ...emptyPart(cage), id: newId(), ...fields, mc })
      return
    }
    for (const cur of curs) {
      // Already on the phone. 'phone': fill only what's empty there. 'mc': MC's value wins where MC has one (the app's own category stays).
      // Keys keep the phone's order, so an unchanged part compares equal below.
      const merged: Record<string, string> = { ...(cur.mc ?? {}) }
      for (const [k, v] of Object.entries(mc)) if (prefer === 'mc' || !(k in merged)) merged[k] = v
      const after: Part = { ...cur, mc: cur.mc || Object.keys(merged).length ? merged : undefined }
      if (!after.mc) delete after.mc
      for (const [k, v] of Object.entries(fields) as [keyof typeof fields, string][]) {
        const empty = !String(cur[k] ?? '').trim()
        // ItemName only stands in for an empty description; it never replaces one.
        const mcWins = prefer === 'mc' && k !== 'category' && !(k === 'description' && !get('Description'))
        if (v && (empty || mcWins)) (after as unknown as Record<string, unknown>)[k] = v
      }
      if (JSON.stringify(after) === JSON.stringify(cur)) plan.same++
      else plan.update.push({ before: cur, after })
    }
  })
  return plan
}

/** Takes an MC import back: new parts removed, filled-in parts restored. */
export async function undoMcImport(plan: McPlan): Promise<void> {
  await withReason('Undone', () => db.transaction('rw', db.parts, db.history, async () => {
    const ids = plan.add.map((p) => p.id)
    await db.parts.bulkDelete(ids)
    await db.history.where('partId').anyOf(ids).delete()
    if (plan.update.length) { const at = Date.now(); await db.parts.bulkPut(plan.update.map((u) => ({ ...u.before, updatedAt: at }))) }
  }))
  if (plan.sentAdded) forgetSent(plan.sentAdded)
}

export async function applyMcImport(plan: McPlan): Promise<void> {
  const now = Date.now()
  await withReason('MC import', () => db.transaction('rw', db.parts, async () => {
    if (plan.add.length) await db.parts.bulkAdd(plan.add.map((p) => ({ ...p, createdAt: now, updatedAt: now })))
    if (plan.update.length) await db.parts.bulkPut(plan.update.map((u) => ({ ...u.after, updatedAt: now })))
  }))
  // These items are in MC: if one later leaves the phone, it shows up under Retire in MC.
  plan.sentAdded = noteSent({ items: plan.items, rooms: [] })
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
export interface McExport { blob: Blob; items: number; rows: number; noPartNumber: number; obsolete: number; sent: Sent }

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
  const sent: Sent = { items: [], rooms: [] }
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
    sent.items.push(p.partNumber.trim())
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
        Bin: [...new Map(xs.map((x) => x.location.trim().replace(/\s+/g, ' ')).filter(Boolean).map((l) => [l.toUpperCase(), l] as const)).values()].join(', '),
        OrderUnits: uom, ConversionToIssueUnits: 1, IssueUnits: uom,
        MinimumPointIssueUnits: 0, MaximumPointIssueUnits: 0, 'ReorderQty OrderUnits': 0,
        OnHand: qty, Reserved: 0, Available: qty,
        LastCounted: counted ? { date: new Date(counted) } : undefined,
      }
      stk.push(STK_COLS.map((c) => r[c]))
      sent.rooms.push(`${p.partNumber.trim()}|${stockroomId(s, cage)}`)
    }
  }
  const blob = await writeXlsx([['Inventory', [...INV_COLS], inv], ['InventoryStockrooms', [...STK_COLS], stk]])
  return { blob, items: inv.length, rows: stk.length, noPartNumber: live.length - withPn.length, obsolete: all.length - live.length, sent }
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
    if (ph) { await zip.add(file, await toJpeg(ph.full)); n++ } // MC takes JPEG; photos from v0.38 are WebP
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

export function mcIssues(parts: Part[], s?: Settings): McIssue[] {
  const live = parts.filter((p) => !p.obsolete)
  const byPn = new Map<string, Part[]>()
  for (const p of live) if (p.partNumber.trim()) byPn.set(key(p.partNumber), [...(byPn.get(key(p.partNumber)) ?? []), p])
  const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ')
  const multi = [...byPn.values()].filter((g) => g.length > 1)
  const out: McIssue[] = [
    { key: 'nopn', title: 'No Part #', why: 'Left out of the MC file: ItemID can’t be blank.', groups: live.filter((p) => !p.partNumber.trim()).map((p) => [p]) },
    { key: 'desc', title: 'Same Part #, different descriptions', why: 'MC keeps one description per item: the first one wins. Make them match or give one a different Part #.', groups: multi.filter((g) => new Set(g.map((p) => norm(p.description))).size > 1) },
    { key: 'unit', title: 'Same Part #, different units', why: 'One item, one unit in MC (e.g. FT in one cage, EA in another).', groups: multi.filter((g) => new Set(g.map((p) => p.uom.trim().toUpperCase())).size > 1) },
    { key: 'bins', title: 'Two shelves in one stockroom', why: 'MC keeps one Bin per item per stockroom; the file would list them together (“A-1, B-2”). Move them to one shelf, or merge the parts.', groups: s ? twoShelves(live, s) : [] },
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

/** Same item, same MC stockroom, more than one shelf name. */
function twoShelves(live: Part[], s: Settings): Part[][] {
  const by = new Map<string, Part[]>()
  for (const p of live) {
    if (!p.partNumber.trim()) continue
    const k = `${key(p.partNumber)}|${stockroomId(s, p.cage).toUpperCase()}`
    by.set(k, [...(by.get(k) ?? []), p])
  }
  return [...by.values()].filter((g) => new Set(g.map((p) => p.location.trim().replace(/\s+/g, ' ').toUpperCase()).filter(Boolean)).size > 1)
}

// ---------- Retire in MC: items MC has that this phone no longer does ----------
// Every ItemID (and ItemID|StockRoomID) put in an MC file or imported from MC is remembered here,
// until the user says they've retired it in MC.

export interface Sent { items: string[]; rooms: string[] }
const SENT_KEY = 'inv.mcSent'
const sentKey = (x: string) => x.trim().toUpperCase()

export function mcSent(): Sent {
  try {
    const v = JSON.parse(localStorage.getItem(SENT_KEY) ?? '') as Sent
    return { items: Array.isArray(v.items) ? v.items : [], rooms: Array.isArray(v.rooms) ? v.rooms : [] }
  } catch {
    return { items: [], rooms: [] }
  }
}
const saveSent = (v: Sent) => {
  localStorage.setItem(SENT_KEY, JSON.stringify(v))
  window.dispatchEvent(new Event('inv-mc-sent'))
}

/** Adds to what MC is known to have; returns only what was new (so an import's undo can take it back). */
export function noteSent(add: Sent): Sent {
  const cur = mcSent()
  const added: Sent = { items: [], rooms: [] }
  for (const k of ['items', 'rooms'] as const) {
    const have = new Set(cur[k].map(sentKey))
    for (const x of add[k]) if (x.trim() && !have.has(sentKey(x))) { have.add(sentKey(x)); cur[k].push(x.trim()); added[k].push(x.trim()) }
  }
  if (added.items.length || added.rooms.length) saveSent(cur)
  return added
}

export function forgetSent(drop: Sent): void {
  const cur = mcSent()
  const gone = { items: new Set(drop.items.map(sentKey)), rooms: new Set(drop.rooms.map(sentKey)) }
  saveSent({ items: cur.items.filter((x) => !gone.items.has(sentKey(x))), rooms: cur.rooms.filter((x) => !gone.rooms.has(sentKey(x))) })
}

export interface RetireRow { itemId: string; room?: string; why: string }

/** Items (and stockroom rows) MC has from earlier files that are no longer on the phone: deleted, obsolete, renamed or moved. */
export function toRetire(parts: Part[], s: Settings): RetireRow[] {
  const sent = mcSent()
  const items = new Set<string>()
  const rooms = new Set<string>()
  for (const p of parts) {
    if (p.obsolete || !p.partNumber.trim()) continue
    items.add(sentKey(p.partNumber))
    rooms.add(sentKey(`${p.partNumber.trim()}|${stockroomId(s, p.cage)}`))
  }
  const out: RetireRow[] = []
  for (const it of sent.items) if (!items.has(sentKey(it))) out.push({ itemId: it, why: 'No longer on this phone (deleted, obsolete or Part # changed)' })
  for (const r of sent.rooms) {
    const [itemId, room] = [r.slice(0, r.lastIndexOf('|')), r.slice(r.lastIndexOf('|') + 1)]
    if (items.has(sentKey(itemId)) && !rooms.has(sentKey(r))) out.push({ itemId, room, why: `Not in ${room} any more` })
  }
  return out.sort((a, b) => a.itemId.localeCompare(b.itemId, undefined, { numeric: true }) || (a.room ?? '').localeCompare(b.room ?? ''))
}

/** The user retired these in MC: stop listing them. */
export function markRetired(rows: RetireRow[]): void {
  const items = rows.filter((r) => !r.room).map((r) => r.itemId)
  const gone = new Set(items.map(sentKey))
  // A retired item takes its stockroom rows with it.
  const rooms = [...rows.filter((r) => r.room).map((r) => `${r.itemId}|${r.room}`), ...mcSent().rooms.filter((x) => gone.has(sentKey(x.slice(0, x.lastIndexOf('|')))))]
  forgetSent({ items, rooms })
}

export const retireText = (rows: RetireRow[]) => rows.map((r) => (r.room ? `${r.itemId} — remove from stockroom ${r.room}` : `${r.itemId} — set inactive`)).join('\n')

// ---------- Importing the InventoryStockrooms tab: shelves (Bin) and on-hand per cage ----------

export interface StkChange { before: Part; after: Part; bin: boolean; qty: boolean }
export interface StkPlan { set: StkChange[]; add: Part[]; same: number; skipped: { line: number; why: string }[]; rooms: string[]; sentAdded?: Sent }

/**
 * 'phone': a shelf is set only where the part has none, on-hand only where the part was never counted and shows 0.
 * 'mc': MC's Bin and OnHand win wherever MC has them.
 * A Part # that MC stocks in a cage where the phone doesn't have it yet becomes a copy in that cage.
 */
export async function planStockroomImport(rows: string[][], s: Settings, prefer: McPrefer = 'phone'): Promise<StkPlan> {
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase())
  const col = (n: string) => header.indexOf(n.toLowerCase())
  const [ci, cr, cb, co] = [col('ItemID'), col('StockRoomID'), col('Bin'), col('OnHand')]
  if (ci < 0 || cr < 0) throw new Error('This InventoryStockrooms tab needs ItemID and StockRoomID columns.')
  const cagesFor = new Map<string, Cage[]>()
  for (const c of ['1', '2', '3'] as Cage[]) cagesFor.set(stockroomId(s, c).toUpperCase(), [...(cagesFor.get(stockroomId(s, c).toUpperCase()) ?? []), c])
  const all = await db.parts.toArray()
  const byPn = new Map<string, Part[]>()
  for (const p of all) if (p.partNumber.trim()) byPn.set(key(p.partNumber), [...(byPn.get(key(p.partNumber)) ?? []), p])
  const counted = new Set<string>()
  await db.counts.each((c) => { counted.add(c.partId) })
  const plan: StkPlan = { set: [], add: [], same: 0, skipped: [], rooms: [] }
  const seen = new Set<string>()
  rows.slice(1).forEach((cells, i) => {
    const line = i + 2
    if (!cells.some(Boolean)) return
    const id = (cells[ci] ?? '').trim()
    const room = (cells[cr] ?? '').trim()
    if (!id) return plan.skipped.push({ line, why: 'No ItemID' })
    const cages = cagesFor.get(room.toUpperCase())
    if (!cages) return plan.skipped.push({ line, why: `Stockroom “${room || '(blank)'}” isn’t one of your cages (Settings → Maintenance Connection)` })
    if (seen.has(`${key(id)}|${room.toUpperCase()}`)) return plan.skipped.push({ line, why: `${id} in ${room} appears twice` })
    seen.add(`${key(id)}|${room.toUpperCase()}`)
    const bin = cb < 0 ? '' : (cells[cb] ?? '').trim().replace(/\s+/g, ' ')
    const raw = co < 0 ? '' : (cells[co] ?? '').replace(/,/g, '').trim()
    const qty = raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0 ? Number(raw) : undefined
    const any = byPn.get(key(id)) ?? []
    const copies = any.filter((p) => !p.obsolete)
    if (!copies.length) return plan.skipped.push({ line, why: any.length ? `${id} is marked obsolete on this phone` : `${id} isn’t on this phone: import the Inventory tab first` })
    if (any.some((p) => p.obsolete && cages.includes(p.cage)) && !copies.some((p) => cages.includes(p.cage))) return plan.skipped.push({ line, why: `${id} is marked obsolete in ${room} on this phone` })
    const here = copies.filter((p) => cages.includes(p.cage))
    if (here.length <= 1) plan.rooms.push(`${id}|${room}`) // MC has this stockroom row
    if (here.length > 1) return plan.skipped.push({ line, why: `${id} is on ${here.length} shelves in ${room}: set it by hand` })
    if (!here.length) {
      const src = copies[0]
      plan.add.push({
        ...emptyPart(cages[0]), id: newId(),
        partNumber: src.partNumber, description: src.description, manufacturer: src.manufacturer, mfrPartNumber: src.mfrPartNumber,
        vendor: src.vendor, vendorPn: src.vendorPn, leadTime: src.leadTime, altNumbers: src.altNumbers, critical: src.critical, specUrl: src.specUrl,
        uom: src.uom, category: src.category, mc: src.mc ? { ...src.mc } : undefined, location: bin, quantity: qty ?? 0,
      })
      if (!plan.add[plan.add.length - 1].mc) delete plan.add[plan.add.length - 1].mc
      return
    }
    const cur = here[0]
    const after: Part = { ...cur }
    const setBin = !!bin && cur.location.trim().toUpperCase() !== bin.toUpperCase() && (prefer === 'mc' || !cur.location.trim())
    const setQty = qty !== undefined && cur.quantity !== qty && (prefer === 'mc' || (!counted.has(cur.id) && cur.quantity === 0))
    if (setBin) after.location = bin
    if (setQty) after.quantity = qty!
    if (setBin || setQty) plan.set.push({ before: cur, after, bin: setBin, qty: setQty })
    else plan.same++
  })
  return plan
}

export async function applyStockroomImport(plan: StkPlan): Promise<void> {
  const now = Date.now()
  await withReason('MC import', () => db.transaction('rw', db.parts, async () => {
    if (plan.add.length) await db.parts.bulkAdd(plan.add.map((p) => ({ ...p, createdAt: now, updatedAt: now })))
    if (plan.set.length) await db.parts.bulkPut(plan.set.map((c) => ({ ...c.after, updatedAt: now })))
  }))
  plan.sentAdded = noteSent({ items: [], rooms: plan.rooms })
}

export async function undoStockroomImport(plan: StkPlan): Promise<void> {
  const now = Date.now()
  await withReason('Undone', () => db.transaction('rw', db.parts, db.history, async () => {
    const ids = plan.add.map((p) => p.id)
    await db.parts.bulkDelete(ids)
    await db.history.where('partId').anyOf(ids).delete()
    if (plan.set.length) await db.parts.bulkPut(plan.set.map((c) => ({ ...c.before, updatedAt: now })))
  }))
  if (plan.sentAdded) forgetSent(plan.sentAdded)
}

/** Part #s MC has that would be left with no live copy on the phone if these parts were deleted. */
export async function mcLosesOnDelete(ids: string[]): Promise<string[]> {
  const sent = new Set(mcSent().items.map(sentKey))
  if (!sent.size) return []
  const gone = new Set(ids)
  const all = await db.parts.toArray()
  const kept = new Set(all.filter((p) => !gone.has(p.id) && !p.obsolete && p.partNumber.trim()).map((p) => key(p.partNumber)))
  return [...new Set(all.filter((p) => gone.has(p.id) && p.partNumber.trim() && sent.has(key(p.partNumber)) && !kept.has(key(p.partNumber))).map((p) => p.partNumber.trim()))]
}

/** A count since the last MC file that changed on-hand by a lot (the same rule as the recount prompt, 10% if that's off). */
export interface BigCount { part: Part; expected: number; counted: number; at: number }
export async function bigCountsSince(since: number, s: Settings): Promise<BigCount[]> {
  const rule = { recountOver: s.recountOver < 0 ? 10 : s.recountOver }
  const latest = new Map<string, CountEntry>()
  // Over several counts of one part: the expected from the first, the number from the latest.
  for (const c of (await db.counts.where('at').above(since).toArray()).sort((a, b) => a.at - b.at)) {
    const first = latest.get(c.partId)
    latest.set(c.partId, first ? { ...c, expected: first.expected } : c)
  }
  const parts = new Map((await db.parts.bulkGet([...latest.keys()])).filter((p): p is Part => !!p && !p.obsolete).map((p) => [p.id, p]))
  return [...latest.values()]
    .filter((c) => parts.has(c.partId) && needsRecount(rule, c.expected, c.counted))
    .map((c) => ({ part: parts.get(c.partId)!, expected: c.expected, counted: c.counted, at: c.at }))
    .sort((a, b) => Math.abs(b.counted - b.expected) - Math.abs(a.counted - a.expected))
}
