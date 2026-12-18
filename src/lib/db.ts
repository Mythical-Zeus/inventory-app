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
  /** Free text: what machine / line this part fits. */
  whereUsed: string
  vendor: string
  vendorPn: string
  leadTime: string
  hasPhoto: boolean
  /** When a label was last made for this part. */
  labelAt?: number
  createdAt: number
  updatedAt: number
}

export interface Photo {
  partId: string
  full: Blob
  thumb: Blob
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

export const db = new Dexie('inventory') as Dexie & {
  parts: EntityTable<Part, 'id'>
  photos: EntityTable<Photo, 'partId'>
  runs: EntityTable<CountRun, 'id'>
  counts: EntityTable<CountEntry, 'id'>
  vendors: EntityTable<Vendor, 'name'>
  todos: EntityTable<Todo, 'id'>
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
    hasPhoto: false,
    createdAt: now,
    updatedAt: now,
  }
}

export async function savePart(part: Part): Promise<void> {
  await db.parts.put({ ...part, updatedAt: Date.now() })
}

export interface DeletedPart { part: Part; photo?: Photo; counts: CountEntry[] }

/** Deletes a part and returns everything removed, so it can be undone. */
export async function deletePart(id: string): Promise<DeletedPart | undefined> {
  return db.transaction('rw', db.parts, db.photos, db.counts, async () => {
    const part = await db.parts.get(id)
    if (!part) return undefined
    const photo = await db.photos.get(id)
    const counts = await db.counts.where('partId').equals(id).toArray()
    await db.parts.delete(id)
    await db.photos.delete(id)
    await db.counts.where('partId').equals(id).delete()
    return { part, photo, counts }
  })
}

export async function restorePart(d: DeletedPart): Promise<void> {
  await db.transaction('rw', db.parts, db.photos, db.counts, async () => {
    await db.parts.put(d.part)
    if (d.photo) await db.photos.put(d.photo)
    if (d.counts.length) await db.counts.bulkPut(d.counts)
  })
}

export const NO_LOCATION = '(no location)'
export const locKey = (p: Pick<Part, 'location'>) => p.location.trim() || NO_LOCATION

/** Natural sort so A-2 comes before A-10. */
export const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })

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
  await db.transaction('rw', db.parts, db.counts, async () => {
    const prior = await db.counts.where('[runId+partId]').equals([runId, part.id]).first()
    const expected = prior ? prior.expected : part.quantity
    const entry: CountEntry = { runId, partId: part.id, location: part.location, expected, counted, at: Date.now() }
    if (prior) await db.counts.update(prior.id!, entry)
    else await db.counts.add(entry)
    await db.parts.update(part.id, { quantity: counted, updatedAt: Date.now() })
  })
}

/** Undo a count in this run: restores the quantity the app expected. */
export async function undoCount(runId: string, partId: string): Promise<void> {
  await db.transaction('rw', db.parts, db.counts, async () => {
    const prior = await db.counts.where('[runId+partId]').equals([runId, partId]).first()
    if (!prior) return
    await db.counts.delete(prior.id!)
    await db.parts.update(partId, { quantity: prior.expected, updatedAt: Date.now() })
  })
}

export async function markLabelled(ids: string[]): Promise<void> {
  const at = Date.now()
  await db.parts.bulkUpdate(ids.map((id) => ({ key: id, changes: { labelAt: at } })))
}

export async function finishRun(runId: string): Promise<void> {
  await db.runs.update(runId, { finishedAt: Date.now() })
}

export async function setPhoto(partId: string, full: Blob, thumb: Blob): Promise<void> {
  await db.transaction('rw', db.parts, db.photos, async () => {
    await db.photos.put({ partId, full, thumb })
    await db.parts.update(partId, { hasPhoto: true })
  })
}

export async function removePhoto(partId: string): Promise<void> {
  await db.transaction('rw', db.parts, db.photos, async () => {
    await db.photos.delete(partId)
    await db.parts.update(partId, { hasPhoto: false })
  })
}

/** Ask Chrome not to evict our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
