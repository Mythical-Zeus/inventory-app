import { db, type Part } from './db'

/** Box barcodes compare without spaces and leading zeros (a UPC-A read as EAN-13 gains a 0). */
export const codeKey = (c: string) => c.trim().replace(/\s+/g, '').replace(/^0+(?=\d)/, '').toUpperCase()

export function partForCode(parts: Part[], code: string): Part | undefined {
  const k = codeKey(code)
  if (!k) return undefined
  return parts.find((p) => p.barcodes?.some((b) => codeKey(b) === k))
}

/** Links a box barcode to a part (moving it off any other part that had it). Not a change MC or the CSV sees. */
export async function linkBarcode(partId: string, code: string): Promise<string | undefined> {
  const c = code.trim().replace(/\s+/g, '')
  if (c.length < 4) return 'That code is too short.'
  const k = codeKey(c)
  await db.transaction('rw', db.parts, async () => {
    const others = await db.parts.filter((p) => p.id !== partId && !!p.barcodes?.some((b) => codeKey(b) === k)).toArray()
    for (const o of others) await db.parts.update(o.id, { barcodes: o.barcodes!.filter((b) => codeKey(b) !== k) })
    const p = await db.parts.get(partId)
    if (p && !p.barcodes?.some((b) => codeKey(b) === k)) await db.parts.update(partId, { barcodes: [...(p.barcodes ?? []), c] })
  })
  return undefined
}

export async function unlinkBarcode(partId: string, code: string): Promise<void> {
  const p = await db.parts.get(partId)
  if (p?.barcodes) await db.parts.update(partId, { barcodes: p.barcodes.filter((b) => b !== code) })
}

/** A scan saw these parts on the shelf. */
export async function noteSeen(ids: string[], at = Date.now()): Promise<void> {
  if (ids.length) await db.seen.bulkPut(ids.map((partId) => ({ partId, at })))
}
