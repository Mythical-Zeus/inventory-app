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
  hasPhoto: boolean
  createdAt: number
  updatedAt: number
}

export interface Photo {
  partId: string
  full: Blob
  thumb: Blob
}

export const db = new Dexie('inventory') as Dexie & {
  parts: EntityTable<Part, 'id'>
  photos: EntityTable<Photo, 'partId'>
}

db.version(1).stores({
  parts: 'id, partNumber, cage, location, updatedAt',
  photos: 'partId',
})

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
    hasPhoto: false,
    createdAt: now,
    updatedAt: now,
  }
}

export async function savePart(part: Part): Promise<void> {
  await db.parts.put({ ...part, updatedAt: Date.now() })
}

export async function deletePart(id: string): Promise<void> {
  await db.transaction('rw', db.parts, db.photos, async () => {
    await db.parts.delete(id)
    await db.photos.delete(id)
  })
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
