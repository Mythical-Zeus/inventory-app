import Dexie, { type EntityTable } from 'dexie'
import { inspectBackup, makeBackup } from './backup'
import { db } from './db'
import { getSettings } from './settings'

/**
 * Copies on this phone: a backup without photos, made once a day by itself and kept in a database of its
 * own (apart from the parts), the newest 7 kept. They bring back the parts list as it was, with no signal
 * and no Drive. They live in this app's storage, so clearing Chrome's data for the app removes them too:
 * the full backup and the Drive backup cover that.
 */
interface Copy { id?: number; at: number; parts: number; size: number; reason: string; zip: Blob }
const copies = new Dexie('inventory-copies') as Dexie & { copies: EntityTable<Copy, 'id'> }
copies.version(1).stores({ copies: '++id, at' })

const KEEP = 7
const DAY = 86_400_000
const LAST = 'inv.phoneCopyAt'

export type PhoneCopy = Omit<Copy, 'zip'>

export async function savePhoneCopy(reason = 'Daily'): Promise<PhoneCopy | undefined> {
  const parts = await db.parts.count()
  if (!parts) return undefined
  const zip = await makeBackup(getSettings(), undefined, { photos: false })
  const c: Copy = { at: Date.now(), parts, size: zip.size, reason, zip }
  c.id = await copies.copies.add(c)
  localStorage.setItem(LAST, String(c.at))
  // Keep the newest few; a copy made just before a restore is kept as well, so the restore can be undone.
  const all = await copies.copies.orderBy('at').reverse().primaryKeys()
  if (all.length > KEEP + 1) await copies.copies.bulkDelete(all.slice(KEEP + 1))
  const { zip: _z, ...meta } = c
  return meta
}

export async function listPhoneCopies(): Promise<PhoneCopy[]> {
  const out: PhoneCopy[] = []
  await copies.copies.orderBy('at').reverse().each(({ zip: _z, ...meta }) => { out.push(meta) })
  return out
}

export async function openPhoneCopy(id: number) {
  const c = await copies.copies.get(id)
  if (!c) throw new Error('That copy is gone.')
  return inspectBackup(c.zip)
}

/** Once a day, a little after the app opens. */
export async function maybePhoneCopy(now = Date.now()) {
  if (now - Number(localStorage.getItem(LAST) || 0) < DAY) return
  await savePhoneCopy()
}
