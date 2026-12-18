import { db, machinesFromText, type CountEntry, type CountRun, type Machine, type Part, type PartMachine, type Todo, type Vendor } from './db'
import { updateSettings, type Settings } from './settings'
import { readZip, ZipWriter } from './zip'

const FORMAT = 'parts-inventory-backup'

interface Manifest {
  format: typeof FORMAT
  version: 1
  createdAt: number
  settings: Settings
  parts: Part[]
  runs: CountRun[]
  counts: CountEntry[]
  vendors?: Vendor[]
  todos?: Todo[]
  machines?: Machine[]
  partMachines?: PartMachine[]
}

export async function makeBackup(settings: Settings, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const [parts, runs, counts, vendors, todos, machines, partMachines, photoKeys] = await Promise.all([db.parts.toArray(), db.runs.toArray(), db.counts.toArray(), db.vendors.toArray(), db.todos.toArray(), db.machines.toArray(), db.partMachines.toArray(), db.photos.toCollection().primaryKeys()])
  const zip = new ZipWriter()
  const manifest: Manifest = { format: FORMAT, version: 1, createdAt: Date.now(), settings, parts, runs, counts, vendors, todos, machines, partMachines }
  await zip.add('data.json', JSON.stringify(manifest))
  let i = 0
  for (const key of photoKeys) {
    const ph = await db.photos.get(key) // one at a time keeps memory flat
    if (ph) {
      await zip.add(`photos/${ph.partId}.jpg`, ph.full)
      await zip.add(`thumbs/${ph.partId}.jpg`, ph.thumb)
    }
    onProgress?.(++i, photoKeys.length)
  }
  return zip.finish()
}

export interface BackupInfo { createdAt: number; parts: number; photos: number }

export async function inspectBackup(file: Blob): Promise<{ info: BackupInfo; entries: Map<string, Blob>; manifest: Manifest }> {
  const entries = await readZip(file)
  const data = entries.get('data.json')
  if (!data) throw new Error('Not a backup made by this app.')
  const manifest = JSON.parse(await data.text()) as Manifest
  if (manifest.format !== FORMAT) throw new Error('Not a backup made by this app.')
  const photos = [...entries.keys()].filter((k) => k.startsWith('photos/')).length
  return { info: { createdAt: manifest.createdAt, parts: manifest.parts.length, photos }, entries, manifest }
}

/** Replaces everything on this phone with the backup's contents. */
export async function restoreBackup(entries: Map<string, Blob>, manifest: Manifest, onProgress?: (done: number, total: number) => void): Promise<void> {
  await db.transaction('rw', [db.parts, db.photos, db.runs, db.counts, db.vendors, db.todos, db.machines, db.partMachines], async () => {
    await Promise.all([db.parts.clear(), db.photos.clear(), db.runs.clear(), db.counts.clear(), db.vendors.clear(), db.todos.clear(), db.machines.clear(), db.partMachines.clear()])
    const parts = manifest.parts.map((p) => ({ ...p, whereUsed: p.whereUsed ?? '', vendor: p.vendor ?? '', vendorPn: p.vendorPn ?? '', leadTime: p.leadTime ?? '', altNumbers: p.altNumbers ?? '', critical: !!p.critical, specUrl: p.specUrl ?? '' }))
    if (manifest.machines) {
      await db.machines.bulkAdd(manifest.machines)
      await db.partMachines.bulkAdd((manifest.partMachines ?? []).map(({ id: _id, ...l }) => l))
    } else {
      // Backup from before machines existed: build them from "Where used".
      const { machines, links, texts } = machinesFromText(parts)
      await db.machines.bulkAdd(machines)
      await db.partMachines.bulkAdd(links)
      for (const p of parts) if (texts.has(p.id)) p.whereUsed = texts.get(p.id)!
    }
    await db.parts.bulkAdd(parts)
    await db.vendors.bulkAdd(manifest.vendors ?? [])
    await db.todos.bulkAdd(manifest.todos ?? [])
    await db.runs.bulkAdd(manifest.runs)
    await db.counts.bulkAdd(manifest.counts)
  })
  // Photos in small batches: reading is async (not allowed inside an IndexedDB transaction)
  // and thousands of photos must not all sit in memory at once.
  const withPhoto = manifest.parts.filter((p) => entries.has(`photos/${p.id}.jpg`) && entries.has(`thumbs/${p.id}.jpg`))
  for (let i = 0; i < withPhoto.length; i += 40) {
    const batch = await Promise.all(
      withPhoto.slice(i, i + 40).map(async (p) => ({
        partId: p.id,
        full: new Blob([await entries.get(`photos/${p.id}.jpg`)!.arrayBuffer()], { type: 'image/jpeg' }),
        thumb: new Blob([await entries.get(`thumbs/${p.id}.jpg`)!.arrayBuffer()], { type: 'image/jpeg' }),
      })),
    )
    await db.photos.bulkPut(batch)
    onProgress?.(Math.min(i + 40, withPhoto.length), withPhoto.length)
  }
  // Keep this phone's own export/backup dates; take everything else from the backup.
  const { theme, cageNames, lastCage } = manifest.settings
  updateSettings({ theme, cageNames, lastCage })
}
