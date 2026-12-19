import { addPhoto, db, restorePart, withReason, type DeletedPart, type MachineMedia, type TrashItem } from './db'
import { restoreMachine, type DeletedMachine } from './machines'

export const TRASH_DAYS = 30
const DAY = 86_400_000

export interface TrashedPhoto { partId: string; full: Blob; thumb: Blob }
export interface TrashedMachine { d: DeletedMachine; retired: string[] }

/** Keeps something just deleted for 30 days. Returns its trash id (for an Undo that also clears it). */
export async function putInTrash(kind: TrashItem['kind'], label: string, data: unknown, thumb?: Blob): Promise<number> {
  return (await db.trash.add({ kind, label, data, thumb, at: Date.now() })) as number
}

/** Drops anything in the trash longer than 30 days (run when the app starts). */
export async function purgeTrash(now = Date.now()): Promise<number> {
  return db.trash.where('at').below(now - TRASH_DAYS * DAY).delete()
}

export const daysLeftInTrash = (t: Pick<TrashItem, 'at'>, now = Date.now()) => Math.max(0, TRASH_DAYS - Math.floor((now - t.at) / DAY))

/** Puts it back where it was. Returns a reason when it can't. */
export async function restoreFromTrash(id: number): Promise<string | undefined> {
  const t = await db.trash.get(id)
  if (!t) return 'Already gone from the trash.'
  if (t.kind === 'part') {
    const d = t.data as DeletedPart
    if (await db.parts.get(d.part.id)) return `A part with ID ${d.part.id} is back already.`
    await restorePart(d)
  } else if (t.kind === 'photo') {
    const p = t.data as TrashedPhoto
    if (!(await db.parts.get(p.partId))) return 'Its part has been deleted. Bring the part back first.'
    await addPhoto(p.partId, p.full, p.thumb)
  } else if (t.kind === 'machine') {
    const { d, retired } = t.data as TrashedMachine
    if (await db.machines.get(d.machine.id)) return 'That machine is back already.'
    // Links to parts deleted since then are left out.
    const have = new Set(await db.parts.where('id').anyOf(d.links.map((l) => l.partId)).primaryKeys())
    await restoreMachine({ ...d, links: d.links.filter((l) => have.has(l.partId)) })
    const back = retired.filter((r) => have.has(r))
    if (back.length) await withReason('Machine restored', () => db.parts.bulkUpdate(back.map((key) => ({ key, changes: { obsolete: false, updatedAt: Date.now() } }))))
  } else if (t.kind === 'media') {
    const m = t.data as MachineMedia
    if (!(await db.machines.get(m.machineId))) return 'Its machine has been deleted. Bring the machine back first.'
    await db.machineMedia.put(m)
  }
  await db.trash.delete(id)
  return undefined
}

export const dropFromTrash = (id: number) => db.trash.delete(id)
export const emptyTrash = () => db.trash.clear()
