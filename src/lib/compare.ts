import { splitAlts, type Part } from './db'
import { decodePart, DIM_NAMES, KIND_NAME, type Dims } from './sizes'

export interface CompareRow { label: string; a: string; b: string; same: boolean; size?: boolean }

const clean = (s: string | undefined) => (s ?? '').trim().replace(/\s+/g, ' ')
const key = (s: string) => s.toLowerCase().replace(/[\s\-_./]+/g, '')
const mm = (v?: number) => (v === undefined ? '' : `${+v.toFixed(2)} mm`)

/** Two parts field by field, with their decoded sizes, for "can this one replace that one?". */
export function compareParts(a: Part, b: Part, cageName: (c: Part['cage']) => string): { rows: CompareRow[]; verdict: string[] } {
  const rows: CompareRow[] = []
  const add = (label: string, x: string, y: string, size = false) => {
    const cx = clean(x), cy = clean(y)
    if (!cx && !cy) return
    rows.push({ label, a: cx, b: cy, same: key(cx) === key(cy), size })
  }
  add('Part #', a.partNumber, b.partNumber)
  add('Description', a.description, b.description)
  add('Manufacturer', a.manufacturer, b.manufacturer)
  add('Mfr part #', a.mfrPartNumber, b.mfrPartNumber)
  add('Type', a.category ?? '', b.category ?? '')
  // Sizes read from the numbers and description.
  const da = decodePart(a), db = decodePart(b)
  if (da || db) {
    add('Size', da ? `${KIND_NAME[da.kind]} ${da.code}` : '', db ? `${KIND_NAME[db.kind]} ${db.code}` : '', true)
    for (const k of Object.keys(DIM_NAMES) as (keyof Dims)[]) add(DIM_NAMES[k], mm(da?.dims?.[k]), mm(db?.dims?.[k]), true)
    add('Seal / variant', da?.variant ?? '', db?.variant ?? '', true)
  }
  add('Cross-refs', splitAlts(a.altNumbers).join(', '), splitAlts(b.altNumbers).join(', '))
  add('Vendor', a.vendor, b.vendor)
  add('Vendor part #', a.vendorPn, b.vendorPn)
  add('Lead time', a.leadTime, b.leadTime)
  add('Where', `${cageName(a.cage)} · ${a.location || 'no shelf'}`, `${cageName(b.cage)} · ${b.location || 'no shelf'}`)
  add('On hand', `${a.quantity} ${a.uom}`, `${b.quantity} ${b.uom}`)
  add('Critical', a.critical ? 'Yes' : 'No', b.critical ? 'Yes' : 'No')
  add('Used on', a.whereUsed, b.whereUsed)
  add('Use by', a.useBy ?? '', b.useBy ?? '')
  add('Notes', a.notes, b.notes)
  add('Status', a.obsolete ? 'Obsolete' : 'Active', b.obsolete ? 'Obsolete' : 'Active')

  const verdict: string[] = []
  const nums = (p: Part) => new Set([p.partNumber, p.mfrPartNumber, p.vendorPn, ...splitAlts(p.altNumbers)].map(key).filter(Boolean))
  const na = nums(a), nb = nums(b)
  if ([...na].some((n) => nb.has(n))) verdict.push('They share a part number or cross-reference.')
  if (da && db) {
    if (da.key === db.key) verdict.push(da.variant && db.variant && da.variant !== db.variant ? `Same size, different seal or variant (${da.variant} vs ${db.variant}).` : 'Same size.')
    else verdict.push(da.kind === db.kind ? `Different ${KIND_NAME[da.kind].toLowerCase()} sizes.` : 'Different kinds of part.')
  }
  return { rows, verdict }
}
