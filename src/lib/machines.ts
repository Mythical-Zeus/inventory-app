import { db, emptyMachine, machineNames, natural, whereUsedText, type Machine, type LubePoint, type MachineMedia, type PartMachine } from './db'

const TABLES = () => [db.parts, db.machines, db.partMachines, db.machineMedia, db.lube]

/** Recomputes "Where used" text for these parts from their links. */
async function sync(partIds: string[]): Promise<void> {
  for (const id of new Set(partIds)) await db.parts.update(id, { whereUsed: await whereUsedText(id) })
}

export async function saveMachine(m: Machine): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    const before = await db.machines.get(m.id)
    await db.machines.put({ ...m, name: m.name.trim(), updatedAt: Date.now() })
    // Renamed: parts' "Where used" text follows.
    if (before && before.name !== m.name.trim()) await sync((await db.partMachines.where('machineId').equals(m.id).toArray()).map((l) => l.partId))
  })
}

/** Finds a machine by name (any case) or creates it. */
export async function machineByName(name: string): Promise<Machine> {
  const n = name.trim().replace(/\s+/g, ' ')
  const found = await db.machines.filter((m) => m.name.toLowerCase() === n.toLowerCase()).first()
  if (found) return found
  const m = emptyMachine(n)
  await db.machines.add(m)
  return m
}

/** Adds parts to a machine (parts already on it are left alone). */
export async function linkParts(machineId: string, partIds: string[]): Promise<number> {
  return db.transaction('rw', TABLES(), async () => {
    const have = new Set((await db.partMachines.where('machineId').equals(machineId).toArray()).map((l) => l.partId))
    const add = [...new Set(partIds)].filter((id) => !have.has(id))
    await db.partMachines.bulkAdd(add.map((partId) => ({ partId, machineId, qty: '', note: '' })))
    await sync(add)
    return add.length
  })
}

export async function unlink(partId: string, machineId: string): Promise<PartMachine | undefined> {
  return db.transaction('rw', TABLES(), async () => {
    const l = await db.partMachines.where('[partId+machineId]').equals([partId, machineId]).first()
    if (!l) return undefined
    await db.partMachines.delete(l.id!)
    await sync([partId])
    return l
  })
}

export async function relink(l: PartMachine): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    await db.partMachines.put(l)
    await sync([l.partId])
  })
}

export async function updateLink(id: number, changes: Partial<Pick<PartMachine, 'qty' | 'note'>>): Promise<void> {
  await db.partMachines.update(id, changes)
}

/** Sets exactly which machines a part is on, keeping qty/notes of links that stay. */
export async function setPartMachines(partId: string, machineIds: string[]): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    const cur = await db.partMachines.where('partId').equals(partId).toArray()
    const want = new Set(machineIds)
    await db.partMachines.bulkDelete(cur.filter((l) => !want.has(l.machineId)).map((l) => l.id!))
    const have = new Set(cur.map((l) => l.machineId))
    await db.partMachines.bulkAdd([...want].filter((m) => !have.has(m)).map((machineId) => ({ partId, machineId, qty: '', note: '' })))
    await sync([partId])
  })
}

/** For CSV import and bulk edit: machines by name, created when new. */
export async function setPartMachinesByNames(partId: string, text: string, mode: 'replace' | 'add' = 'replace'): Promise<void> {
  const ids: string[] = []
  for (const n of machineNames(text)) ids.push((await machineByName(n)).id)
  if (mode === 'add') ids.push(...(await db.partMachines.where('partId').equals(partId).toArray()).map((l) => l.machineId))
  await setPartMachines(partId, ids)
}

export interface DeletedMachine { machine: Machine; links: PartMachine[]; media?: MachineMedia[]; lube?: LubePoint[] }

export async function deleteMachine(id: string): Promise<DeletedMachine | undefined> {
  return db.transaction('rw', TABLES(), async () => {
    const machine = await db.machines.get(id)
    if (!machine) return undefined
    const links = await db.partMachines.where('machineId').equals(id).toArray()
    const media = await db.machineMedia.where('machineId').equals(id).toArray()
    const lube = await db.lube.where('machineId').equals(id).toArray()
    await db.lube.where('machineId').equals(id).delete()
    await db.partMachines.where('machineId').equals(id).delete()
    await db.machineMedia.where('machineId').equals(id).delete()
    await db.machines.delete(id)
    await sync(links.map((l) => l.partId))
    return { machine, links, media, lube }
  })
}

export async function restoreMachine(d: DeletedMachine): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    await db.machines.put(d.machine)
    await db.partMachines.bulkPut(d.links)
    if (d.media?.length) await db.machineMedia.bulkPut(d.media)
    if (d.lube?.length) await db.lube.bulkPut(d.lube)
    await sync(d.links.map((l) => l.partId))
  })
}

export const byMachineName = (a: Machine, b: Machine) => natural(a.area, b.area) || natural(a.name, b.name)
