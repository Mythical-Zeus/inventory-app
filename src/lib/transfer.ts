import { CAGES, db, machineNames, newId, type Cage, type Part, withReason } from './db'
import { setPartMachinesByNames } from './machines'
import { parseCsv, toCsv } from './csv'
import { trashPart } from './trash'
import { cageName, getSettings, updateSettings, type Settings } from './settings'

/** Column order agreed for V1 (Maintenance Connection mapping comes later). ID must stay first. */
export const COLUMNS = ['ID', 'Part Number', 'Description', 'Manufacturer', 'Mfr Part Number', 'Cage', 'Location', 'Quantity', 'Unit', 'Notes', 'Where Used', 'Vendor', 'Vendor Part Number', 'Lead Time', 'Alt Part Numbers', 'Critical', 'Spec Link', 'Obsolete', 'Category'] as const
export type Field = 'id' | 'partNumber' | 'description' | 'manufacturer' | 'mfrPartNumber' | 'cage' | 'location' | 'quantity' | 'uom' | 'notes' | 'whereUsed' | 'vendor' | 'vendorPn' | 'leadTime' | 'altNumbers' | 'critical' | 'obsolete' | 'specUrl' | 'category'
const FIELD_OF: Record<(typeof COLUMNS)[number], Field> = {
  ID: 'id', 'Part Number': 'partNumber', Description: 'description', Manufacturer: 'manufacturer',
  'Mfr Part Number': 'mfrPartNumber', Cage: 'cage', Location: 'location', Quantity: 'quantity', Unit: 'uom', Notes: 'notes',
  'Where Used': 'whereUsed', Vendor: 'vendor', 'Vendor Part Number': 'vendorPn', 'Lead Time': 'leadTime',
  'Alt Part Numbers': 'altNumbers', Critical: 'critical', 'Spec Link': 'specUrl', Obsolete: 'obsolete', Category: 'category',
}
/** Loose header matching so small edits on the PC ("Part #", "Qty", "UOM") still import. */
const ALIASES: Record<string, Field> = {
  id: 'id', partnumber: 'partNumber', part: 'partNumber', partno: 'partNumber', pn: 'partNumber',
  description: 'description', desc: 'description', manufacturer: 'manufacturer', mfr: 'manufacturer', mfg: 'manufacturer',
  mfrpartnumber: 'mfrPartNumber', mfrpart: 'mfrPartNumber', mfrpartno: 'mfrPartNumber', mfrpn: 'mfrPartNumber', manufacturerpartnumber: 'mfrPartNumber',
  cage: 'cage', location: 'location', loc: 'location', bin: 'location', quantity: 'quantity', qty: 'quantity', onhand: 'quantity',
  unit: 'uom', uom: 'uom', units: 'uom', notes: 'notes', note: 'notes', comments: 'notes',
  whereused: 'whereUsed', usedon: 'whereUsed', equipment: 'whereUsed', vendor: 'vendor', supplier: 'vendor',
  vendorpartnumber: 'vendorPn', vendorpart: 'vendorPn', vendorpn: 'vendorPn', supplierpartnumber: 'vendorPn', leadtime: 'leadTime', lead: 'leadTime',
  altpartnumbers: 'altNumbers', alternates: 'altNumbers', crossreference: 'altNumbers', interchange: 'altNumbers', critical: 'critical', obsolete: 'obsolete', inactive: 'obsolete',
  category: 'category', type: 'category', class: 'category', group: 'category', commodity: 'category',
  speclink: 'specUrl', spec: 'specUrl', datasheet: 'specUrl', manual: 'specUrl', link: 'specUrl',
}
const headerKey = (h: string) => h.toLowerCase().replace(/[^a-z]/g, '')

export function partToRow(p: Part, s: Settings): (string | number)[] {
  return [p.id, p.partNumber, p.description, p.manufacturer, p.mfrPartNumber, cageName(s, p.cage), p.location, p.quantity, p.uom, p.notes, p.whereUsed ?? '', p.vendor ?? '', p.vendorPn ?? '', p.leadTime ?? '', p.altNumbers ?? '', p.critical ? 'Yes' : '', p.specUrl ?? '', p.obsolete ? 'Yes' : '', p.category ?? '']
}

export function partsToCsv(parts: Part[], s: Settings): string {
  rememberCageNames(s)
  const sorted = [...parts].sort((a, b) => a.cage.localeCompare(b.cage) || a.location.localeCompare(b.location, undefined, { numeric: true }) || a.partNumber.localeCompare(b.partNumber, undefined, { numeric: true }))
  // The user's own columns (from the Drive CSV) go after the app's, so they survive every upload.
  const extra = (s.extraColumns ?? []).filter((c) => !(COLUMNS as readonly string[]).includes(c))
  return toCsv([[...COLUMNS, ...extra], ...sorted.map((p) => [...partToRow(p, s), ...extra.map((c) => p.extra?.[c] ?? '')])])
}

export async function exportCsvBlob(s: Settings): Promise<Blob> {
  return new Blob([partsToCsv(await db.parts.toArray(), s)], { type: 'text/csv;charset=utf-8' })
}

/** A part as read from the CSV: only the fields the CSV carries. */
export type CsvPart = Pick<Part, Field>

export interface RowError { line: number; message: string }

export interface ParsedCsv {
  /** Fields that have a column in the file. Fields without one keep their current value. */
  present: Field[]
  /** `keep`: columns left blank on this row that should not overwrite an existing part (quantity, unit). */
  rows: { line: number; part: CsvPart; hadId: boolean; keep?: Field[]; extras?: Record<string, string> }[]
  errors: RowError[]
  missingColumns: string[]
  /** Columns the app has no field for (the user's own), in file order. */
  extraColumns?: string[]
}

/** Notes the cage names going into a file, so it still reads after a cage is renamed. */
function rememberCageNames(s: Settings) {
  const known = getSettings().cageAliases ?? {}
  const add = CAGES.map((c) => [cageName(s, c).toLowerCase(), c] as const).filter(([n, c]) => known[n] !== c)
  if (add.length) updateSettings({ cageAliases: { ...known, ...Object.fromEntries(add) } })
}

function parseCage(v: string, s: Settings): Cage | undefined {
  const t = v.trim().toLowerCase()
  if (!t) return undefined
  for (const c of CAGES) {
    if (t === c || t === `cage ${c}` || t === `cage${c}` || t === cageName(s, c).toLowerCase()) return c
  }
  return s.cageAliases?.[t]
}

export function parsePartsCsv(text: string, s: Settings): ParsedCsv {
  const table = parseCsv(text)
  const errors: RowError[] = []
  if (table.length === 0) return { present: [], rows: [], errors: [{ line: 1, message: 'The file is empty.' }], missingColumns: [] }

  const header = table[0].map((h) => ALIASES[headerKey(h)])
  const has = new Set(header.filter(Boolean))
  // The user's own columns: named, not one the app knows, first of each name.
  const extraAt = table[0].map((h, i) => [h.trim(), i] as const).filter(([h, i]) => h && !header[i])
    .filter(([h], k, all) => all.findIndex(([x]) => x.toLowerCase() === h.toLowerCase()) === k)
  const missingColumns = (['partNumber', 'cage'] as Field[]).filter((f) => !has.has(f)).map((f) => COLUMNS.find((c) => FIELD_OF[c] === f)!)
  if (missingColumns.length) return { present: [], rows: [], errors: [], missingColumns }

  const seen = new Set<string>()
  const rows: ParsedCsv['rows'] = []
  table.slice(1).forEach((cells, i) => {
    const line = i + 2
    const get = (f: Field) => {
      const idx = header.indexOf(f)
      return idx === -1 ? '' : (cells[idx] ?? '').trim()
    }
    const id = get('id').toUpperCase()
    const cage = parseCage(get('cage'), s)
    const qtyText = get('quantity').replace(/,/g, '')
    const quantity = qtyText === '' ? 0 : Number(qtyText)
    const part: CsvPart = {
      id: id || newId(),
      partNumber: get('partNumber'),
      description: get('description'),
      manufacturer: get('manufacturer'),
      mfrPartNumber: get('mfrPartNumber'),
      cage: cage ?? '1',
      location: get('location'),
      quantity,
      uom: get('uom').toUpperCase() || 'EA',
      notes: get('notes'),
      whereUsed: get('whereUsed'),
      vendor: get('vendor'),
      vendorPn: get('vendorPn'),
      leadTime: get('leadTime'),
      altNumbers: get('altNumbers'),
      critical: /^(y|yes|true|1|x|critical)$/i.test(get('critical')),
      obsolete: /^(y|yes|true|1|x|obsolete|inactive)$/i.test(get('obsolete')),
      specUrl: get('specUrl'),
      category: get('category'),
    }
    // A row with an ID is a part the app wrote out, so it reads back even with no name (an old import or a PC edit can
    // leave one); refusing it would stop Drive sync for good. Only a new row needs a name.
    if (!id && !part.partNumber && !part.description) return errors.push({ line, message: 'No part number or description' })
    if (!cage) return errors.push({ line, message: `Unknown cage "${get('cage')}"` })
    if (!Number.isFinite(quantity) || quantity < 0) return errors.push({ line, message: `Quantity "${get('quantity')}" is not a number` })
    if (id && seen.has(id)) return errors.push({ line, message: `ID ${id} appears twice in the file` })
    seen.add(part.id)
    // A blank quantity or unit means "not filled in", not 0 / EA, for a part that already exists.
    const keep = ([['quantity', qtyText], ['uom', get('uom')]] as [Field, string][]).filter(([, v]) => v === '').map(([f]) => f)
    const extras = Object.fromEntries(extraAt.map(([h, i]) => [h, (cells[i] ?? '').trim()]).filter(([, v]) => v))
    rows.push({ line, part, hadId: !!id, keep, ...(extraAt.length ? { extras } : {}) })
  })
  return { present: [...has] as Field[], rows, errors, missingColumns, extraColumns: extraAt.map(([h]) => h) }
}

/** The CSV fields that differ between a part and its new version. */
export const changedOnly = (before: Part, after: CsvPart): Partial<CsvPart> => {
  const was = csvFieldsOf(before)
  return Object.fromEntries(FIELDS.filter((f) => was[f] !== after[f]).map((f) => [f, after[f]])) as Partial<CsvPart>
}
export const FIELDS: Exclude<Field, 'id'>[] = ['partNumber', 'description', 'manufacturer', 'mfrPartNumber', 'cage', 'location', 'quantity', 'uom', 'notes', 'whereUsed', 'vendor', 'vendorPn', 'leadTime', 'altNumbers', 'critical', 'specUrl', 'obsolete', 'category']
export const sameCsvFields = (a: CsvPart, b: CsvPart) => FIELDS.every((f) => a[f] === b[f])
export const csvFieldsOf = (p: Part): CsvPart => ({ id: p.id, partNumber: p.partNumber, description: p.description, manufacturer: p.manufacturer, mfrPartNumber: p.mfrPartNumber, cage: p.cage, location: p.location, quantity: p.quantity, uom: p.uom, notes: p.notes, whereUsed: p.whereUsed ?? '', vendor: p.vendor ?? '', vendorPn: p.vendorPn ?? '', leadTime: p.leadTime ?? '', altNumbers: p.altNumbers ?? '', critical: !!p.critical, specUrl: p.specUrl ?? '', obsolete: !!p.obsolete, category: p.category ?? '' })

/** Values Excel tends to change when it opens and re-saves a CSV. */
export const EXCEL_DATE = /^\d{1,2}-(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(-\d{2,4})?$|^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)-\d{2,4}$/i
export const EXCEL_SCI = /^\d+(\.\d+)?e\+\d+$/i
export interface ExcelWarning { line: number; field: string; value: string; was?: string }

export interface ImportPlan {
  /** Changes that look like Excel rewrote a value (dates, 1.2E+11, dropped leading zeros). */
  excel: ExcelWarning[]
  add: CsvPart[]
  update: { before: Part; after: CsvPart }[]
  unchanged: number
  notInFile: Part[]
  errors: RowError[]
}

export async function planImport(parsed: ParsedCsv): Promise<ImportPlan> {
  const existing = new Map((await db.parts.toArray()).map((p) => [p.id, p]))
  const plan: ImportPlan = { excel: [], add: [], update: [], unchanged: 0, notInFile: [], errors: parsed.errors }
  const NUMS: [Field, string][] = [['partNumber', 'Part #'], ['mfrPartNumber', 'Mfr part #'], ['vendorPn', 'Vendor part #'], ['location', 'Location']]
  for (const { line, part } of parsed.rows) {
    const cur = existing.get(part.id)
    for (const [f, name] of NUMS) {
      if (!parsed.present.includes(f)) continue
      const v = String(part[f] ?? '')
      const was = cur ? String(cur[f as keyof Part] ?? '') : undefined
      const zeros = was !== undefined && /^0+\d/.test(was) && was.replace(/^0+/, '') === v
      if (EXCEL_DATE.test(v) || EXCEL_SCI.test(v) || zeros) plan.excel.push({ line, field: name, value: v, was: was && was !== v ? was : undefined })
    }
  }
  const inFile = new Set<string>()
  for (const { part, keep } of parsed.rows) {
    inFile.add(part.id)
    const cur = existing.get(part.id)
    if (!cur) {
      plan.add.push(part)
      continue
    }
    const after = { ...csvFieldsOf(cur) }
    for (const f of parsed.present) if (!keep?.includes(f)) (after as Record<Field, unknown>)[f] = part[f]
    if (sameCsvFields(csvFieldsOf(cur), after)) plan.unchanged++
    else plan.update.push({ before: cur, after })
  }
  plan.notInFile = [...existing.values()].filter((p) => !inFile.has(p.id))
  return plan
}

export async function applyImport(plan: ImportPlan, deleteMissing: boolean): Promise<void> {
  await withReason('CSV import', () => importNow(plan, deleteMissing))
}

async function importNow(plan: ImportPlan, deleteMissing: boolean): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', [db.parts, db.history], async () => {
    if (plan.add.length)
      await db.parts.bulkAdd(plan.add.map((p) => ({ ...p, hasPhoto: false, createdAt: now, updatedAt: now })))
    if (plan.update.length)
      // Only what the file changes: anything else saved while the plan was on screen stays.
      await db.parts.bulkUpdate(plan.update.map(({ before, after }) => ({ key: before.id, changes: { ...changedOnly(before, after), updatedAt: now } })))
  })
  // Deleted parts go to the Trash with their photos, counts and history, like any other delete.
  if (deleteMissing) for (const p of plan.notInFile) await trashPart(p.id)
  // "Where used" in the file is the list of machines: link (creating machines as needed) where it changed.
  const same = (a: string, b: string) => machineNames(a).map((x) => x.toLowerCase()).sort().join('\n') === machineNames(b).map((x) => x.toLowerCase()).sort().join('\n')
  for (const p of plan.add) if (machineNames(p.whereUsed).length) await setPartMachinesByNames(p.id, p.whereUsed)
  for (const { before, after } of plan.update) if (!same(before.whereUsed ?? '', after.whereUsed)) await setPartMachinesByNames(before.id, after.whereUsed)
}
