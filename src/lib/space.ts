import { db } from './db'

export interface SpaceUse { label: string; bytes: number; count: number }

/** Bytes of each kind of picture or file on the phone. Reads sizes only, one table at a time. */
export async function spaceByKind(): Promise<SpaceUse[]> {
  const sum = async <T>(table: { each: (fn: (x: T) => void) => Promise<void> }, size: (x: T) => number) => {
    let bytes = 0
    let count = 0
    await table.each((x) => { bytes += size(x); count++ })
    return { bytes, count }
  }
  const main = await sum(db.photos, (p) => p.full.size + p.thumb.size)
  const extra = await sum(db.extraPhotos, (p) => p.full.size + p.thumb.size)
  const shelf = await sum(db.shelfPhotos, (p) => p.full.size + p.thumb.size)
  const machine = await sum(db.machineMedia, (m) => (m.blob?.size ?? 0) + (m.thumb?.size ?? 0))
  const docs = await sum(db.partDocs, (d) => d.blob.size)
  return [
    { label: 'Part photos', bytes: main.bytes + extra.bytes, count: main.count + extra.count },
    { label: 'Shelf photos', bytes: shelf.bytes, count: shelf.count },
    { label: 'Machine photos & documents', bytes: machine.bytes, count: machine.count },
    { label: 'Part datasheets', bytes: docs.bytes, count: docs.count },
  ]
}
