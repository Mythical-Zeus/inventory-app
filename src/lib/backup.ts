import { db, machinesFromText, withReason, type HistoryEntry, type MachineMedia, type ShelfPhoto, type LubePoint, type ExtraPhoto, type CountEntry, type CountRun, type Machine, type Part, type PartMachine, type Todo, type Vendor } from './db'
import { updateSettings, type Settings } from './settings'
import { damagedEntries, readZip, ZipWriter } from './zip'
import { mcSent, noteSent, type Sent } from './mc'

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
  extraPhotos?: Omit<ExtraPhoto, 'full' | 'thumb'>[]
  history?: HistoryEntry[]
  machineMedia?: Omit<MachineMedia, 'blob' | 'thumb'>[]
  lube?: LubePoint[]
  shelfPhotos?: (Omit<ShelfPhoto, 'full' | 'thumb'> & { n: number })[]
  /** What Maintenance Connection already has (for Retire in MC). */
  mcSent?: Sent
  /** A copy kept on the phone without photos: restoring it keeps the photos already on the phone. */
  noPhotos?: boolean
}

export async function makeBackup(settings: Settings, onProgress?: (done: number, total: number) => void, opts: { photos?: boolean } = {}): Promise<Blob> {
  if (opts.photos === false) {
    const [parts, runs, counts, vendors, todos, machines, partMachines, history, lube] = await Promise.all([db.parts.toArray(), db.runs.toArray(), db.counts.toArray(), db.vendors.toArray(), db.todos.toArray(), db.machines.toArray(), db.partMachines.toArray(), db.history.toArray(), db.lube.toArray()])
    const zip = new ZipWriter()
    const manifest: Manifest = { format: FORMAT, version: 1, createdAt: Date.now(), settings, parts, runs, counts, vendors, todos, machines, partMachines, history, lube, mcSent: mcSent(), noPhotos: true }
    await zip.add('data.json', JSON.stringify(manifest))
    return zip.finish()
  }
  const [parts, runs, counts, vendors, todos, machines, partMachines, photoKeys] = await Promise.all([db.parts.toArray(), db.runs.toArray(), db.counts.toArray(), db.vendors.toArray(), db.todos.toArray(), db.machines.toArray(), db.partMachines.toArray(), db.photos.toCollection().primaryKeys()])
  const zip = new ZipWriter()
  const manifest: Manifest = { format: FORMAT, version: 1, createdAt: Date.now(), settings, parts, runs, counts, vendors, todos, machines, partMachines, history: await db.history.toArray(), lube: await db.lube.toArray(), mcSent: mcSent() }
  const extraKeys = (await db.extraPhotos.toCollection().primaryKeys()) as number[]
  manifest.extraPhotos = []
  for (const k of extraKeys) {
    const e = await db.extraPhotos.get(k)
    if (e) manifest.extraPhotos.push({ id: e.id, partId: e.partId, createdAt: e.createdAt })
  }
  const mediaKeys = (await db.machineMedia.toCollection().primaryKeys()) as number[]
  manifest.machineMedia = []
  for (const k of mediaKeys) {
    const m = await db.machineMedia.get(k)
    if (m) { const { blob: _b, thumb: _t, ...meta } = m; manifest.machineMedia.push(meta) }
  }
  const shelfKeys = (await db.shelfPhotos.toCollection().primaryKeys()) as string[]
  manifest.shelfPhotos = []
  for (const [n, k] of shelfKeys.entries()) {
    const sp = await db.shelfPhotos.get(k)
    if (sp) manifest.shelfPhotos.push({ key: sp.key, cage: sp.cage, loc: sp.loc, at: sp.at, n })
  }
  await zip.add('data.json', JSON.stringify(manifest))
  let i = 0
  for (const key of photoKeys) {
    const ph = await db.photos.get(key) // one at a time keeps memory flat
    if (ph) {
      await zip.add(`photos/${ph.partId}.jpg`, ph.full)
      await zip.add(`thumbs/${ph.partId}.jpg`, ph.thumb)
    }
    onProgress?.(++i, photoKeys.length + extraKeys.length)
  }
  for (const k of extraKeys) {
    const e = await db.extraPhotos.get(k)
    if (e) {
      await zip.add(`extra/${k}.jpg`, e.full)
      await zip.add(`extra-thumbs/${k}.jpg`, e.thumb)
    }
    onProgress?.(++i, photoKeys.length + extraKeys.length)
  }
  for (const k of mediaKeys) {
    const m = await db.machineMedia.get(k)
    if (m?.blob) await zip.add(`machine/${k}`, m.blob)
    if (m?.thumb) await zip.add(`machine-thumbs/${k}.jpg`, m.thumb)
  }
  for (const m of manifest.shelfPhotos) {
    const sp = await db.shelfPhotos.get(m.key)
    if (sp) {
      await zip.add(`shelf/${m.n}.jpg`, sp.full)
      await zip.add(`shelf-thumbs/${m.n}.jpg`, sp.thumb)
    }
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
  const keepPhotos = !!manifest.noPhotos
  await withReason(null, () => db.transaction('rw', [db.parts, db.photos, db.runs, db.counts, db.vendors, db.todos, db.machines, db.partMachines, db.extraPhotos, db.history, db.machineMedia, db.embeddings, db.shelfPhotos, db.lube], async () => {
    await Promise.all([db.lube.clear(), db.history.clear(), db.parts.clear(), db.runs.clear(), db.counts.clear(), db.vendors.clear(), db.todos.clear(), db.machines.clear(), db.partMachines.clear()])
    // A phone copy has no photos: the ones on the phone stay (only those of parts it doesn't have go).
    if (keepPhotos) {
      const ids = new Set(manifest.parts.map((p) => p.id))
      await db.photos.filter((ph) => !ids.has(ph.partId)).delete()
      await db.extraPhotos.filter((e) => !ids.has(e.partId)).delete()
      await db.embeddings.filter((e) => !ids.has(e.partId)).delete()
    } else await Promise.all([db.shelfPhotos.clear(), db.machineMedia.clear(), db.embeddings.clear(), db.extraPhotos.clear(), db.photos.clear()])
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
    if (keepPhotos) {
      const have = new Set((await db.photos.toCollection().primaryKeys()) as string[])
      for (const p of parts) p.hasPhoto = have.has(p.id)
    }
    await db.parts.bulkAdd(parts)
    await db.vendors.bulkAdd(manifest.vendors ?? [])
    await db.todos.bulkAdd(manifest.todos ?? [])
    await db.runs.bulkAdd(manifest.runs)
    await db.counts.bulkAdd(manifest.counts)
    await db.history.bulkAdd(manifest.history ?? [])
    await db.lube.bulkAdd(manifest.lube ?? [])
  }))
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
  const extras = (manifest.extraPhotos ?? []).filter((e) => entries.has(`extra/${e.id}.jpg`))
  for (let i = 0; i < extras.length; i += 40) {
    const batch = await Promise.all(
      extras.slice(i, i + 40).map(async (e) => ({
        ...e,
        full: new Blob([await entries.get(`extra/${e.id}.jpg`)!.arrayBuffer()], { type: 'image/jpeg' }),
        thumb: new Blob([await entries.get(`extra-thumbs/${e.id}.jpg`)!.arrayBuffer()], { type: 'image/jpeg' }),
      })),
    )
    await db.extraPhotos.bulkPut(batch)
  }
  for (const m of manifest.machineMedia ?? []) {
    const blob = entries.get(`machine/${m.id}`)
    const thumb = entries.get(`machine-thumbs/${m.id}.jpg`)
    await db.machineMedia.put({
      ...m,
      ...(blob ? { blob: new Blob([await blob.arrayBuffer()], { type: m.type || 'application/octet-stream' }) } : {}),
      ...(thumb ? { thumb: new Blob([await thumb.arrayBuffer()], { type: 'image/jpeg' }) } : {}),
    })
  }
  for (const m of manifest.shelfPhotos ?? []) {
    const full = entries.get(`shelf/${m.n}.jpg`)
    const thumb = entries.get(`shelf-thumbs/${m.n}.jpg`)
    if (!full || !thumb) continue
    const { n: _n, ...meta } = m
    await db.shelfPhotos.put({ ...meta, full: new Blob([await full.arrayBuffer()], { type: 'image/jpeg' }), thumb: new Blob([await thumb.arrayBuffer()], { type: 'image/jpeg' }) })
  }
  // Keep this phone's own export/backup dates and lock; take everything else from the backup.
  // The fingerprint lock is tied to the old phone, so it is not carried over.
  const { lastExportAt: _e, lastBackupAt: _b, backupNagUntil: _n, lockCred: _l, lastMcExportAt: _m, driveOn: _d1, driveFileId: _d2, driveEmail: _d3, driveModified: _d4, lastSyncAt: _d5, driveBackup: _d6, driveBackupAt: _d7, ...rest } = manifest.settings
  updateSettings(rest)
  // The parts were all replaced: the next Drive sync compares afresh (differences are shown, not guessed).
  await db.kv.delete('syncBase')
  // MC's contents are the same whichever phone sent them: add the backup's to this phone's.
  if (manifest.mcSent) noteSent({ items: manifest.mcSent.items ?? [], rooms: manifest.mcSent.rooms ?? [] })
}

export interface BackupCheck {
  createdAt: number
  /** What the backup holds, next to what this phone holds now. */
  rows: { what: string; backup: number; phone: number }[]
  problems: string[]
}

async function isJpeg(b: Blob | undefined): Promise<boolean> {
  if (!b || b.size < 4) return false
  const h = new Uint8Array(await b.slice(0, 3).arrayBuffer())
  return h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff
}

/** Read a backup end to end without restoring it: every file intact, every photo the list names present. */
export async function checkBackup(file: Blob, onProgress?: (done: number, total: number) => void): Promise<BackupCheck> {
  const { manifest, entries } = await inspectBackup(file)
  const problems: string[] = []
  const bad = await damagedEntries(file, onProgress)
  if (bad.length) problems.push(`${bad.length} file${bad.length === 1 ? ' is' : 's are'} damaged: ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? '…' : ''}`)
  const ids = new Set(manifest.parts.map((p) => p.id))
  const photoIds = [...entries.keys()].filter((k) => k.startsWith('photos/')).map((k) => k.slice(7, -4))
  let unreadable = 0
  for (const id of photoIds) if (!(await isJpeg(entries.get(`photos/${id}.jpg`))) || !(await isJpeg(entries.get(`thumbs/${id}.jpg`)))) unreadable++
  if (unreadable) problems.push(`${unreadable} part photo${unreadable === 1 ? '' : 's'} can’t be opened`)
  const orphan = photoIds.filter((id) => !ids.has(id)).length
  if (orphan) problems.push(`${orphan} photo${orphan === 1 ? ' belongs' : 's belong'} to no part in the backup`)
  const missExtra = (manifest.extraPhotos ?? []).filter((e) => !entries.has(`extra/${e.id}.jpg`) || !entries.has(`extra-thumbs/${e.id}.jpg`)).length
  if (missExtra) problems.push(`${missExtra} extra photo${missExtra === 1 ? ' is' : 's are'} missing`)
  const missMedia = (manifest.machineMedia ?? []).filter((m) => !entries.get(`machine/${m.id}`)?.size).length
  if (missMedia) problems.push(`${missMedia} machine file${missMedia === 1 ? ' is' : 's are'} missing`)
  const missShelf = (manifest.shelfPhotos ?? []).filter((m) => !entries.has(`shelf/${m.n}.jpg`)).length
  if (missShelf) problems.push(`${missShelf} shelf photo${missShelf === 1 ? ' is' : 's are'} missing`)
  const [parts, photos, extra, machines, media, counts] = await Promise.all([db.parts.count(), db.photos.count(), db.extraPhotos.count(), db.machines.count(), db.machineMedia.count(), db.counts.count()])
  return {
    createdAt: manifest.createdAt,
    rows: [
      { what: 'Parts', backup: manifest.parts.length, phone: parts },
      { what: 'Part photos', backup: photoIds.length + (manifest.extraPhotos?.length ?? 0), phone: photos + extra },
      { what: 'Machines', backup: manifest.machines?.length ?? 0, phone: machines },
      { what: 'Machine files', backup: manifest.machineMedia?.length ?? 0, phone: media },
      { what: 'Counts', backup: manifest.counts.length, phone: counts },
    ],
    problems,
  }
}
