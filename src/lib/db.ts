import Dexie, { type EntityTable } from 'dexie'

export const CAGES = ['1', '2', '3'] as const
export type Cage = (typeof CAGES)[number]

export interface Part {
  id: string
  partNumber: string
  description: string
  manufacturer: string
  mfrPartNumber: string
  cage: Cage
  location: string
  quantity: number
  uom: string
  notes: string
  /** Machines this part is used on, as text ("Mixer 3; Line 2 conveyor"). Kept in step with the machine links. */
  whereUsed: string
  vendor: string
  vendorPn: string
  leadTime: string
  /** Other makers' numbers for the same part, separated by ; or , or new lines. */
  altNumbers: string
  critical: boolean
  specUrl: string
  /** No longer used (machine removed etc.): kept for records, left out of counts and browsing. */
  obsolete?: boolean
  /** The part that replaced this one (its id): searching or scanning the old number leads to it. App only: not in the CSV. */
  replacedBy?: string
  /** How many come in one box or bag, for Count by the box. App only: not in the CSV. */
  packSize?: number
  /** App-only: the reel last measured for this part (core, inside width, wire size), so the next count only needs the outside. */
  reel?: { unit: 'in' | 'mm'; core: number; width: number; thick: number }
  /** App-only: taken off the shelf for someone, not yet back or used (who, how many, when). The quantity already left. */
  borrowed?: { who: string; qty: number; at: number }[]
  /** App-only: parts that can be used in place of this one (both stay stocked). Kept on both parts. */
  standIns?: string[]
  /** App-only: words from the part's attached datasheets, so search finds them. */
  docWords?: string
  /** Barcodes on the maker's box or bag (UPC, EAN, Code 128…), linked so scanning the box opens the part. App only: not in the CSV. */
  barcodes?: string[]
  /** Everything read off the part's label by Fill from photo, so search finds it. */
  labelText?: string
  hasPhoto: boolean
  /** When a label was last made for this part. */
  labelAt?: number
  /** Shown at the top of the Parts list. */
  pinned?: boolean
  /** Bearings, Belts, Electrical… (free text, suggested list in lib/categories). */
  category?: string
  /** One piece's weight in grams, from Count by weight (kept for next time). */
  pieceGrams?: number
  /** The unit last used to weigh this part. */
  weightUnit?: string
  /** What its label said when it was printed (part #, description, cage, location), to spot out-of-date labels. */
  labelSig?: string
  /** General shop stock (fasteners, fittings…) used across many machines: not flagged for having no machine. */
  shopStock?: boolean
  /** Use by / expiry date (YYYY-MM-DD) for stock that ages on the shelf. */
  useBy?: string
  /** Maintenance Connection columns the app has no field for (ItemName, ClassificationID, LastOrderPrice…), kept from an MC sheet so they go back out unchanged. */
  mc?: Record<string, string>
  /** Values of the user's own columns in the Drive CSV (ones the app has no field for), kept so the columns survive sync. */
  extra?: Record<string, string>
  createdAt: number
  updatedAt: number
}

export interface Photo {
  partId: string
  full: Blob
  thumb: Blob
}

/** Photos beyond the main one (nameplate, box, the part in place). */
export interface ExtraPhoto {
  id?: number
  partId: string
  full: Blob
  thumb: Blob
  createdAt: number
}

/** One change to a part (counts are kept in `counts` and shown alongside). */
export interface HistoryEntry {
  id?: number
  partId: string
  at: number
  /** What made the change: Edited, Added, CSV import, Bulk edit, Merged… */
  reason: string
  changes: { field: string; from: string; to: string }[]
}

/** A photo's fingerprint for Find by photo (recomputed when missing; not backed up). */
export interface Embedding {
  /** 'm:<partId>' for the main photo, 'x:<extraId>' for an extra one. */
  key: string
  partId: string
  /** Size of the photo it came from, to notice a replaced photo. */
  sig: number
  vec: Float32Array
  /** Centre crop (the part, less background). */
  vec2?: Float32Array
}

/** One walk through a cage. Open until finished. */
export interface CountRun {
  id: string
  cage: Cage
  startedAt: number
  finishedAt?: number
}

/** One counted line: what the app expected vs what was on the shelf. */
export interface CountEntry {
  id?: number
  runId: string
  partId: string
  location: string
  expected: number
  counted: number
  at: number
}

export interface Vendor {
  name: string
  contact: string
  phone: string
  email: string
  website: string
  notes: string
}

export interface Todo {
  id?: number
  text: string
  done: boolean
  partId?: string
  createdAt: number
  doneAt?: number
}

export const PLATE_FIELDS = [['hp', 'HP'], ['rpm', 'RPM'], ['volts', 'Volts'], ['amps', 'Amps'], ['hz', 'Hz'], ['phase', 'Phase'], ['sf', 'Service factor']] as const
export type PlateKey = (typeof PLATE_FIELDS)[number][0]

/** A machine, line or asset that parts are used on. */
export interface Machine {
  id: string
  name: string
  /** Line, building or room. */
  area: string
  /** Asset # in Maintenance Connection. */
  assetNo: string
  make: string
  model: string
  serial: string
  notes: string
  /** Ratings off the motor or pump nameplate (HP, RPM, volts, amps…), as written. */
  plate?: Partial<Record<PlateKey, string>>
  createdAt: number
  updatedAt: number
}

/** A machine's photo, stored file (manual, drawing) or web link. */
/** A datasheet or drawing kept with a part (works offline). Words from a PDF's text go into the part's docWords for search. */
export interface PartDoc {
  id?: number
  partId: string
  name: string
  blob: Blob
  type: string
  size: number
  createdAt: number
  /** The text, page by page (lines by \n, pages by \f), capped at 300k characters: for "Ask the datasheets". Empty: read, nothing found. */
  text?: string
  /** Words read from the PDF (for search). */
  words?: string
  /** The words came from OCR of a scan or photo (may have misreadings). */
  ocr?: boolean
}

export interface MachineMedia {
  id?: number
  machineId: string
  kind: 'photo' | 'file' | 'link'
  name: string
  url?: string
  blob?: Blob
  thumb?: Blob
  type?: string
  size?: number
  createdAt: number
}

/** One lubrication point on a machine: where, what, how much, how often. */
export interface LubePoint {
  id?: number
  machineId: string
  /** Where on the machine ("gearbox", "drive-end bearing"). */
  point: string
  /** Oil or grease, as written on the drum or in the manual. */
  lubricant: string
  /** The stocked part for this lubricant, when there is one. */
  partId?: string
  amount: string
  /** How often, as text ("weekly", "every 2,000 h"). */
  interval: string
  notes: string
  createdAt: number
}

/** One reference photo of a shelf, shown while counting it. Key: shelfKey(cage, loc). */
export interface ShelfPhoto {
  key: string
  cage: Cage
  loc: string
  full: Blob
  thumb: Blob
  at: number
  /** Where parts sit in the photo (0-1 across and down), so a changed area can name them. Kept when the photo is retaken. */
  tags?: ShelfTag[]
}

export interface ShelfTag { partId: string; x: number; y: number }

/** "This part is used on this machine", with how many it takes. */
export interface PartMachine {
  id?: number
  partId: string
  machineId: string
  /** How many the machine uses (free text: "2", "1 set"). */
  qty: string
  /** Where on the machine ("drive end", "gearbox input"). */
  note: string
}

export const db = new Dexie('inventory') as Dexie & {
  parts: EntityTable<Part, 'id'>
  photos: EntityTable<Photo, 'partId'>
  runs: EntityTable<CountRun, 'id'>
  counts: EntityTable<CountEntry, 'id'>
  vendors: EntityTable<Vendor, 'name'>
  todos: EntityTable<Todo, 'id'>
  machines: EntityTable<Machine, 'id'>
  partMachines: EntityTable<PartMachine, 'id'>
  extraPhotos: EntityTable<ExtraPhoto, 'id'>
  history: EntityTable<HistoryEntry, 'id'>
  embeddings: EntityTable<Embedding, 'key'>
  machineMedia: EntityTable<MachineMedia, 'id'>
  partDocs: EntityTable<PartDoc, 'id'>
  shelfPhotos: EntityTable<ShelfPhoto, 'key'>
  lube: EntityTable<LubePoint, 'id'>
  /** Small app state too big for localStorage (the last CSV synced with Drive). */
  kv: EntityTable<{ key: string; value: unknown }, 'key'>
  /** Deleted parts, photos and machines, kept 30 days (lib/trash). */
  trash: EntityTable<TrashItem, 'id'>
  /** When a scan last saw each part on its shelf (scan streak, label scans): a light check between counts. */
  seen: EntityTable<{ partId: string; at: number }, 'partId'>
}

/** Something deleted on the phone, kept so it can be brought back. */
export interface TrashItem {
  id?: number
  kind: 'part' | 'photo' | 'machine' | 'media'
  /** What it was, for the list ("6205-2RS", "Photo of 6205-2RS"). */
  label: string
  thumb?: Blob
  /** Everything needed to put it back (DeletedPart, a photo, DeletedMachine, MachineMedia). */
  data: unknown
  at: number
}

db.version(1).stores({
  parts: 'id, partNumber, cage, location, updatedAt',
  photos: 'partId',
})
db.version(2).stores({
  runs: 'id, cage, startedAt',
  counts: '++id, runId, partId, [runId+partId], at',
})
db.version(3)
  .stores({ vendors: 'name', todos: '++id, done, createdAt' })
  .upgrade((tx) =>
    tx.table('parts').toCollection().modify((p: Part) => {
      p.whereUsed ??= ''
      p.vendor ??= ''
      p.vendorPn ??= ''
      p.leadTime ??= ''
    }),
  )
db.version(4).stores({}).upgrade((tx) =>
  tx.table('parts').toCollection().modify((p: Part) => {
    p.altNumbers ??= ''
    p.critical ??= false
    p.specUrl ??= ''
  }),
)

// Machines: whatever was typed in "Where used" becomes machines, linked to the parts.
db.version(5)
  .stores({ machines: 'id, name, area', partMachines: '++id, partId, machineId, &[partId+machineId]' })
  .upgrade(async (tx) => {
    const parts: Part[] = await tx.table('parts').toArray()
    const { machines, links, texts } = machinesFromText(parts)
    await tx.table('machines').bulkAdd(machines)
    await tx.table('partMachines').bulkAdd(links)
    for (const [id, whereUsed] of texts) await tx.table('parts').update(id, { whereUsed })
  })

db.version(6).stores({ extraPhotos: '++id, partId' })
db.version(7).stores({ history: '++id, partId, at' })
db.version(8).stores({ embeddings: 'key, partId' })
db.version(9).stores({ machineMedia: '++id, machineId, kind' })
// Labels to reprint: work out what each label said when printed, by undoing later changes in its history.
db.version(11).stores({ shelfPhotos: 'key, cage' })
db.version(12).stores({ lube: '++id, machineId, partId' })
db.version(13).stores({ kv: 'key' })
db.version(14).stores({ trash: '++id, at' })
db.version(15).stores({ seen: 'partId' })
db.version(16).stores({ partDocs: '++id, partId' })
db.version(10).stores({}).upgrade(async (tx) => {
  const hist: HistoryEntry[] = await tx.table('history').toArray()
  const byPart = new Map<string, HistoryEntry[]>()
  for (const h of hist) byPart.set(h.partId, [...(byPart.get(h.partId) ?? []), h])
  await tx.table('parts').toCollection().modify((p: Part) => {
    if (!p.labelAt) return
    const then: Record<string, unknown> = { ...p }
    for (const h of (byPart.get(p.id) ?? []).filter((h) => h.at > p.labelAt!).sort((a, b) => b.at - a.at))
      for (const c of h.changes) { const k = LABEL_FIELDS.find((f) => HISTORY_FIELDS[f] === c.field); if (k) then[k] = c.from }
    p.labelSig = labelSig(then as unknown as Part)
  })
})

// ---- Part history: every change to a part is logged by these hooks. ----

/** Fields shown in a part's history, with their display names. */
export const HISTORY_FIELDS: Partial<Record<keyof Part, string>> = {
  partNumber: 'Part #', description: 'Description', manufacturer: 'Manufacturer', mfrPartNumber: 'Mfr part #',
  cage: 'Cage', location: 'Location', quantity: 'Quantity', uom: 'Unit', notes: 'Notes', whereUsed: 'Machines',
  vendor: 'Vendor', vendorPn: 'Vendor part #', leadTime: 'Lead time', altNumbers: 'Alt numbers', critical: 'Critical',
  specUrl: 'Spec link', obsolete: 'Obsolete', category: 'Category', shopStock: 'Shop stock', useBy: 'Use by',
}
const show = (v: unknown) => (v === true ? 'Yes' : v === false || v === undefined || v === null ? (v === false ? 'No' : '') : String(v))

/** Fields printed on a part label: changing one after printing means the label is out of date. */
export const LABEL_FIELDS = ['partNumber', 'description', 'cage', 'location'] as const
/** The printed fields of a part, as one string. */
export const labelSig = (p: Pick<Part, (typeof LABEL_FIELDS)[number]>) => LABEL_FIELDS.map((f) => String(p[f] ?? '').trim().replace(/\s+/g, ' ')).join('\u241f')
/** Its label no longer matches the part (moved, renamed). Labels printed before this was tracked count as current. */
export const labelOutOfDate = (p: Part) => !!p.labelAt && p.labelSig !== undefined && p.labelSig !== labelSig(p)

/**
 * Reasons in force, newest last. Each withReason call removes only its own entry when it ends, so
 * overlapping calls (two counts saved at once) can't leave logging switched off or mislabelled.
 */
const reasons: { why: string | null }[] = []
let reason: string | null = 'Edited'
const refresh = () => { reason = reasons.length ? reasons[reasons.length - 1].why : 'Edited' }
/** Runs `fn` with changes logged under `why` (null = not logged: restores, counts, undo of counts). */
export async function withReason<T>(why: string | null, fn: () => Promise<T>): Promise<T> {
  const mine = { why }
  reasons.push(mine)
  refresh()
  try { return await fn() } finally { reasons.splice(reasons.indexOf(mine), 1); refresh() }
}

const pending = new WeakMap<object, HistoryEntry[]>()
function queue(trans: { on: (e: 'complete', f: () => void) => void } & object, e: HistoryEntry) {
  let list = pending.get(trans)
  if (!list) {
    list = []
    pending.set(trans, list)
    const l = list
    trans.on('complete', () => { if (l.length) db.history.bulkAdd(l).catch(() => {}) })
  }
  list.push(e)
}

/** Last time anything about a part changed on this phone (Drive sync uses it to know there's something to send). */
export const LOCAL_CHANGE = 'inv.localChangeAt'
export const PART_CHANGED_EVENT = 'inv-part-changed'
function touched() {
  localStorage.setItem(LOCAL_CHANGE, String(Date.now()))
  setTimeout(() => window.dispatchEvent(new Event(PART_CHANGED_EVENT)), 0)
}
db.parts.hook('deleting', function () { touched() })
db.parts.hook('creating', function (_key, obj, trans) {
  touched()
  if (reason === null) return
  queue(trans as never, { partId: obj.id, at: Date.now(), reason: reason === 'Edited' ? 'Added' : reason, changes: [] })
})
db.parts.hook('updating', function (mods, key, obj, trans) {
  touched()
  if (reason === null) return
  const changes: HistoryEntry['changes'] = []
  for (const [k, v] of Object.entries(mods)) {
    const name = HISTORY_FIELDS[k as keyof Part]
    if (!name) continue
    const bool = k === 'critical' || k === 'obsolete' || k === 'shopStock'
    const from = show(bool ? !!(obj as unknown as Record<string, unknown>)[k] : (obj as unknown as Record<string, unknown>)[k])
    const to = show(bool ? !!v : v)
    if (from === to) continue
    changes.push(k === 'notes' ? { field: name, from: '', to: 'changed' } : { field: name, from, to })
  }
  if (changes.length) queue(trans as never, { partId: String(key), at: Date.now(), reason, changes })
})

/** Splits "Where used" text into machine names. Only ; and new lines separate (names may contain commas or slashes). */
export const machineNames = (s: string | undefined) => [...new Set((s ?? '').split(/[;\n]+/).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean))]

/** Builds machines and links from parts' "Where used" text (upgrade, old backups). Same name, any case = one machine. */
export function machinesFromText(parts: Part[], existing: Machine[] = []) {
  const byName = new Map(existing.map((m) => [m.name.toLowerCase(), m]))
  const machines: Machine[] = []
  const links: PartMachine[] = []
  const texts = new Map<string, string>()
  for (const p of parts) {
    const names = machineNames(p.whereUsed)
    if (!names.length) continue
    const used: string[] = []
    for (const n of names) {
      let m = byName.get(n.toLowerCase())
      if (!m) {
        m = emptyMachine(n)
        byName.set(n.toLowerCase(), m)
        machines.push(m)
      }
      if (!used.includes(m.name)) {
        used.push(m.name)
        links.push({ partId: p.id, machineId: m.id, qty: '', note: '' })
      }
    }
    texts.set(p.id, used.sort(natural).join('; '))
  }
  return { machines, links, texts }
}

export function emptyMachine(name = ''): Machine {
  const now = Date.now()
  return { id: newId(), name, area: '', assetNo: '', make: '', model: '', serial: '', notes: '', createdAt: now, updatedAt: now }
}

export function newId(): string {
  // Short, URL/QR friendly, collision-safe for a single user's dataset.
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').toUpperCase()
}

export function emptyPart(cage: Cage = '1'): Part {
  const now = Date.now()
  return {
    id: newId(),
    partNumber: '',
    description: '',
    manufacturer: '',
    mfrPartNumber: '',
    cage,
    location: '',
    quantity: 0,
    uom: 'EA',
    notes: '',
    whereUsed: '',
    vendor: '',
    vendorPn: '',
    leadTime: '',
    altNumbers: '',
    critical: false,
    specUrl: '',
    hasPhoto: false,
    createdAt: now,
    updatedAt: now,
  }
}

export async function savePart(part: Part): Promise<void> {
  await db.parts.put({ ...part, updatedAt: Date.now() })
}

export interface DeletedPart { part: Part; photo?: Photo; counts: CountEntry[]; links?: PartMachine[]; extras?: ExtraPhoto[]; history?: HistoryEntry[]; docs?: PartDoc[] }

/** Deletes a part and returns everything removed, so it can be undone. */
export async function deletePart(id: string): Promise<DeletedPart | undefined> {
  return db.transaction('rw', [db.parts, db.photos, db.counts, db.partMachines, db.extraPhotos, db.history, db.partDocs], async () => {
    const part = await db.parts.get(id)
    if (!part) return undefined
    const docs = await db.partDocs.where('partId').equals(id).toArray()
    await db.partDocs.where('partId').equals(id).delete()
    const history = await db.history.where('partId').equals(id).toArray()
    await db.history.where('partId').equals(id).delete()
    const photo = await db.photos.get(id)
    const counts = await db.counts.where('partId').equals(id).toArray()
    const links = await db.partMachines.where('partId').equals(id).toArray()
    const extras = await db.extraPhotos.where('partId').equals(id).toArray()
    await db.extraPhotos.where('partId').equals(id).delete()
    await db.parts.delete(id)
    await db.photos.delete(id)
    await db.counts.where('partId').equals(id).delete()
    await db.partMachines.where('partId').equals(id).delete()
    return { part, photo, counts, links, extras, history, docs }
  })
}

export async function restorePart(d: DeletedPart): Promise<void> {
  await withReason(null, () => db.transaction('rw', [db.parts, db.photos, db.counts, db.partMachines, db.extraPhotos, db.history, db.partDocs], async () => {
    if (d.history?.length) await db.history.bulkPut(d.history)
    if (d.docs?.length) await db.partDocs.bulkPut(d.docs)
    if (d.extras?.length) await db.extraPhotos.bulkPut(d.extras)
    await db.parts.put({ ...d.part, updatedAt: Date.now() }) // back again: counts as a change for the next MC file
    if (d.photo) await db.photos.put(d.photo)
    if (d.counts.length) await db.counts.bulkPut(d.counts)
    if (d.links?.length) await db.partMachines.bulkPut(d.links)
  }))
}

export const NO_LOCATION = '(no location)'
export const locKey = (p: Pick<Part, 'location'>) => p.location.trim() || NO_LOCATION

/** A quantity or difference without floating-point dust (0.3 − 0.1 is 0.2, not 0.19999999999999998). */
export const tidyNum = (n: number) => +n.toFixed(6)

/** Natural sort so A-2 comes before A-10. */
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
export const natural = (a: string, b: string) => collator.compare(a, b)

/** Location order for counting: natural order, parts with no location last. */
export const byLocation = (a: string, b: string) =>
  a === NO_LOCATION ? (b === NO_LOCATION ? 0 : 1) : b === NO_LOCATION ? -1 : natural(a, b)

export async function startRun(cage: Cage): Promise<CountRun> {
  const open = await db.runs.where('cage').equals(cage).filter((r) => !r.finishedAt).first()
  if (open) return open
  const run: CountRun = { id: newId(), cage, startedAt: Date.now() }
  await db.runs.add(run)
  return run
}

/** Records a count, overwriting the part's quantity. Re-counting a part in the same run replaces the entry. */
export async function recordCount(runId: string, part: Part, counted: number): Promise<void> {
  await withReason(null, () => db.transaction('rw', db.parts, db.counts, async () => {
    const prior = await db.counts.where('[runId+partId]').equals([runId, part.id]).first()
    const expected = prior ? prior.expected : part.quantity
    const entry: CountEntry = { runId, partId: part.id, location: part.location, expected, counted, at: Date.now() }
    if (prior) await db.counts.update(prior.id!, entry)
    else await db.counts.add(entry)
    await db.parts.update(part.id, { quantity: counted, updatedAt: Date.now() })
  }))
}

/** Undo a count in this run: restores the quantity the app expected, unless it was changed since. */
export async function undoCount(runId: string, partId: string): Promise<void> {
  await withReason(null, () => db.transaction('rw', db.parts, db.counts, async () => {
    const prior = await db.counts.where('[runId+partId]').equals([runId, partId]).first()
    if (!prior) return
    await db.counts.delete(prior.id!)
    // Only put the old number back if the quantity is still what this count set (not edited since).
    const p = await db.parts.get(partId)
    if (p && p.quantity === prior.counted) await db.parts.update(partId, { quantity: prior.expected, updatedAt: Date.now() })
  }))
}

export async function markLabelled(ids: string[]): Promise<void> {
  const at = Date.now()
  const parts = (await db.parts.bulkGet(ids)).filter((p): p is Part => !!p)
  await db.parts.bulkUpdate(parts.map((p) => ({ key: p.id, changes: { labelAt: at, labelSig: labelSig(p) } })))
}

export async function finishRun(runId: string): Promise<void> {
  await db.runs.update(runId, { finishedAt: Date.now() })
}

export async function setPhoto(partId: string, full: Blob, thumb: Blob): Promise<void> {
  await db.transaction('rw', db.parts, db.photos, async () => {
    await db.photos.put({ partId, full, thumb })
    await db.parts.update(partId, { hasPhoto: true, updatedAt: Date.now() })
  })
}

/** Removes the main photo (an extra photo, if any, becomes the main one). */
export async function removePhoto(partId: string): Promise<void> {
  await removeMainPhoto(partId)
}

/** Ask Chrome not to evict our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

export const splitAlts = (s: string | undefined) => (s ?? '').split(/[;,\n]+/).map((x) => x.trim()).filter(Boolean)

export interface PartSnapshot { parts: Part[]; photos: Photo[]; counts: CountEntry[]; todos: Todo[]; links: PartMachine[]; extras: ExtraPhoto[]; history?: HistoryEntry[]; lube?: LubePoint[]; docs?: PartDoc[]; shelfTags?: { key: string; tags: ShelfTag[] }[] }

/** Everything about these parts, so a merge or bulk change can be undone. */
export async function snapshot(ids: string[]): Promise<PartSnapshot> {
  const [parts, photos, counts, todos, links, extras, history, lube] = await Promise.all([
    db.parts.bulkGet(ids),
    db.photos.bulkGet(ids),
    db.counts.where('partId').anyOf(ids).toArray(),
    db.todos.filter((t) => !!t.partId && ids.includes(t.partId)).toArray(),
    db.partMachines.where('partId').anyOf(ids).toArray(),
    db.extraPhotos.where('partId').anyOf(ids).toArray(),
    db.history.where('partId').anyOf(ids).toArray(),
    db.lube.where('partId').anyOf(ids).toArray(),
  ])
  const docs = await db.partDocs.where('partId').anyOf(ids).toArray()
  return { parts: parts.filter((p): p is Part => !!p), photos: photos.filter((p): p is Photo => !!p), counts, todos, links, extras, history, lube, docs }
}

export async function restoreSnapshot(s: PartSnapshot, alsoRemove: string[] = []): Promise<void> {
  await withReason('Undone', () => db.transaction('rw', [db.parts, db.photos, db.counts, db.todos, db.partMachines, db.extraPhotos, db.history, db.lube, db.partDocs, db.shelfPhotos], async () => {
    if (s.docs) {
      await db.partDocs.where('partId').anyOf([...s.parts.map((p) => p.id), ...alsoRemove]).delete()
      await db.partDocs.bulkPut(s.docs)
    }
    if (s.history) {
      await db.history.where('partId').anyOf([...s.parts.map((p) => p.id), ...alsoRemove]).delete()
      await db.history.bulkPut(s.history)
    }
    for (const id of alsoRemove) await db.photos.delete(id)
    await db.extraPhotos.where('partId').anyOf([...s.parts.map((p) => p.id), ...alsoRemove]).delete()
    await db.extraPhotos.bulkPut(s.extras ?? [])
    await db.partMachines.where('partId').anyOf([...s.parts.map((p) => p.id), ...alsoRemove]).delete()
    await db.partMachines.bulkPut(s.links ?? [])
    // Undone parts count as changed, so an MC file sent in between gets corrected by the next changes-only file.
    const at = Date.now()
    await db.parts.bulkPut(s.parts.map((p) => ({ ...p, updatedAt: at })))
    await db.photos.bulkPut(s.photos)
    await db.counts.bulkPut(s.counts)
    await db.todos.bulkPut(s.todos)
    if (s.lube?.length) await db.lube.bulkPut(s.lube)
    for (const t of s.shelfTags ?? []) await db.shelfPhotos.update(t.key, { tags: t.tags })
  }))
}

/**
 * Merges `others` into `keepId`: quantities add up, empty fields are filled from the others,
 * count history and to-dos move over, the others are deleted.
 */
export async function mergeParts(keepId: string, others: string[]): Promise<PartSnapshot> {
  const snap = await snapshot([keepId, ...others])
  await withReason('Merged', () => db.transaction('rw', [db.parts, db.photos, db.counts, db.todos, db.partMachines, db.machines, db.extraPhotos, db.history, db.lube, db.partDocs, db.shelfPhotos], async () => {
    // Datasheets go with the part that is kept.
    await db.partDocs.where('partId').anyOf(others).modify({ partId: keepId })
    const keep = (await db.parts.get(keepId))!
    const rest = (await db.parts.bulkGet(others)).filter((p): p is Part => !!p)
    const merged: Part = { ...keep }
    const textFields = ['partNumber', 'description', 'manufacturer', 'mfrPartNumber', 'location', 'uom', 'vendor', 'vendorPn', 'leadTime', 'specUrl', 'category'] as const
    for (const o of rest) {
      merged.quantity = tidyNum(merged.quantity + o.quantity)
      for (const f of textFields) if (!merged[f]?.trim() && o[f]?.trim()) merged[f] = o[f]
      if (o.notes.trim() && !merged.notes.includes(o.notes.trim())) merged.notes = [merged.notes, o.notes].filter(Boolean).join('\n')
      const alts = new Set([...splitAlts(merged.altNumbers), ...splitAlts(o.altNumbers)])
      if (o.partNumber && o.partNumber !== merged.partNumber) alts.add(o.partNumber)
      merged.altNumbers = [...alts].join('; ')
      merged.critical ||= !!o.critical
      merged.labelAt ??= o.labelAt
      merged.shopStock ||= o.shopStock
      merged.packSize ??= o.packSize
      merged.reel ??= o.reel
      merged.replacedBy ??= o.replacedBy
      if (o.docWords) merged.docWords = [...new Set(`${merged.docWords ?? ''} ${o.docWords}`.split(' ').filter(Boolean))].join(' ')
      if (o.standIns?.length) merged.standIns = [...new Set([...(merged.standIns ?? []), ...o.standIns])]
      if (o.borrowed?.length) merged.borrowed = [...(merged.borrowed ?? []), ...o.borrowed]
      if (o.mc) merged.mc = { ...o.mc, ...(merged.mc ?? {}) }
      // Mixed stock: the earliest use-by date is the one to watch.
      if (o.useBy && (!merged.useBy || o.useBy < merged.useBy)) merged.useBy = o.useBy
      if (o.hasPhoto) {
        const ph = await db.photos.get(o.id)
        if (ph && !merged.hasPhoto) {
          await db.photos.put({ ...ph, partId: keepId })
          merged.hasPhoto = true
        } else if (ph) {
          // Keeper already has a main photo: this one becomes an extra, not lost.
          await db.extraPhotos.add({ partId: keepId, full: ph.full, thumb: ph.thumb, createdAt: Date.now() })
        }
      }
    }
    merged.updatedAt = Date.now()
    if (merged.replacedBy === keepId || others.includes(merged.replacedBy ?? '')) delete merged.replacedBy
    if (merged.standIns) { merged.standIns = merged.standIns.filter((id) => id !== keepId && !others.includes(id)); if (!merged.standIns.length) delete merged.standIns }
    await db.parts.put(merged)
    // Stand-in links to a merged-away part now point at the one kept.
    await db.parts.filter((p) => p.id !== keepId && !!p.standIns?.some((id) => others.includes(id))).modify((p) => { p.standIns = [...new Set(p.standIns!.map((id) => (others.includes(id) ? keepId : id)))] })
    // Parts replaced by one of the merged-away parts now point at the one kept.
    await db.parts.filter((p) => !!p.replacedBy && others.includes(p.replacedBy)).modify((p) => { p.replacedBy = keepId })
    // Count entries move over; two in the same count become one (their numbers add up, like the quantities).
    const byRun = new Map((await db.counts.where('partId').equals(keepId).toArray()).map((c) => [c.runId, c]))
    for (const c of await db.counts.where('partId').anyOf(others).toArray()) {
      const k = byRun.get(c.runId)
      if (k) {
        k.expected = tidyNum(k.expected + c.expected)
        k.counted = tidyNum(k.counted + c.counted)
        await db.counts.update(k.id!, { expected: k.expected, counted: k.counted })
        await db.counts.delete(c.id!)
      } else {
        await db.counts.update(c.id!, { partId: keepId })
        byRun.set(c.runId, { ...c, partId: keepId })
      }
    }
    await db.todos.filter((t) => !!t.partId && others.includes(t.partId)).modify({ partId: keepId })
    // Machine links move to the kept part (once per machine).
    const kept = new Set((await db.partMachines.where('partId').equals(keepId).toArray()).map((l) => l.machineId))
    for (const l of await db.partMachines.where('partId').anyOf(others).toArray()) {
      if (kept.has(l.machineId)) await db.partMachines.delete(l.id!)
      else { await db.partMachines.update(l.id!, { partId: keepId }); kept.add(l.machineId) }
    }
    await db.parts.update(keepId, { whereUsed: await whereUsedText(keepId) })
    await db.extraPhotos.where('partId').anyOf(others).modify({ partId: keepId })
    await db.history.where('partId').anyOf(others).modify({ partId: keepId })
    await db.lube.where('partId').anyOf(others).modify({ partId: keepId })
    // Tags on shelf photos point at the part kept (one tag per part). Undo puts the old tags back.
    snap.shelfTags = []
    for (const sp of await db.shelfPhotos.filter((x) => !!x.tags?.some((t) => others.includes(t.partId))).toArray()) {
      snap.shelfTags.push({ key: sp.key, tags: sp.tags! })
      const tags = sp.tags!.map((t) => (others.includes(t.partId) ? { ...t, partId: keepId } : t))
      const own = sp.tags!.find((t) => t.partId === keepId)
      await db.shelfPhotos.update(sp.key, { tags: tags.filter((t, i) => t.partId !== keepId || (own ? t === own : tags.findIndex((x) => x.partId === keepId) === i)) })
    }
    await db.parts.bulkDelete(others)
    await db.photos.bulkDelete(others)
  }))
  return snap
}

/** The part's "Where used" text, from its machine links. Call inside a transaction that includes parts, partMachines, machines. */
export async function whereUsedText(partId: string): Promise<string> {
  const links = await db.partMachines.where('partId').equals(partId).toArray()
  const ms = await db.machines.bulkGet(links.map((l) => l.machineId))
  return ms.filter((m): m is Machine => !!m).map((m) => m.name).sort(natural).join('; ')
}

/** Parts that still matter day to day (not marked obsolete). */
export const isActive = (p: Pick<Part, 'obsolete'>) => !p.obsolete

export const MAX_PHOTOS = 8

/** Adds a photo: the main one if the part has none, otherwise an extra. */
export async function addPhoto(partId: string, full: Blob, thumb: Blob): Promise<'main' | 'extra'> {
  return db.transaction('rw', [db.parts, db.photos, db.extraPhotos], async () => {
    const part = await db.parts.get(partId)
    if (!part?.hasPhoto) {
      await db.photos.put({ partId, full, thumb })
      await db.parts.update(partId, { hasPhoto: true, updatedAt: Date.now() })
      return 'main'
    }
    await db.extraPhotos.add({ partId, full, thumb, createdAt: Date.now() })
    return 'extra'
  })
}

/** Swaps an extra photo with the main one. */
export async function makeMainPhoto(extraId: number): Promise<void> {
  await db.transaction('rw', [db.parts, db.photos, db.extraPhotos], async () => {
    const extra = await db.extraPhotos.get(extraId)
    if (!extra) return
    const main = await db.photos.get(extra.partId)
    await db.photos.put({ partId: extra.partId, full: extra.full, thumb: extra.thumb })
    if (main) await db.extraPhotos.put({ ...extra, full: main.full, thumb: main.thumb })
    else await db.extraPhotos.delete(extraId)
    await db.parts.update(extra.partId, { hasPhoto: true, updatedAt: Date.now() }) // new main photo: goes in the next MC changes
  })
}

/** Removes the main photo; the oldest extra (if any) takes its place. Returns what was removed, for undo. */
export async function removeMainPhoto(partId: string): Promise<{ main?: Photo; promoted?: ExtraPhoto }> {
  return db.transaction('rw', [db.parts, db.photos, db.extraPhotos], async () => {
    const main = await db.photos.get(partId)
    const promoted = await db.extraPhotos.where('partId').equals(partId).first()
    if (promoted) {
      await db.photos.put({ partId, full: promoted.full, thumb: promoted.thumb })
      await db.extraPhotos.delete(promoted.id!)
      await db.parts.update(partId, { updatedAt: Date.now() })
    } else {
      await db.photos.delete(partId)
      await db.parts.update(partId, { hasPhoto: false, updatedAt: Date.now() })
    }
    return { main, promoted }
  })
}

export async function undoRemoveMainPhoto(partId: string, r: { main?: Photo; promoted?: ExtraPhoto }): Promise<void> {
  await db.transaction('rw', [db.parts, db.photos, db.extraPhotos], async () => {
    if (r.promoted) await db.extraPhotos.put(r.promoted)
    if (r.main) {
      await db.photos.put(r.main)
      await db.parts.update(partId, { hasPhoto: true, updatedAt: Date.now() })
    }
  })
}

/** Shelf photos are matched the same way the Shelf screen matches locations: trimmed, any case. */
export const shelfKey = (cage: string, loc: string) => `${cage}|${loc.trim().replace(/\s+/g, ' ').toLowerCase()}`
